import { Button, Card, Stack, Text } from "@mantine/core";

interface EmptyStatePanelProps {
  title?: string;
  text: string;
  onBack?: () => void;
}

/** Kartu ilustrasi + teks + tombol: placeholder, 403, dan 404. */
export function EmptyStatePanel({ title, text, onBack }: EmptyStatePanelProps) {
  return (
    <Card withBorder>
      <Card.Section inheritPadding py="lg" pb="lg">
        <Stack align="center" gap="md">
          <div
            style={{
              width: "100px",
              height: "100px",
              borderRadius: "8px",
              backgroundColor: "#e9ecef",
            }}
          />
          <div style={{ textAlign: "center" }}>
            {title && (
              <Text fw={600} size="lg" mb="xs">
                {title}
              </Text>
            )}
            <Text c="dimmed" size="sm">
              {text}
            </Text>
          </div>
          {onBack && (
            <Button variant="light" onClick={onBack}>
              Go Back
            </Button>
          )}
        </Stack>
      </Card.Section>
    </Card>
  );
}
