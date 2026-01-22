#!/usr/bin/env bun
import blessed from 'blessed';
import { watch } from 'chokidar';
import simpleGit from 'simple-git';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

const projectPath = process.argv[2] || process.cwd();
const prdPath = join(projectPath, 'PRD.md');
const git = simpleGit(projectPath);

interface Stats {
  total: number;
  completed: number;
  running: number;
  failed: number;
  phases: Map<string, { total: number; completed: number }>;
  recentCompleted: string[];
  activeTasks: string[];
  startTime: number;
  lastCompleted: number;
  taskHistory: Array<{ time: number; count: number }>;
}

const stats: Stats = {
  total: 0,
  completed: 0,
  running: 0,
  failed: 0,
  phases: new Map(),
  recentCompleted: [],
  activeTasks: [],
  startTime: Date.now(),
  lastCompleted: 0,
  taskHistory: [],
};

let lastPRDContent = '';
let ralphyStartTime: number | null = null;

async function detectRalphyStartTime() {
  try {
    const log = await git.log({ '--all': null, '--grep': 'ralphy', '--format': '%ct' });
    if (log.all.length > 0) {
      const timestamps = log.all.map(commit => parseInt(commit.hash) * 1000);
      ralphyStartTime = Math.min(...timestamps);
      stats.startTime = ralphyStartTime;
      return;
    }
    
    const branches = await git.branch();
    const ralphyBranches = branches.all.filter(b => b.includes('ralphy/agent-'));
    
    if (ralphyBranches.length > 0) {
      const branchTimestamps = ralphyBranches
        .map(b => {
          const match = b.match(/ralphy\/agent-\d+-(\d+)-/);
          return match ? parseInt(match[1]) : null;
        })
        .filter(t => t !== null) as number[];
      
      if (branchTimestamps.length > 0) {
        ralphyStartTime = Math.min(...branchTimestamps);
        stats.startTime = ralphyStartTime;
      }
    }
  } catch (err) {
    ralphyStartTime = Date.now();
  }
}

function parsePRD() {
  if (!existsSync(prdPath)) return;
  
  const content = readFileSync(prdPath, 'utf-8');
  const lines = content.split('\n');
  
  let currentPhase = '';
  const prevCompleted = stats.completed;
  stats.total = 0;
  stats.completed = 0;
  stats.phases.clear();
  
  const completedTasks: string[] = [];
  
  for (const line of lines) {
    if (line.match(/^### Phase \d+:/)) {
      currentPhase = line.replace(/^### /, '').trim();
      if (!stats.phases.has(currentPhase)) {
        stats.phases.set(currentPhase, { total: 0, completed: 0 });
      }
    }
    
    if (line.match(/^- \[[ x]\]/)) {
      stats.total++;
      const phase = stats.phases.get(currentPhase);
      if (phase) phase.total++;
      
      if (line.match(/^- \[x\]/)) {
        stats.completed++;
        if (phase) phase.completed++;
        
        const taskName = line.replace(/^- \[x\] /, '').trim();
        completedTasks.push(taskName);
      }
    }
  }
  
  if (stats.completed > prevCompleted && lastPRDContent !== content) {
    const newTasks = completedTasks.slice(prevCompleted);
    stats.recentCompleted = [...newTasks, ...stats.recentCompleted].slice(0, 5);
    stats.taskHistory.push({ time: Date.now(), count: stats.completed });
  }
  
  lastPRDContent = content;
}

async function getActiveTasks() {
  try {
    const branches = await git.branch();
    const ralphyBranches = branches.all.filter(b => b.includes('ralphy/agent-'));
    
    stats.running = ralphyBranches.length;
    stats.activeTasks = ralphyBranches
      .map(b => {
        const match = b.match(/ralphy\/agent-\d+-\d+-[a-z0-9]+-(.+)/);
        if (match) {
          return match[1].replace(/-/g, ' ');
        }
        return b.split('-').slice(3).join(' ').replace(/[_-]/g, ' ');
      })
      .slice(0, 3);
  } catch (err) {
    stats.running = 0;
    stats.activeTasks = [];
  }
}

function calculateTaskRate() {
  const elapsed = Date.now() - stats.startTime;
  const hours = elapsed / 3600000;
  if (hours < 0.01) return '0.0';
  return (stats.completed / hours).toFixed(1);
}

function calculateETA() {
  const elapsed = Date.now() - stats.startTime;
  const remaining = stats.total - stats.completed;
  
  if (stats.completed === 0) return 'Calculating...';
  
  const avgTimePerTask = elapsed / stats.completed;
  const remainingMs = avgTimePerTask * remaining;
  
  const hours = Math.floor(remainingMs / 3600000);
  const minutes = Math.floor((remainingMs % 3600000) / 60000);
  
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatElapsed() {
  const elapsed = Date.now() - stats.startTime;
  const hours = Math.floor(elapsed / 3600000);
  const minutes = Math.floor((elapsed % 3600000) / 60000);
  const seconds = Math.floor((elapsed % 60000) / 1000);
  
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

const screen = blessed.screen({
  smartCSR: true,
  title: 'Ralphy Monitor',
});

const box = blessed.box({
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  content: 'Loading...',
  tags: true,
  border: {
    type: 'line',
  },
  style: {
    border: {
      fg: 'cyan',
    },
  },
});

screen.append(box);

function updateDisplay() {
  const progress = stats.total > 0 ? (stats.completed / stats.total * 100).toFixed(1) : 0;
  const barWidth = 50;
  const filled = Math.floor((stats.completed / stats.total) * barWidth);
  const progressBar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);
  
  const eta = calculateETA();
  const elapsed = formatElapsed();
  const rate = calculateTaskRate();
  const pending = stats.total - stats.completed - stats.running;
  
  let content = '';
  
  content += `{bold}{cyan-fg}╔═══ RALPHY PROGRESS MONITOR ═══╗{/}\n`;
  content += `{cyan-fg}║{/} {bold}Project:{/} ${projectPath.split('/').pop()}\n`;
  content += `{cyan-fg}║{/} {bold}Elapsed:{/} ${elapsed}  {bold}│{/}  {bold}ETA:{/} ${eta}  {bold}│{/}  {bold}Rate:{/} ${rate} tasks/hr\n`;
  content += `{cyan-fg}╚═══════════════════════════════╝{/}\n\n`;
  
  content += `{bold}Progress:{/} [${progressBar}] {bold}{cyan-fg}${stats.completed}/${stats.total}{/} {gray-fg}(${progress}%){/}\n`;
  content += `{green-fg}✓ Success: ${stats.completed}{/}  {yellow-fg}⚡ Running: ${stats.running}{/}  {gray-fg}⋯ Pending: ${pending}{/}\n\n`;
  
  content += `{bold}{yellow-fg}━━━ CURRENTLY RUNNING ━━━{/}\n`;
  if (stats.activeTasks.length > 0) {
    stats.activeTasks.forEach((task, i) => {
      const shortTask = task.length > 60 ? task.substring(0, 57) + '...' : task;
      content += `{yellow-fg}▸{/} ${shortTask}\n`;
    });
  } else {
    content += `{gray-fg}  No active tasks (waiting for Ralphy to start){/}\n`;
  }
  content += '\n';
  
  content += `{bold}{green-fg}━━━ RECENTLY COMPLETED ━━━{/}\n`;
  if (stats.recentCompleted.length > 0) {
    stats.recentCompleted.slice(0, 3).forEach(task => {
      const shortTask = task.length > 60 ? task.substring(0, 57) + '...' : task;
      content += `{green-fg}✓{/} {gray-fg}${shortTask}{/}\n`;
    });
  } else {
    content += `{gray-fg}  No completed tasks yet{/}\n`;
  }
  content += '\n';
  
  content += `{bold}{cyan-fg}━━━ PHASES ━━━{/}\n`;
  let phaseCount = 0;
  for (const [phase, data] of stats.phases) {
    if (phaseCount >= 10) break;
    
    const pct = data.total > 0 ? Math.floor((data.completed / data.total) * 100) : 0;
    const phaseFilled = Math.floor((data.completed / data.total) * 15);
    const phaseBar = '█'.repeat(phaseFilled) + '░'.repeat(15 - phaseFilled);
    
    let phaseColor = 'gray-fg';
    if (pct === 100) phaseColor = 'green-fg';
    else if (pct > 0) phaseColor = 'yellow-fg';
    
    const shortPhase = phase.length > 40 ? phase.substring(0, 37) + '...' : phase;
    const paddedPhase = shortPhase.padEnd(40);
    
    content += `{${phaseColor}}${paddedPhase}{/} [${phaseBar}] ${data.completed}/${data.total} {gray-fg}${pct}%{/}\n`;
    phaseCount++;
  }
  
  content += `\n{gray-fg}Press {bold}q{/} to quit  │  Updates every 5s{/}`;
  
  box.setContent(content);
  screen.render();
}

parsePRD();
await detectRalphyStartTime();
await getActiveTasks();
updateDisplay();

watch(prdPath, { ignoreInitial: true }).on('change', () => {
  parsePRD();
  updateDisplay();
});

setInterval(async () => {
  await getActiveTasks();
  updateDisplay();
}, 5000);

screen.key(['q', 'C-c'], () => {
  process.exit(0);
});

screen.render();
