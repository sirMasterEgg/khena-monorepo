import { Button, Stack, Text, Title } from "@mantine/core";
import { useEffect } from "react";
import { useRouteError } from "react-router";
import { container } from "../../../container";

/** errorElement router: error render dicatat sebagai app.error. */
export function RouteErrorPage() {
  const error = useRouteError();
  useEffect(() => {
    const name = error instanceof Error ? error.name : "RouteError";
    const message = error instanceof Error ? error.message : String(error);
    container.logger.log("app.error", { name, message: message.slice(0, 200) }, "error");
  }, [error]);
  return (
    <Stack align="center" mt="xl">
      <Title order={2}>Terjadi kesalahan</Title>
      <Text>Halaman gagal ditampilkan. Muat ulang halaman ini.</Text>
      <Button onClick={() => window.location.reload()}>Muat ulang</Button>
    </Stack>
  );
}
