import type { SessionReader } from "../../src/application/ports/auth-session.port";

/** Mengembalikan `session` yang diset test, tanpa melihat header. */
export class FakeSessionReader<T> implements SessionReader<T> {
  constructor(public session: T | null = null) {}

  async read(): Promise<T | null> {
    return this.session;
  }
}
