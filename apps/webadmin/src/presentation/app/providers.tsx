import "@mantine/core/styles.css";
import "@mantine/charts/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/notifications/styles.css";
import { MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useState } from "react";
import "dayjs/locale/en";
import "dayjs/locale/id";
import type { ActionLogger } from "../../application/ports/action-logger.port";
import { createQueryClient } from "./query-client";
import { theme } from "./theme";

export function Providers({ logger, children }: { logger: ActionLogger; children: ReactNode }) {
  const [queryClient] = useState(() => createQueryClient(logger));
  return (
    <MantineProvider defaultColorScheme="light" theme={theme}>
      <DatesProvider settings={{ locale: "en" }}>
        <QueryClientProvider client={queryClient}>
          <ModalsProvider>
            <Notifications />
            {children}
          </ModalsProvider>
        </QueryClientProvider>
      </DatesProvider>
    </MantineProvider>
  );
}
