import express from "express";
import path from "node:path";

export const app = express();

app.use(express.json());

app.get("/health", (_request, response) => {
  response.status(200).json({ status: "ok" });
});

app.use(express.static(path.join(__dirname, "..", "public")));
