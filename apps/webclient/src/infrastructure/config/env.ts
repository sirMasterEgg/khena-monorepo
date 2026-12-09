// Satu-satunya tempat membaca process.env (lihat 00 §9).
// Variabel NEXT_PUBLIC_* harus ditulis literal supaya di-inline oleh Next saat build.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL),
  /** URL publik webclient, mis. http://localhost:3000 */
  appUrl: required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL),
};
