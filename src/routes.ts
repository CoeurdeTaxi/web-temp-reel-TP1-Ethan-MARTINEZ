import { Router, type Request, type Response, type NextFunction } from "express";
import { BusinessError } from "./errors";
import { OrderService } from "./orders";
import { Store } from "./storage";
import { BusinessEvents } from "./events";
import { openEventStream } from "./sse";

function parseId(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new BusinessError("INVALID_INPUT", 400, "L'identifiant doit être un entier strictement positif.");
  }
  return Number(value);
}

function requireJson(request: Request, _response: Response, next: NextFunction): void {
  if (!request.is("application/json")) {
    throw new BusinessError("UNSUPPORTED_MEDIA_TYPE", 415, "Utiliser Content-Type: application/json.");
  }
  next();
}

export function createApiRouter(store: Store, orders: OrderService, events: BusinessEvents): Router {
  const router = Router();

  router.get("/events", async (_request, response) => {
    await openEventStream(response, events, () => true);
  });

  router.get("/products/events", async (_request, response) => {
    await openEventStream(response, events, (event) => event.type === "stock.updated");
  });

  router.get("/orders/:id/events", async (request, response) => {
    const id = parseId(request.params.id);
    const header = request.get("Last-Event-ID");
    if (header !== undefined && (!/^(0|[1-9]\d*)$/.test(header) || !Number.isSafeInteger(Number(header)))) {
      throw new BusinessError("INVALID_EVENT_ID", 400, "Last-Event-ID doit être un entier positif ou nul.");
    }
    const exists = (await store.read()).orders.some((order) => order.id === id);
    if (!exists) throw new BusinessError("ORDER_NOT_FOUND", 404, "Commande introuvable.");
    await openEventStream(response, events, (event) => event.type !== "stock.updated" && event.order.id === id, {
      lastEventId: header === undefined ? undefined : Number(header),
      load: async () => {
        const history = (await store.read()).orderEvents ?? [];
        return { history, cursor: history[history.length - 1]?.id ?? 0 };
      },
    });
  });

  router.get("/users", async (_request, response) => {
    response.json((await store.read()).users);
  });

  router.get("/products", async (_request, response) => {
    response.json((await store.read()).products);
  });

  router.get("/orders", async (_request, response) => {
    response.json((await store.read()).orders);
  });

  router.get("/orders/:id", async (request, response) => {
    const id = parseId(request.params.id);
    const order = (await store.read()).orders.find((item) => item.id === id);
    if (!order) throw new BusinessError("ORDER_NOT_FOUND", 404, "Commande introuvable.");
    response.json(order);
  });

  router.post("/orders", requireJson, async (request, response) => {
    const body: unknown = request.body;
    const order = await orders.create(body);
    response.status(201).location(`/api/orders/${order.id}`).json(order);
  });

  router.patch("/orders/:id/status", requireJson, async (request, response) => {
    const id = parseId(request.params.id);
    const body: unknown = request.body;
    if (typeof body !== "object" || body === null || Array.isArray(body) || !("status" in body)) {
      throw new BusinessError("INVALID_INPUT", 400, "Le champ status est requis.");
    }
    response.json(await orders.changeStatus(id, body.status));
  });

  router.post("/orders/:id/cancel", async (request, response) => {
    response.json(await orders.cancel(parseId(request.params.id)));
  });

  return router;
}
