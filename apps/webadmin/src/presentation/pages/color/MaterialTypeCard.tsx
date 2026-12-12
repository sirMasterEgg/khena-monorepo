import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconLock, IconPlus, IconTrash } from "@tabler/icons-react";
import type { FinishColorView, FinishWithColorsView } from "@/application/catalog/color.use-cases";
import { ColorTile } from "./ColorTile";

interface MaterialTypeCardProps {
  /** "Material type" di UI = "Finish" di API. */
  finish: FinishWithColorsView;
  onAddColor?: () => void;
  onEditColor?: (color: FinishColorView) => void;
  onDeleteColor?: (color: FinishColorView) => void;
  onDeleteFinish?: () => void;
  /**
   * Grup bawaan brand: read-only. Tanpa tombol tambah/hapus, dan tiap color
   * tampil terkunci. Handler di atas diabaikan saat locked.
   */
  locked?: boolean;
  /** Grup yang bukan material type sungguhan: tanpa tombol tambah/hapus di header. */
  hideActions?: boolean;
}

export function MaterialTypeCard({
  finish,
  onAddColor,
  onEditColor,
  onDeleteColor,
  onDeleteFinish,
  locked,
  hideActions,
}: MaterialTypeCardProps) {
  // Backend menolak menghapus finish yang masih dipakai color aktif. Data
  // `colors` sudah di tangan dari GET /finishes, jadi guard-nya gratis.
  const hasColors = finish.colors.length > 0;

  return (
    <Card withBorder mb="md">
      <Stack gap="md">
        <Group justify="space-between">
          <Group gap="xs">
            <Text fw={600}>
              {finish.name} ({finish.colors.length})
            </Text>
          </Group>
          {locked ? (
            <Badge size="sm" variant="light" color="gray" leftSection={<IconLock size={12} />}>
              Locked
            </Badge>
          ) : hideActions ? null : (
            <Group gap="xs">
              {onAddColor && (
                <Button leftSection={<IconPlus size={16} />} size="sm" onClick={onAddColor}>
                  Add {finish.name} color
                </Button>
              )}
              {onDeleteFinish && (
                <Tooltip label="Delete all colors inside it first" disabled={!hasColors}>
                  {/* Tooltip butuh elemen yang tetap menerima event walau disabled. */}
                  <Box>
                    <ActionIcon
                      color="red"
                      variant="light"
                      size="sm"
                      disabled={hasColors}
                      aria-label={`Delete material type ${finish.name}`}
                      onClick={onDeleteFinish}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Box>
                </Tooltip>
              )}
            </Group>
          )}
        </Group>

        {finish.colors.length === 0 ? (
          <Box
            p="md"
            style={{
              border: "1px dashed #ccc",
              borderRadius: 4,
              textAlign: "center",
            }}
          >
            <Text c="dimmed" size="sm">
              {onAddColor ? "No colors yet. Click 'Add color' to get started." : "No colors yet."}
            </Text>
          </Box>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
            {finish.colors.map((color) => (
              <ColorTile
                key={color.id}
                color={color}
                locked={locked}
                onEdit={onEditColor && (() => onEditColor(color))}
                onDelete={onDeleteColor && (() => onDeleteColor(color))}
              />
            ))}
          </SimpleGrid>
        )}
      </Stack>
    </Card>
  );
}
