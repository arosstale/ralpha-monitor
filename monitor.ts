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
  recentFailed: string[];
  activeTasks: string[];
  startTime: number;
}

const stats: Stats = {
  total: 0,
  completed: 0,
  running: 0,
  failed: 0,
  phases: new Map(),
  recentCompleted: [],
  recentFailed: [],
  activeTasks: [],
  startTime: Date.now(),
};

function parsePRD() {
  if (!existsSync(prdPath)) return;
  
  const content = readFileSync(prdPath, 'utf-8');
  const lines = content.split('\n');
  
  let currentPhase = '';
  stats.total = 0;
  stats.completed = 0;
  stats.phases.clear();
  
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
      }
    }
  }
}

async function getActiveTasks() {
  try {
    const branches = await git.branch();
    const ralphyBranches = branches.all.filter(b => b.includes('ralphy/agent-'));
    
    stats.running = ralphyBranches.length;
    stats.activeTasks = ralphyBranches
      .map(b => {
        const parts = b.split('-').slice(3);
        return parts.join(' ').replace(/[_-]/g, ' ');
      })
      .slice(0, 5);
  } catch (err) {
    stats.running = 0;
    stats.activeTasks = [];
  }
}

function calculateETA() {
  const elapsed = Date.now() - stats.startTime;
  const remaining = stats.total - stats.completed;
  
  if (stats.completed === 0) return 'Calculating...';
  
  const avgTimePerTask = elapsed / stats.completed;
  const remainingMs = avgTimePerTask * remaining;
  
  const hours = Math.floor(remainingMs / 3600000);
  const minutes = Math.floor((remainingMs % 3600000) / 60000);
  
  return `${hours}h ${minutes}m`;
}

function formatElapsed() {
  const elapsed = Date.now() - stats.startTime;
  const hours = Math.floor(elapsed / 3600000);
  const minutes = Math.floor((elapsed % 3600000) / 60000);
  return `${hours}h ${minutes}m`;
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
  const barWidth = 40;
  const filled = Math.floor((stats.completed / stats.total) * barWidth);
  const progressBar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);
  
  const eta = calculateETA();
  const elapsed = formatElapsed();
  
  let content = `{bold}Ralphy Progress Monitor{/bold}\n`;
  content += `Project: ${projectPath}\n`;
  content += `Elapsed: ${elapsed}  |  ETA: ${eta}\n`;
  content += `─`.repeat(70) + '\n';
  content += `Progress: ${progressBar} ${stats.completed}/${stats.total} (${progress}%)\n`;
  content += `Success: {green-fg}${stats.completed}{/}  |  Running: {yellow-fg}${stats.running}{/}  |  Pending: ${stats.total - stats.completed - stats.running}\n\n`;
  
  content += `{bold}Currently Running:{/bold}\n`;
  if (stats.activeTasks.length > 0) {
    stats.activeTasks.forEach((task, i) => {
      content += `  {yellow-fg}[Agent ${i + 1}]{/} ${task}\n`;
    });
  } else {
    content += `  {gray-fg}No active tasks{/}\n`;
  }
  content += '\n';
  
  content += `{bold}Phases:{/bold}\n`;
  let phaseCount = 0;
  for (const [phase, data] of stats.phases) {
    if (phaseCount >= 8) break;
    const pct = data.total > 0 ? (data.completed / data.total * 100).toFixed(0) : 0;
    const phaseFilled = Math.floor((data.completed / data.total) * 20);
    const phaseBar = '█'.repeat(phaseFilled) + '░'.repeat(20 - phaseFilled);
    
    const shortPhase = phase.length > 35 ? phase.substring(0, 32) + '...' : phase;
    content += `  ${shortPhase.padEnd(35)} [${phaseBar}] ${data.completed}/${data.total} ${pct}%\n`;
    phaseCount++;
  }
  
  content += '\n{gray-fg}Press q to quit{/}';
  
  box.setContent(content);
  screen.render();
}

parsePRD();
getActiveTasks().then(updateDisplay);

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
