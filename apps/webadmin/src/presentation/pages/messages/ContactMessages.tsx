import type { InquiryDto } from "@khena/shared";
import { Breadcrumbs, Button, Card, Container, Grid, Tabs, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconRefresh } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import {
  useDeleteInquiry,
  useInquiry,
  useInquiryCount,
  useInquiryFeed,
  useMarkInquiryRead,
  useToggleInquiryStar,
} from "@/presentation/hooks/inquiries";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { MessageDetail } from "./MessageDetail";
import { MessageList } from "./MessageList";

type MessageTab = "all" | "unread";

export function ContactMessages() {
  usePageTitle("Contact Messages");
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  const canRead = can("inquiry.read");
  const canUpdate = can("inquiry.update");
  const canDelete = can("inquiry.delete");

  const [filters, setFilters] = useFilterParams({ tab: "all" });
  const tab: MessageTab = filters.tab === "unread" ? "unread" : "all";

  // Simpan objek Inquiry-nya, bukan cuma id — di tab Unread, pesan yang baru
  // ditandai terbaca langsung hilang dari hasil list, jadi panel kanan tidak
  // bisa mengandalkan lookup ke list untuk isinya. Karena URL hanya menyimpan
  // id, detail diambil lewat query terpisah, bukan `inquiries.find(...)`.
  const detailQuery = useInquiry(id, canRead);
  const selected = detailQuery.data ?? null;

  useEffect(() => {
    // id di URL sudah dihapus/tidak ada -> jangan tampilkan panel error, balik ke list.
    if (id && detailQuery.isError) {
      navigate("/messages", { replace: true });
    }
  }, [id, detailQuery.isError, navigate]);

  const listQuery = useInquiryFeed(tab === "unread" ? false : undefined, canRead);
  const inquiries = listQuery.data?.pages.flatMap((p) => p.data) ?? [];

  // Angka jumlah untuk label tab — hanya butuh meta.total, bukan datanya.
  const allCount = useInquiryCount(undefined, canRead);
  const unreadCount = useInquiryCount(false, canRead);

  const readMutation = useMarkInquiryRead();
  const starMutation = useToggleInquiryStar();
  const deleteMutation = useDeleteInquiry();

  const handleSelect = (inquiry: InquiryDto) => {
    navigate(`/messages/${inquiry.id}${location.search}`);
    // Endpoint /read idempoten, tapi jangan panggil kalau sudah terbaca —
    // tidak ada gunanya menembak API tiap kali baris diklik.
    if (inquiry.readAt === null && canUpdate)
      readMutation.mutate(inquiry.id, { onError: (err) => notify.error(errorMessage(err)) });
  };

  const confirmDelete = (inquiry: InquiryDto) => {
    modals.openConfirmModal({
      title: "Delete message",
      children: (
        <Text size="sm">
          Delete the message from <strong>{inquiry.name}</strong>? The message and its attachment
          will be permanently deleted. This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate(inquiry.id, {
          onSuccess: () => {
            notify.success("Message deleted");
            navigate(`/messages${location.search}`);
          },
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  const handleRefresh = () => queryClient.invalidateQueries({ queryKey: ["inquiries"] });

  if (!canRead) {
    return (
      <Container size="xl">
        <Text c="dimmed">You don't have access to contact messages.</Text>
      </Container>
    );
  }

  const allTotal = allCount.data?.meta.total ?? 0;
  const unreadTotal = unreadCount.data?.meta.total ?? 0;

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Text size="sm" c="dimmed">
          Communication
        </Text>
        <Text size="sm" c="dimmed">
          Contact Messages
        </Text>
      </Breadcrumbs>

      <PageHeader
        title="Contact Messages"
        subtitle="Customer enquiries from your website's contact form."
        actions={
          <Button
            variant="default"
            leftSection={<IconRefresh size={16} />}
            onClick={handleRefresh}
            loading={listQuery.isRefetching}
          >
            Refresh
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={(val) => setFilters({ tab: (val as MessageTab) ?? "all" })}
        mb="md"
      >
        <Tabs.List>
          <Tabs.Tab value="all">All ({allTotal})</Tabs.Tab>
          <Tabs.Tab value="unread">Unread ({unreadTotal})</Tabs.Tab>
        </Tabs.List>
      </Tabs>

      <Grid>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Card withBorder p={0}>
            <MessageList
              inquiries={inquiries}
              selectedId={selected?.id ?? null}
              onSelect={handleSelect}
              isLoading={listQuery.isLoading}
              isError={listQuery.isError}
              error={listQuery.error}
              emptyLabel={tab === "unread" ? "No unread messages" : "No messages yet"}
              hasNextPage={listQuery.hasNextPage}
              isFetchingNextPage={listQuery.isFetchingNextPage}
              onLoadMore={() => listQuery.fetchNextPage()}
            />
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 7 }}>
          <Card withBorder p={0}>
            <MessageDetail
              inquiry={selected}
              canUpdate={canUpdate}
              canDelete={canDelete}
              onStar={(id) =>
                starMutation.mutate(id, { onError: (err) => notify.error(errorMessage(err)) })
              }
              onDelete={confirmDelete}
              onSent={() => {
                queryClient.invalidateQueries({ queryKey: ["inquiries"] });
              }}
              starLoading={starMutation.isPending}
            />
          </Card>
        </Grid.Col>
      </Grid>
    </Container>
  );
}
