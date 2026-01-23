import { test, expect, describe } from "bun:test";
import { loadConfig, getModelCost } from "../src/config";

describe("Config Management", () => {
  test("loads default configuration", () => {
    const config = loadConfig();
    
    expect(config.dashboardUrl).toBe("http://localhost:41902");
    expect(config.pollingInterval).toBe(2000);
    expect(config.reconnectDelay).toBe(5000);
    expect(config.logging.level).toBe("info");
    expect(config.ui.maxRecentLogs).toBe(10);
  });

  test("has model costs configured", () => {
    const config = loadConfig();
    
    expect(config.modelCosts["claude-opus-4.5"]).toEqual({ input: 5, output: 25 });
    expect(config.modelCosts["gemini-3-flash"]).toEqual({ input: 0.5, output: 3 });
    expect(config.modelCosts["gpt-4o"]).toEqual({ input: 3, output: 10 });
  });

  test("getModelCost returns correct costs", () => {
    const config = loadConfig();
    
    const claudeCost = getModelCost(config, "claude-opus-4.5");
    expect(claudeCost.input).toBe(5);
    expect(claudeCost.output).toBe(25);
    
    const geminiCost = getModelCost(config, "gemini-3-flash");
    expect(geminiCost.input).toBe(0.5);
    expect(geminiCost.output).toBe(3);
  });

  test("getModelCost normalizes model names", () => {
    const config = loadConfig();
    
    const cost1 = getModelCost(config, "antigravity-claude-opus-4");
    expect(cost1.input).toBe(5);
    
    const cost2 = getModelCost(config, "CLAUDE-OPUS-4.5");
    expect(cost2.input).toBe(5);
  });

  test("getModelCost returns default for unknown models", () => {
    const config = loadConfig();
    
    const unknownCost = getModelCost(config, "unknown-model-xyz");
    expect(unknownCost.input).toBe(3);
    expect(unknownCost.output).toBe(15);
  });
});
