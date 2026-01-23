import { readFileSync } from "fs";

export interface Phase {
  name: string;
  total: number;
  completed: number;
}

export interface ParsedPRD {
  totalTasks: number;
  completedTasks: number;
  phases: Phase[];
  recentCompletions: string[];
}

export function parsePRD(content: string, maxRecentLogs: number = 10): ParsedPRD {
  const lines = content.split("\n");
  
  let currentPhaseName = "";
  const phases = new Map<string, Phase>();
  let totalTasks = 0;
  let completedTasks = 0;
  const recentCompletions: string[] = [];

  for (const line of lines) {
    if (line.match(/^### Phase \d+:/)) {
      currentPhaseName = line.replace(/^### /, "").trim();
      phases.set(currentPhaseName, {
        name: currentPhaseName,
        total: 0,
        completed: 0,
      });
    }

    if (line.match(/^- \[[ x]\]/)) {
      totalTasks++;
      
      if (currentPhaseName && phases.has(currentPhaseName)) {
        const phase = phases.get(currentPhaseName)!;
        phase.total++;
        
        if (line.match(/^- \[x\]/)) {
          phase.completed++;
        }
      }
      
      if (line.match(/^- \[x\]/)) {
        completedTasks++;
        
        const taskName = line.replace(/^- \[x\] /, "").trim();
        const logEntry = `✓ ${taskName}`;
        if (!recentCompletions.includes(logEntry)) {
          recentCompletions.unshift(logEntry);
        }
      }
    }
  }

  if (recentCompletions.length > maxRecentLogs) {
    recentCompletions.splice(maxRecentLogs);
  }

  return {
    totalTasks,
    completedTasks,
    phases: Array.from(phases.values()),
    recentCompletions,
  };
}

export function parsePRDFile(filePath: string, maxRecentLogs: number = 10): ParsedPRD {
  const content = readFileSync(filePath, "utf-8");
  return parsePRD(content, maxRecentLogs);
}
