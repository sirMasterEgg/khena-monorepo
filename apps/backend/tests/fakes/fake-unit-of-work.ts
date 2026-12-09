import type { Repositories, UnitOfWork } from "../../src/application/ports/unit-of-work.port";

/**
 * Tidak ada rollback: test rollback dilakukan di integration test dengan database sungguhan.
 */
export class FakeUnitOfWork implements UnitOfWork {
  constructor(private readonly repos: Repositories = {}) {}

  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return work(this.repos);
  }
}
