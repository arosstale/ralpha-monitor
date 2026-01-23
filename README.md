# Ralphy Monitor

**Standalone real-time TUI dashboard for monitoring Ralphy autonomous coding runs with embedded SSE server.**

[![Tests](https://img.shields.io/badge/tests-passing-brightgreen)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)]()
[![Bun](https://img.shields.io/badge/Bun-1.0+-orange)]()
[![License](https://img.shields.io/badge/license-MIT-green)]()

## Features

- **Embedded SSE Server**: Built-in HTTP server for receiving OpenCode events (no external dashboard required)
- **Live Progress Tracking**: Real-time task completion monitoring from PRD.md
- **ETA Calculation**: Smart estimates based on current pace and historical data
- **Active Agent Monitoring**: Shows which agents are currently working
- **Phase Breakdown**: Visual progress bars per phase with completion percentages
- **Token & Cost Tracking**: Real-time LLM token usage and cost estimation
- **Tool Activity**: Live feed of tool calls and agent actions
- **Auto-refresh**: Updates every 2 seconds + instant updates on file changes
- **Zero Setup**: No database, no external dependencies - just run it
- **Cross-platform**: Works on Linux, macOS, and Windows
- **Production-ready**: Comprehensive logging, error handling, and testing

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Usage Examples](#usage-examples)
- [Architecture](#architecture)
- [Development](#development)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Installation

### Prerequisites

- **Bun** v1.0.0 or higher ([Install Bun](https://bun.sh))
- **Git** (for repository monitoring)
- **Ralphy** autonomous coding tool

### Install from Source

```bash
# Clone the repository
git clone https://github.com/yourusername/ralphy-monitor.git
cd ralphy-monitor

# Install dependencies
bun install

# Run tests to verify installation
bun test
```

### Global Installation (Optional)

```bash
# Link globally
bun link

# Now you can run from anywhere
ralphy-monitor /path/to/project
```

## Quick Start

### Setup (First Time)

```bash
# Initialize token-tracker plugin configuration
ralphy-monitor init

# This will:
# - Verify OpenCode plugin directory exists
# - Check if token-tracker plugin is installed
# - Create/verify token-tracker.json configuration
# - Test connectivity to embedded server
```

### Basic Usage

```bash
# Monitor a Ralphy project (embedded server starts automatically)
bun monitor.tsx ~/projects/your-project

# Or if globally installed
ralphy-monitor ~/projects/your-project
```

The embedded SSE server starts automatically on port 41902 and receives events from OpenCode's token-tracker plugin.

### Running with Ralphy

Open two terminals side-by-side:

**Terminal 1 - Start Monitor:**
```bash
cd ~/projects/ralphy-monitor
bun monitor.tsx ~/projects/voice-cli
```

**Terminal 2 - Start Ralphy:**
```bash
cd ~/projects/voice-cli
ralphy --opencode --prd PRD.md --verbose
```

### Keyboard Controls

- `q` or `Esc` - Quit monitor
- `Ctrl+C` - Force quit

## OpenCode Integration

Ralphy Monitor receives real-time events from OpenCode via the **token-tracker plugin**.

### Token-Tracker Plugin Setup

The token-tracker plugin should already be installed at `~/.config/opencode/plugin/token-tracker.ts`. If not, you can install it manually.

**Configuration:**

Create or update `~/.config/opencode/plugin/token-tracker.json`:

```json
{
  "apiUrl": "http://localhost:41902/api/ingest",
  "apiKey": ""
}
```

**What it tracks:**
- LLM requests (tokens, cost, model, duration)
- Tool executions (bash, edit, read, write, etc.)
- File edits (lines added/removed)
- Prompts and assistant responses

**How it works:**
1. OpenCode executes tools and calls LLMs
2. Token-tracker captures events
3. POSTs events to `http://localhost:41902/api/ingest`
4. Ralphy Monitor's embedded server receives and broadcasts via SSE
5. TUI updates in real-time

**Troubleshooting:**
- If the "🔧 TOOLS" indicator shows red (○), the server isn't receiving events
- Check logs: `tail -f logs/ralphy-monitor-*.log`
- Verify token-tracker config points to correct URL
- Ensure port 41902 isn't blocked by firewall

## Configuration

### Configuration Sources

Ralphy Monitor loads configuration from multiple sources (in order of precedence):

1. **Environment variables** (highest priority)
2. **Project config**: `./ralphy-monitor.config.json`
3. **User config**: `~/.config/ralphy-monitor/config.json`
4. **Built-in defaults** (lowest priority)

### Configuration File

Create `ralphy-monitor.config.json` in your project root:

```json
{
  "dashboardUrl": "http://localhost:41902",
  "pollingInterval": 2000,
  "reconnectDelay": 5000,
  "modelCosts": {
    "claude-opus-4.5": { "input": 5, "output": 25 },
    "gemini-3-flash": { "input": 0.5, "output": 3 },
    "gpt-4o": { "input": 3, "output": 10 }
  },
  "logging": {
    "level": "info",
    "dir": "./logs",
    "enableConsole": false
  },
  "ui": {
    "refreshInterval": 2000,
    "maxRecentLogs": 10,
    "maxRecentTools": 8
  },
  "server": {
    "enabled": true,
    "port": 41902,
    "hostname": "localhost"
  }
}
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `dashboardUrl` | string | `http://localhost:41902` | Dashboard API endpoint for live events |
| `pollingInterval` | number | `2000` | File system polling interval (ms) |
| `reconnectDelay` | number | `5000` | SSE reconnection delay (ms) |
| `modelCosts` | object | See defaults | LLM pricing per 1M tokens (USD) |
| `logging.level` | string | `info` | Log level: debug, info, warn, error, fatal |
| `logging.dir` | string | `./logs` | Log file directory |
| `logging.enableConsole` | boolean | `false` | Enable console logging |
| `ui.refreshInterval` | number | `2000` | UI refresh rate (ms) |
| `ui.maxRecentLogs` | number | `10` | Recent completions to display |
| `ui.maxRecentTools` | number | `8` | Recent tool calls to display |
| `server.enabled` | boolean | `true` | Enable embedded SSE server |
| `server.port` | number | `41902` | Port for embedded server |
| `server.hostname` | string | `localhost` | Hostname for embedded server |

### Environment Variables

Override configuration with environment variables:

```bash
# Dashboard URL
export DASHBOARD_URL=http://localhost:8080

# Embedded Server
export SERVER_ENABLED=false  # Disable embedded server
export SERVER_PORT=41903      # Use different port

# Logging
export LOG_LEVEL=debug
export LOG_DIR=/var/log/ralphy-monitor
export ENABLE_CONSOLE_LOGS=true

# Polling
export POLLING_INTERVAL=5000

# Run with custom config
bun monitor.tsx /path/to/project
```

### Model Cost Configuration

Update model costs to match current pricing:

```json
{
  "modelCosts": {
    "claude-opus-4.5": { "input": 5.0, "output": 25.0 },
    "claude-sonnet-4.5": { "input": 3.0, "output": 15.0 },
    "claude-haiku-4.5": { "input": 1.0, "output": 5.0 },
    "gemini-3-pro": { "input": 2.0, "output": 12.0 },
    "gemini-3-flash": { "input": 0.5, "output": 3.0 },
    "gemini-2.5-pro": { "input": 1.25, "output": 10.0 },
    "gemini-2.5-flash": { "input": 0.3, "output": 2.5 },
    "gpt-4o": { "input": 3.0, "output": 10.0 },
    "gpt-5.1": { "input": 3.0, "output": 12.0 },
    "gpt-5.2": { "input": 3.0, "output": 12.0 },
    "grok-3": { "input": 3.0, "output": 15.0 }
  }
}
```

Costs are per 1 million tokens in USD.

## Usage Examples

### Example 1: Basic Monitoring

```bash
# Start monitoring
bun monitor.tsx ~/projects/my-app

# Monitor will display:
# - Overall progress (X of Y tasks)
# - Phase-by-phase breakdown
# - Active agents
# - Recent completions
# - ETA to completion
```

### Example 2: Debug Mode

```bash
# Enable debug logging
LOG_LEVEL=debug ENABLE_CONSOLE_LOGS=true bun monitor.tsx ~/projects/my-app

# Check logs
tail -f logs/ralphy-monitor-*.log
```

### Example 3: Custom Dashboard URL

```bash
# Connect to remote dashboard
DASHBOARD_URL=http://192.168.1.100:41902 bun monitor.tsx ~/projects/my-app
```

### Example 4: Performance Tuning

```bash
# Reduce polling for large projects
POLLING_INTERVAL=5000 bun monitor.tsx ~/projects/large-app
```

### Example 5: Using External Dashboard

```bash
# Disable embedded server and use external opencode-dashboard
SERVER_ENABLED=false DASHBOARD_URL=http://localhost:41902 bun monitor.tsx ~/projects/my-app
# Connects to external dashboard (e.g., opencode-dashboard with PostgreSQL)
```

## Dashboard Layout

```
┌─────────────────────────────────────────────────────────────┐
│                         RALPHY                               │
│              Autonomous coding, one task at a time           │
├─────────────────────────────────────────────────────────────┤
│ my-project │ 2h 15m 30s │ 12 tasks/hr │ ETA 1h 45m │ ...   │
├──────────────────────┬──────────────────┬───────────────────┤
│   PHASE PROGRESS     │ OVERALL PROGRESS │   🔧 TOOLS        │
│                      │                  │                   │
│ ✓ Phase 1: Setup     │  45 of 60 tasks  │ 234 tool calls    │
│   Phase 2: Impl...   │  75% complete    │ 89 LLM calls      │
│   Phase 3: Test...   │                  │                   │
│                      │  ⚡ ACTIVE        │ ▸ bash            │
│                      │                  │ ▸ edit            │
│                      │  ▸ Implement...  │ ▸ read            │
│                      │                  │                   │
│                      │                  │ ✓ COMPLETED       │
│                      │                  │                   │
│                      │                  │ ✓ Add tests       │
│                      │                  │ ✓ Fix bug         │
└──────────────────────┴──────────────────┴───────────────────┘
│ Press q to quit                                              │
└─────────────────────────────────────────────────────────────┘
```

## Architecture

Ralphy Monitor is a **standalone application** with an embedded SSE server - no external dependencies required.

### System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      OpenCode Agent                          │
│  (Sisyphus, Oracle, etc. - uses tools, calls LLMs)          │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓ Events (tool calls, tokens, etc.)
┌─────────────────────────────────────────────────────────────┐
│              Token-Tracker Plugin                            │
│  (~/.config/opencode/plugin/token-tracker.ts)                │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓ HTTP POST /api/ingest
┌─────────────────────────────────────────────────────────────┐
│           Ralphy Monitor (Embedded Server)                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  HTTP Server (Bun.serve on port 41902)              │    │
│  │  - POST /api/ingest  → Receive events               │    │
│  │  - GET  /api/live    → SSE stream                   │    │
│  │  - GET  /health      → Health check                 │    │
│  └──────────────────┬──────────────────────────────────┘    │
│                     ↓                                        │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  In-Memory Event Store (capped at 1000 events)      │    │
│  └──────────────────┬──────────────────────────────────┘    │
│                     ↓ SSE broadcast                          │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  TUI Dashboard (React + Ink)                        │    │
│  │  - Real-time token/cost tracking                    │    │
│  │  - Tool activity feed                               │    │
│  │  - PRD.md progress parsing                          │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

### Key Components

- **Embedded SSE Server**: Built-in HTTP server (no external dashboard needed)
- **In-Memory Event Store**: Capped array (1000 events max) for recent activity
- **Configuration System**: Multi-source config loading with validation
- **Logging System**: Structured JSON logging with file persistence
- **Validation Layer**: Input validation and error handling
- **PRD Parser**: Extracts task progress from PRD.md
- **Process Detection**: Cross-platform Ralphy process detection
- **Dashboard Component**: React-based TUI with Ink

### Data Flow

1. **OpenCode** runs and executes tools (bash, edit, read, etc.)
2. **Token-Tracker Plugin** captures events and POSTs to `http://localhost:41902/api/ingest`
3. **Embedded Server** receives events, stores in memory, broadcasts via SSE
4. **TUI Dashboard** subscribes to SSE stream and updates UI in real-time

### Why Embedded Server?

- ✅ **Zero Setup**: No PostgreSQL, no external dashboard
- ✅ **Portable**: Single binary, works anywhere
- ✅ **Fast**: In-memory storage, instant startup
- ✅ **Reliable**: Graceful fallback if port is occupied

See [ARCHITECTURE.md](ARCHITECTURE.md) for detailed design documentation.

## Development

### Setup Development Environment

```bash
# Clone and install
git clone https://github.com/yourusername/ralphy-monitor.git
cd ralphy-monitor
bun install

# Run tests
bun test

# Run tests in watch mode
bun test --watch

# Run with debug logging
LOG_LEVEL=debug ENABLE_CONSOLE_LOGS=true bun monitor.tsx /path/to/project
```

### Project Structure

```
ralphy-monitor/
├── src/
│   ├── config.ts           # Configuration management
│   ├── logger.ts           # Logging system
│   ├── validation.ts       # Input validation
│   ├── prd-parser.ts       # PRD.md parsing
│   └── process-detection.ts # Process detection
├── tests/
│   ├── config.test.ts
│   ├── validation.test.ts
│   └── prd-parser.test.ts
├── monitor.tsx             # Main TUI application
├── package.json
├── README.md
├── ARCHITECTURE.md
├── CONTRIBUTING.md
└── TROUBLESHOOTING.md
```

### Running Tests

```bash
# All tests
bun test

# Specific test file
bun test tests/config.test.ts

# Watch mode
bun test --watch

# With coverage (if configured)
bun test --coverage
```

### Code Quality

```bash
# Run linter (if configured)
bun run lint

# Format code (if configured)
bun run format

# Type check
bun run type-check
```

## Troubleshooting

### Common Issues

**Monitor shows "Disconnected"**
- Dashboard API not running (this is normal if you don't have a dashboard)
- Monitor works without dashboard - you'll still see PRD progress

**"No active tasks" but Ralphy is running**
- Ensure Ralphy started with `--opencode` flag
- Check git branches: `git branch -a | grep ralphy`

**Incorrect ETA**
- Start monitor after starting Ralphy for accurate timing
- ETA becomes more accurate as more tasks complete

**High CPU usage**
- Increase polling interval: `POLLING_INTERVAL=5000`

See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for comprehensive troubleshooting guide.

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for:

- Development setup
- Coding standards
- Testing guidelines
- Pull request process

### Quick Contribution Guide

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Make your changes with tests
4. Run tests: `bun test`
5. Commit: `git commit -m "feat: add my feature"`
6. Push: `git push origin feat/my-feature`
7. Create a Pull Request

## Documentation

- **[ARCHITECTURE.md](ARCHITECTURE.md)**: System design and data flow
- **[CONTRIBUTING.md](CONTRIBUTING.md)**: Development guide
- **[TROUBLESHOOTING.md](TROUBLESHOOTING.md)**: Common issues and solutions
- **[CHANGELOG.md](CHANGELOG.md)**: Version history

## Requirements

- **Runtime**: Bun v1.0.0+
- **OS**: Linux, macOS, Windows
- **Git**: For repository monitoring
- **Terminal**: Modern terminal with UTF-8 and color support

## Performance

- **Memory**: ~50MB typical usage
- **CPU**: <1% idle, ~5% during updates
- **Disk I/O**: Minimal (log writes + PRD reads)
- **Network**: ~1KB/s SSE stream (when dashboard connected)

## Security

- No credentials stored
- Logs contain project paths and task names (no API keys)
- Dashboard API assumed to be local/trusted
- Safe command execution (no injection vulnerabilities)

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Acknowledgments

- Built with [Ink](https://github.com/vadimdemedes/ink) for TUI rendering
- Powered by [Bun](https://bun.sh) runtime
- Designed for [Ralphy](https://github.com/ralphy) autonomous coding

## Support

- **Issues**: [GitHub Issues](https://github.com/yourusername/ralphy-monitor/issues)
- **Discussions**: [GitHub Discussions](https://github.com/yourusername/ralphy-monitor/discussions)
- **Documentation**: See docs/ directory

## Roadmap

- [ ] Multi-project monitoring
- [ ] Historical data tracking
- [ ] Alert notifications
- [ ] Web UI alternative
- [ ] Progress report export
- [ ] Custom themes
- [ ] Plugin system

---

**Made with ❤️ for autonomous coding**
