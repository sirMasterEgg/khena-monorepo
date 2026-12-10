import type { InquiryDto } from "@khena/shared";
import { Button, Stack, Text } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { useMarkInquiryReplied } from "@/presentation/hooks/inquiries";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

interface ReplyComposerProps {
  inquiry: InquiryDto;
  canUpdate: boolean;
  onSent: (updated: InquiryDto) => void;
}

export function ReplyComposer({ inquiry, canUpdate, onSent }: ReplyComposerProps) {
  const replyMutation = useMarkInquiryReplied();

  const alreadyReplied = inquiry.repliedAt !== null;

  return (
    <Stack gap="sm">
      <Button
        leftSection={<IconCheck size={16} />}
        onClick={() =>
          replyMutation.mutate(inquiry.id, {
            onSuccess: (updated) => {
              notify.success("Ditandai sudah dibalas");
              onSent(updated);
            },
            onError: (err) => notify.error(errorMessage(err)),
          })
        }
        loading={replyMutation.isPending}
        disabled={!canUpdate || alreadyReplied}
      >
        {alreadyReplied ? "Replied" : "Already replied"}
      </Button>
      <Text size="xs" c="dimmed">
        Balasan dikirim di luar sistem ini (mis. lewat email). Tombol ini hanya mencatat kapan pesan
        ditandai sudah dibalas.
      </Text>
    </Stack>
  );
}
