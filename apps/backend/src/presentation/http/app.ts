import { cors } from "@elysia/cors";
import { Elysia } from "elysia";
import type { Container } from "../../container";
import { errorHandlerPlugin } from "./plugins/error-handler.plugin";
import { requestContextPlugin } from "./plugins/request-context.plugin";
import { requestLoggerPlugin } from "./plugins/request-logger.plugin";

/**
 * Merakit aplikasi HTTP dari container. Dipakai main.ts (server sungguhan)
 * dan test (container berisi fake). Urutan .use() penting: plugin global dulu,
 * baru controller.
 */
export function createApp(container: Container) {
  const { config, logger } = container;
  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        // Cookie sesi → credentials wajib true → origin wajib eksplisit.
        origin: [config.appPublicUrl, config.adminAppUrl],
        credentials: true,
        methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-Id"],
        exposeHeaders: ["X-Request-Id"],
      }),
    )
    .use(requestContextPlugin())
    .use(requestLoggerPlugin(logger))
    .use(errorHandlerPlugin(logger));
}

export type App = ReturnType<typeof createApp>;
