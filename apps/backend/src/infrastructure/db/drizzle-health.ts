import { sql } from "drizzle-orm";
import type { DatabaseHealth } from "../../application/ports/health.port";
import type { Db } from "./client";

export class DrizzleHealth implements DatabaseHealth {
  constructor(private readonly db: Db) {}

  /** Mengembalikan false (bukan melempar) supaya health endpoint bisa menjawab 503. */
  async ping(): Promise<boolean> {
    try {
      await this.db.execute(sql`select 1`);
      return true;
    } catch {
      return false;
    }
  }
}
