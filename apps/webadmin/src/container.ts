// Composition root: satu-satunya tempat adapter infrastructure dibuat dan dirangkai.
import { BetterAuthAdminGateway } from "./infrastructure/auth/better-auth-admin-gateway";
import { HttpActionLogger } from "./infrastructure/logging/http-action-logger";

export { setUnauthorizedHandler } from "./infrastructure/http/api-client";

export const container = {
  logger: new HttpActionLogger(),
  auth: new BetterAuthAdminGateway(),
};
