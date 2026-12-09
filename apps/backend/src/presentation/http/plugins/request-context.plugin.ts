import { Elysia } from "elysia";
import { getRequestState, initRequestState } from "../request-state";

/**
 * Menyiapkan state per request (requestId, waktu mulai, actor) dan memasang
 * header X-Request-Id di setiap response, termasuk response error.
 */
export const requestContextPlugin = () =>
  new Elysia({ name: "request-context" })
    .onRequest(({ request }) => {
      initRequestState(request);
    })
    .onAfterHandle({ as: "global" }, ({ request, set }) => {
      set.headers["x-request-id"] = getRequestState(request).requestId;
    })
    .onError({ as: "global" }, ({ request, set }) => {
      set.headers["x-request-id"] = getRequestState(request).requestId;
    });
