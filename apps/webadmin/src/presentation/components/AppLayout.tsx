import {
  ActionIcon,
  AppShell,
  Avatar,
  Badge,
  Divider,
  Group,
  Indicator,
  Menu,
  NavLink,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import {
  IconBell,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconLogout,
  IconUser,
  IconUserShield,
  IconUsers,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useMatches, useNavigate } from "react-router";
import { container } from "../../container";
import { can, canAny } from "../../domain/access/permission";
import { usePendingOrderCount } from "../hooks/orders";
import { useSession } from "../stores/session.store";
import { canSeeNavItem, NAV_SECTIONS, type NavItem } from "./nav-items";
import "./AppLayout.css";

/** Mencatat page.view dengan POLA route (bukan path berisi id). */
function PageViewLogger() {
  const matches = useMatches();
  const location = useLocation();
  const route = matches.at(-1)?.id ?? location.pathname;
  const loggedPath = useRef<string | null>(null);
  useEffect(() => {
    // Sekali per path: dua path berbeda bisa punya pola route yang sama.
    if (loggedPath.current === location.pathname) return;
    loggedPath.current = location.pathname;
    container.logger.log("page.view", { route });
  }, [location.pathname, route]);
  return null;
}

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpened, { toggle: toggleMobile }] = useDisclosure();
  const [desktopOpened, { toggle: toggleDesktop }] = useDisclosure(true);

  const me = useSession((state) => state.me);
  const setMe = useSession((state) => state.setMe);
  const pendingOrders = usePendingOrderCount();
  const permissions = me?.permissions ?? [];
  const admin = me ? { name: me.name, email: me.email, role: me.role.name } : null;

  // "Users and Roles" membuka tab pertama yang boleh dilihat; tanpa keduanya, item tidak ada.
  const canOpenUsersAndRoles = canAny(permissions, ["administrator.read", "role.read"]);
  const usersAndRolesPath = can(permissions, "administrator.read")
    ? "/settings/users"
    : "/settings/roles";

  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);

  // Logout idempotent: apa pun hasilnya, bersihkan sesi lokal & keluar.
  async function logout() {
    setLoggingOut(true);
    try {
      await container.auth.signOut();
    } catch {
      // sesi lokal tetap dibersihkan
    } finally {
      container.logger.log("auth.sign_out");
      setMe(null);
      queryClient.clear();
      navigate("/sign-in");
      setLoggingOut(false);
    }
  }

  const pathMatches = (path: string) =>
    path === "/"
      ? location.pathname === "/"
      : location.pathname === path || location.pathname.startsWith(`${path}/`);
  // Item dengan path lebih spesifik (mis. /jobs/references) mengalahkan induknya (/jobs).
  const isActive = (path: string) =>
    pathMatches(path) &&
    !NAV_SECTIONS.some((section) =>
      section.items.some((item) => item.path.startsWith(`${path}/`) && pathMatches(item.path)),
    );

  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => canSeeNavItem(item, permissions)),
  })).filter((section) => section.items.length > 0);

  const badgeOf = (item: NavItem): string | undefined =>
    item.path === "/orders" && pendingOrders > 0 ? String(pendingOrders) : undefined;

  return (
    <AppShell
      layout="alt"
      header={{ height: 70 }}
      navbar={{
        width: 265,
        breakpoint: "sm",
        collapsed: { mobile: !mobileOpened, desktop: !desktopOpened },
      }}
      padding="md"
      footer={{ height: 30 }}
    >
      <AppShell.Navbar p="md">
        <Stack gap="lg" h="100%">
          {/* Logo */}
          <Title order={2} display="flex" style={{ alignItems: "center" }} py="xs">
            KHENA
          </Title>

          {/* Navigation items */}
          <Stack
            gap={0}
            style={{
              flex: 1,
              overflow: "auto",
            }}
          >
            {sections.map((section) => (
              <Stack key={section.group || "primary-nav"} gap={0} mb={section.group ? "md" : 0}>
                {section.group && (
                  <Text size="xs" fw={600} c="dimmed" mb="sm" mt="md">
                    {section.group}
                  </Text>
                )}
                {section.items.map((item: NavItem) => (
                  <NavLink
                    key={item.path}
                    component={Link}
                    to={item.path}
                    label={item.label}
                    leftSection={<item.icon size={18} />}
                    rightSection={
                      badgeOf(item) ? (
                        <Badge size="sm" variant="light">
                          {badgeOf(item)}
                        </Badge>
                      ) : null
                    }
                    active={isActive(item.path)}
                    style={{ borderRadius: "8px", marginBottom: "4px" }}
                  />
                ))}
              </Stack>
            ))}
          </Stack>
        </Stack>
      </AppShell.Navbar>
      <AppShell.Header p="md" display="flex" style={{ alignItems: "center" }}>
        <Group justify="space-between" style={{ flex: 1 }}>
          {/* Sidebar toggle */}
          <ActionIcon
            variant="subtle"
            color="gray"
            size="lg"
            onClick={toggleMobile}
            hiddenFrom="sm"
            aria-label="Toggle sidebar"
          >
            {mobileOpened ? <IconChevronLeft size={20} /> : <IconChevronRight size={20} />}
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="lg"
            onClick={toggleDesktop}
            visibleFrom="sm"
            aria-label="Toggle sidebar"
          >
            {desktopOpened ? <IconChevronLeft size={20} /> : <IconChevronRight size={20} />}
          </ActionIcon>

          <Group gap="lg">
            {/* Notification bell */}
            <Indicator color="red" size={8}>
              <ActionIcon variant="light" size="lg">
                <IconBell size={20} />
              </ActionIcon>
            </Indicator>

            <Divider size="sm" orientation="vertical" />

            {/* User menu */}
            <Menu position="bottom-end">
              <Menu.Target>
                <Group gap="xs" style={{ cursor: "pointer" }}>
                  <Avatar size="sm" color="blue">
                    {admin?.name?.charAt(0).toUpperCase() ?? "A"}
                  </Avatar>
                  <Stack gap={0}>
                    <Text size="sm" fw={500} data-testid="admin-name">
                      {admin?.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {admin?.email} &bull; {admin?.role ?? "-"}
                    </Text>
                  </Stack>

                  <IconChevronDown size={16} />
                </Group>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>
                  <Text c="black" fw={500} size="sm">
                    {admin?.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {admin?.email}
                  </Text>
                  <Badge leftSection={<IconUserShield size={14} />} variant="light" mt={6}>
                    {admin?.role ?? "-"}
                  </Badge>
                </Menu.Label>
                <Menu.Divider />
                <Menu.Item
                  leftSection={<IconUser size={14} />}
                  onClick={() => navigate("/profile")}
                >
                  Profile
                </Menu.Item>
                {canOpenUsersAndRoles && (
                  <Menu.Item
                    leftSection={<IconUsers size={14} />}
                    onClick={() => navigate(usersAndRolesPath)}
                  >
                    Users and Roles
                  </Menu.Item>
                )}
                <Menu.Item
                  leftSection={<IconLogout size={14} />}
                  onClick={logout}
                  disabled={loggingOut}
                  color="red"
                >
                  Logout
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <PageViewLogger />
        <Outlet />
      </AppShell.Main>

      <AppShell.Footer>
        <Text
          size="xs"
          c="dimmed"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
          }}
          ta="center"
        >
          © 2026 Khena Living. All rights reserved.
        </Text>
      </AppShell.Footer>
    </AppShell>
  );
}
