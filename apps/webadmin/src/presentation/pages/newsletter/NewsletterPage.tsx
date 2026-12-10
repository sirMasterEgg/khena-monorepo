import {
  ActionIcon,
  Breadcrumbs,
  Card,
  Container,
  Group,
  Loader,
  Menu,
  Pagination,
  Table,
  Tabs,
  Text,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconDots } from "@tabler/icons-react";
import dayjs from "dayjs";
import { PageHeader } from "@/presentation/components/PageHeader";
import {
  useDeleteLead,
  useDeleteNewsletterSubscriber,
  useLeads,
  useNewsletterSubscribers,
} from "@/presentation/hooks/inquiries";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

const ITEMS_PER_PAGE = 10;

type Tab = "subscribers" | "leads";

function Placeholder({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <Table.Tr>
      <Table.Td colSpan={colSpan} style={{ textAlign: "center", padding: "2rem" }}>
        {children}
      </Table.Td>
    </Table.Tr>
  );
}

function RowMenu({ onRemove }: { onRemove: () => void }) {
  return (
    <Menu>
      <Menu.Target>
        <ActionIcon variant="subtle" aria-label="Row actions">
          <IconDots size={14} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item color="red" onClick={onRemove}>
          Remove
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export function NewsletterPage() {
  usePageTitle("Newsletter");
  const { can } = usePermissions();
  const canReadSubscribers = can("newsletter.read");
  const canReadLeads = can("lead.read");
  const canDeleteSubscribers = can("newsletter.delete");
  const canDeleteLeads = can("lead.delete");

  const [filters, setFilters] = useFilterParams({ tab: "subscribers", page: 1 });
  const tab: Tab = filters.tab === "leads" ? "leads" : "subscribers";

  const subscribers = useNewsletterSubscribers({ page: filters.page, limit: ITEMS_PER_PAGE });
  const leads = useLeads({ page: filters.page, limit: ITEMS_PER_PAGE });
  const deleteSubscriber = useDeleteNewsletterSubscriber();
  const deleteLead = useDeleteLead();

  const active = tab === "subscribers" ? subscribers : leads;
  const total = active.data?.meta.total ?? 0;
  const totalPages = active.data?.meta.totalPages ?? 1;

  const confirmRemove = (label: string, onConfirm: () => void) => {
    modals.openConfirmModal({
      title: "Remove entry",
      children: (
        <Text size="sm">
          Remove <strong>{label}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Remove", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm,
    });
  };

  const removeSubscriber = (id: string, email: string) =>
    confirmRemove(email, () =>
      deleteSubscriber.mutate(id, {
        onSuccess: () => notify.success("Subscriber deleted"),
        onError: (err) => notify.error(errorMessage(err)),
      }),
    );
  const removeLead = (id: string, name: string) =>
    confirmRemove(name, () =>
      deleteLead.mutate(id, {
        onSuccess: () => notify.success("Request deleted"),
        onError: (err) => notify.error(errorMessage(err)),
      }),
    );

  if (!canReadSubscribers && !canReadLeads) {
    return (
      <Container size="xl">
        <Text c="dimmed">You don't have access to the newsletter.</Text>
      </Container>
    );
  }

  const loading = (cols: number) => (
    <Placeholder colSpan={cols}>
      <Group justify="center">
        <Loader size="sm" />
      </Group>
    </Placeholder>
  );

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Text size="sm" c="dimmed">
          Communication
        </Text>
        <Text size="sm" c="dimmed">
          Newsletter
        </Text>
      </Breadcrumbs>

      <PageHeader
        title="Newsletter"
        subtitle={`${total} ${tab === "subscribers" ? "subscribers" : "catalogue requests"}`}
      />

      <Tabs
        value={tab}
        onChange={(v) => setFilters({ tab: v === "leads" ? "leads" : "subscribers", page: 1 })}
        mb="md"
      >
        <Tabs.List>
          <Tabs.Tab value="subscribers" disabled={!canReadSubscribers}>
            Subscribers
          </Tabs.Tab>
          <Tabs.Tab value="leads" disabled={!canReadLeads}>
            Catalogue Requests
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>

      <Card withBorder>
        {tab === "subscribers" ? (
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Email</Table.Th>
                <Table.Th>Source</Table.Th>
                <Table.Th>Date</Table.Th>
                <Table.Th style={{ width: 60 }} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {subscribers.isLoading ? (
                loading(4)
              ) : subscribers.isError ? (
                <Placeholder colSpan={4}>
                  <Text c="red" size="sm">
                    {errorMessage(subscribers.error)}
                  </Text>
                </Placeholder>
              ) : (subscribers.data?.data.length ?? 0) > 0 ? (
                subscribers.data?.data.map((s) => (
                  <Table.Tr key={s.id}>
                    <Table.Td>{s.email}</Table.Td>
                    <Table.Td>{s.source}</Table.Td>
                    <Table.Td>{dayjs(s.createdAt).format("DD MMM YYYY")}</Table.Td>
                    <Table.Td>
                      {canDeleteSubscribers && (
                        <RowMenu onRemove={() => removeSubscriber(s.id, s.email)} />
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))
              ) : (
                <Placeholder colSpan={4}>
                  <Text c="dimmed">No subscribers yet</Text>
                </Placeholder>
              )}
            </Table.Tbody>
          </Table>
        ) : (
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Name</Table.Th>
                <Table.Th>Email</Table.Th>
                <Table.Th>Phone</Table.Th>
                <Table.Th>Country</Table.Th>
                <Table.Th>Industry</Table.Th>
                <Table.Th>Consent</Table.Th>
                <Table.Th>Date</Table.Th>
                <Table.Th style={{ width: 60 }} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {leads.isLoading ? (
                loading(8)
              ) : leads.isError ? (
                <Placeholder colSpan={8}>
                  <Text c="red" size="sm">
                    {errorMessage(leads.error)}
                  </Text>
                </Placeholder>
              ) : (leads.data?.data.length ?? 0) > 0 ? (
                leads.data?.data.map((l) => (
                  <Table.Tr key={l.id}>
                    <Table.Td>
                      <Text fw={500}>
                        {l.firstName} {l.lastName}
                      </Text>
                    </Table.Td>
                    <Table.Td>{l.email}</Table.Td>
                    <Table.Td>{l.phone ?? <Text c="dimmed">—</Text>}</Table.Td>
                    <Table.Td>{l.country}</Table.Td>
                    <Table.Td>{l.industry}</Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        Privacy: {l.privacyConsent ? "yes" : "no"} · Marketing:{" "}
                        {l.marketingConsent ? "yes" : "no"}
                      </Text>
                    </Table.Td>
                    <Table.Td>{dayjs(l.createdAt).format("DD MMM YYYY")}</Table.Td>
                    <Table.Td>
                      {canDeleteLeads && (
                        <RowMenu
                          onRemove={() => removeLead(l.id, `${l.firstName} ${l.lastName}`)}
                        />
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))
              ) : (
                <Placeholder colSpan={8}>
                  <Text c="dimmed">No catalogue requests yet</Text>
                </Placeholder>
              )}
            </Table.Tbody>
          </Table>
        )}

        {totalPages > 1 && (
          <Group justify="center" mt="md">
            <Pagination
              value={filters.page}
              onChange={(p) => setFilters({ page: p })}
              total={totalPages}
            />
          </Group>
        )}
      </Card>
    </Container>
  );
}
