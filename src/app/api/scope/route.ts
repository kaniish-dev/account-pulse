import { NextRequest, NextResponse } from "next/server";
import { OAUTH_COOKIE_NAME, fetchGscDailyTimeline } from "@/lib/googleGaGsc";
import { readGaGscConfig } from "@/lib/googleGaGsc";
import { detectScopeTasksFromSources } from "@/lib/scopeDetector";
import { getClient } from "@/lib/store";
import {
  resolveExecutionBucket,
  type ActivityMasterItem,
  type ClientProperty,
  type GeoVisibilityEntry,
  type ScopeImplementationImpact,
  type ScopePlanItem,
  type ScopeRole,
  type ScopeStatus,
} from "@/lib/scopeMaster";
import { buildScopePayload } from "@/lib/scopePayload";
import { readScopeStore, roleCan, validateQuantities, writeScopeStore } from "@/lib/scopeStore";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const payload = await buildScopePayload(
    searchParams.get("clientId"),
    searchParams.get("period")
  );
  return NextResponse.json(payload);
}

export async function POST(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  let body: {
    action?: string;
    role?: ScopeRole;
    payload?: Record<string, unknown>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const role: ScopeRole = body.role === "team" || body.role === "client" ? body.role : "admin";
  const action = body.action ?? "";
  const store = await readScopeStore();
  const now = new Date().toISOString();

  if (action === "upsert_catalogue") {
    if (!roleCan(role, "catalogue")) {
      return NextResponse.json({ error: "Only Admin can modify the activity master catalogue." }, { status: 403 });
    }
    const p = body.payload as Partial<ActivityMasterItem>;
    if (!p?.name?.trim() || !p?.service || !p?.category?.trim()) {
      return NextResponse.json({ error: "Service, category, and activity name are required." }, { status: 400 });
    }
    const id = p.id?.trim() || `act-${Date.now()}`;
    const nextItem: ActivityMasterItem = {
      id,
      service: p.service,
      category: p.category.trim(),
      name: p.name.trim(),
      description: p.description?.trim() ?? "",
      unit: p.unit?.trim() || "units",
      cadence: p.cadence ?? "Monthly",
      evidenceRequirement: p.evidenceRequirement?.trim() || "Live URL / evidence",
      suggested: Boolean(p.suggested),
      sharedServices: Array.isArray(p.sharedServices) ? p.sharedServices : undefined,
      archived: Boolean(p.archived),
    };
    const idx = store.catalogue.findIndex((c) => c.id === id);
    if (idx >= 0) store.catalogue[idx] = nextItem;
    else store.catalogue.unshift(nextItem);
    await writeScopeStore(store);
    return NextResponse.json({ catalogue: store.catalogue, item: nextItem });
  }

  if (action === "toggle_archive_catalogue") {
    if (!roleCan(role, "catalogue")) {
      return NextResponse.json({ error: "Only Admin can archive activities." }, { status: 403 });
    }
    const id = String(body.payload?.id ?? "");
    store.catalogue = store.catalogue.map((c) => (c.id === id ? { ...c, archived: !c.archived } : c));
    await writeScopeStore(store);
    return NextResponse.json({ catalogue: store.catalogue });
  }

  if (action === "upsert_property") {
    if (!roleCan(role, "plan")) {
      return NextResponse.json({ error: "Only Admin can configure client properties and modules." }, { status: 403 });
    }
    const p = body.payload as Partial<ClientProperty>;
    if (!p?.clientId || !p?.label?.trim() || !p?.type) {
      return NextResponse.json({ error: "Client, property type, and label are required." }, { status: 400 });
    }
    const prop: ClientProperty = {
      id: p.id?.trim() || `prop-${Date.now()}`,
      clientId: p.clientId,
      type: p.type,
      label: p.label.trim(),
      identifier: p.identifier?.trim() || "",
      city: p.city?.trim() || undefined,
      modules: Array.isArray(p.modules) ? p.modules : [],
    };
    const idx = store.properties.findIndex((x) => x.id === prop.id);
    if (idx >= 0) store.properties[idx] = prop;
    else store.properties.push(prop);
    await writeScopeStore(store);
    return NextResponse.json({ properties: store.properties, property: prop });
  }

  if (action === "add_plan_item") {
    if (!roleCan(role, "plan")) {
      return NextResponse.json({ error: "Only Admin can add scope plan items." }, { status: 403 });
    }
    const p = body.payload as Partial<ScopePlanItem>;
    if (!p?.clientId || !p?.activityName?.trim() || !p?.service || !p?.period) {
      return NextResponse.json({ error: "Client, service, activity name, and period are required." }, { status: 400 });
    }
    const planned = p.plannedQuantity === undefined || p.plannedQuantity === null ? null : Number(p.plannedQuantity);
    const completed = p.completedQuantity === undefined || p.completedQuantity === null ? null : Number(p.completedQuantity);
    const qtyErr = validateQuantities(planned, completed);
    if (qtyErr) return NextResponse.json({ error: qtyErr }, { status: 400 });

    const resolvedBucket = resolveExecutionBucket({
      executionBucket: p.executionBucket,
      category: p.category?.trim() || "Custom",
      service: p.service,
      activityName: p.activityName.trim(),
    });
    const derivedStatus: ScopeStatus =
      p.status ??
      (planned !== null && completed !== null && completed >= planned && planned > 0
        ? "Completed"
        : completed !== null && completed > 0
          ? "In Progress"
          : "Not Started");

    const item: ScopePlanItem = {
      id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId: p.clientId,
      propertyId: p.propertyId,
      activityId: p.activityId ?? `custom-${Date.now()}`,
      service: p.service,
      linkedServices: Array.isArray(p.linkedServices) && p.linkedServices.length ? p.linkedServices : [p.service],
      separatelyContracted: Boolean(p.separatelyContracted),
      category: p.category?.trim() || resolvedBucket,
      executionBucket: resolvedBucket,
      sourceMatchKeywords: p.sourceMatchKeywords?.trim() || undefined,
      detectedSourceNote: p.detectedSourceNote?.trim() || undefined,
      activityName: p.activityName.trim(),
      plannedQuantity: planned,
      completedQuantity: completed,
      unit: p.unit?.trim() || "units",
      period: p.period,
      effectiveDate: p.effectiveDate || `${p.period}-01`,
      cadence: p.cadence ?? "Monthly",
      owner: p.owner?.trim() || "Unassigned",
      dueDate: p.dueDate ?? "",
      priority: p.priority ?? "Medium",
      status: derivedStatus,
      notes: p.notes?.trim() ?? "",
      wordCount: p.wordCount?.trim() || undefined,
      niche: p.niche?.trim() || undefined,
      linkQuality: p.linkQuality?.trim() || undefined,
      liveUrls: Array.isArray(p.liveUrls) ? p.liveUrls : [],
      attachmentNote: p.attachmentNote?.trim() || undefined,
      comments: Array.isArray(p.comments) ? p.comments : [],
      listingLocation: p.listingLocation?.trim() || undefined,
      city: p.city?.trim() || undefined,
      targetKeyword: p.targetKeyword?.trim() || undefined,
      reviewAlertStatus: p.reviewAlertStatus ?? "None",
      clientAssetDependency: p.clientAssetDependency?.trim() || undefined,
      kpiPeriod: p.kpiPeriod?.trim() || p.period,
      feedback: p.feedback?.trim() || undefined,
      custom: Boolean(p.custom),
      history: [{ at: now, actorRole: role, summary: `Added to ${p.period} scope (${resolvedBucket})` }],
    };
    store.items.push(item);
    await writeScopeStore(store);
    return NextResponse.json({ item });
  }

  if (action === "update_plan_item") {
    const p = body.payload as Partial<ScopePlanItem> & { id?: string; historyNote?: string };
    if (!p?.id) return NextResponse.json({ error: "Item id is required." }, { status: 400 });
    const idx = store.items.findIndex((i) => i.id === p.id);
    if (idx < 0) return NextResponse.json({ error: "Scope item not found." }, { status: 404 });

    if (role === "client") {
      return NextResponse.json({ error: "Client view is read-only." }, { status: 403 });
    }

    const existing = store.items[idx];
    const nextPlanned =
      p.plannedQuantity === undefined
        ? existing.plannedQuantity
        : p.plannedQuantity === null
          ? null
          : Number(p.plannedQuantity);
    const nextCompleted =
      p.completedQuantity === undefined
        ? existing.completedQuantity
        : p.completedQuantity === null
          ? null
          : Number(p.completedQuantity);

    if (role === "team" && p.plannedQuantity !== undefined && p.plannedQuantity !== existing.plannedQuantity) {
      return NextResponse.json({ error: "Only Admin can change planned scope targets." }, { status: 403 });
    }

    const qtyErr = validateQuantities(nextPlanned, nextCompleted);
    if (qtyErr) return NextResponse.json({ error: qtyErr }, { status: 400 });

    const nextStatus = p.status ?? existing.status;
    const nextCompletionDate =
      nextStatus === "Completed"
        ? p.completionDate || existing.completionDate || now.slice(0, 10)
        : p.completionDate ?? existing.completionDate;

    const updated: ScopePlanItem = {
      ...existing,
      ...p,
      plannedQuantity: nextPlanned,
      completedQuantity: nextCompleted,
      status: nextStatus,
      completionDate: nextCompletionDate,
      history: [
        {
          at: now,
          actorRole: role,
          summary: p.historyNote || `Updated (${nextStatus}${nextCompleted !== null ? ` · ${nextCompleted} done` : ""})`,
        },
        ...existing.history,
      ].slice(0, 25),
    };
    store.items[idx] = updated;
    await writeScopeStore(store);
    return NextResponse.json({ item: updated });
  }

  if (action === "delete_plan_item") {
    if (!roleCan(role, "plan")) {
      return NextResponse.json({ error: "Only Admin can remove scope items." }, { status: 403 });
    }
    const id = String(body.payload?.id ?? "");
    store.items = store.items.filter((i) => i.id !== id);
    await writeScopeStore(store);
    return NextResponse.json({ ok: true });
  }

  if (action === "add_geo_visibility") {
    if (!roleCan(role, "execute")) {
      return NextResponse.json({ error: "Client view is read-only." }, { status: 403 });
    }
    const p = body.payload as Partial<GeoVisibilityEntry>;
    if (!p?.clientId || !p?.prompt?.trim() || !p?.platform) {
      return NextResponse.json({ error: "Client, prompt, and platform are required." }, { status: 400 });
    }
    const entry: GeoVisibilityEntry = {
      id: `geo-${Date.now()}`,
      clientId: p.clientId,
      prompt: p.prompt.trim(),
      platform: p.platform,
      brandPresent: Boolean(p.brandPresent),
      citationsCount: Math.max(0, Number(p.citationsCount) || 0),
      citedUrls: Array.isArray(p.citedUrls) ? p.citedUrls : [],
      competitorMentions: p.competitorMentions?.trim() ?? "",
      observedAt: p.observedAt || now.slice(0, 10),
      notes: p.notes?.trim() ?? "",
    };
    store.geoVisibility.unshift(entry);
    await writeScopeStore(store);
    return NextResponse.json({ entry });
  }

  if (action === "upsert_implementation") {
    if (!roleCan(role, "execute")) {
      return NextResponse.json({ error: "Client view is read-only." }, { status: 403 });
    }
    const p = body.payload as Partial<ScopeImplementationImpact>;
    if (!p?.clientId || !p?.taskName?.trim()) {
      return NextResponse.json({ error: "Client and task name are required." }, { status: 400 });
    }
    const toNullNum = (v: unknown): number | null => {
      if (v === null || v === undefined || v === "") return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const id = p.id?.trim() || `imp-track-${Date.now()}`;
    const entry: ScopeImplementationImpact = {
      id,
      clientId: p.clientId,
      taskName: p.taskName.trim(),
      category: p.category || "Technical",
      discoveredBy: p.discoveredBy === "Client" ? "Client" : "SEO Team",
      discoveredDate: p.discoveredDate || now.slice(0, 10),
      seoDeliveredDate: p.seoDeliveredDate || null,
      clientImplementedDate: p.clientImplementedDate || null,
      gscClicksPre: toNullNum(p.gscClicksPre),
      gscClicksPost: toNullNum(p.gscClicksPost),
      gscImprPre: toNullNum(p.gscImprPre),
      gscImprPost: toNullNum(p.gscImprPost),
      gaSessionsPre: toNullNum(p.gaSessionsPre),
      gaSessionsPost: toNullNum(p.gaSessionsPost),
      daPre: toNullNum(p.daPre),
      daPost: toNullNum(p.daPost),
      drPre: toNullNum(p.drPre),
      drPost: toNullNum(p.drPost),
      projectedUpliftPct: toNullNum(p.projectedUpliftPct),
      notes: p.notes?.trim() || "",
    };
    const idx = store.implementations.findIndex((i) => i.id === id);
    if (idx >= 0) store.implementations[idx] = entry;
    else store.implementations.unshift(entry);
    await writeScopeStore(store);
    return NextResponse.json({ implementation: entry });
  }

  if (action === "delete_implementation") {
    if (!roleCan(role, "plan")) {
      return NextResponse.json({ error: "Only Admin can delete implementation entries." }, { status: 403 });
    }
    const id = String(body.payload?.id ?? "");
    store.implementations = store.implementations.filter((i) => i.id !== id);
    await writeScopeStore(store);
    return NextResponse.json({ ok: true });
  }

  if (action === "detect_from_sources") {
    const clientId = String(body.payload?.clientId ?? "").trim();
    const period = String(body.payload?.period ?? "2026-12").trim();
    if (!clientId) {
      return NextResponse.json({ error: "clientId is required." }, { status: 400 });
    }
    const result = await detectScopeTasksFromSources({ clientId, period, cookieRaw });
    return NextResponse.json(result);
  }

  if (action === "apply_detections") {
    if (!roleCan(role, "execute")) {
      return NextResponse.json({ error: "Client view is read-only." }, { status: 403 });
    }
    const updates = Array.isArray(body.payload?.updates)
      ? (body.payload.updates as {
          itemId: string;
          completedQuantity?: number | null;
          plannedQuantity?: number | null;
          status?: ScopeStatus;
          liveUrls?: string[];
          detectedSourceNote?: string;
        }[])
      : [];
    let updatedCount = 0;

    for (const u of updates) {
      const idx = store.items.findIndex((i) => i.id === u.itemId);
      if (idx < 0) continue;
      const existing = store.items[idx];
      const nextPlanned =
        u.plannedQuantity !== undefined && role === "admin"
          ? u.plannedQuantity
          : existing.plannedQuantity;
      const nextCompleted =
        u.completedQuantity !== undefined ? u.completedQuantity : existing.completedQuantity;
      const err = validateQuantities(nextPlanned, nextCompleted);
      if (err) continue;

      const nextStatus = u.status ?? existing.status;
      const mergedUrls = u.liveUrls?.length
        ? Array.from(new Set([...existing.liveUrls, ...u.liveUrls]))
        : existing.liveUrls;

      store.items[idx] = {
        ...existing,
        plannedQuantity: nextPlanned,
        completedQuantity: nextCompleted,
        status: nextStatus,
        liveUrls: mergedUrls,
        detectedSourceNote: u.detectedSourceNote || existing.detectedSourceNote,
        completionDate:
          nextStatus === "Completed"
            ? existing.completionDate || now.slice(0, 10)
            : existing.completionDate,
        history: [
          {
            at: now,
            actorRole: role,
            summary: `Synced from connected source${u.detectedSourceNote ? ` (${u.detectedSourceNote})` : ""}`,
          },
          ...existing.history,
        ].slice(0, 25),
      };
      updatedCount++;
    }

    await writeScopeStore(store);
    return NextResponse.json({ ok: true, updatedCount });
  }

  if (action === "fetch_impact_timeline") {
    const clientId = String(body.payload?.clientId ?? "").trim();
    if (!clientId) {
      return NextResponse.json({ error: "clientId is required." }, { status: 400 });
    }
    const startDate = String(
      body.payload?.startDate ||
        new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)
    );
    const endDate = String(
      body.payload?.endDate || new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
    );

    const [client, gaGscCfg] = await Promise.all([getClient(clientId), readGaGscConfig()]);
    const siteUrl = gaGscCfg.mappings[clientId]?.gscSiteUrl || client?.dataSources?.gsc || "";

    if (!siteUrl) {
      return NextResponse.json({
        liveGscPoints: [],
        liveConnected: false,
        note: "GSC site URL not mapped yet — using client history + logged implementation windows.",
      });
    }

    try {
      const gsc = await fetchGscDailyTimeline({
        siteUrl,
        startDate,
        endDate,
        cookieRaw,
      });
      return NextResponse.json({
        liveGscPoints: gsc.points,
        liveConnected: true,
        identity: gsc.identity,
      });
    } catch (err) {
      return NextResponse.json({
        liveGscPoints: [],
        liveConnected: false,
        note: err instanceof Error ? err.message : "Live GSC fetch unavailable — using client history.",
      });
    }
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
