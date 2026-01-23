#!/usr/bin/env bun
import { useState, useEffect, useRef, useCallback } from "react";
import { render, Box, Text, useApp, useInput } from "ink";
import Gradient from "ink-gradient";
import BigText from "ink-big-text";
import Spinner from "ink-spinner";
import simpleGit from "simple-git";
import { existsSync } from "fs";
import { join } from "path";
import { loadConfig, getModelCost, type Config } from "./src/config";
import { validateProjectPath, ValidationError } from "./src/validation";
import { initLogger, getLogger, LogLevel } from "./src/logger";
import { parsePRDFile } from "./src/prd-parser";
import { detectRalphyStartTime } from "./src/process-detection";
import { startServer } from "./src/server";

const logger = getLogger();

interface Phase {
  name: string;
  total: number;
  completed: number;
}

interface LiveEvent {
  type: string;
  sessionId?: string;
  workingDir?: string;
  tool?: string;
  title?: string;
  durationMs?: number;
  success?: boolean;
  modelId?: string;
  agent?: string;
  tokens?: { input: number; output: number; reasoning: number };
  cost?: number;
  createdAt?: string;
}

interface LiveStats {
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
  toolCalls: number;
  llmCalls: number;
  recentTools: string[];
  connected: boolean;
}

interface DashboardState {
  total: number;
  completed: number;
  running: number;
  phases: Phase[];
  activeTasks: string[];
  recentLogs: string[];
}

function calculateCost(
  config: Config,
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const costs = getModelCost(config, model);
  return (
    (inputTokens / 1_000_000) * costs.input +
    (outputTokens / 1_000_000) * costs.output
  );
}

const ProgressBar = ({
  percent,
  width = 20,
}: {
  percent: number;
  width?: number;
}) => {
  const filled = Math.round((percent / 100) * width);
  const empty = Math.max(0, width - filled);
  const bar = "█".repeat(filled) + "░".repeat(empty);
  return (
    <Text color={percent === 100 ? "green" : percent > 0 ? "yellow" : "gray"}>
      {bar} {percent.toString().padStart(3)}%
    </Text>
  );
};

interface DashboardProps {
  projectPath: string;
  config: Config;
}

const Dashboard = ({ projectPath, config }: DashboardProps) => {
  const { exit } = useApp();
  useInput((input, key) => {
    if (input === "q" || key.escape) {
      logger.info("User requested exit");
      exit();
    }
  });

  const projectName = projectPath.split("/").pop() || "";
  const prdPath = join(projectPath, "PRD.md");
  const git = simpleGit(projectPath);

  const [state, setState] = useState<DashboardState>({
    total: 0,
    completed: 0,
    running: 0,
    phases: [],
    activeTasks: [],
    recentLogs: [],
  });

  const [liveStats, setLiveStats] = useState<LiveStats>({
    inputTokens: 0,
    outputTokens: 0,
    estimatedCost: 0,
    toolCalls: 0,
    llmCalls: 0,
    recentTools: [],
    connected: false,
  });

  const startTimeRef = useRef<number>(Date.now());
  const initialCompletedRef = useRef<number>(-1);
  const isStartTimeDetected = useRef(false);
  const prevLogsRef = useRef<string[]>([]);
  const liveStatsRef = useRef<LiveStats>(liveStats);
  const knownSessionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let abortController: AbortController | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      try {
        abortController = new AbortController();
        const response = await fetch(`${config.dashboardUrl}/api/live`, {
          signal: abortController.signal,
          headers: { Accept: "text/event-stream" },
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE connection failed: ${response.status}`);
        }

        logger.info("SSE connection established", { url: config.dashboardUrl });
        setLiveStats((prev) => ({ ...prev, connected: true }));
        liveStatsRef.current = { ...liveStatsRef.current, connected: true };

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const event: LiveEvent = JSON.parse(line.slice(6));

              const eventProject = event.workingDir?.split("/").pop();
              const isKnownSession =
                event.sessionId &&
                knownSessionsRef.current.has(event.sessionId);

              if (eventProject === projectName && event.sessionId) {
                knownSessionsRef.current.add(event.sessionId);
              } else if (!isKnownSession) {
                continue;
              }

              const current = liveStatsRef.current;
              let updated = { ...current };

              if (event.type === "request" && event.tokens) {
                const inputTok = event.tokens.input || 0;
                const outputTok =
                  (event.tokens.output || 0) + (event.tokens.reasoning || 0);
                updated.inputTokens += inputTok;
                updated.outputTokens += outputTok;
                updated.estimatedCost += calculateCost(
                  config,
                  event.modelId || "",
                  inputTok,
                  outputTok,
                );
                updated.llmCalls += 1;
              } else if (event.type === "tool.after") {
                updated.toolCalls += 1;
                const toolName = event.title || event.tool || "unknown";
                updated.recentTools = [toolName, ...current.recentTools].slice(
                  0,
                  config.ui.maxRecentTools,
                );
              }

              liveStatsRef.current = updated;
              setLiveStats(updated);
            } catch (err) {
              logger.warn("Failed to parse SSE event", {
                error: err instanceof Error ? err.message : String(err),
                line,
              });
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          logger.debug("SSE connection aborted");
          return;
        }
        
        logger.error(
          "SSE connection error, will retry",
          err instanceof Error ? err : new Error(String(err)),
          { url: config.dashboardUrl }
        );
        
        setLiveStats((prev) => ({ ...prev, connected: false }));
        liveStatsRef.current = { ...liveStatsRef.current, connected: false };
        reconnectTimeout = setTimeout(connect, config.reconnectDelay);
      }
    };

    connect();

    return () => {
      abortController?.abort();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [config, projectName]);

  const fetchData = useCallback(async (isMounted: { current: boolean }) => {
    if (!isStartTimeDetected.current) {
      try {
        const startTime = await detectRalphyStartTime();
        if (startTime) {
          startTimeRef.current = startTime;
          isStartTimeDetected.current = true;
          logger.info("Detected Ralphy start time", { startTime: new Date(startTime).toISOString() });
        }
      } catch (err) {
        logger.warn("Failed to detect Ralphy start time", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    let currentRunning = 0;
    let currentActiveTasks: string[] = [];
    try {
      const branches = await git.branch();
      const ralphyBranches = branches.all.filter((b) =>
        b.includes("ralphy/agent-"),
      );
      currentRunning = ralphyBranches.length;

      if (ralphyBranches.length > 0) {
        currentActiveTasks = ralphyBranches.map((b) => {
          const match = b.match(/agent-\d+-\d+-[a-z0-9]+-(.+)/);
          return (match?.[1] ?? b.split("-").slice(3).join(" ")).replace(
            /-/g,
            " ",
          );
        });
      } else if (existsSync(prdPath)) {
        try {
          const parsed = parsePRDFile(prdPath, 1);
          if (parsed.totalTasks > parsed.completedTasks) {
            const incompleteTasks = parsed.phases.flatMap(phase => 
              Array(phase.total - phase.completed).fill(`${phase.name} task`)
            );
            if (incompleteTasks.length > 0) {
              currentActiveTasks = [`${incompleteTasks[0]} (Sequential)`];
              currentRunning = 1;
            }
          }
        } catch (err) {
          logger.warn("Failed to parse PRD for active tasks", {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } catch (err) {
      logger.warn("Failed to fetch git branches", {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    if (!existsSync(prdPath)) {
      logger.warn("PRD.md not found", { path: prdPath });
      return;
    }

    try {
      const parsed = parsePRDFile(prdPath, config.ui.maxRecentLogs);
      
      if (isMounted.current) {
        setState({
          total: parsed.totalTasks,
          completed: parsed.completedTasks,
          phases: parsed.phases,
          activeTasks: currentActiveTasks,
          running: currentRunning,
          recentLogs: parsed.recentCompletions,
        });

        if (initialCompletedRef.current === -1 && parsed.completedTasks > 0) {
          initialCompletedRef.current = parsed.completedTasks;
        }
      }
    } catch (err) {
      logger.error(
        "Failed to parse PRD file",
        err instanceof Error ? err : new Error(String(err)),
        { path: prdPath }
      );
    }
  }, [config, git, prdPath]);

  useEffect(() => {
    const isMounted = { current: true };

    fetchData(isMounted);
    const interval = setInterval(() => fetchData(isMounted), config.pollingInterval);

    return () => {
      isMounted.current = false;
      clearInterval(interval);
    };
  }, [fetchData, config.pollingInterval]);

  const { total, completed, running, phases, activeTasks, recentLogs } = state;

  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const elapsedMs = Date.now() - startTimeRef.current;
  const elapsedHours = elapsedMs / 3600000;
  const workDone = isStartTimeDetected.current
    ? completed
    : completed -
      (initialCompletedRef.current > -1 ? initialCompletedRef.current : 0);
  const effectiveWork = Math.max(0, workDone);
  const ratePerHour =
    elapsedHours > 0.001 ? Math.round(effectiveWork / elapsedHours) : 0;
  const remaining = total - completed;
  const etaHours = ratePerHour > 0 ? remaining / ratePerHour : 0;
  const etaH = Math.floor(etaHours);
  const etaM = Math.floor((etaHours % 1) * 60);
  const elapsedH = Math.floor(elapsedMs / 3600000);
  const elapsedM = Math.floor((elapsedMs % 3600000) / 60000);
  const elapsedS = Math.floor((elapsedMs % 60000) / 1000);

  const fmtTokens = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return n.toString();
  };
  const fmtCost = (n: number) =>
    n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(4)}`;
  const totalTokens = liveStats.inputTokens + liveStats.outputTokens;

  return (
    <Box
      flexDirection="column"
      padding={1}
      borderStyle="round"
      borderColor="cyan"
    >
      <Box flexDirection="column" alignItems="center" marginBottom={1}>
        <Gradient name="morning">
          <BigText text="RALPHY" font="tiny" />
        </Gradient>
        <Text color="gray" italic>
          Autonomous coding, one task at a time
        </Text>
      </Box>

      <Box
        borderStyle="single"
        borderColor="blue"
        paddingX={2}
        marginBottom={1}
        justifyContent="center"
      >
        <Text>
          <Text bold color="white">
            {projectName}
          </Text>
          <Text color="gray"> │ </Text>
          <Text color="cyan">
            {elapsedH}h {elapsedM}m {elapsedS}s
          </Text>
          <Text color="gray"> │ </Text>
          <Text color="magenta">{ratePerHour} tasks/hr</Text>
          <Text color="gray"> │ ETA </Text>
          <Text color="yellow">
            {percent === 100 ? "DONE" : `${etaH}h ${etaM}m`}
          </Text>
          <Text color="gray"> │ </Text>
          <Text color="blue">{fmtTokens(totalTokens)} tokens</Text>
          <Text color="gray"> │ </Text>
          <Text color="green">~{fmtCost(liveStats.estimatedCost)}</Text>
        </Text>
      </Box>

      <Box flexDirection="row" flexGrow={1}>
        <Box flexDirection="column" width="50%" marginRight={1}>
          <Box marginBottom={1}>
            <Text bold underline color="white">
              PHASE PROGRESS
            </Text>
          </Box>
          {phases.map((p, i) => (
            <Box
              key={`phase-${i}-${p.name}`}
              flexDirection="row"
              justifyContent="space-between"
              marginBottom={0}
            >
              <Box width="70%">
                <Text
                  wrap="truncate"
                  color={
                    p.completed === p.total
                      ? "green"
                      : p.completed > 0
                        ? "yellow"
                        : "white"
                  }
                >
                  {p.completed === p.total ? "✓ " : "  "}
                  {p.name}
                </Text>
              </Box>
              <Box width="30%">
                <ProgressBar
                  percent={
                    p.total > 0 ? Math.round((p.completed / p.total) * 100) : 0
                  }
                  width={12}
                />
              </Box>
            </Box>
          ))}
        </Box>

        <Box flexDirection="column" width="25%" marginRight={1}>
          <Box
            flexDirection="column"
            marginBottom={1}
            borderStyle="single"
            borderColor="green"
            padding={1}
          >
            <Text bold color="green">
              OVERALL PROGRESS
            </Text>
            <Box marginY={1}>
              <ProgressBar percent={percent} width={20} />
            </Box>
            <Text bold color="white">
              {completed} <Text color="gray">of</Text> {total}{" "}
              <Text color="gray">tasks</Text>
            </Text>
            <Text color="gray">{percent}% complete</Text>
          </Box>

          <Box
            flexDirection="column"
            borderStyle="single"
            borderColor={percent === 100 ? "green" : "yellow"}
            padding={1}
          >
            <Box flexDirection="row">
              <Text bold color={percent === 100 ? "green" : "yellow"}>
                {percent === 100 ? "✨ STATUS " : "⚡ ACTIVE "}
              </Text>
              {running > 0 && <Spinner type="dots" />}
            </Box>
            <Box marginTop={1} flexDirection="column">
              {activeTasks.length > 0 ? (
                activeTasks.slice(0, 5).map((t, i) => (
                  <Text key={`active-${i}-${t}`} wrap="truncate" color="white">
                    ▸ {t}
                  </Text>
                ))
              ) : percent === 100 ? (
                <Text color="green">All tasks completed successfully.</Text>
              ) : (
                <Text color="gray">Waiting...</Text>
              )}
            </Box>
          </Box>
        </Box>

        <Box flexDirection="column" width="25%">
          <Box
            flexDirection="column"
            marginBottom={1}
            borderStyle="single"
            borderColor="magenta"
            padding={1}
          >
            <Box flexDirection="row">
              <Text bold color="magenta">
                🔧 TOOLS{" "}
              </Text>
              {liveStats.connected ? (
                <Text color="green">●</Text>
              ) : (
                <Text color="red">○</Text>
              )}
            </Box>
            <Text color="gray">
              {liveStats.toolCalls} tool calls │ {liveStats.llmCalls} LLM
            </Text>
            <Box marginTop={1} flexDirection="column">
              {liveStats.recentTools.length > 0 ? (
                liveStats.recentTools.slice(0, 6).map((t, i) => (
                  <Text key={`tool-${i}-${t}`} wrap="truncate" color="gray">
                    ▸ {t}
                  </Text>
                ))
              ) : (
                <Text color="gray">Waiting for events...</Text>
              )}
            </Box>
          </Box>

          <Box
            flexDirection="column"
            borderStyle="single"
            borderColor="green"
            padding={1}
          >
            <Text bold color="green">
              ✓ COMPLETED
            </Text>
            <Box marginTop={1} flexDirection="column">
              {recentLogs.slice(0, 6).map((l, i) => (
                <Text
                  key={`log-${i}-${l.slice(0, 20)}`}
                  wrap="truncate"
                  color="gray"
                >
                  {l}
                </Text>
              ))}
              {recentLogs.length === 0 && (
                <Text color="gray">No completed tasks yet</Text>
              )}
            </Box>
          </Box>
        </Box>
      </Box>

      <Box marginTop={1}>
        <Text color="gray">Press q to quit</Text>
      </Box>
    </Box>
  );
};

async function main() {
  try {
    const args = process.argv.slice(2);
    
    if (args[0] === "init") {
      const { runInit } = await import("./src/cli/init");
      await runInit();
      return;
    }

    const config = loadConfig();
    
    const logLevelMap: Record<string, LogLevel> = {
      debug: LogLevel.DEBUG,
      info: LogLevel.INFO,
      warn: LogLevel.WARN,
      error: LogLevel.ERROR,
      fatal: LogLevel.FATAL,
    };
    
    initLogger({
      logLevel: logLevelMap[config.logging.level] || LogLevel.INFO,
      logDir: config.logging.dir,
      enableConsole: config.logging.enableConsole,
    });

    logger.info("Ralphy Monitor starting", {
      version: "1.0.0",
      config: {
        dashboardUrl: config.dashboardUrl,
        pollingInterval: config.pollingInterval,
        logLevel: config.logging.level,
      },
    });

    let serverInstance: ReturnType<typeof startServer> | null = null;
    
    if (config.server.enabled) {
      try {
        serverInstance = startServer({
          port: config.server.port,
          hostname: config.server.hostname,
        });
        logger.info("Embedded server started", { 
          url: serverInstance.url,
          port: serverInstance.port,
        });
      } catch (err) {
        logger.warn("Failed to start embedded server, continuing without it", {
          error: err instanceof Error ? err.message : String(err),
          port: config.server.port,
        });
      }
    }

    const projectPath = validateProjectPath(process.argv[2]);
    logger.info("Monitoring project", { path: projectPath });

    console.clear();
    const instance = render(<Dashboard projectPath={projectPath} config={config} />);
    
    instance.waitUntilExit().then(() => {
      if (serverInstance) {
        serverInstance.stop();
        logger.info("Embedded server stopped");
      }
      process.exit(0);
    });
  } catch (err) {
    if (err instanceof ValidationError) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
    
    console.error("Fatal error:", err);
    process.exit(1);
  }
}

main();
