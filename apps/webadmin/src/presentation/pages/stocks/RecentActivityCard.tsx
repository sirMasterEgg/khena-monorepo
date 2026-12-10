import { Anchor, Card, Center, Group, Loader, Text, Title } from "@mantine/core";
import { useState } from "react";
import { useStockActivity } from "@/presentation/hooks/stocks";
import { errorMessage } from "@/presentation/lib/error-message";
import { StockActivityModal } from "./StockActivityModal";
import { StockActivityTable } from "./StockActivityTable";

export function RecentActivityCard() {
  const [modalOpened, setModalOpened] = useState(false);

  const { data, isLoading, isError, error } = useStockActivity({ page: 1, limit: 5 });

  const items = data?.data ?? [];
  const total = data?.meta.total ?? 0;

  return (
    <Card withBorder>
      <Group justify="space-between" mb="md">
        <Title order={4}>Recent activity</Title>
        {total > 5 && (
          <Anchor size="sm" onClick={() => setModalOpened(true)} component="button" type="button">
            View all ({total})
          </Anchor>
        )}
      </Group>

      {isLoading ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : isError ? (
        <Text c="red" ta="center" py="xl">
          {errorMessage(error)}
        </Text>
      ) : (
        <StockActivityTable items={items} />
      )}

      <StockActivityModal opened={modalOpened} onClose={() => setModalOpened(false)} />
    </Card>
  );
}
