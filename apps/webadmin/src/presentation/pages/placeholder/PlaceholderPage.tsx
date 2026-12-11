import { Container } from "@mantine/core";
import { PageHeader } from "../../components/PageHeader";
import { usePageTitle } from "../../hooks/usePageTitle";
import { ComingSoonPanel } from "./ComingSoonPanel";

interface PlaceholderPageProps {
  title: string;
  subtitle?: string;
}

export function PlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  usePageTitle(title);

  return (
    <Container size="xl">
      <PageHeader title={title} subtitle={subtitle} />
      <ComingSoonPanel />
    </Container>
  );
}
