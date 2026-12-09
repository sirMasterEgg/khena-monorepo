import type { IdGenerator } from "../../src/application/ports/id-generator.port";

/** Menghasilkan "id-1", "id-2", ... supaya test deterministik. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  next(): string {
    this.counter += 1;
    return `id-${this.counter}`;
  }
}
