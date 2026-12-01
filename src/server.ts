import "dotenv/config";
import { app } from "./app";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT doit être un entier entre 1 et 65535.");
}

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Serveur disponible sur http://localhost:${port}`);
});

server.on("error", (error: Error) => {
  console.error("Impossible de démarrer le serveur :", error.message);
  process.exitCode = 1;
});
