import { test as base } from "@playwright/test";
import { type AppUrls, type ParityTarget, urlsFor } from "./apps";

/** `parityTarget` diisi per project (old/new); `app` menyediakan URL sesuai target. */
export const test = base.extend<{ parityTarget: ParityTarget; app: AppUrls }>({
  parityTarget: ["new", { option: true }],
  app: async ({ parityTarget }, use) => {
    await use(urlsFor(parityTarget));
  },
});

export { expect } from "@playwright/test";
