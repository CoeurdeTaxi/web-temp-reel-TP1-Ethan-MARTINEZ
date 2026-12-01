import type { Order, Product } from "./types";
import type { StoreData } from "./storage";

export type OrderEvent = {
  id: number;
  type: "order.created" | "order.status_changed" | "order.cancelled";
  order: Order;
};

export type BusinessEvent = OrderEvent | { type: "stock.updated"; product: Product };

export function recordOrderEvent(data: StoreData, type: OrderEvent["type"], order: Order): OrderEvent {
  const history = data.orderEvents ??= [];
  const id = (history[history.length - 1]?.id ?? 0) + 1;
  if (!Number.isSafeInteger(id)) throw new Error("Identifiants d'événements épuisés.");
  const event: OrderEvent = { id, type, order: { ...order } };
  history.push(event);
  return event;
}

type Listener = (event: BusinessEvent) => void;

export class BusinessEvents {
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  publish(event: BusinessEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(structuredClone(event));
      } catch (error: unknown) {
        // Une erreur d'abonné ne doit pas faire échouer une commande déjà enregistrée.
        console.error("Impossible de transmettre un événement :", error);
      }
    }
  }
}
