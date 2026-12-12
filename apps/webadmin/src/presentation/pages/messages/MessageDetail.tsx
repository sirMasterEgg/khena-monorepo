import type { InquiryDto } from "@khena/shared";
import { ActionIcon, Anchor, Divider, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { IconPaperclip, IconStar, IconTrash } from "@tabler/icons-react";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { useDownloadInquiryAttachment } from "@/presentation/hooks/inquiries";
import { saveBlob } from "@/presentation/lib/download";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { CustomerAvatar } from "@/presentation/pages/customers/CustomerAvatar";
import { formatFullDate } from "./format";
import { ReplyComposer } from "./ReplyComposer";

interface MessageDetailProps {
  inquiry: InquiryDto | null;
  canUpdate: boolean;
  canDelete: boolean;
  onStar: (id: string) => void;
  onDelete: (inquiry: InquiryDto) => void;
  onSent: (updated: InquiryDto) => void;
  starLoading: boolean;
}

/** Urutan status: repliedAt → readAt → belum dibaca. */
function statusFor(inquiry: InquiryDto): "replied" | "read" | "unread" {
  if (inquiry.repliedAt) return "replied";
  if (inquiry.readAt) return "read";
  return "unread";
}

export function MessageDetail({
  inquiry,
  canUpdate,
  canDelete,
  onStar,
  onDelete,
  onSent,
  starLoading,
}: MessageDetailProps) {
  const downloadAttachment = useDownloadInquiryAttachment();
  if (!inquiry) {
    return (
      <Text c="dimmed" ta="center" p="2rem">
        Select a message to read it
      </Text>
    );
  }

  return (
    <Stack gap="md" p="md">
      <Group justify="space-between" align="flex-start">
        <Stack gap={4}>
          <Title order={4}>{inquiry.subject}</Title>
          <Group gap="xs">
            <StatusBadge status={statusFor(inquiry)} />
            <Text size="sm" c="dimmed">
              {formatFullDate(inquiry.createdAt)}
            </Text>
          </Group>
        </Stack>
        <Group gap="xs">
          {canUpdate &&
            (starLoading ? (
              <Loader size="xs" />
            ) : (
              <ActionIcon
                variant="subtle"
                color="yellow"
                aria-label="Star message"
                onClick={() => onStar(inquiry.id)}
              >
                <IconStar size={18} fill={inquiry.starredAt ? "currentColor" : "none"} />
              </ActionIcon>
            ))}
          {canDelete && (
            <ActionIcon
              variant="subtle"
              color="red"
              aria-label="Delete message"
              onClick={() => onDelete(inquiry)}
            >
              <IconTrash size={18} />
            </ActionIcon>
          )}
        </Group>
      </Group>

      <Divider />
      <Group>
        <CustomerAvatar name={inquiry.name} />
        <Stack gap={0}>
          <Text fw={500}>{inquiry.name}</Text>
          <Text size="sm" c="dimmed">
            {inquiry.email}
          </Text>
          {inquiry.phone && (
            <Text size="sm" c="dimmed">
              {inquiry.phone}
            </Text>
          )}
        </Stack>
      </Group>
      <Divider />

      <Text style={{ whiteSpace: "pre-wrap" }}>{inquiry.message}</Text>

      {inquiry.attachment && (
        <Anchor
          component="button"
          type="button"
          size="sm"
          onClick={() =>
            downloadAttachment.mutate(inquiry.id, {
              onSuccess: (blob) => saveBlob(blob, inquiry.attachment?.fileName ?? "attachment"),
              onError: (err) => notify.error(errorMessage(err)),
            })
          }
        >
          <Group gap={4}>
            <IconPaperclip size={14} />
            {inquiry.attachment.fileName}
          </Group>
        </Anchor>
      )}

      {canUpdate && (
        <>
          <Divider />
          <ReplyComposer inquiry={inquiry} onSent={onSent} />
        </>
      )}
    </Stack>
  );
}
