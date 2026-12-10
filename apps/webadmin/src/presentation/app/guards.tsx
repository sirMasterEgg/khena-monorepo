import { Center, Loader } from "@mantine/core";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { container, setUnauthorizedHandler } from "../../container";
import { useSession } from "../stores/session.store";

/** Saat app dimuat: cek sesi (getMe), ambil token CSRF, lalu tentukan authenticated/anonymous. */
export function SessionBootstrap({ children }: { children: React.ReactNode }) {
  const status = useSession((state) => state.status);
  const setMe = useSession((state) => state.setMe);

  useEffect(() => {
    // 401 dari API mana pun → sesi berakhir; RequireAuth mengarahkan ke /sign-in.
    setUnauthorizedHandler(() => setMe(null));
    let active = true;
    (async () => {
      try {
        const me = await container.auth.getMe();
        if (me) await container.auth.refreshCsrf();
        if (active) setMe(me);
      } catch {
        if (active) setMe(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [setMe]);

  if (status === "loading") {
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  }
  return <>{children}</>;
}

export function GuestOnly() {
  const status = useSession((state) => state.status);
  const [params] = useSearchParams();
  // Sesi menjadi authenticated saat login selesai: arahkan langsung ke tujuan awal (`next`), bukan
  // ke beranda, supaya tidak berlomba dengan navigasi di halaman login.
  const next = params.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  return status === "authenticated" ? <Navigate to={target} replace /> : <Outlet />;
}

export function RequireAuth() {
  const status = useSession((state) => state.status);
  const location = useLocation();
  if (status !== "authenticated") {
    return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <Outlet />;
}
