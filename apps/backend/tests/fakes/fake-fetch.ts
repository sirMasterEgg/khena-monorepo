export interface FetchCall {
  url: string;
  init: RequestInit;
}

/**
 * `fetch` palsu: mencatat panggilan dan menjawab dengan respons (atau error) yang disiapkan, tanpa
 * jaringan. Signal yang sudah abort ditolak seperti fetch asli.
 */
export function fakeFetch(response: Response | Error) {
  const calls: FetchCall[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (init?.signal?.aborted) throw init.signal.reason;
    if (response instanceof Error) throw response;
    return response.clone();
  }) as typeof fetch;
  return { calls, fetchFn };
}
