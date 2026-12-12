import type { InquiryDto } from "@khena/shared";
import { Button, Stack, Text } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { useMarkInquiryReplied } from "@/presentation/hooks/inquiries";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

interface ReplyComposerProps {
  inquiry: InquiryDto;
  onSent: (updated: InquiryDto) => void;
}

export function ReplyComposer({ inquiry, onSent }: ReplyComposerProps) {
  const replyMutation = useMarkInquiryReplied();

  const alreadyReplied = inquiry.repliedAt !== null;

  return (
    <Stack gap="sm">
      <Button
        leftSection={<IconCheck size={16} />}
        onClick={() =>
          replyMutation.mutate(inquiry.id, {
            onSuccess: (updated) => {
              notify.success("Marked as replied");
              onSent(updated);
            },
            onError: (err) => notify.error(errorMessage(err)),
          })
        }
        loading={replyMutation.isPending}
        disabled={alreadyReplied}
      >
        {alreadyReplied ? "Replied" : "Mark as replied"}
      </Button>
      <Text size="xs" c="dimmed">
        Replies are sent outside this system (e.g. by email). This button only records when the
        message was marked as replied.
      </Text>
    </Stack>
  );
}
