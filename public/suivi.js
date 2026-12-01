"use strict";

const id = new URLSearchParams(window.location.search).get("id");
const validId = id !== null && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
const title = document.getElementById("title");
const connection = document.getElementById("connection");
const details = document.getElementById("details");
const errorBox = document.getElementById("error");
const retry = document.getElementById("retry");
const labels = {
  preparing: ["En préparation", "Nous préparons votre commande."],
  shipped: ["Expédiée", "Votre commande est en route."],
  delivered: ["Livrée", "Votre commande a été livrée. Merci pour votre achat !"],
  cancelled: ["Annulée", "Votre commande a été annulée."],
};

let source = null;
let controller = null;
let session = 0;
let revision = 0;

function setConnection(text, state = "") {
  connection.textContent = text;
  connection.dataset.state = state;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  retry.hidden = false;
}

function render(order) {
  if (order.id !== Number(id) || !Object.hasOwn(labels, order.status)) {
    throw new Error("Les données de la commande sont invalides.");
  }
  revision += 1;
  const [label, description] = labels[order.status];
  title.textContent = `Commande n° ${order.id}`;
  document.title = `Commande n° ${order.id} — Suivi`;
  document.getElementById("status").textContent = label;
  document.getElementById("description").textContent = description;
  document.querySelector(".status-panel").dataset.status = order.status;
  document.getElementById("product").textContent = `N° ${order.productId}`;
  document.getElementById("quantity").textContent = String(order.quantity);
  document.getElementById("created-at").textContent = new Date(order.createdAt).toLocaleString("fr-FR");

  const progress = document.getElementById("progress");
  progress.hidden = order.status === "cancelled";
  const current = ["preparing", "shipped", "delivered"].indexOf(order.status);
  progress.querySelectorAll("li").forEach((step, index) => {
    step.dataset.complete = String(index <= current);
    if (index === current) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });
  details.hidden = false;
  errorBox.hidden = true;
  retry.hidden = true;
}

async function loadOrder(signal) {
  const response = await fetch(`/api/orders/${id}`, { signal, cache: "no-store" });
  if (!response.ok) {
    throw new Error(response.status === 404 ? "Cette commande est introuvable. Vérifiez son numéro."
      : "Impossible de charger la commande. Réessayez dans quelques instants.");
  }
  return response.json();
}

function stop() {
  session += 1;
  source?.close();
  source = null;
  controller?.abort();
  controller = null;
}

async function start() {
  stop();
  if (!validId) {
    setConnection("Indisponible");
    showError("Indiquez un numéro de commande valide depuis la page d'accueil.");
    retry.hidden = true;
    return;
  }

  const currentSession = session;
  controller = new AbortController();
  const signal = controller.signal;
  revision = 0;
  errorBox.hidden = true;
  retry.hidden = true;
  setConnection("Chargement…");

  try {
    const order = await loadOrder(signal);
    if (currentSession !== session) return;
    render(order);
    setConnection("Connexion…");
    source = new EventSource(`/api/orders/${id}/events`);

    source.addEventListener("open", async () => {
      if (currentSession !== session) return;
      setConnection("En direct", "live");
      // Relire après l'ouverture du flux couvre le délai entre le chargement et l'abonnement.
      // Un événement reçu pendant cette lecture reste prioritaire sur la réponse HTTP.
      const beforeLoad = revision;
      try {
        const latest = await loadOrder(signal);
        if (currentSession === session && revision === beforeLoad) render(latest);
      } catch (error) {
        if (currentSession === session && error.name !== "AbortError") {
          showError(error.message || "Impossible d'actualiser la commande.");
        }
      }
    });

    for (const name of ["order.created", "order.status_changed", "order.cancelled"]) {
      source.addEventListener(name, (event) => {
        if (currentSession !== session) return;
        try {
          render(JSON.parse(event.data));
        } catch {
          showError("Impossible de lire la mise à jour. Réessayez.");
        }
      });
    }

    source.addEventListener("error", () => {
      if (currentSession === session) setConnection("Reconnexion en cours…", "warning");
    });
  } catch (error) {
    if (currentSession !== session || error.name === "AbortError") return;
    details.hidden = true;
    setConnection("Indisponible");
    showError(error.message || "Impossible de charger la commande.");
  }
}

retry.addEventListener("click", start);
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", (event) => { if (event.persisted) void start(); });
void start();
