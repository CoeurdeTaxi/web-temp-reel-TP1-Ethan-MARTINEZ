import "dotenv/config";
import { app } from "./app";
import { Store } from "./storage";
import { BusinessEvents } from "./events";
import { OrderService } from "./orders";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT doit être un entier entre 1 et 65535.");
}

async function start(): Promise<void> {
  const store = await Store.open(process.env.DB_FILE ?? "data/database.json");
  app.locals.store = store;
  const events = new BusinessEvents();
  app.locals.events = events;
  app.locals.orders = new OrderService(store, events);

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Serveur disponible sur http://localhost:${port}`);
  });

  server.on("error", (error: Error) => {
    console.error("Impossible de démarrer le serveur :", error.message);
    process.exitCode = 1;
  });
}

start().catch((error: unknown) => {
  console.error("Impossible d'initialiser le serveur :", error);
  process.exitCode = 1;
});
