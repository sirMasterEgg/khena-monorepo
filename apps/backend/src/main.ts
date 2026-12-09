import { Elysia } from "elysia";

// Sementara: diganti composition root di instruksi 03.
new Elysia({ prefix: "/api" })
  .get("/health", () => ({ data: { status: "ok" } }))
  .listen(Number(process.env.PORT ?? 5000));
