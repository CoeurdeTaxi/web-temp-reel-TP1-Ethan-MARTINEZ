import express, { type Request, type Response, type NextFunction } from "express";
import path from "node:path";
import { BusinessError } from "./errors";
import { OrderService } from "./orders";
import { createApiRouter } from "./routes";
import { Store } from "./storage";
import { BusinessEvents } from "./events";

export function createApp(store: Store, orders: OrderService, events: BusinessEvents) {
  const app = express();

  app.use(express.json());

  app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.use("/api", createApiRouter(store, orders, events));
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.use((_request, response) => {
    response.status(404).json({ error: { code: "ROUTE_NOT_FOUND", message: "Route introuvable." } });
  });

  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof BusinessError) {
      response.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      return;
    }
    // Erreurs du parseur JSON : corps invalide, trop volumineux ou encodage refusé.
    if (error instanceof Error && "status" in error && typeof error.status === "number"
      && error.status >= 400 && error.status < 500) {
      const code = error.status === 413 ? "PAYLOAD_TOO_LARGE"
        : error.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "INVALID_JSON";
      const message = error.status === 413 ? "Corps de requête trop volumineux (limite : 100 Ko)."
        : error.status === 415 ? "Encodage non pris en charge." : "Corps JSON invalide.";
      response.status(error.status).json({ error: { code, message } });
      return;
    }
    console.error("Erreur du serveur :", error);
    response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Erreur interne du serveur." } });
  });

  return app;
}
