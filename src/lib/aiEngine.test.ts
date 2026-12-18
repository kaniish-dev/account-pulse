import { describe, it, expect } from "vitest";
import { callConfiguredLlm, estimateCostUsd, getAiConfigStatus } from "./aiEngine";

describe("aiEngine", () => {
  it("computes accurate USD cost per token across Gemini, Anthropic, and OpenAI", () => {
    expect(estimateCostUsd("gemini", 1000, 500)).toBeCloseTo(0.00045, 6);
    expect(estimateCostUsd("anthropic", 1000, 500)).toBeCloseTo(0.0028, 6);
    expect(estimateCostUsd("openai", 1000, 500)).toBeCloseTo(0.00045, 6);
  });

  it("falls back cleanly to 0-token deterministic Pulse Brain when no provider key is active", async () => {
    const status = getAiConfigStatus();
    if (!status.configured) {
      const res = await callConfiguredLlm({
        operation: "Test Fallback",
        clientId: "vipshaadi",
        systemPrompt: "Test",
        messages: [{ role: "user", content: "Ping" }],
        fallbackText: "Deterministic fallback answer",
        skipLog: true,
      });
      expect(res.ok).toBe(true);
      expect(res.fallbackUsed).toBe(true);
      expect(res.modeLabel).toBe("Pulse Brain");
      expect(res.costUsd).toBe(0);
      expect(res.text).toBe("Deterministic fallback answer");
    } else {
      expect(status.provider).toBeTruthy();
    }
  });
});
