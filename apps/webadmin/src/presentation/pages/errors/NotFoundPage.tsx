import { Button, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <Stack align="center" mt="xl">
      <Title order={2}>404</Title>
      <Text>Halaman tidak ditemukan.</Text>
      <Button component={Link} to="/" variant="light">
        Kembali ke beranda
      </Button>
    </Stack>
  );
}
