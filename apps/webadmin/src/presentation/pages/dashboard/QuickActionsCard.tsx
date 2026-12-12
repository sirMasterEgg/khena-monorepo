import type { PermissionCode } from "@khena/shared";
import { Button, Card, type MantineSpacing, SimpleGrid, Text } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "react-router";
import { usePermissions } from "../../hooks/usePermissions";

/** `permission` = izin yang dibutuhkan di halaman tujuan. */
const ACTIONS: { label: string; to: string; permission: PermissionCode }[] = [
  { label: "Add New Product", to: "/products/new", permission: "product.create" },
  { label: "Add New Collection", to: "/collections/new", permission: "collection.create" },
  { label: "View Orders", to: "/orders", permission: "order.read" },
  { label: "Manage Users & Roles", to: "/settings/users", permission: "administrator.read" },
  { label: "Upload Media", to: "/media", permission: "media.create" },
];

interface QuickActionsCardProps {
  mb?: MantineSpacing;
}

export function QuickActionsCard({ mb }: QuickActionsCardProps) {
  const { can } = usePermissions();
  const actions = ACTIONS.filter((action) => can(action.permission));
  if (actions.length === 0) return null;

  return (
    <Card withBorder mb={mb}>
      <Card.Section inheritPadding py="md">
        <Text fw={600}>Quick Action</Text>
      </Card.Section>

      <Card.Section inheritPadding pb="md">
        <SimpleGrid cols={{ base: 1, xs: 2, sm: 3, md: 5 }} spacing="sm">
          {actions.map((action) => (
            <Button
              key={action.label}
              component={Link}
              to={action.to}
              variant="light"
              fullWidth
              justify="space-between"
              rightSection={<IconArrowRight size={16} />}
            >
              {action.label}
            </Button>
          ))}
        </SimpleGrid>
      </Card.Section>
    </Card>
  );
}
