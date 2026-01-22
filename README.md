# Ralphy Monitor

Real-time TUI dashboard for monitoring Ralphy autonomous coding runs.

## Features

- **Live Progress**: Real-time task completion tracking
- **ETA Calculation**: Estimates remaining time based on current pace
- **Active Tasks**: Shows which agents are currently working
- **Phase Breakdown**: Progress per phase with visual bars
- **Auto-refresh**: Updates every 5 seconds + on PRD.md changes

## Installation

```bash
cd ~/projects/ralphy-monitor
bun install
```

## Usage

### Basic Usage

```bash
bun monitor.ts ~/projects/your-project
```

### Run with Ralphy

Open two terminals:

**Terminal 1 - Monitor:**
```bash
cd ~/projects/ralphy-monitor
bun monitor.ts ~/projects/voice-cli
```

**Terminal 2 - Ralphy:**
```bash
cd ~/projects/voice-cli
ralphy --opencode --prd PRD.md --verbose
```

### Keyboard

- `q` or `Ctrl+C` - Quit

## How It Works

1. **Parses PRD.md** - Counts total tasks and completed checkboxes
2. **Watches Git Branches** - Detects active `ralphy/agent-*` branches
3. **Calculates Stats** - Progress, ETA, phase completion
4. **Updates Display** - Refreshes every 5 seconds or on file change

## Requirements

- Bun runtime
- Git repository with PRD.md
- Ralphy running in same project

