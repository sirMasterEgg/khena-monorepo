import type { AdminCareInstructionDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Card,
  Center,
  Container,
  Group,
  Loader,
  Menu,
  Modal,
  NumberInput,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconDots, IconEdit, IconPlus, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import {
  useCreateCareInstruction,
  useDeleteCareInstruction,
  useUpdateCareInstruction,
} from "@/presentation/hooks/care-instructions";
import { useCareInstructions } from "@/presentation/hooks/products";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { formatDate } from "../customers/format";

export function CareInstructionsPage() {
  usePageTitle("Care Instructions");
  const { can } = usePermissions();
  const showMenu = can("care_instruction.update") || can("care_instruction.delete");
  const columns = showMenu ? 4 : 3;

  const { data, isLoading, isError, error: loadError } = useCareInstructions();
  const createMutation = useCreateCareInstruction();
  const updateMutation = useUpdateCareInstruction();
  const deleteMutation = useDeleteCareInstruction();

  const [editing, setEditing] = useState<AdminCareInstructionDto | "new" | null>(null);
  const [instruction, setInstruction] = useState("");
  const [sortOrder, setSortOrder] = useState<number | string>("");
  const [error, setError] = useState<string | undefined>();

  const open = (target: AdminCareInstructionDto | "new") => {
    setEditing(target);
    setInstruction(target === "new" ? "" : target.instruction);
    setSortOrder(target === "new" ? "" : target.sortOrder);
    setError(undefined);
  };

  const submit = () => {
    if (!instruction.trim()) {
      setError("Instruction is required");
      return;
    }
    const input = {
      instruction,
      ...(typeof sortOrder === "number" ? { sortOrder } : {}),
    };
    const callbacks = {
      onSuccess: () => {
        notify.success(editing === "new" ? "Instruction created" : "Instruction updated");
        setEditing(null);
      },
      // Duplikat dan panjang teks ditampilkan di field.
      onError: (e: unknown) => setError(errorMessage(e)),
    };
    if (editing === "new") createMutation.mutate(input, callbacks);
    else if (editing) updateMutation.mutate({ id: editing.id, input }, callbacks);
  };

  const confirmDelete = (item: AdminCareInstructionDto) =>
    modals.openConfirmModal({
      title: "Delete care instruction",
      children: (
        <Text size="sm">
          Delete <strong>{item.instruction}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate(item.id, {
          onSuccess: () => notify.success("Instruction deleted"),
          onError: (e) => notify.error(errorMessage(e)),
        }),
    });

  const items = data ?? [];
  const message = isError
    ? errorMessage(loadError)
    : items.length === 0
      ? "No care instructions yet"
      : null;

  return (
    <Container size="xl">
      <PageHeader
        title="Care Instructions"
        subtitle="Manage the care guidance shown on product pages"
        actions={
          <IfCan code="care_instruction.create">
            <Button leftSection={<IconPlus size={16} />} onClick={() => open("new")}>
              Add Instruction
            </Button>
          </IfCan>
        }
      />

      <Card withBorder p={0}>
        <Table highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={90}>Order</Table.Th>
              <Table.Th>Instruction</Table.Th>
              <Table.Th w={160}>Updated</Table.Th>
              {showMenu && <Table.Th w={60} />}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isLoading ? (
              <Table.Tr>
                <Table.Td colSpan={columns}>
                  <Center py="xl">
                    <Loader size="sm" />
                  </Center>
                </Table.Td>
              </Table.Tr>
            ) : message ? (
              <Table.Tr>
                <Table.Td colSpan={columns}>
                  <Center py="xl">
                    <Text c={isError ? "red" : "dimmed"}>{message}</Text>
                  </Center>
                </Table.Td>
              </Table.Tr>
            ) : (
              items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td>{item.sortOrder}</Table.Td>
                  <Table.Td>{item.instruction}</Table.Td>
                  <Table.Td>{formatDate(item.updatedAt)}</Table.Td>
                  {showMenu && (
                    <Table.Td>
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            aria-label={`Actions for ${item.instruction}`}
                          >
                            <IconDots size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <IfCan code="care_instruction.update">
                            <Menu.Item
                              leftSection={<IconEdit size={16} />}
                              onClick={() => open(item)}
                            >
                              Edit
                            </Menu.Item>
                          </IfCan>
                          <IfCan code="care_instruction.delete">
                            <Menu.Item
                              color="red"
                              leftSection={<IconTrash size={16} />}
                              onClick={() => confirmDelete(item)}
                            >
                              Delete
                            </Menu.Item>
                          </IfCan>
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  )}
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </Card>

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New instruction" : "Edit instruction"}
        centered
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <Stack>
            <TextInput
              label="Instruction"
              required
              data-autofocus
              value={instruction}
              onChange={(e) => setInstruction(e.currentTarget.value)}
              error={error}
            />
            <NumberInput
              label="Order"
              description="Lower numbers are listed first"
              placeholder={editing === "new" ? "Last" : undefined}
              min={0}
              allowDecimal={false}
              allowNegative={false}
              value={sortOrder}
              onChange={setSortOrder}
            />
            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={createMutation.isPending || updateMutation.isPending}>
                {editing === "new" ? "Create instruction" : "Save changes"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Container>
  );
}
