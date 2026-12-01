import type { Response } from "express";
import { BusinessEvents, type BusinessEvent } from "./events";

export function openEventStream(
  response: Response,
  events: BusinessEvents,
  accepts: (event: BusinessEvent) => boolean,
): void {
  if (response.destroyed) return;

  response.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (response.req.method === "HEAD") {
    response.end();
    return;
  }

  let closed = false;
  let unsubscribe = () => {};

  const cleanup = () => {
    if (closed) return;
    closed = true;
    unsubscribe();
    response.off("close", cleanup);
    response.off("error", disconnect);
  };

  const disconnect = () => {
    cleanup();
    response.destroy();
  };

  const write = (message: string) => {
    if (closed) return;
    if (response.destroyed || response.writableEnded) {
      cleanup();
      return;
    }
    try {
      // Fermer un client trop lent pour ne pas accumuler indéfiniment les messages.
      if (!response.write(message)) disconnect();
    } catch {
      disconnect();
    }
  };

  response.once("close", cleanup);
  response.once("error", disconnect);
  unsubscribe = events.subscribe((event) => {
    if (!accepts(event)) return;
    const data = event.type === "stock.updated" ? event.product : event.order;
    write(`event: ${event.type}\ndata: ${JSON.stringify(data)}\n\n`);
  });

  response.flushHeaders();
  write(": connected\n\n");
}
