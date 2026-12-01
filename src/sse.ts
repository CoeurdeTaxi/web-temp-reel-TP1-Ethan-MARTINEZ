import type { Response } from "express";
import { BusinessEvents, type BusinessEvent, type OrderEvent } from "./events";
import { BusinessError } from "./errors";

type Replay = {
  lastEventId: number | undefined;
  load: () => Promise<{ history: OrderEvent[]; cursor: number }>;
};

export async function openEventStream(
  response: Response,
  events: BusinessEvents,
  accepts: (event: BusinessEvent) => boolean,
  replay?: Replay,
): Promise<void> {
  if (response.destroyed) return;

  const setHeaders = () => response.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (response.req.method === "HEAD") {
    setHeaders();
    response.end();
    return;
  }

  let closed = false;
  let unsubscribe = () => {};
  let replaying = replay !== undefined;
  let lastSent = replay?.lastEventId ?? 0;
  const queued: BusinessEvent[] = [];

  const cleanup = () => {
    if (closed) return;
    closed = true;
    unsubscribe();
    queued.length = 0;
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
  const send = (event: BusinessEvent) => {
    if (!accepts(event)) return;
    if (event.type !== "stock.updated") {
      if (event.id <= lastSent) return;
      lastSent = event.id;
    }
    const data = event.type === "stock.updated" ? event.product : event.order;
    const id = event.type === "stock.updated" ? "" : `id: ${event.id}\n`;
    write(`${id}event: ${event.type}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  unsubscribe = events.subscribe((event) => {
    if (!accepts(event)) return;
    if (replaying) queued.push(event);
    else send(event);
  });

  try {
    // L'abonnement précède la lecture : les événements survenus pendant le rejeu sont gardés.
    const snapshot = replay ? await replay.load() : undefined;
    if (closed) return;
    if (snapshot && replay?.lastEventId !== undefined && replay.lastEventId > snapshot.cursor) {
      throw new BusinessError("INVALID_EVENT_ID", 400, "Last-Event-ID dépasse l'historique disponible.");
    }

    setHeaders();
    response.flushHeaders();
    write(": connected\n\n");

    if (snapshot) {
      if (replay?.lastEventId === undefined) {
        // Même sans premier événement métier reçu, le navigateur possède un point de reprise.
        lastSent = snapshot.cursor;
        write(`id: ${lastSent}\n\n`);
      } else {
        for (const event of snapshot.history) send(event);
      }
    }
    for (const event of queued) send(event);
    queued.length = 0;
    replaying = false;
  } catch (error: unknown) {
    cleanup();
    throw error;
  }
}
