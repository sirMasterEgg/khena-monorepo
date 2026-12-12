import type { StorefrontCache } from "../../src/application/ports/storefront-cache.port";

export class FakeStorefrontCache implements StorefrontCache {
  readonly calls: string[][] = [];

  invalidate(tags: string[]) {
    this.calls.push(tags);
  }
}
