import { BusinessError } from "./errors";
import { BusinessEvents, recordOrderEvent } from "./events";
import { Store } from "./storage";
import type { Order, Product, Status } from "./types";

type CreateOrderInput = Pick<Order, "userId" | "productId" | "quantity">;

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isStatus(value: unknown): value is Status {
  return value === "preparing" || value === "shipped"
    || value === "delivered" || value === "cancelled";
}

function parseInput(input: unknown): CreateOrderInput {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new BusinessError("INVALID_INPUT", 400, "Les champs userId, productId et quantity sont requis.");
  }

  if (!("userId" in input) || !isPositiveInteger(input.userId)
    || !("productId" in input) || !isPositiveInteger(input.productId)
    || !("quantity" in input) || !isPositiveInteger(input.quantity)) {
    throw new BusinessError("INVALID_INPUT", 400, "userId, productId et quantity doivent être des entiers strictement positifs.");
  }

  return { userId: input.userId, productId: input.productId, quantity: input.quantity };
}

export class OrderService {
  private readonly deliveryTimers = new Map<number, NodeJS.Timeout>();

  constructor(
    private readonly store: Store,
    private readonly events: BusinessEvents,
  ) {}

  async create(input: unknown): Promise<Order> {
    const { userId, productId, quantity } = parseInput(input);

    const result = await this.store.update((data) => {
      if (!data.users.some((user) => user.id === userId)) {
        throw new BusinessError("USER_NOT_FOUND", 404, "Client introuvable.");
      }

      const product = data.products.find((item) => item.id === productId);
      if (!product) {
        throw new BusinessError("PRODUCT_NOT_FOUND", 404, "Produit introuvable.");
      }
      if (product.stock < quantity) {
        throw new BusinessError("INSUFFICIENT_STOCK", 409, "Stock insuffisant.");
      }

      const id = data.orders.reduce((max, order) => Math.max(max, order.id), 0) + 1;
      if (!Number.isSafeInteger(id)) {
        throw new BusinessError("ORDER_ID_EXHAUSTED", 500, "Impossible de générer un identifiant de commande.");
      }

      const order: Order = {
        id, userId, productId, quantity,
        status: "preparing",
        createdAt: new Date().toISOString(),
      };

      product.stock -= quantity;
      data.orders.push(order);
      const event = recordOrderEvent(data, "order.created", order);
      return { order, product: { ...product }, event };
    });

    this.events.publish(result.event);
    this.events.publish({ type: "stock.updated", product: result.product });
    return { ...result.order };
  }

  async changeStatus(id: unknown, status: unknown): Promise<Order> {
    if (!isPositiveInteger(id) || !isStatus(status)) {
      throw new BusinessError("INVALID_INPUT", 400, "Identifiant ou statut invalide.");
    }

    const result = await this.store.update((data) => {
      const order = data.orders.find((item) => item.id === id);
      if (!order) {
        throw new BusinessError("ORDER_NOT_FOUND", 404, "Commande introuvable.");
      }

      const allowed = (order.status === "preparing" && (status === "shipped" || status === "cancelled"))
        || (order.status === "shipped" && status === "delivered");
      if (!allowed) {
        throw new BusinessError("INVALID_TRANSITION", 409, "Ce changement de statut n'est pas autorisé.");
      }

      let product: Product | undefined;
      if (status === "cancelled") {
        product = data.products.find((item) => item.id === order.productId);
        if (!product) {
          throw new BusinessError("PRODUCT_NOT_FOUND", 404, "Produit introuvable.");
        }
        product.stock += order.quantity;
      }

      order.status = status;
      let deliveryAt: number | undefined;
      if (status === "shipped") {
        deliveryAt = Date.now() + 20_000;
        data.deliveryDeadlines ??= {};
        data.deliveryDeadlines[id] = deliveryAt;
      } else if (data.deliveryDeadlines) {
        delete data.deliveryDeadlines[id];
      }
      const event = recordOrderEvent(data, status === "cancelled" ? "order.cancelled" : "order.status_changed", order);
      return { order: { ...order }, product: product ? { ...product } : undefined, deliveryAt, event };
    });

    if (result.deliveryAt !== undefined) {
      this.scheduleDelivery(result.order.id, result.deliveryAt);
    } else {
      const timer = this.deliveryTimers.get(result.order.id);
      if (timer) clearTimeout(timer);
      this.deliveryTimers.delete(result.order.id);
    }

    this.events.publish(result.event);
    if (result.product) {
      this.events.publish({ type: "stock.updated", product: result.product });
    }
    return result.order;
  }

  cancel(id: unknown): Promise<Order> {
    return this.changeStatus(id, "cancelled");
  }

  async resumeDeliveries(): Promise<void> {
    const pending = await this.store.update((data) => {
      return data.orders.filter((order) => order.status === "shipped").map((order) => {
        data.deliveryDeadlines ??= {};
        // Compatibilité avec les commandes expédiées avant l'ajout de la livraison automatique.
        const deadline = data.deliveryDeadlines[order.id] ?? Date.now() + 20_000;
        data.deliveryDeadlines[order.id] = deadline;
        return { id: order.id, deadline };
      });
    });
    for (const { id, deadline } of pending) {
      this.scheduleDelivery(id, deadline);
    }
  }

  private scheduleDelivery(id: number, deadline: number): void {
    if (this.deliveryTimers.has(id)) return;

    const timer = setTimeout(() => {
      this.deliveryTimers.delete(id);
      void this.changeStatus(id, "delivered").catch((error: unknown) => {
        // Une livraison manuelle peut avoir terminé la commande entre-temps.
        if (error instanceof BusinessError && error.code === "INVALID_TRANSITION") return;
        console.error(`Impossible de livrer automatiquement la commande ${id} :`, error);
      });
    }, Math.max(0, deadline - Date.now()));

    timer.unref();
    this.deliveryTimers.set(id, timer);
  }
}
