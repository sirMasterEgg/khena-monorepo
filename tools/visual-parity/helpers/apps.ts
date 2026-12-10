export type ParityTarget = "old" | "new";

export interface AppUrls {
  target: ParityTarget;
  /** Origin mock API untuk target ini. */
  apiOrigin: string;
  /** Origin app webadmin (backpanel lama / webadmin baru). */
  appOrigin: string;
  /** Origin app webclient (website lama / webclient baru). */
  clientOrigin: string;
  /** URL halaman webadmin; route lama diterjemahkan ke route baru bila berbeda. */
  webadmin: (oldPath: string) => string;
  /** URL halaman webclient. */
  webclient: (path: string) => string;
}

/** Pemetaan route lama → baru. Instruksi berikutnya menambah baris. Route yang tidak ada = sama. */
export const ROUTE_MAP: Record<string, string> = {
  "/sign-in": "/sign-in",
};

export function urlsFor(target: ParityTarget): AppUrls {
  const old = target === "old";
  const appOrigin = old ? "http://localhost:5273" : "http://localhost:5373";
  const clientOrigin = old ? "http://localhost:3100" : "http://localhost:3200";
  return {
    target,
    apiOrigin: old ? "http://localhost:5998" : "http://localhost:5999",
    appOrigin,
    clientOrigin,
    webadmin: (oldPath) => `${appOrigin}${old ? oldPath : (ROUTE_MAP[oldPath] ?? oldPath)}`,
    webclient: (path) => `${clientOrigin}${path}`,
  };
}
