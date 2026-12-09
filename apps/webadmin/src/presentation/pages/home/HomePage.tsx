import { Card, SimpleGrid, Text, Title } from "@mantine/core";
import { Link } from "react-router";
import { canAny } from "../../../domain/access/permission";
import { NAV_ITEMS } from "../../components/nav-items";
import { useSession } from "../../stores/session.store";

export function HomePage() {
  const me = useSession((state) => state.me);
  const permissions = me?.permissions ?? [];
  const shortcuts = NAV_ITEMS.filter(
    (item) => item.to !== "/" && canAny(permissions, item.permissions),
  );
  return (
    <>
      <Title order={2} mb="xs">
        Halo, {me?.name}
      </Title>
      <Text c="dimmed" mb="lg">
        Pilih menu di samping atau pintasan berikut.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {shortcuts.map((item) => (
          <Card key={item.to} withBorder component={Link} to={item.to}>
            <Text fw={600}>{item.label}</Text>
          </Card>
        ))}
      </SimpleGrid>
    </>
  );
}
