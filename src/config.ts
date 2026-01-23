import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export interface ModelCost {
  input: number; // Cost per 1M input tokens in USD
  output: number; // Cost per 1M output tokens in USD
}

export interface Config {
  dashboardUrl: string;
  pollingInterval: number;
  reconnectDelay: number;
  modelCosts: Record<string, ModelCost>;
  logging: {
    level: "debug" | "info" | "warn" | "error" | "fatal";
    dir: string;
    enableConsole: boolean;
  };
  ui: {
    refreshInterval: number;
    maxRecentLogs: number;
    maxRecentTools: number;
  };
  server: {
    enabled: boolean;
    port: number;
    hostname: string;
  };
}

const DEFAULT_CONFIG: Config = {
  dashboardUrl: "http://localhost:41902",
  pollingInterval: 2000,
  reconnectDelay: 5000,
  modelCosts: {
    "claude-opus-4.5": { input: 5, output: 25 },
    "claude-sonnet-4.5": { input: 3, output: 15 },
    "claude-haiku-4.5": { input: 1, output: 5 },
    "gemini-3-pro": { input: 2, output: 12 },
    "gemini-3-flash": { input: 0.5, output: 3 },
    "gemini-2.5-pro": { input: 1.25, output: 10 },
    "gemini-2.5-flash": { input: 0.3, output: 2.5 },
    "gpt-4o": { input: 3, output: 10 },
    "gpt-5.1": { input: 3, output: 12 },
    "gpt-5.2": { input: 3, output: 12 },
    "grok-3": { input: 3, output: 15 },
  },
  logging: {
    level: "info",
    dir: join(process.cwd(), "logs"),
    enableConsole: false,
  },
  ui: {
    refreshInterval: 2000,
    maxRecentLogs: 10,
    maxRecentTools: 8,
  },
  server: {
    enabled: true,
    port: 41902,
    hostname: "localhost",
  },
};

const CONFIG_PATHS = [
  join(process.cwd(), "ralphy-monitor.config.json"),
  join(process.cwd(), ".ralphy-monitor.json"),
  join(homedir(), ".config", "ralphy-monitor", "config.json"),
];

function loadConfigFile(): Partial<Config> | null {
  for (const path of CONFIG_PATHS) {
    if (existsSync(path)) {
      try {
        const content = readFileSync(path, "utf-8");
        return JSON.parse(content);
      } catch (err) {
        console.warn(`Failed to parse config file ${path}:`, err);
      }
    }
  }
  return null;
}

function loadEnvConfig(): Partial<Config> {
  const config: Partial<Config> = {};

  if (process.env.DASHBOARD_URL) {
    config.dashboardUrl = process.env.DASHBOARD_URL;
  }

  if (process.env.POLLING_INTERVAL) {
    const interval = parseInt(process.env.POLLING_INTERVAL, 10);
    if (!isNaN(interval) && interval > 0) {
      config.pollingInterval = interval;
    }
  }

  if (process.env.LOG_LEVEL) {
    const level = process.env.LOG_LEVEL.toLowerCase();
    if (["debug", "info", "warn", "error", "fatal"].includes(level)) {
      config.logging = {
        ...DEFAULT_CONFIG.logging,
        level: level as Config["logging"]["level"],
      };
    }
  }

  if (process.env.LOG_DIR) {
    config.logging = {
      ...DEFAULT_CONFIG.logging,
      ...config.logging,
      dir: process.env.LOG_DIR,
    };
  }

  if (process.env.ENABLE_CONSOLE_LOGS === "true") {
    config.logging = {
      ...DEFAULT_CONFIG.logging,
      ...config.logging,
      enableConsole: true,
    };
  }

  if (process.env.SERVER_ENABLED === "false") {
    config.server = {
      ...DEFAULT_CONFIG.server,
      enabled: false,
    };
  }

  if (process.env.SERVER_PORT) {
    const port = parseInt(process.env.SERVER_PORT, 10);
    if (!isNaN(port) && port > 0 && port < 65536) {
      config.server = {
        ...DEFAULT_CONFIG.server,
        ...config.server,
        port,
      };
    }
  }

  return config;
}

function deepMerge<T extends Record<string, any>>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key in source) {
    const sourceValue = source[key];
    const targetValue = result[key];

    if (
      sourceValue &&
      typeof sourceValue === "object" &&
      !Array.isArray(sourceValue) &&
      targetValue &&
      typeof targetValue === "object" &&
      !Array.isArray(targetValue)
    ) {
      result[key] = deepMerge(targetValue, sourceValue) as T[Extract<keyof T, string>];
    } else if (sourceValue !== undefined) {
      result[key] = sourceValue as T[Extract<keyof T, string>];
    }
  }

  return result;
}

function validateConfig(config: Config): void {
  if (!config.dashboardUrl || typeof config.dashboardUrl !== "string") {
    throw new Error("Invalid dashboardUrl in configuration");
  }

  if (
    typeof config.pollingInterval !== "number" ||
    config.pollingInterval <= 0
  ) {
    throw new Error("Invalid pollingInterval in configuration");
  }

  if (
    typeof config.reconnectDelay !== "number" ||
    config.reconnectDelay <= 0
  ) {
    throw new Error("Invalid reconnectDelay in configuration");
  }

  if (!config.modelCosts || typeof config.modelCosts !== "object") {
    throw new Error("Invalid modelCosts in configuration");
  }

  for (const [model, cost] of Object.entries(config.modelCosts)) {
    if (
      typeof cost.input !== "number" ||
      typeof cost.output !== "number" ||
      cost.input < 0 ||
      cost.output < 0
    ) {
      throw new Error(`Invalid cost configuration for model: ${model}`);
    }
  }
}

export function loadConfig(): Config {
  let config = { ...DEFAULT_CONFIG };

  const fileConfig = loadConfigFile();
  if (fileConfig) {
    config = deepMerge(config, fileConfig);
  }

  const envConfig = loadEnvConfig();
  config = deepMerge(config, envConfig);

  validateConfig(config);

  return config;
}

export function getModelCost(
  config: Config,
  modelName: string,
): ModelCost {
  const normalized = normalizeModelName(modelName);
  return (
    config.modelCosts[normalized] || {
      input: 3,
      output: 15,
    }
  );
}

function normalizeModelName(model: string): string {
  const m = model.toLowerCase().replace("antigravity-", "");
  if (m.includes("claude-opus-4")) return "claude-opus-4.5";
  if (m.includes("claude-sonnet-4")) return "claude-sonnet-4.5";
  if (m.includes("claude-haiku-4")) return "claude-haiku-4.5";
  if (m.includes("gemini-3-pro")) return "gemini-3-pro";
  if (m.includes("gemini-3-flash")) return "gemini-3-flash";
  if (m.includes("gemini-2.5-pro") || m.includes("gemini-2-5-pro"))
    return "gemini-2.5-pro";
  if (m.includes("gemini-2.5-flash") || m.includes("gemini-2-5-flash"))
    return "gemini-2.5-flash";
  if (m.includes("gpt-5.2") || m.includes("gpt-5-2")) return "gpt-5.2";
  if (m.includes("gpt-5.1") || m.includes("gpt-5-1")) return "gpt-5.1";
  if (m.includes("gpt-4o")) return "gpt-4o";
  if (m.includes("grok")) return "grok-3";
  return m;
}
