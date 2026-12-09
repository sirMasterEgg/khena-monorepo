import { Elysia } from "elysia";
import type { Container } from "../../../container";
import { errorBody } from "../error-status";
import { setRequestActor } from "../request-state";

/**
 * Guard sesi user webclient (better-auth user). Sengaja terpisah dari guard admin: dua sistem
 * auth berbeda yang tidak berbagi cookie maupun secret. Tanpa CSRF: endpoint publik dilindungi
 * SameSite=lax + CORS + parse json (00 §13 / README instruksi).
 */
export const userSessionPlugin = (c: Container) =>
  new Elysia({ name: "user-session" }).macro({
    /** Wajib login, tanpa sesi → 401. */
    requireUser: (_enabled: true) => ({
      async resolve({ request, status }) {
        const user = await c.auth.userSessions.read(request.headers);
        if (!user) return status(401, errorBody("UNAUTHORIZED", "unauthorized"));
        setRequestActor(request, { kind: "user", id: user.userId });
        return { user };
      },
    }),
    /** Sesi opsional, tidak pernah 401 (guest boleh). */
    optionalUser: (_enabled: true) => ({
      async resolve({ request }) {
        const user = await c.auth.userSessions.read(request.headers);
        if (user) setRequestActor(request, { kind: "user", id: user.userId });
        return { user };
      },
    }),
  });
