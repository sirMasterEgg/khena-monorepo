import {
  ActionIcon,
  Anchor,
  Breadcrumbs,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Menu,
  Pagination,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconDots, IconPlus, IconSearch } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { useDeleteJob, useJobSummary, useJobs } from "@/presentation/hooks/careers";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

const ITEMS_PER_PAGE = 10;
/** Jeda sebelum ketikan di kolom search dikirim ke server. */
const SEARCH_DEBOUNCE_MS = 400;

export function JobsList() {
  usePageTitle("Jobs");
  const navigate = useNavigate();
  const { can } = usePermissions();

  const canRead = can("job.read");
  const canCreate = can("job.create");
  const canUpdate = can("job.update");
  const canDelete = can("job.delete");

  const [filters, setFilters] = useFilterParams({
    q: "",
    page: 1,
  });

  // Resep search dari Batch 0.4 — input tetap local state biar ketikan
  // responsif, ditulis ke URL setelah debounce pakai replace.
  const [searchInput, setSearchInput] = useState(filters.q);
  const [debouncedInput] = useDebouncedValue(searchInput, SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    if (debouncedInput !== filters.q) {
      setFilters({ q: debouncedInput }, { replace: true });
    }
  }, [debouncedInput, filters.q, setFilters]);
  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);

  const { data, isLoading, isError, error } = useJobs(
    { search: filters.q || undefined, page: filters.page, limit: ITEMS_PER_PAGE },
    canRead,
  );

  const jobs = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  // Penghitung subtitle — TIDAK ikut search/page, dari GET /jobs/summary
  // (hitungan seluruh job aktif, bukan dari halaman yang sedang tampil).
  const { data: summary } = useJobSummary();

  const openCount = summary?.open ?? 0;
  const closedCount = summary?.closed ?? 0;

  const deleteMutation = useDeleteJob();

  const confirmDelete = (id: string, title: string) => {
    modals.openConfirmModal({
      title: "Remove position",
      children: (
        <Text size="sm">
          Remove <strong>{title}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Remove", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate(id, {
          onSuccess: () => notify.success("Position deleted"),
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/jobs")}>
          Team
        </Anchor>
        <Text size="sm" c="dimmed">
          Jobs
        </Text>
      </Breadcrumbs>

      <PageHeader
        title="Open Positions"
        subtitle={`${openCount} open · ${closedCount} closed`}
        actions={
          <Group gap="sm">
            {can("department.read") && (
              <Button
                variant="default"
                data-testid="job-references-link"
                onClick={() => navigate("/jobs/references")}
              >
                Departments & Types
              </Button>
            )}
            <Button variant="default" onClick={() => navigate("/applications")}>
              View Applications
            </Button>
            <Button
              leftSection={<IconPlus size={16} />}
              disabled={!canCreate}
              onClick={() => navigate("/jobs/new")}
            >
              Add Position
            </Button>
          </Group>
        }
      />

      {/* Toolbar */}
      <Card withBorder mb="md">
        <TextInput
          placeholder="Search positions…"
          leftSection={<IconSearch size={16} />}
          value={searchInput}
          onChange={(e) => setSearchInput(e.currentTarget.value)}
        />
      </Card>

      {/* Table */}
      <Card withBorder>
        <Table striped>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Position</Table.Th>
              <Table.Th>Department</Table.Th>
              <Table.Th>Location</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th style={{ width: 60 }} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isLoading ? (
              <Table.Tr>
                <Table.Td colSpan={5} style={{ padding: "2rem" }}>
                  <Group justify="center">
                    <Loader size="sm" />
                  </Group>
                </Table.Td>
              </Table.Tr>
            ) : isError ? (
              <Table.Tr>
                <Table.Td colSpan={5} style={{ textAlign: "center", padding: "2rem" }}>
                  <Text c="red" size="sm">
                    {errorMessage(error)}
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : jobs.length > 0 ? (
              jobs.map((job) => (
                <Table.Tr
                  key={job.id}
                  style={canUpdate ? { cursor: "pointer" } : undefined}
                  onClick={canUpdate ? () => navigate(`/jobs/${job.id}/edit`) : undefined}
                >
                  <Table.Td>
                    <span style={{ fontWeight: 500 }}>{job.jobTitle}</span>
                  </Table.Td>
                  <Table.Td>{job.department?.name || "—"}</Table.Td>
                  <Table.Td>{job.location || "—"}</Table.Td>
                  <Table.Td>
                    <StatusBadge status={job.status} />
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    {(canUpdate || canDelete) && (
                      <Menu>
                        <Menu.Target>
                          <ActionIcon variant="subtle">
                            <IconDots size={14} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          {canUpdate && (
                            <Menu.Item onClick={() => navigate(`/jobs/${job.id}/edit`)}>
                              Edit
                            </Menu.Item>
                          )}
                          {canDelete && (
                            <Menu.Item
                              color="red"
                              onClick={() => confirmDelete(job.id, job.jobTitle)}
                            >
                              Remove
                            </Menu.Item>
                          )}
                        </Menu.Dropdown>
                      </Menu>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))
            ) : (
              <Table.Tr>
                <Table.Td colSpan={5} style={{ textAlign: "center", padding: "2rem" }}>
                  <Stack align="center" gap="sm">
                    <Text c="dimmed">No positions yet</Text>
                    <Button
                      leftSection={<IconPlus size={16} />}
                      disabled={!canCreate}
                      onClick={() => navigate("/jobs/new")}
                    >
                      Add Position
                    </Button>
                  </Stack>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>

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
