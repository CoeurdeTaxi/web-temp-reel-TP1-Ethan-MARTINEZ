import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Config, JsonDB } from "node-json-db";
import type { Order, Product, User } from "./types";
import type { OrderEvent } from "./events";

export type StoreData = {
  users: User[];
  products: Product[];
  orders: Order[];
  deliveryDeadlines?: Record<string, number>;
  orderEvents?: OrderEvent[];
};

const initialData: StoreData = {
  users: [
    { id: 1, name: "Alice Martin", username: "alice", email: "alice@example.com" },
    { id: 2, name: "Lucas Bernard", username: "lucas", email: "lucas@example.com" },
  ],
  products: [
    { id: 1, name: "Clavier", stock: 10 },
    { id: 2, name: "Souris", stock: 15 },
    { id: 3, name: "Écran", stock: 5 },
  ],
  orders: [],
};

export class Store {
  private pendingWrite: Promise<void> = Promise.resolve();

  private constructor(private readonly db: JsonDB) {}

  static async open(filename: string): Promise<Store> {
    await mkdir(path.dirname(filename), { recursive: true });
    const db = new JsonDB(new Config(filename, true, true, "/", true));

    // Une collection existante, même vide, doit être conservée.
    for (const key of ["users", "products", "orders"] as const) {
      if (!(await db.exists(`/${key}`))) {
        await db.push(`/${key}`, structuredClone(initialData[key]));
      }
    }

    return new Store(db);
  }

  async read(): Promise<StoreData> {
    await this.pendingWrite;
    return this.snapshot();
  }

  // Sérialiser les modifications pour éviter que deux opérations écrasent leurs données.
  update<T>(change: (data: StoreData) => T): Promise<T> {
    const operation = this.pendingWrite.then(async () => {
      const data = await this.snapshot();
      const previous = structuredClone(data);
      const result = change(data);
      try {
        await this.db.push("/", data, true);
      } catch (error: unknown) {
        this.db.resetData(previous);
        throw error;
      }
      return result;
    });

    this.pendingWrite = operation.then(() => undefined, () => undefined);
    return operation;
  }

  private async snapshot(): Promise<StoreData> {
    const data = structuredClone(await this.db.getObject<StoreData>("/"));
    // JsonDB convertit les dates ISO en Date à la lecture ; le sujet exige une chaîne.
    for (const order of [...data.orders, ...(data.orderEvents ?? []).map((event) => event.order)]) {
      const createdAt: unknown = order.createdAt;
      if (createdAt instanceof Date) order.createdAt = createdAt.toISOString();
    }
    return data;
  }
}
