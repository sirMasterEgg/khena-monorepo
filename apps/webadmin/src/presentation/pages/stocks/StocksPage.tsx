import { Anchor, Breadcrumbs, Button, Container, Grid, Group } from "@mantine/core";
import {
  IconAlertTriangle,
  IconClock,
  IconDownload,
  IconFileImport,
  IconStack2,
  IconTrendingDown,
} from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import { useDownloadStockExample, useStockStats } from "@/presentation/hooks/stocks";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { BulkUpdateCard } from "./BulkUpdateCard";
import { ImportStockCsvModal } from "./ImportStockCsvModal";
import { RecentActivityCard } from "./RecentActivityCard";
import { ReorderListCard } from "./ReorderListCard";
import { SingleSkuAdjustCard } from "./SingleSkuAdjustCard";

export function StocksPage() {
  usePageTitle("Stocks");
  const navigate = useNavigate();

  const [importOpened, setImportOpened] = useState(false);

  const statsQuery = useStockStats();
  const stats = statsQuery.data;

  const downloadTemplateMutation = useDownloadStockExample();
  const downloadTemplate = () =>
    downloadTemplateMutation.mutate(undefined, {
      onSuccess: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      },
      // Body error blob sudah di-parse interceptor menjadi AppError.
      onError: (err) => notify.error(errorMessage(err)),
    });

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/stocks")}>
          Stocks
        </Anchor>
      </Breadcrumbs>

      <PageHeader
        title="Stocks"
        subtitle="Update stock via file import or manual adjustment. Every change is logged."
        actions={
          <Group>
            <Button
              variant="default"
              leftSection={<IconDownload size={16} />}
              loading={downloadTemplateMutation.isPending}
              onClick={downloadTemplate}
            >
              Download template
            </Button>
            <IfCan code="stock.create">
              <Button
                variant="filled"
                leftSection={<IconFileImport size={16} />}
                onClick={() => setImportOpened(true)}
              >
                Import CSV
              </Button>
            </IfCan>
          </Group>
        }
      />

      {/* Stat cards — dari GET /stocks/stats. "—" selagi loading/gagal. */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Total Inventory"
            value={stats?.totalInventory ?? "—"}
            subtitle={`across all products`}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconAlertTriangle size={20} />}
            label="Variants out of stock"
            value={stats?.totalOutOfStock ?? "—"}
            subtitle="need restock"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconTrendingDown size={20} />}
            label="Variants running low"
            value={stats?.totalRunningLow ?? "—"}
            subtitle="below reorder point"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconClock size={20} />}
            label="Updates Today"
            value={stats?.totalUpdatesToday ?? "—"}
            subtitle="stock changes today"
          />
        </Grid.Col>
      </Grid>

      {/* Editor grid */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <IfCan code="stock.create">
            <SingleSkuAdjustCard />
          </IfCan>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <IfCan code="stock.create">
            <BulkUpdateCard
              onOpenImport={() => setImportOpened(true)}
              onDownloadTemplate={downloadTemplate}
              downloadingTemplate={downloadTemplateMutation.isPending}
            />
          </IfCan>
        </Grid.Col>
      </Grid>

      {/* Reorder list (kondisional — komponen mengembalikan null bila kosong) */}
      <ReorderListCard />

      {/* Recent activity */}
      <RecentActivityCard />

      <ImportStockCsvModal opened={importOpened} onClose={() => setImportOpened(false)} />
    </Container>
  );
}
