import { useLocation, useNavigate } from "react-router";

/** "Go Back": mundur di riwayat app, atau ke beranda kalau tidak ada riwayat. */
export function useGoBack() {
  const navigate = useNavigate();
  const location = useLocation();
  // key "default" = halaman pertama yang dibuka, belum ada riwayat di dalam app.
  return () => (location.key !== "default" ? navigate(-1) : navigate("/"));
}
