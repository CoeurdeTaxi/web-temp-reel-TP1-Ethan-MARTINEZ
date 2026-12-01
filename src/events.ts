import type { Order, Product } from "./types";

export type BusinessEvent =
  | { type: "order.created"; order: Order }
  | { type: "order.status_changed"; order: Order }
  | { type: "order.cancelled"; order: Order }
  | { type: "stock.updated"; product: Product };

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
