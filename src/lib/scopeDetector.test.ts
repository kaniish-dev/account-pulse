import { describe, expect, it } from "vitest";
import { matchTasksAgainstDataSources } from "./scopeDetector";
import type { ScopePlanItem } from "./scopeMaster";
import { DRIVE_MIME } from "./googleDriveLive";

function makeCustomItem(overrides: Partial<ScopePlanItem>): ScopePlanItem {
  return {
    id: "sp-1",
    clientId: "abcoffee",
    activityId: "custom-1",
    service: "SEO",
    linkedServices: ["SEO"],
    separatelyContracted: false,
    category: "On-Page",
    executionBucket: "On-Page",
    activityName: "SCB updates",
    plannedQuantity: 5,
    completedQuantity: 0,
    unit: "updates",
    period: "2026-12",
    cadence: "Monthly",
    owner: "Krishna Kant",
    dueDate: "2026-12-28",
    priority: "High",
    status: "Not Started",
    notes: "",
    liveUrls: [],
    comments: [],
    history: [],
    ...overrides,
  };
}

describe("scopeDetector matching", () => {
  it("detects custom task progress from connected Google Sheet tracker rows and Drive docs", () => {
    const items = [
      makeCustomItem({
        id: "scb-1",
        activityName: "SCB updates",
        sourceMatchKeywords: "SCB, Brand Signals",
        plannedQuantity: 5,
      }),
      makeCustomItem({
        id: "reddit-1",
        service: "REDDIT",
        linkedServices: ["REDDIT"],
        executionBucket: "Reddit",
        activityName: "Reddit postings live",
        plannedQuantity: 4,
      }),
    ];

    const detections = matchTasksAgainstDataSources(items, {
      sheetTabs: [
        {
          sourceLabel: "Google Sheet",
          tabName: "Task Tracker",
          matrix: [
            ["Task", "Planned", "Completed", "Status", "Proof URL"],
            ["SCB Brand Signals Updates", "5", "4", "In Progress", "https://abcoffee.in/scb-check"],
          ],
        },
        {
          sourceLabel: "Google Sheet",
          tabName: "Reddit Postings",
          matrix: [
            ["Thread Title", "Subreddit", "Status", "Live URL"],
            ["Best speciality coffee Mumbai", "r/mumbai", "Live", "https://reddit.com/r/mumbai/1"],
            ["Pour over guide", "r/IndiaCoffee", "Live", "https://reddit.com/r/IndiaCoffee/2"],
            ["Office cold brew", "r/bangalore", "In Progress", ""],
          ],
        },
      ],
      driveFiles: [
        {
          id: "doc-1",
          name: "AB Coffee - SCB Citation Checklist",
          mimeType: DRIVE_MIME.doc,
          webViewLink: "https://docs.google.com/document/d/doc-1/edit",
          kindLabel: "Google Doc",
        },
      ],
    });

    const scb = detections.find((d) => d.itemId === "scb-1");
    expect(scb).toBeDefined();
    expect(scb?.detectedCompleted).toBe(4);
    expect(scb?.detectedStatus).toBe("In Progress");
    expect(scb?.detectedUrls).toContain("https://abcoffee.in/scb-check");
    expect(scb?.matchedDocs).toHaveLength(1);
    expect(scb?.matchedDocs[0].name).toContain("SCB Citation Checklist");

    const reddit = detections.find((d) => d.itemId === "reddit-1");
    expect(reddit).toBeDefined();
    expect(reddit?.detectedPlanned).toBe(3);
    expect(reddit?.detectedCompleted).toBe(2);
    expect(reddit?.detectedStatus).toBe("In Progress");
    expect(reddit?.detectedUrls).toHaveLength(2);
  });
});
