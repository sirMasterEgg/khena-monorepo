"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { containerClient } from "@/container.client";
import { codeOf } from "../lib/error-message";

// Setiap mutation WAJIB punya meta.action (nama aksi untuk log).
declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { action: string };
  }
}

function createQueryClient() {
  const logger = containerClient.logger;
  return new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
    queryCache: new QueryCache({
      onError: (error, query) =>
        logger.log(
          "query.failure",
          { queryKey: String(query.queryKey[0]), errorCode: codeOf(error) },
          "warn",
        ),
    }),
    mutationCache: new MutationCache({
      onSuccess: (_d, _v, _c, mutation) => {
        const action = mutation.options.meta?.action;
        if (action) logger.log(`${action}.success`);
      },
      onError: (error, _v, _c, mutation) => {
        const action = mutation.options.meta?.action;
        if (action) logger.log(`${action}.failure`, { errorCode: codeOf(error) }, "warn");
      },
    }),
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  // Error global (di luar React) dan promise yang tidak ditangani dicatat sebagai app.error.
  useEffect(() => {
    const onError = (event: ErrorEvent) =>
      containerClient.logger.log(
        "app.error",
        { name: event.error?.name ?? "Error", message: String(event.message).slice(0, 200) },
        "error",
      );
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      containerClient.logger.log(
        "app.error",
        {
          name: reason instanceof Error ? reason.name : "UnhandledRejection",
          message: String(reason instanceof Error ? reason.message : reason).slice(0, 200),
        },
        "error",
      );
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
