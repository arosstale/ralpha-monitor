# API Documentation

This document describes the HTTP API exposed by Ralphy Monitor's embedded server.

## Base URL

```
http://localhost:41902
```

Default port is `41902`. Configure via:
- Environment variable: `SERVER_PORT=41903`
- Config file: `{ "server": { "port": 41903 } }`

## Endpoints

### POST /api/ingest

Receive events from OpenCode's token-tracker plugin.

**Request:**

```http
POST /api/ingest HTTP/1.1
Host: localhost:41902
Content-Type: application/json
Authorization: Bearer <optional-api-key>

{
  "type": "request",
  "sessionId": "ses_abc123",
  "messageId": "msg_456",
  "modelId": "claude-opus-4.5",
  "providerId": "anthropic",
  "tokens": {
    "input": 1000,
    "output": 500,
    "reasoning": 0,
    "cache": {
      "read": 0,
      "write": 0
    }
  },
  "cost": 0.0175,
  "durationMs": 1234,
  "workingDir": "/home/user/project",
  "createdAt": "2026-01-23T13:00:00.000Z"
}
```

**Response:**

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "ok": true
}
```

**Error Responses:**

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "error": "Invalid event format"
}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "error": "Invalid JSON"
}
```

**Event Types:**

See [Event Schema](#event-schema) section below.

---

### GET /api/live

Server-Sent Events (SSE) stream for real-time updates.

**Request:**

```http
GET /api/live HTTP/1.1
Host: localhost:41902
Accept: text/event-stream
```

**Response:**

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
Access-Control-Allow-Origin: *

data: {"type":"request","sessionId":"ses_abc123","tokens":{"input":1000,"output":500},"cost":0.0175}

data: {"type":"tool.after","sessionId":"ses_abc123","tool":"bash","title":"Run tests","success":true}

data: {"type":"file.edit","sessionId":"ses_abc123","filePath":"src/app.ts","linesAdded":42,"linesRemoved":10}

```

**SSE Format:**

Each event is prefixed with `data: ` and ends with `\n\n`:

```
data: <json-event>\n\n
```

**Connection Management:**

- Connection stays open indefinitely
- Client should reconnect on disconnect
- Server sends events as they arrive
- No heartbeat/ping messages (rely on TCP keepalive)

**Example Client (JavaScript):**

```javascript
const eventSource = new EventSource('http://localhost:41902/api/live');

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Received:', data.type);
};

eventSource.onerror = (error) => {
  console.error('SSE error:', error);
  // Browser will auto-reconnect
};
```

**Example Client (Fetch API):**

```javascript
const response = await fetch('http://localhost:41902/api/live', {
  headers: { 'Accept': 'text/event-stream' }
});

const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = '';

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split('\n');
  buffer = lines.pop() || '';

  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const event = JSON.parse(line.slice(6));
      console.log('Event:', event);
    }
  }
}
```

---

### GET /health

Health check endpoint for monitoring server status.

**Request:**

```http
GET /health HTTP/1.1
Host: localhost:41902
```

**Response:**

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "ok",
  "subscribers": 2,
  "events": 156,
  "timestamp": "2026-01-23T13:00:00.000Z"
}
```

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `status` | string | Always `"ok"` if server is running |
| `subscribers` | number | Number of active SSE connections |
| `events` | number | Number of events in memory store |
| `timestamp` | string | Current server time (ISO 8601) |

**Use Cases:**

- Monitoring server availability
- Checking if server is receiving events
- Debugging SSE connection issues
- Health checks in init command

---

## Event Schema

### Base Event

All events share these common fields:

```typescript
interface BaseEvent {
  type: string;           // Event type identifier
  sessionId: string;      // OpenCode session ID
  createdAt: string;      // ISO 8601 timestamp
}
```

### Request Event

LLM API calls with token and cost tracking.

```typescript
interface RequestEvent extends BaseEvent {
  type: "request";
  messageId: string;
  sessionTitle?: string;
  providerId: string;     // "anthropic", "openai", "google"
  modelId: string;        // "claude-opus-4.5", "gpt-4o", etc.
  agent?: string;         // "Sisyphus", "Oracle", etc.
  tokens: {
    input: number;
    output: number;
    reasoning?: number;
    cache?: {
      read: number;
      write: number;
    };
  };
  cost?: number;          // USD
  durationMs?: number;
  finishReason?: string;
  workingDir?: string;
  completedAt?: string;
}
```

**Example:**

```json
{
  "type": "request",
  "sessionId": "ses_abc123",
  "messageId": "msg_456",
  "modelId": "claude-opus-4.5",
  "providerId": "anthropic",
  "agent": "Sisyphus",
  "tokens": {
    "input": 5000,
    "output": 2000,
    "reasoning": 0,
    "cache": {
      "read": 1000,
      "write": 0
    }
  },
  "cost": 0.075,
  "durationMs": 3456,
  "finishReason": "stop",
  "workingDir": "/home/user/project",
  "createdAt": "2026-01-23T13:00:00.000Z",
  "completedAt": "2026-01-23T13:00:03.456Z"
}
```

### Tool Before Event

Tool execution started.

```typescript
interface ToolBeforeEvent extends BaseEvent {
  type: "tool.before";
  callId: string;
  tool: string;           // "bash", "edit", "read", etc.
  args?: Record<string, unknown>;
}
```

**Example:**

```json
{
  "type": "tool.before",
  "sessionId": "ses_abc123",
  "callId": "call_789",
  "tool": "bash",
  "args": {
    "command": "npm test",
    "description": "Run test suite"
  },
  "createdAt": "2026-01-23T13:00:00.000Z"
}
```

### Tool After Event

Tool execution completed.

```typescript
interface ToolAfterEvent extends BaseEvent {
  type: "tool.after";
  callId: string;
  tool: string;
  title?: string;
  output?: string;        // Truncated to 20,000 chars
  metadata?: Record<string, unknown>;
  durationMs?: number;
  success?: boolean;
  errorMessage?: string;
}
```

**Example:**

```json
{
  "type": "tool.after",
  "sessionId": "ses_abc123",
  "callId": "call_789",
  "tool": "bash",
  "title": "Run test suite",
  "output": "✓ 25 tests passed\n",
  "durationMs": 1234,
  "success": true,
  "createdAt": "2026-01-23T13:00:01.234Z"
}
```

### File Edit Event

File modification tracking.

```typescript
interface FileEditEvent extends BaseEvent {
  type: "file.edit";
  toolCallId: string;
  filePath: string;
  fileExtension?: string;
  operation: "edit" | "write" | "read";
  linesAdded: number;
  linesRemoved: number;
}
```

**Example:**

```json
{
  "type": "file.edit",
  "sessionId": "ses_abc123",
  "toolCallId": "call_790",
  "filePath": "src/app.ts",
  "fileExtension": "ts",
  "operation": "edit",
  "linesAdded": 42,
  "linesRemoved": 10,
  "createdAt": "2026-01-23T13:00:02.000Z"
}
```

### Prompt Event

User prompt captured.

```typescript
interface PromptEvent extends BaseEvent {
  type: "prompt";
  messageId: string;
  prompt: string;
  agent?: string;
  providerId?: string;
  modelId?: string;
}
```

**Example:**

```json
{
  "type": "prompt",
  "sessionId": "ses_abc123",
  "messageId": "msg_456",
  "prompt": "Add unit tests for the authentication module",
  "agent": "Sisyphus",
  "providerId": "anthropic",
  "modelId": "claude-opus-4.5",
  "createdAt": "2026-01-23T13:00:00.000Z"
}
```

### Assistant Text Event

Streaming text from assistant.

```typescript
interface AssistantTextEvent extends BaseEvent {
  type: "assistant.text";
  messageId: string;
  partId: string;
  text: string;
}
```

**Example:**

```json
{
  "type": "assistant.text",
  "sessionId": "ses_abc123",
  "messageId": "msg_456",
  "partId": "part_001",
  "text": "I'll add comprehensive unit tests...",
  "createdAt": "2026-01-23T13:00:00.500Z"
}
```

---

## CORS Support

The embedded server includes CORS headers for cross-origin requests:

```http
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

**Preflight Request:**

```http
OPTIONS /api/ingest HTTP/1.1
Host: localhost:41902
Origin: http://localhost:3000
Access-Control-Request-Method: POST
Access-Control-Request-Headers: Content-Type

HTTP/1.1 200 OK
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

---

## Rate Limiting

**Current Implementation:** No rate limiting

**Recommendations:**
- Token-tracker plugin sends events as they occur
- Typical rate: 1-10 events/second during active coding
- Peak rate: ~50 events/second during intensive operations

**Future Considerations:**
- Add rate limiting if abuse detected
- Implement backpressure for SSE streams
- Queue events if subscribers can't keep up

---

## Error Handling

### Client-Side Errors

**Invalid JSON:**
```http
POST /api/ingest
Content-Type: application/json

{ invalid json }

→ 400 Bad Request
{ "error": "Invalid JSON" }
```

**Missing Required Fields:**
```http
POST /api/ingest
Content-Type: application/json

{ "type": "request" }

→ 400 Bad Request
{ "error": "Invalid event format" }
```

**Invalid Endpoint:**
```http
GET /api/unknown

→ 404 Not Found
{ "error": "Not found" }
```

### Server-Side Errors

**Port Already in Use:**
- Server logs warning
- Monitor continues without embedded server
- Falls back to external dashboard if configured

**SSE Connection Dropped:**
- Client should reconnect automatically
- No data loss (events stored in memory)
- Reconnection delay configurable

---

## Security Considerations

### Authentication

**Current:** Optional `Authorization` header (not enforced)

**Recommendation:** 
- Use firewall rules to restrict access to localhost
- Add API key validation if exposing to network
- Use HTTPS proxy if remote access needed

### Input Validation

All events validated before storage:
- Type checking (string, number, object)
- Required field validation
- Schema conformance

### Output Sanitization

- JSON serialization prevents injection
- No HTML rendering (TUI only)
- Log files use structured JSON

---

## Performance

### Throughput

- **Ingestion:** ~1000 events/second
- **SSE Streaming:** ~100 events/second per subscriber
- **Memory:** ~1KB per event

### Latency

- **Ingestion:** <1ms
- **SSE Broadcast:** <5ms
- **End-to-End:** <10ms (OpenCode → TUI)

### Scalability

**Current Limits:**
- Events: 1000 max (circular buffer)
- Subscribers: Unlimited (practical limit ~100)
- Memory: ~15MB typical

**Not Designed For:**
- High-volume logging (>1000 events/sec)
- Long-term storage (>1000 events)
- Distributed systems

---

## Integration Examples

### Python Client

```python
import requests
import json

# Send event
event = {
    "type": "request",
    "sessionId": "ses_abc123",
    "messageId": "msg_456",
    "modelId": "gpt-4o",
    "providerId": "openai",
    "tokens": {"input": 1000, "output": 500},
    "cost": 0.05,
    "createdAt": "2026-01-23T13:00:00.000Z"
}

response = requests.post(
    "http://localhost:41902/api/ingest",
    json=event
)
print(response.json())  # {"ok": true}
```

### Node.js Client

```javascript
// Send event
const event = {
  type: "tool.after",
  sessionId: "ses_abc123",
  callId: "call_789",
  tool: "bash",
  title: "Run tests",
  success: true,
  createdAt: new Date().toISOString()
};

const response = await fetch("http://localhost:41902/api/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(event)
});

console.log(await response.json());  // {ok: true}
```

### cURL

```bash
# Send event
curl -X POST http://localhost:41902/api/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "type": "request",
    "sessionId": "ses_abc123",
    "messageId": "msg_456",
    "modelId": "claude-opus-4.5",
    "providerId": "anthropic",
    "tokens": {"input": 1000, "output": 500},
    "cost": 0.0175,
    "createdAt": "2026-01-23T13:00:00.000Z"
  }'

# Check health
curl http://localhost:41902/health

# Subscribe to SSE (will stream indefinitely)
curl -N -H "Accept: text/event-stream" http://localhost:41902/api/live
```

---

## Troubleshooting

### Server Not Starting

**Symptom:** "Port 41902 in use" error

**Solution:**
```bash
# Check what's using the port
lsof -i :41902

# Use different port
SERVER_PORT=41903 ralphy-monitor /path/to/project
```

### No Events Received

**Symptom:** SSE connected but no events

**Check:**
1. Token-tracker plugin configured correctly
2. OpenCode is running and executing tools
3. Project name matches in events

**Debug:**
```bash
# Check server health
curl http://localhost:41902/health

# Check logs
tail -f logs/ralphy-monitor-*.log
```

### SSE Connection Drops

**Symptom:** "🔧 TOOLS ○" shows red (disconnected)

**Solution:**
- Monitor will auto-reconnect
- Check network connectivity
- Verify server is still running

---

## Changelog

### v1.0.0 (2026-01-23)

- Initial release with embedded server
- POST /api/ingest endpoint
- GET /api/live SSE streaming
- GET /health status endpoint
- In-memory event store (1000 events max)
- CORS support
- Event validation
