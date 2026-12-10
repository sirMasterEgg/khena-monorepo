import { Button, Container, Stack, Text, Title } from "@mantine/core";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";

export function Home() {
  usePageTitle("Home");

  return (
    <Container py="xl">
      <Stack gap="lg">
        <Title order={1}>Welcome to Khena Admin</Title>
        <Text>
          The project is ready with a clean architecture structure and a modern React stack.
        </Text>
        <Stack gap="xs">
          <Text fw={500}>Completed setup:</Text>
          <ul>
            <li>React + Vite + TypeScript</li>
            <li>React Router for navigation</li>
            <li>Zustand for state management</li>
            <li>TanStack Query for data fetching</li>
            <li>Mantine UI for components</li>
            <li>Biome for linting & formatting</li>
            <li>Path alias (@/*) for cleaner imports</li>
          </ul>
        </Stack>
        <Button>Next Step</Button>
      </Stack>
    </Container>
  );
}
