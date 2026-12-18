import { describe, expect, it } from "vitest";
import { answerWithPulse } from "./pulseAssistant";

describe("Pulse Brain v2", () => {
  it("compares multiple clients in a structured markdown table", async () => {
    const res = await answerWithPulse({
      question: "Compare VIP Shaadi and Cost Segregation",
    });
    expect(res.answer).toContain("Side-by-Side Comparison");
    expect(res.answer).toContain("Vip Shaadi");
    expect(res.answer).toContain("Cost Segregation");
    expect(res.answer).toContain("| Client |");
  });

  it("resolves multi-turn follow-up context from chat history", async () => {
    const res = await answerWithPulse({
      question: "Why is it red?",
      history: [
        { role: "user", text: "Tell me about Cost Segregation" },
        { role: "assistant", text: "Cost Segregation health is 36/100 (RED)." },
      ],
    });
    expect(res.resolvedClientId).toBe("costseg");
    expect(res.answer).toContain("Health Diagnosis");
    expect(res.answer).toContain("Cost Segregation");
  });

  it("generates copyable client drafts without acceptance %", async () => {
    const res = await answerWithPulse({
      question: "Draft an upsell pitch for AB Coffee",
    });
    expect(res.resolvedClientId).toBe("abcoffee");
    expect(res.answer).toContain("```text");
    expect(res.answer.toLowerCase()).not.toContain("acceptance");
  });

  it("answers upsell pipeline queries without acceptance percentages", async () => {
    const res = await answerWithPulse({
      question: "Show upsell opportunities in INR",
    });
    expect(res.answer).toContain("Upsell & Cross-Sell Pipeline");
    expect(res.answer.toLowerCase()).not.toContain("acceptance");
  });

  it("handles out-of-CRM questions without forcing CRM portfolio tables", async () => {
    const res = await answerWithPulse({
      question: "Explain how Google Core Web Vitals INP works",
      modelChoice: "pulse-brain",
    });
    expect(res.resolvedClientId).toBeNull();
    expect(res.answer).not.toContain("Executive Portfolio Brief");
  });
});
