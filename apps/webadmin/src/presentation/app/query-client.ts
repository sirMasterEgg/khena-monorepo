import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import type { ActionLogger } from "../../application/ports/action-logger.port";
import { codeOf } from "../lib/error-message";

// Setiap mutation WAJIB punya meta.action (nama aksi, sama dengan use case backend).
declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { action: string };
  }
}

export function createQueryClient(logger: ActionLogger): QueryClient {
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
      onSuccess: (_data, _vars, _ctx, mutation) => {
        const action = mutation.options.meta?.action;
        if (action) logger.log(`${action}.success`);
      },
      onError: (error, _vars, _ctx, mutation) => {
        const action = mutation.options.meta?.action;
        if (action) logger.log(`${action}.failure`, { errorCode: codeOf(error) }, "warn");
      },
    }),
  });
}
