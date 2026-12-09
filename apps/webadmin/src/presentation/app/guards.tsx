import { Center, Loader } from "@mantine/core";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { container, setUnauthorizedHandler } from "../../container";
import { useSession } from "../stores/session.store";

/** Saat app dimuat: cek sesi (getMe), ambil token CSRF, lalu tentukan authenticated/anonymous. */
export function SessionBootstrap({ children }: { children: React.ReactNode }) {
  const status = useSession((state) => state.status);
  const setMe = useSession((state) => state.setMe);

  useEffect(() => {
    // 401 dari API mana pun → sesi berakhir; RequireAuth mengarahkan ke /login.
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
  return status === "authenticated" ? <Navigate to="/" replace /> : <Outlet />;
}

export function RequireAuth() {
  const status = useSession((state) => state.status);
  const location = useLocation();
  if (status !== "authenticated") {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <Outlet />;
}
