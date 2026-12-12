import { ActionIcon, Box, Group, Menu, Stack, Text } from "@mantine/core";
import { IconDots, IconPencil, IconTrash } from "@tabler/icons-react";
import type { FinishColorView } from "@/application/catalog/color.use-cases";
import { withHash } from "@/domain/catalog/hex-color";

interface ColorTileProps {
  color: FinishColorView;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Color bawaan brand: tidak bisa diedit/dihapus, hanya ditampilkan. */
  locked?: boolean;
}

export function ColorTile({ color, onEdit, onDelete, locked }: ColorTileProps) {
  // `swatchPhoto` null = media-nya sudah di-soft-delete. Kondisi normal, bukan
  // error — color tetap tampil, cukup jatuh ke warna hexCode-nya.
  const swatchUrl = color.swatchPhoto ? color.swatchPhoto.url : undefined;

  return (
    <Box
      p="md"
      h="100%"
      style={{
        border: "1px solid #ddd",
        borderRadius: 4,
        display: "flex",
        alignItems: "center",
      }}
    >
      <Group justify="space-between" align="center" wrap="nowrap" w="100%">
        <Group gap="sm" align="center" flex={1}>
          <Box
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              backgroundColor: withHash(color.hexCode),
              backgroundImage: swatchUrl ? `url(${swatchUrl})` : undefined,
              backgroundSize: "cover",
              backgroundPosition: "center",
              border: "1px solid #ddd",
              flexShrink: 0,
            }}
          />
          <Stack gap={0} flex={1}>
            <Text size="sm" fw={500}>
              {color.name}
            </Text>
            <Text size="xs" c="dimmed">
              {withHash(color.hexCode).toUpperCase()}
            </Text>
          </Stack>
        </Group>

        {!locked && (onEdit || onDelete) && (
          <Menu>
            <Menu.Target>
              <ActionIcon size="sm" variant="subtle">
                <IconDots size={14} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              {onEdit && (
                <Menu.Item leftSection={<IconPencil size={14} />} onClick={onEdit}>
                  Edit color
                </Menu.Item>
              )}
              {onDelete && (
                <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={onDelete}>
                  Delete color
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        )}
      </Group>
    </Box>
  );
}
