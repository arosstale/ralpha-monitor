import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface ProcessInfo {
  pid: number;
  elapsedSeconds: number;
}

export async function findRalphyProcesses(): Promise<ProcessInfo[]> {
  try {
    const isWindows = process.platform === "win32";
    
    if (isWindows) {
      return await findRalphyProcessesWindows();
    } else {
      return await findRalphyProcessesUnix();
    }
  } catch (err) {
    return [];
  }
}

async function findRalphyProcessesUnix(): Promise<ProcessInfo[]> {
  try {
    const { stdout } = await execAsync(
      "ps -eo pid,etimes,cmd | grep ralphy | grep '\\-\\-opencode' | grep -v grep | grep -v monitor"
    );

    const lines = stdout.trim().split("\n").filter(line => line.trim());
    const processes: ProcessInfo[] = [];

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2 && parts[0] && parts[1]) {
        const pid = parseInt(parts[0], 10);
        const elapsedSeconds = parseInt(parts[1], 10);
        
        if (!isNaN(pid) && !isNaN(elapsedSeconds)) {
          processes.push({ pid, elapsedSeconds });
        }
      }
    }

    return processes;
  } catch {
    return [];
  }
}

async function findRalphyProcessesWindows(): Promise<ProcessInfo[]> {
  try {
    const { stdout } = await execAsync(
      'wmic process where "commandline like \'%ralphy%\' and commandline like \'%--opencode%\'" get processid,creationdate'
    );

    const lines = stdout.trim().split("\n").slice(1).filter(line => line.trim());
    const processes: ProcessInfo[] = [];
    const now = Date.now();

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2 && parts[0] && parts[1]) {
        const creationDate = parts[0];
        const pid = parseInt(parts[1], 10);
        
        if (!isNaN(pid) && creationDate && creationDate.length >= 14) {
          const year = parseInt(creationDate.substring(0, 4), 10);
          const month = parseInt(creationDate.substring(4, 6), 10) - 1;
          const day = parseInt(creationDate.substring(6, 8), 10);
          const hour = parseInt(creationDate.substring(8, 10), 10);
          const minute = parseInt(creationDate.substring(10, 12), 10);
          const second = parseInt(creationDate.substring(12, 14), 10);
          
          const startTime = new Date(year, month, day, hour, minute, second).getTime();
          const elapsedSeconds = Math.floor((now - startTime) / 1000);
          
          processes.push({ pid, elapsedSeconds });
        }
      }
    }

    return processes;
  } catch {
    return [];
  }
}

export async function detectRalphyStartTime(): Promise<number | null> {
  const processes = await findRalphyProcesses();
  
  if (processes.length === 0) {
    return null;
  }

  const maxElapsed = Math.max(...processes.map(p => p.elapsedSeconds));
  return Date.now() - maxElapsed * 1000;
}
