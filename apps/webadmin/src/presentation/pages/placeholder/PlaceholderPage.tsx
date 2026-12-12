import { Container } from "@mantine/core";
import { useLocation, useNavigate } from "react-router";
import { PageHeader } from "../../components/PageHeader";
import { usePageTitle } from "../../hooks/usePageTitle";
import { ComingSoonPanel } from "./ComingSoonPanel";

interface PlaceholderPageProps {
  title: string;
  subtitle?: string;
}

export function PlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  usePageTitle(title);
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <Container size="xl">
      <PageHeader title={title} subtitle={subtitle} />
      {/* key "default" = halaman pertama yang dibuka, belum ada riwayat di dalam app. */}
      <ComingSoonPanel onBack={() => (location.key !== "default" ? navigate(-1) : navigate("/"))} />
    </Container>
  );
}
