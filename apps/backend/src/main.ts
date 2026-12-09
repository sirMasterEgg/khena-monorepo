import { createContainer } from "./container";
import { loadConfig } from "./infrastructure/config/env";
import { createApp } from "./presentation/http/app";

const config = loadConfig();
const container = await createContainer(config);
await container.startup();

const app = createApp(container).listen(config.port);
container.logger.info({ type: "system", port: config.port }, "server started");

// Tutup rapi: hentikan terima request, lalu tutup pool DB.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    container.logger.info({ type: "system", signal }, "server stopping");
    await app.stop();
    await container.shutdown();
    process.exit(0);
  });
}
