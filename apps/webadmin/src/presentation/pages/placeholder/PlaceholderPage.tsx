import { Container } from "@mantine/core";
import { PageHeader } from "../../components/PageHeader";
import { useGoBack } from "../../hooks/useGoBack";
import { usePageTitle } from "../../hooks/usePageTitle";
import { ComingSoonPanel } from "./ComingSoonPanel";

interface PlaceholderPageProps {
  title: string;
  subtitle?: string;
}

export function PlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  usePageTitle(title);
  const goBack = useGoBack();

  return (
    <Container size="xl">
      <PageHeader title={title} subtitle={subtitle} />
      <ComingSoonPanel onBack={goBack} />
    </Container>
  );
}
