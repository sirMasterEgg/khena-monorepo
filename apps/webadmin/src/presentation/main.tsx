import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { container } from "../container";
import { SessionBootstrap } from "./app/guards";
import { Providers } from "./app/providers";
import { router } from "./app/router";

// Error global (di luar React) dan promise yang tidak ditangani dicatat sebagai app.error.
window.addEventListener("error", (event) => {
  container.logger.log(
    "app.error",
    { name: event.error?.name ?? "Error", message: String(event.message).slice(0, 200) },
    "error",
  );
});
window.addEventListener("unhandledrejection", (event) => {
  const reason: unknown = event.reason;
  container.logger.log(
    "app.error",
    {
      name: reason instanceof Error ? reason.name : "UnhandledRejection",
      message: String(reason instanceof Error ? reason.message : reason).slice(0, 200),
    },
    "error",
  );
});

const element = document.getElementById("root");
if (!element) throw new Error("Elemen #root tidak ditemukan");

createRoot(element).render(
  <StrictMode>
    <Providers logger={container.logger}>
      <SessionBootstrap>
        <RouterProvider router={router} />
      </SessionBootstrap>
    </Providers>
  </StrictMode>,
);
