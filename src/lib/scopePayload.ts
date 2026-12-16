import { computeScopeSummary } from "@/lib/scopeMaster";
import { readScopeStore } from "@/lib/scopeStore";
import { getClients } from "@/lib/store";

export async function buildScopePayload(clientId?: string | null, period?: string | null) {
  const todayISO = new Date().toISOString().slice(0, 10);

  const [store, allClients] = await Promise.all([readScopeStore(), getClients()]);
  const items = store.items.filter((i) => {
    if (clientId && i.clientId !== clientId) return false;
    if (period && period !== "all" && i.period !== period) return false;
    return true;
  });
  const properties = clientId
    ? store.properties.filter((p) => p.clientId === clientId)
    : store.properties;
  const geoVisibility = clientId
    ? store.geoVisibility.filter((g) => g.clientId === clientId)
    : store.geoVisibility;
  const implementations = clientId
    ? store.implementations.filter((imp) => imp.clientId === clientId)
    : store.implementations;

  const portfolioMatrix = allClients.map((c) => {
    const cItems = store.items.filter(
      (i) => i.clientId === c.id && (!period || period === "all" || i.period === period)
    );
    const totalPlanned = cItems.reduce((s, i) => s + (i.plannedQuantity ?? 0), 0);
    const totalCompleted = cItems.reduce((s, i) => s + (i.completedQuantity ?? 0), 0);
    return {
      clientId: c.id,
      clientName: c.name,
      accountManager: c.accountManager,
      deliverables: cItems.map((i) => ({
        id: i.id,
        name: i.activityName,
        planned: i.plannedQuantity,
        completed: i.completedQuantity,
        unit: i.unit,
        notes: i.notes,
      })),
      totalPlanned,
      totalCompleted,
    };
  });

  return {
    catalogue: store.catalogue,
    properties,
    items,
    geoVisibility,
    implementations,
    portfolioMatrix,
    summary: computeScopeSummary(items, todayISO),
  };
}

export type ScopeServerPayload = Awaited<ReturnType<typeof buildScopePayload>>;
