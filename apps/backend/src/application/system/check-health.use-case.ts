import type { DatabaseHealth } from "../ports/health.port";
import type { UseCase } from "../shared/use-case";

export interface HealthResult {
  status: "ok" | "degraded";
  database: boolean;
}

export class CheckHealthUseCase implements UseCase<void, HealthResult> {
  readonly name = "system.health.check";

  constructor(private readonly deps: { database: DatabaseHealth }) {}

  async execute(): Promise<HealthResult> {
    const database = await this.deps.database.ping();
    return { status: database ? "ok" : "degraded", database };
  }
}
