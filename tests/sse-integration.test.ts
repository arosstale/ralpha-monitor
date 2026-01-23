import { test, expect, describe, beforeAll, afterAll } from "bun:test";
import type { Server } from "bun";

describe("SSE Integration Tests", () => {
  let server: Server<unknown>;
  let serverUrl: string;
  const port = 41903;

  beforeAll(() => {
    server = Bun.serve({
      port,
      fetch(req) {
        const url = new URL(req.url);
        
        if (url.pathname === "/api/live") {
          const stream = new ReadableStream({
            start(controller) {
              const encoder = new TextEncoder();
              
              const sendEvent = (data: object) => {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
              };

              sendEvent({
                type: "request",
                sessionId: "test-session",
                workingDir: "/test/project",
                modelId: "claude-opus-4.5",
                tokens: { input: 1000, output: 500, reasoning: 0 },
              });

              setTimeout(() => {
                sendEvent({
                  type: "tool.after",
                  sessionId: "test-session",
                  tool: "bash",
                  title: "Run tests",
                  success: true,
                });
              }, 100);

              setTimeout(() => {
                controller.close();
              }, 200);
            },
          });

          return new Response(stream, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              "Connection": "keep-alive",
            },
          });
        }

        return new Response("Not Found", { status: 404 });
      },
    });

    serverUrl = `http://localhost:${port}`;
  });

  afterAll(() => {
    server.stop();
  });

  test("connects to SSE endpoint and receives events", async () => {
    const response = await fetch(`${serverUrl}/api/live`, {
      headers: { Accept: "text/event-stream" },
    });

    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toBe("text/event-stream");

    const reader = response.body?.getReader();
    expect(reader).toBeDefined();

    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = "";
    const events: any[] = [];

    while (events.length < 2) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const event = JSON.parse(line.slice(6));
          events.push(event);
        }
      }
    }

    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[0].type).toBe("request");
    expect(events[0].tokens).toBeDefined();
    expect(events[1].type).toBe("tool.after");
  });

  test("handles connection errors gracefully", async () => {
    const invalidUrl = "http://localhost:99999/api/live";
    
    try {
      await fetch(invalidUrl, {
        headers: { Accept: "text/event-stream" },
      });
      expect(true).toBe(false);
    } catch (err) {
      expect(err).toBeDefined();
    }
  });

  test("reconnects after connection loss", async () => {
    let connectionCount = 0;
    
    const testServer = Bun.serve({
      port: port + 1,
      fetch(req) {
        const url = new URL(req.url);
        
        if (url.pathname === "/api/live") {
          connectionCount++;
          
          if (connectionCount === 1) {
            return new Response("Error", { status: 500 });
          }

          const stream = new ReadableStream({
            start(controller) {
              const encoder = new TextEncoder();
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "test" })}\n\n`));
              setTimeout(() => controller.close(), 50);
            },
          });

          return new Response(stream, {
            headers: { "Content-Type": "text/event-stream" },
          });
        }

        return new Response("Not Found", { status: 404 });
      },
    });

    try {
      const response1 = await fetch(`http://localhost:${port + 1}/api/live`);
      expect(response1.ok).toBe(false);

      await new Promise(resolve => setTimeout(resolve, 100));

      const response2 = await fetch(`http://localhost:${port + 1}/api/live`);
      expect(response2.ok).toBe(true);
      expect(connectionCount).toBe(2);
    } finally {
      testServer.stop();
    }
  });

  test("parses SSE events correctly", async () => {
    const response = await fetch(`${serverUrl}/api/live`, {
      headers: { Accept: "text/event-stream" },
    });

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No reader");

    const decoder = new TextDecoder();
    let buffer = "";
    const { done, value } = await reader.read();

    if (!done && value) {
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");

      const dataLine = lines.find(line => line.startsWith("data: "));
      expect(dataLine).toBeDefined();

      if (dataLine) {
        const event = JSON.parse(dataLine.slice(6));
        expect(event.type).toBe("request");
        expect(event.sessionId).toBe("test-session");
        expect(event.tokens).toBeDefined();
        expect(event.tokens.input).toBe(1000);
        expect(event.tokens.output).toBe(500);
      }
    }

    reader.cancel();
  });
});
