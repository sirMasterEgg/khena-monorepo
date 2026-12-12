import { Container, Stack, Text, Title } from "@mantine/core";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { useSession } from "@/presentation/stores/session.store";

/** Sapaan untuk admin yang role-nya tidak membuka menu apa pun (K41). */
export function Home() {
  usePageTitle("Home");
  const name = useSession((state) => state.me?.name ?? "");

  return (
    <Container py="xl">
      <Stack gap="xs">
        <Title order={2}>Welcome, {name}</Title>
        <Text c="dimmed">
          Your role does not have access to any menu yet. Please contact an owner to request access.
        </Text>
      </Stack>
    </Container>
  );
}
