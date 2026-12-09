import type { PasswordHasher } from "../../src/application/ports/password-hasher.port";

export class FakePasswordHasher implements PasswordHasher {
  async hash(password: string) {
    return `hashed:${password}`;
  }

  async verify(data: { hash: string; password: string }) {
    return data.hash === `hashed:${data.password}`;
  }
}
