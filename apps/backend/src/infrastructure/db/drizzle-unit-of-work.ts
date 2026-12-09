import type { Repositories, UnitOfWork } from "../../application/ports/unit-of-work.port";
import type { Db } from "./client";
import { createRepositories } from "./repositories";

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Db) {}

  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(createRepositories(tx)));
  }
}
