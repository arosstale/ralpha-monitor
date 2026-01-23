/**
 * Embedded HTTP server for ralphy-monitor
 * POST /api/ingest - Receive events from token-tracker plugin
 * GET /api/live - SSE stream of events
 * GET /health - Health check
 */

import { eventStore } from "./store";
import type { TrackerEvent } from "./types";

interface ServerOptions {
  port: number;
  hostname?: string;
}

interface ServerInstance {
  stop: () => void;
  port: number;
  url: string;
}

function createSSEStream(): { response: Response; send: (data: TrackerEvent) => void; close: () => void } {
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      controller = null;
    },
  });

  const response = new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*",
    },
  });

  return {
    response,
    send: (data: TrackerEvent) => {
      if (controller) {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {}
      }
    },
    close: () => {
      if (controller) {
        try {
          controller.close();
        } catch {}
      }
    },
  };
}

function isValidEvent(data: unknown): data is TrackerEvent {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, unknown>;
  return typeof obj.type === "string" && typeof obj.sessionId === "string";
}

export function startServer(options: ServerOptions): ServerInstance {
  const { port, hostname = "localhost" } = options;

  const server = Bun.serve({
    port,
    hostname,

    fetch(req) {
      const url = new URL(req.url);

      if (req.method === "OPTIONS") {
        return new Response(null, {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
        });
      }

      if (url.pathname === "/health" && req.method === "GET") {
        return Response.json({
          status: "ok",
          subscribers: eventStore.getSubscriberCount(),
          events: eventStore.getEvents().length,
          timestamp: new Date().toISOString(),
        });
      }

      if (url.pathname === "/api/live" && req.method === "GET") {
        const { response, send, close } = createSSEStream();
        const unsubscribe = eventStore.subscribe(send);

        req.signal.addEventListener("abort", () => {
          unsubscribe();
          close();
        });

        return response;
      }

      if (url.pathname === "/api/ingest" && req.method === "POST") {
        return (async () => {
          try {
            const body = await req.json();

            if (!isValidEvent(body)) {
              return Response.json({ error: "Invalid event format" }, { status: 400 });
            }

            eventStore.addEvent(body);
            return Response.json({ ok: true });
          } catch {
            return Response.json({ error: "Invalid JSON" }, { status: 400 });
          }
        })();
      }

      return Response.json({ error: "Not found" }, { status: 404 });
    },
  });

  const serverUrl = `http://${hostname}:${server.port}`;

  return {
    stop: () => server.stop(),
    port: server.port as number,
    url: serverUrl,
  };
}

export async function isPortAvailable(port: number): Promise<boolean> {
  try {
    const server = Bun.serve({
      port,
      fetch: () => new Response("test"),
    });
    server.stop();
    return true;
  } catch {
    return false;
  }
}

export { eventStore } from "./store";
export type { TrackerEvent } from "./types";
