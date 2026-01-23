# Architecture

## Overview

Ralphy Monitor is a **standalone real-time TUI dashboard** with an **embedded SSE server** for monitoring autonomous coding runs. It eliminates external dependencies by bundling the HTTP server directly into the monitor process, providing zero-setup monitoring with in-memory event storage.

## System Architecture

### Complete Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              OpenCode Runtime                                │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  │
│  │   Sisyphus   │    │    Oracle    │    │   Explorer   │                  │
│  │   (Agent)    │    │   (Agent)    │    │   (Agent)    │                  │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘                  │
│         │                    │                    │                          │
│         └────────────────────┴────────────────────┘                          │
│                              │                                               │
│                    ┌─────────▼─────────┐                                     │
│                    │   Event Hooks     │                                     │
│                    │  - tool.execute   │                                     │
│                    │  - message.update │                                     │
│                    │  - chat.message   │                                     │
│                    └─────────┬─────────┘                                     │
│                              │                                               │
│                    ┌─────────▼─────────┐                                     │
│                    │  Token Tracker    │                                     │
│                    │     Plugin        │                                     │
│                    │  (317 lines TS)   │                                     │
│                    └─────────┬─────────┘                                     │
│                              │                                               │
└──────────────────────────────┼───────────────────────────────────────────────┘
                               │
                               │ HTTP POST
                               │ Content-Type: application/json
                               │ Body: { type, sessionId, ... }
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Ralphy Monitor Process                              │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────┐    │
│  │                      HTTP Server (Bun.serve)                        │    │
│  │                         Port: 41902                                 │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐             │    │
│  │  │ POST /ingest │  │ GET /live    │  │ GET /health  │             │    │
│  │  │              │  │              │  │              │             │    │
│  │  │ Validate &   │  │ SSE Stream   │  │ Status Check │             │    │
│  │  │ Store Event  │  │ (long-lived) │  │ (sync)       │             │    │
│  │  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘             │    │
│  └─────────┼──────────────────┼──────────────────┼─────────────────────┘    │
│            │                  │                  │                          │
│            │                  │                  │                          │
│  ┌─────────▼──────────────────┴──────────────────▼─────────────────────┐    │
│  │                    Event Store (In-Memory)                           │    │
│  │  ┌────────────────────────────────────────────────────────────┐     │    │
│  │  │  events: TrackerEvent[] (max 1000)                         │     │    │
│  │  │  [                                                          │     │    │
│  │  │    { type: "request", tokens: {...}, cost: 0.05 },         │     │    │
│  │  │    { type: "tool.after", tool: "bash", success: true },    │     │    │
│  │  │    { type: "file.edit", filePath: "...", lines: 42 },      │     │    │
│  │  │    ...                                                      │     │    │
│  │  │  ]                                                          │     │    │
│  │  └────────────────────────────────────────────────────────────┘     │    │
│  │  ┌────────────────────────────────────────────────────────────┐     │    │
│  │  │  subscribers: Set<(event) => void>                         │     │    │
│  │  │  - TUI SSE client                                          │     │    │
│  │  │  - External dashboards (optional)                          │     │    │
│  │  └────────────────────────────────────────────────────────────┘     │    │
│  │                                                                      │    │
│  │  Methods:                                                            │    │
│  │  • addEvent(event)    → store + broadcast                           │    │
│  │  • subscribe(fn)      → returns unsubscribe()                       │    │
│  │  • getEvents()        → recent events                               │    │
│  └──────────────────────────────┬───────────────────────────────────────┘    │
│                                 │                                            │
│                                 │ SSE Broadcast                              │
│                                 │ "data: {json}\n\n"                         │
│                                 │                                            │
│  ┌──────────────────────────────▼───────────────────────────────────────┐    │
│  │                        TUI Dashboard                                 │    │
│  │                      (React + Ink)                                   │    │
│  │  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐        │    │
│  │  │  PRD Parser    │  │  Git Monitor   │  │  SSE Client    │        │    │
│  │  │                │  │                │  │                │        │    │
│  │  │ • Parse tasks  │  │ • List branches│  │ • Connect      │        │    │
│  │  │ • Track phases │  │ • Filter agent │  │ • Parse events │        │    │
│  │  │ • Completions  │  │ • Count active │  │ • Update state │        │    │
│  │  └────────┬───────┘  └────────┬───────┘  └────────┬───────┘        │    │
│  │           │                    │                    │                │    │
│  │           └────────────────────┴────────────────────┘                │    │
│  │                                │                                     │    │
│  │                    ┌───────────▼───────────┐                         │    │
│  │                    │   State Management    │                         │    │
│  │                    │  ┌─────────────────┐  │                         │    │
│  │                    │  │ DashboardState  │  │                         │    │
│  │                    │  │ • total         │  │                         │    │
│  │                    │  │ • completed     │  │                         │    │
│  │                    │  │ • phases[]      │  │                         │    │
│  │                    │  │ • activeTasks[] │  │                         │    │
│  │                    │  └─────────────────┘  │                         │    │
│  │                    │  ┌─────────────────┐  │                         │    │
│  │                    │  │   LiveStats     │  │                         │    │
│  │                    │  │ • inputTokens   │  │                         │    │
│  │                    │  │ • outputTokens  │  │                         │    │
│  │                    │  │ • cost          │  │                         │    │
│  │                    │  │ • toolCalls     │  │                         │    │
│  │                    │  │ • connected     │  │                         │    │
│  │                    │  └─────────────────┘  │                         │    │
│  │                    └───────────┬───────────┘                         │    │
│  │                                │                                     │    │
│  │                    ┌───────────▼───────────┐                         │    │
│  │                    │   React Renderer      │                         │    │
│  │                    │  ┌─────────────────┐  │                         │    │
│  │                    │  │ <Header>        │  │                         │    │
│  │                    │  │ <StatusBar>     │  │                         │    │
│  │                    │  │ <PhaseProgress> │  │                         │    │
│  │                    │  │ <ToolActivity>  │  │                         │    │
│  │                    │  │ <CompletedTasks>│  │                         │    │
│  │                    │  └─────────────────┘  │                         │    │
│  │                    └───────────────────────┘                         │    │
│  └──────────────────────────────────────────────────────────────────────┘    │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐    │
│  │                      Supporting Systems                               │    │
│  │  • Configuration (multi-source: env, file, defaults)                 │    │
│  │  • Logging (structured JSON, file persistence)                       │    │
│  │  • Validation (input, config, paths)                                 │    │
│  └──────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘


                              Terminal Output
                                    │
                                    ▼
                    ┌───────────────────────────────┐
                    │   ╔═══════════════════════╗   │
                    │   ║      RALPHY           ║   │
                    │   ║  Autonomous coding    ║   │
                    │   ╚═══════════════════════╝   │
                    │                               │
                    │  Project │ 2h 15m │ 45/60    │
                    │                               │
                    │  ✓ Phase 1: Setup            │
                    │    Phase 2: Implementation   │
                    │                               │
                    │  🔧 TOOLS ●                   │
                    │  234 calls │ 89 LLM          │
                    │  ▸ bash                       │
                    │  ▸ edit                       │
                    │                               │
                    │  ✓ COMPLETED                  │
                    │  ✓ Add tests                  │
                    │  ✓ Fix bug                    │
                    └───────────────────────────────┘
```

### Event Flow Sequence

```
1. OpenCode Agent executes tool
   ↓
2. Event hook fires (tool.execute.after)
   ↓
3. Token-tracker plugin captures event
   {
     type: "tool.after",
     sessionId: "ses_abc123",
     tool: "bash",
     title: "Run tests",
     success: true,
     durationMs: 1234,
     createdAt: "2026-01-23T13:00:00.000Z"
   }
   ↓
4. Plugin POSTs to http://localhost:41902/api/ingest
   ↓
5. Server validates event schema
   if (!isValidEvent(body)) return 400
   ↓
6. Event added to in-memory store
   events.push(event)
   if (events.length > 1000) events.shift()
   ↓
7. Store broadcasts to all SSE subscribers
   for (subscriber of subscribers) {
     subscriber(event)
   }
   ↓
8. TUI receives event via SSE stream
   buffer += decoder.decode(value)
   lines = buffer.split("\n")
   ↓
9. Parse SSE data line
   if (line.startsWith("data: ")) {
     event = JSON.parse(line.slice(6))
   }
   ↓
10. Update React state based on event type
    if (event.type === "request") {
      inputTokens += event.tokens.input
      outputTokens += event.tokens.output
      cost += calculateCost(...)
    }
    ↓
11. React re-renders with new data
    <Text>🔧 TOOLS ● {toolCalls} calls</Text>
```

## Core Components

### 1. Configuration System (`src/config.ts`)

**Purpose**: Centralized configuration management with multi-source loading.

**Configuration Sources** (in order of precedence):
1. Environment variables (highest)
2. Project-level config: `./ralphy-monitor.config.json`
3. User-level config: `~/.config/ralphy-monitor/config.json`
4. Built-in defaults (lowest)

**Key Features**:
- Deep merge of configuration objects
- Runtime validation
- Model cost database
- Type-safe configuration schema

**Configuration Schema**:
```typescript
{
  dashboardUrl: string;           // Dashboard API endpoint
  pollingInterval: number;        // File system poll interval (ms)
  reconnectDelay: number;         // SSE reconnection delay (ms)
  modelCosts: Record<string, {    // LLM pricing database
    input: number;                // Cost per 1M input tokens
    output: number;               // Cost per 1M output tokens
  }>;
  logging: {
    level: "debug" | "info" | "warn" | "error" | "fatal";
    dir: string;                  // Log file directory
    enableConsole: boolean;       // Console output toggle
  };
  ui: {
    refreshInterval: number;      // UI refresh rate (ms)
    maxRecentLogs: number;        // Recent completions limit
    maxRecentTools: number;       // Recent tools limit
  };
}
```

### 2. Logging System (`src/logger.ts`)

**Purpose**: Structured logging with file persistence and log levels.

**Features**:
- JSON-formatted log entries
- Automatic log file rotation (timestamped files)
- Configurable log levels (DEBUG, INFO, WARN, ERROR, FATAL)
- Optional console output
- Singleton pattern for global access

**Log Entry Format**:
```json
{
  "timestamp": "2026-01-22T19:12:45.123Z",
  "level": "INFO",
  "message": "SSE connection established",
  "context": { "url": "http://localhost:41902" },
  "error": {
    "name": "Error",
    "message": "Connection failed",
    "stack": "..."
  }
}
```

### 3. Validation System (`src/validation.ts`)

**Purpose**: Input validation and error handling.

**Validators**:
- `validateProjectPath()`: Ensures directory exists and is accessible
- `validateUrl()`: Validates HTTP/HTTPS URLs
- `validatePositiveInteger()`: Numeric validation
- `validateEnvVar()`: Environment variable validation

**Error Handling**:
- Custom `ValidationError` class for user-facing errors
- Clear error messages with context
- Early validation before processing

### 4. PRD Parser (`src/prd-parser.ts`)

**Purpose**: Extract task progress from PRD.md files.

**Parsing Logic**:
1. Identifies phase headers: `### Phase N: Name`
2. Counts tasks: `- [ ]` (incomplete) and `- [x]` (complete)
3. Tracks recent completions for activity log
4. Calculates per-phase and overall progress

**Output**:
```typescript
{
  totalTasks: number;
  completedTasks: number;
  phases: Array<{
    name: string;
    total: number;
    completed: number;
  }>;
  recentCompletions: string[];
}
```

### 5. Process Detection (`src/process-detection.ts`)

**Purpose**: Cross-platform Ralphy process detection.

**Platform Support**:
- **Unix/Linux/macOS**: Uses `ps -eo pid,etimes,cmd`
- **Windows**: Uses `wmic process` with creation date parsing

**Features**:
- Detects running Ralphy processes with `--opencode` flag
- Calculates elapsed time for accurate ETA
- Graceful fallback on detection failure
- No command injection vulnerabilities

### 6. Dashboard Component (`monitor.tsx`)

**Purpose**: Main TUI rendering and state management.

**State Management**:
- React hooks for local state
- Refs for persistent data across renders
- Separate state for local data and live stats

**Data Flow**:
```
┌─────────────┐
│  useEffect  │ ──> Fetch PRD + Git data (polling)
└─────────────┘
       │
       ▼
┌─────────────┐
│   setState  │ ──> Update dashboard state
└─────────────┘
       │
       ▼
┌─────────────┐
│   Render    │ ──> Display TUI
└─────────────┘

┌─────────────┐
│  useEffect  │ ──> Connect to SSE stream
└─────────────┘
       │
       ▼
┌─────────────┐
│ Event Loop  │ ──> Process live events
└─────────────┘
       │
       ▼
┌─────────────┐
│setLiveStats │ ──> Update live statistics
└─────────────┘
```

## Data Flow

### Local Data Pipeline

1. **Polling Loop** (every 2s by default):
   - Parse PRD.md for task progress
   - Query git for active branches
   - Detect Ralphy process start time
   - Update dashboard state

2. **PRD Parsing**:
   - Read file content
   - Extract phases and tasks
   - Calculate completion percentages
   - Track recent completions

3. **Git Branch Detection**:
   - List all branches
   - Filter for `ralphy/agent-*` pattern
   - Extract agent task names
   - Count active agents

### Live Data Pipeline

1. **SSE Connection**:
   - Connect to dashboard API
   - Handle reconnection on failure
   - Parse event stream

2. **Event Processing**:
   - Filter events by project name
   - Track session IDs
   - Accumulate token counts
   - Calculate costs in real-time

3. **Event Types**:
   - `request`: LLM API calls (token tracking)
   - `tool.after`: Tool execution (activity tracking)

## Error Handling Strategy

### Levels of Error Handling

1. **Fatal Errors** (exit immediately):
   - Invalid project path
   - Configuration validation failure
   - Missing required dependencies

2. **Recoverable Errors** (log and continue):
   - SSE connection failures (auto-reconnect)
   - PRD parsing errors (show last known state)
   - Git command failures (graceful degradation)

3. **Silent Failures** (log only):
   - Process detection failures
   - Individual event parsing errors

### Graceful Degradation

- **No PRD.md**: Shows "waiting" state
- **No git repo**: Disables branch detection
- **No dashboard API**: Disables live stats (shows disconnected)
- **No Ralphy process**: Uses monitor start time as fallback

## Performance Considerations

### Optimization Strategies

1. **Polling Interval**: Configurable (default 2s) to balance responsiveness vs CPU usage
2. **Event Buffering**: SSE events processed in batches
3. **Ref Usage**: Prevents unnecessary re-renders for frequently updated data
4. **Lazy Evaluation**: Only parse PRD when file changes detected

### Resource Usage

- **Memory**: ~50MB typical (Ink + React + state)
- **CPU**: <1% idle, ~5% during updates
- **Disk I/O**: Minimal (log writes + PRD reads)
- **Network**: SSE stream (~1KB/s during active runs)

## Security Considerations

### Mitigations

1. **Command Injection**: Process detection uses safe command patterns
2. **Path Traversal**: Project path validation prevents directory escape
3. **Log Injection**: JSON-formatted logs prevent log poisoning
4. **URL Validation**: Dashboard URL must be http/https only

### Sensitive Data

- **No credentials stored**: Dashboard API assumed to be local/trusted
- **Logs contain**: Project paths, task names, model names (no API keys)
- **Network traffic**: Unencrypted SSE (localhost only by default)

## Testing Strategy

### Unit Tests

- Configuration loading and merging
- PRD parsing logic
- Validation functions
- Cost calculation

### Integration Tests

- SSE connection and reconnection
- End-to-end data flow
- Error recovery scenarios

### Manual Testing

- Cross-platform process detection
- UI rendering and responsiveness
- Long-running stability

## Deployment

### Installation

```bash
bun install
```

### Running

```bash
bun monitor.tsx /path/to/project
```

### Configuration

1. Create `ralphy-monitor.config.json` in project root
2. Or set environment variables:
   - `DASHBOARD_URL`
   - `LOG_LEVEL`
   - `POLLING_INTERVAL`

## Future Enhancements

### Planned Features

1. **Historical Data**: Track progress over time
2. **Alerts**: Notify on errors or completion
3. **Multi-Project**: Monitor multiple projects simultaneously
4. **Web UI**: Browser-based dashboard alternative
5. **Export**: Generate progress reports

### Scalability

- Current design: Single project, local monitoring
- Future: Multi-project, remote monitoring, distributed architecture
