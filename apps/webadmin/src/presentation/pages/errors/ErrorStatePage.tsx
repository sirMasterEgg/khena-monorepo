import { Container } from "@mantine/core";
import { PageHeader } from "../../components/PageHeader";
import { useGoBack } from "../../hooks/useGoBack";
import { usePageTitle } from "../../hooks/usePageTitle";
import { EmptyStatePanel } from "../placeholder/EmptyStatePanel";

/** Kerangka halaman 403 dan 404. */
export function ErrorStatePage({ title, text }: { title: string; text: string }) {
  usePageTitle(title);
  const goBack = useGoBack();

  return (
    <Container size="xl">
      <PageHeader title={title} />
      <EmptyStatePanel text={text} onBack={goBack} />
    </Container>
  );
}
