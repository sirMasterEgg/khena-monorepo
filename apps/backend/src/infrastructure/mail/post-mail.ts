import { MailDeliveryError, type MailProvider } from "./mail-delivery-error";

/**
 * Satu request kirim email ke HTTP API penyedia. Body request dan respons tidak dicatat maupun
 * disertakan di error, karena keduanya bisa memuat alamat penerima atau tautan reset.
 */
export async function postMail(request: {
  provider: MailProvider;
  url: string;
  token: string;
  body: object;
  timeoutMs: number;
  fetchFn: typeof fetch;
}): Promise<{ status: number; data: unknown }> {
  const { provider, url, token, body, timeoutMs, fetchFn } = request;
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new MailDeliveryError(provider);
  }
  if (!response.ok) throw new MailDeliveryError(provider, response.status);
  const data: unknown = await response.json().catch(() => null);
  return { status: response.status, data };
}
