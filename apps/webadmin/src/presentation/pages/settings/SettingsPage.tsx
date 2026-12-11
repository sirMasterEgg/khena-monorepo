import type { PermissionCode } from "@khena/shared";
import { Badge, Button, Container, Tabs } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { PageHeader } from "../../components/PageHeader";
import { useAdministrators, useRoles } from "../../hooks/access";
import { usePageTitle } from "../../hooks/usePageTitle";
import { usePermissions } from "../../hooks/usePermissions";
import { ComingSoonPanel } from "../placeholder/ComingSoonPanel";
import { RolesTab } from "./users/RolesTab";
import { UsersTab } from "./users/UsersTab";

interface SettingsTab {
  value: string;
  label: string;
  /** Tidak ada = semua admin yang login. */
  permission?: PermissionCode;
}

const SETTINGS_TABS: SettingsTab[] = [
  { value: "general", label: "General" },
  { value: "payments", label: "Payments" },
  { value: "integrations", label: "Integrations" },
  { value: "shipping", label: "Shipping & Returns" },
  { value: "users", label: "Users", permission: "administrator.read" },
  { value: "roles", label: "Roles", permission: "role.read" },
];

function countBadge(total: number | undefined) {
  return total === undefined ? undefined : (
    <Badge size="sm" variant="light">
      {total}
    </Badge>
  );
}

/** Satu halaman untuk semua pengaturan (K36). Permission diperiksa per tab, bukan di route. */
export function SettingsPage() {
  const { can } = usePermissions();
  const navigate = useNavigate();
  const { tab: tabParam } = useParams();
  const active = SETTINGS_TABS.find((item) => item.value === tabParam);
  usePageTitle(active?.label ?? "Settings");

  const [userFormOpened, setUserFormOpened] = useState(false);
  const [roleFormOpened, setRoleFormOpened] = useState(false);

  const canSee = (item: SettingsTab) => !item.permission || can(item.permission);
  const usersTotal = useAdministrators(
    { page: 1, limit: 1 },
    { enabled: can("administrator.read") },
  ).data?.meta.total;
  const rolesTotal = useRoles({ page: 1, limit: 1 }, { enabled: can("role.read") }).data?.meta
    .total;

  if (!active) return <Navigate to="/settings/general" replace />;
  if (!canSee(active)) return <Navigate to="/forbidden" replace />;

  const canAddUser = can("administrator.create") && can("role.read");
  const canAddRole = can("role.create");

  const actions =
    active.value === "users" && canAddUser ? (
      <Button leftSection={<IconPlus size={16} />} onClick={() => setUserFormOpened(true)}>
        Add User
      </Button>
    ) : active.value === "roles" && canAddRole ? (
      <Button leftSection={<IconPlus size={16} />} onClick={() => setRoleFormOpened(true)}>
        Add Role
      </Button>
    ) : undefined;

  const badges: Record<string, number | undefined> = { users: usersTotal, roles: rolesTotal };

  const panel = (value: string) => {
    if (value === "users") {
      return <UsersTab formOpened={userFormOpened} onFormOpenedChange={setUserFormOpened} />;
    }
    if (value === "roles") {
      return <RolesTab formOpened={roleFormOpened} onFormOpenedChange={setRoleFormOpened} />;
    }
    return <ComingSoonPanel />;
  };

  return (
    <Container size="xl">
      <PageHeader
        title="Settings"
        subtitle="Manage store settings, users, and roles"
        actions={actions}
      />

      {/* Panel tidak aktif tidak dirender, supaya tab lain tidak ikut memuat data admin/role. */}
      <Tabs
        value={active.value}
        onChange={(value) => value && navigate(`/settings/${value}`)}
        keepMounted={false}
      >
        <Tabs.List mb="md">
          {SETTINGS_TABS.filter(canSee).map((item) => (
            <Tabs.Tab
              key={item.value}
              value={item.value}
              rightSection={countBadge(badges[item.value])}
            >
              {item.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        {SETTINGS_TABS.filter(canSee).map((item) => (
          <Tabs.Panel key={item.value} value={item.value}>
            {panel(item.value)}
          </Tabs.Panel>
        ))}
      </Tabs>
    </Container>
  );
}
