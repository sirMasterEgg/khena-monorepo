// Satu-satunya tempat membaca import.meta.env (lihat 00 §9).
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("VITE_API_BASE_URL", import.meta.env.VITE_API_BASE_URL),
};
