import { Button, Card, Stack, Text } from "@mantine/core";

/** Isi "Coming soon" backpanel lama, dipakai halaman placeholder dan tab Settings yang belum diisi (K22). */
export function ComingSoonPanel({ onBack }: { onBack?: () => void }) {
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
            <Text fw={600} size="lg" mb="xs">
              Coming soon
            </Text>
            <Text c="dimmed" size="sm">
              This page is being prepared and will be available soon.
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
