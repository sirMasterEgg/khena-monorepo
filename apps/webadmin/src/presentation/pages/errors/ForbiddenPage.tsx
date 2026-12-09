import { Button, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

export function ForbiddenPage() {
  return (
    <Stack align="center" mt="xl" data-testid="forbidden-page">
      <Title order={2}>403</Title>
      <Text>Anda tidak punya akses ke halaman ini.</Text>
      <Button component={Link} to="/" variant="light">
        Kembali ke beranda
      </Button>
    </Stack>
  );
}
