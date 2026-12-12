import { Anchor, Breadcrumbs, Button, Container, Grid, Group, Menu } from "@mantine/core";
import {
  IconBarcode,
  IconChevronDown,
  IconCoin,
  IconDownload,
  IconFileImport,
  IconPlus,
  IconShoppingCart,
} from "@tabler/icons-react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import {
  useDownloadMarketplaceTemplate,
  useImportMarketplaceCsv,
  useMarketplaceStats,
} from "@/presentation/hooks/order-channels";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { formatCurrency as formatIDR } from "@/presentation/pages/customers/format";
import { ChannelCard } from "./ChannelCard";
import { HowItWorksCard } from "./HowItWorksCard";
import { LogOrderModal } from "./LogOrderModal";
import { MarketplaceOrdersCard } from "./MarketplaceOrdersCard";
import { MARKETPLACE_CHANNELS, normalizeChannel } from "./marketplaceChannels";

/** Nilai sah — lihat MarketplaceOrdersCard.tsx:134-136. */
const CHANNEL_VALUES = ["all", "tokopedia", "shopee"];

export function MarketplacesPage() {
  usePageTitle("Marketplaces");
  const navigate = useNavigate();
  const { can } = usePermissions();

  const canRead = can("marketplace.read");

  const [filters, setFilters] = useFilterParams({ channel: "all" });
  // Aturan 2.5 — user bisa mengetik ?channel=ngawur di address bar.
  const tab = CHANNEL_VALUES.includes(filters.channel) ? filters.channel : "all";
  const [logOpened, setLogOpened] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const statsQuery = useMarketplaceStats();
  const stats = canRead ? statsQuery.data : undefined;

  // Error body blob sudah di-parse interceptor menjadi AppError.
  const templateMutation = useDownloadMarketplaceTemplate();
  const downloadTemplateMutation = {
    isPending: templateMutation.isPending,
    mutate: () =>
      templateMutation.mutate(undefined, {
        onSuccess: ({ blob, filename }) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
        },
        onError: (err) => notify.error(errorMessage(err)),
      }),
  };

  // Cache marketplace, stok, dan produk di-refresh oleh hook.
  const importCsv = useImportMarketplaceCsv();
  const importMutation = {
    mutate: (file: File) =>
      importCsv.mutate(file, {
        onSuccess: (data) => {
          // HTTP 200 TIDAK berarti semua baris berhasil (partial success).
          if (data.failedCount > 0) {
            notify.error(
              `${data.successCount} rows succeeded, ${data.failedCount} failed out of ${data.total}.`,
              "Import partially completed",
            );
          } else {
            notify.success(`${data.successCount} rows imported.`);
          }
        },
        onError: (err) => notify.error(errorMessage(err)),
      }),
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset value SEKARANG juga, supaya memilih file yang SAMA dua kali
    // tetap memicu event change.
    e.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      notify.error("File must have a .csv extension");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify.error("Maximum file size is 10 MB");
      return;
    }
    importMutation.mutate(file);
  };

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/marketplaces")}>
          Marketplaces
        </Anchor>
      </Breadcrumbs>

      <PageHeader
        title="Marketplaces"
        subtitle="Track your Tokopedia and Shopee orders in one place."
        actions={
          <Group>
            <IfCan code="marketplace.create">
              <Menu shadow="md" position="bottom-end" withinPortal>
                <Menu.Target>
                  <Button variant="default" rightSection={<IconChevronDown size={16} />}>
                    Import
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    leftSection={<IconDownload size={16} />}
                    disabled={!canRead}
                    onClick={() => downloadTemplateMutation.mutate()}
                  >
                    Download template
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<IconFileImport size={16} />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Import CSV
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
              <Button leftSection={<IconPlus size={16} />} onClick={() => setLogOpened(true)}>
                Log order
              </Button>
            </IfCan>
          </Group>
        }
      />

      <HowItWorksCard
        onGetTemplate={() => downloadTemplateMutation.mutate()}
        loading={downloadTemplateMutation.isPending}
        disabled={!canRead}
      />

      {/* Stat cards — dari GET /marketplace/stats. Angka ALL-TIME (issue.md §3.2). */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <StatTile
            icon={<IconCoin size={20} />}
            label="Marketplace Revenue"
            value={stats ? formatIDR(stats.totalRevenue) : "—"}
            subtitle="All time"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <StatTile
            icon={<IconShoppingCart size={20} />}
            label="Marketplace Orders"
            value={stats?.totalOrders ?? "—"}
            subtitle="All time"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <StatTile
            icon={<IconBarcode size={20} />}
            label="Unique SKUs sold"
            value={stats?.uniqueSkus ?? "—"}
            subtitle="All time"
          />
        </Grid.Col>
      </Grid>

      <Grid gap="md" mb="xl">
        {MARKETPLACE_CHANNELS.map((ch) => (
          <Grid.Col key={ch} span={{ base: 12, md: 6 }}>
            <ChannelCard
              channel={ch}
              // marketplace bisa null → normalizeChannel sudah null-safe.
              stats={stats?.channels.find((c) => normalizeChannel(c.marketplace) === ch)}
              onViewOrders={() => setFilters({ channel: ch })}
            />
          </Grid.Col>
        ))}
      </Grid>

      <MarketplaceOrdersCard
        tab={tab}
        onTabChange={(val) => setFilters({ channel: val })}
        onDownloadTemplate={() => downloadTemplateMutation.mutate()}
      />

      <LogOrderModal opened={logOpened} onClose={() => setLogOpened(false)} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={handleFilePicked}
      />
    </Container>
  );
}
