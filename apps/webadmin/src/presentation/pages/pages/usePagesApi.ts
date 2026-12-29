import type { PageDto, PageStatus } from "@khena/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listPages,
  saveSection,
  setPageStatus,
  type UpsertSectionInput,
} from "../../../application/cms/page.use-cases";
import { container } from "../../../container";

export type UpsertSectionArgs = UpsertSectionInput;

/**
 * Query + mutation upsert untuk menu Pages. Mengambil SEMUA baris sekaligus (maksimal 12, murah)
 * supaya badge jumlah di tab langsung terisi tanpa request terpisah per tab.
 */
export function usePagesApi(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();

  const {
    data: rows = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["pages"],
    queryFn: () => listPages(container.pages),
    enabled: options?.enabled ?? true,
  });

  const findRow = (page: string, section: string): PageDto | undefined =>
    rows.find((r) => r.page === page && r.section === section);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["pages"] });

  const saveMutation = useMutation({
    mutationFn: (args: UpsertSectionArgs) =>
      saveSection(container.pages, container.toUploadSource, args),
    meta: { action: "page.page.save" },
    onSuccess: invalidate,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PageStatus }) =>
      setPageStatus(container.pages, id, status),
    meta: { action: "page.page.set_status" },
    onSuccess: invalidate,
  });

  return {
    rows,
    isLoading,
    isError,
    error,
    refetch,
    findRow,
    saveMutation,
    toggleStatusMutation,
  };
}
