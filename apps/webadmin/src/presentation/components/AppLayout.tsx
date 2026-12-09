import { AppShell, Burger, Button, Group, NavLink, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useEffect } from "react";
import { Link, Outlet, useLocation, useMatches, useNavigate } from "react-router";
import { container } from "../../container";
import { canAny } from "../../domain/access/permission";
import { useSession } from "../stores/session.store";
import { NAV_ITEMS } from "./nav-items";

/** Mencatat page.view dengan POLA route (bukan path berisi id). */
function PageViewLogger() {
  const matches = useMatches();
  const location = useLocation();
  const route = matches.at(-1)?.id ?? location.pathname;
  // biome-ignore lint/correctness/useExhaustiveDependencies: dicatat setiap path berubah
  useEffect(() => {
    container.logger.log("page.view", { route });
  }, [location.pathname, route]);
  return null;
}

export function AppLayout() {
  const [opened, { toggle }] = useDisclosure();
  const me = useSession((state) => state.me);
  const setMe = useSession((state) => state.setMe);
  const location = useLocation();
  const navigate = useNavigate();
  const permissions = me?.permissions ?? [];

  async function signOut() {
    await container.auth.signOut();
    container.logger.log("auth.sign_out");
    setMe(null);
    navigate("/login");
  }

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 240, breakpoint: "sm", collapsed: { mobile: !opened } }}
      padding="md"
    >
      <PageViewLogger />
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group>
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" />
            <Text fw={700}>Khena Admin</Text>
          </Group>
          <Group gap="sm">
            <Text size="sm" data-testid="admin-name">
              {me?.name}
            </Text>
            <Text size="xs" c="dimmed">
              {me?.role.name}
            </Text>
            <Button component={Link} to="/account/password" variant="subtle" size="compact-sm">
              Ganti password
            </Button>
            <Button variant="light" size="compact-sm" onClick={signOut}>
              Keluar
            </Button>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="sm">
        <Stack gap={2}>
          {NAV_ITEMS.filter(
            (item) => item.permissions.length === 0 || canAny(permissions, item.permissions),
          ).map((item) => (
            <NavLink
              key={item.to}
              component={Link}
              to={item.to}
              label={item.label}
              active={
                item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to)
              }
              onClick={() => opened && toggle()}
            />
          ))}
        </Stack>
      </AppShell.Navbar>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
