import type { StockBulkAdjustmentResultDto } from "@khena/shared";
import { Alert, Button, FileInput, Group, Modal, Stack, Table, Text } from "@mantine/core";
import { IconFileTypeCsv } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useImportStockCsv } from "@/presentation/hooks/stocks";
import { errorMessage } from "@/presentation/lib/error-message";

/** Batas ukuran file sesuai contract.md bagian 20 (POST /stocks/bulk-adjustments). */
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

interface ImportStockCsvModalProps {
  opened: boolean;
  onClose: () => void;
}

export function ImportStockCsvModal({ opened, onClose }: ImportStockCsvModalProps) {
  const [file, setFile] = useState<File | null>(null);
  // Error validasi sisi client (sebelum request terkirim).
  const [validationError, setValidationError] = useState<string | null>(null);
  // Ringkasan hasil import — modal TIDAK langsung ditutup setelah sukses
  // supaya user bisa melihat baris mana yang gagal (partial success).
  const [result, setResult] = useState<StockBulkAdjustmentResultDto | null>(null);

  const mutation = useImportStockCsv();

  // Reset saat modal DIBUKA, bukan setelah animasi tutup: kalau dibuka lagi sebelum animasi
  // selesai, event "exit selesai" tidak terpanggil dan file serta hasil lama tertinggal.
  const resetMutation = mutation.reset;
  useEffect(() => {
    if (!opened) return;
    setFile(null);
    setValidationError(null);
    setResult(null);
    resetMutation();
  }, [opened, resetMutation]);

  const handleFileChange = (next: File | null) => {
    setFile(next);
    setValidationError(null);
    // Hasil import lama tidak relevan lagi begitu file diganti.
    setResult(null);
    mutation.reset();
  };

  const handleUpload = () => {
    if (!file) {
      setValidationError("Select a CSV file first");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setValidationError("File must have a .csv extension");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setValidationError("Maximum file size is 10 MB");
      return;
    }
    setValidationError(null);
    mutation.mutate(file, { onSuccess: (data) => setResult(data) });
  };

  const failedRows = result?.results.filter((r) => r.status === "failed") ?? [];

  return (
    <Modal opened={opened} onClose={onClose} title="Import stock adjustments" centered>
      <Stack gap="md">
        <FileInput
          label="File CSV"
          description="Header: sku,adjustment_type,quantity,reason. Maksimum 10 MB."
          placeholder="Select a .csv file"
          accept=".csv,text/csv"
          leftSection={<IconFileTypeCsv size={16} />}
          value={file}
          onChange={handleFileChange}
          clearable
          error={validationError}
        />

        {/* Error level-file dari server (400 csv kosong/tidak valid, 422). */}
        {mutation.isError && (
          <Text size="sm" c="red">
            {errorMessage(mutation.error)}
          </Text>
        )}

        {/* Ringkasan hasil import (HTTP 200 = partial success). */}
        {result && (
          <Alert
            color={result.failedCount > 0 ? "red" : "green"}
            title={`${result.successCount} succeeded, ${result.failedCount} failed out of ${result.total} total`}
          >
            {failedRows.length > 0 && (
              <Table withRowBorders={false} verticalSpacing={4}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Row</Table.Th>
                    <Table.Th>SKU</Table.Th>
                    <Table.Th>Error</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {failedRows.map((row) => (
                    <Table.Tr key={row.row}>
                      <Table.Td>{row.row}</Table.Td>
                      <Table.Td>{row.sku}</Table.Td>
                      <Table.Td>
                        <Text size="sm" c="red">
                          {row.error ?? "unknown error"}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Alert>
        )}

        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </Button>
          <Button onClick={handleUpload} loading={mutation.isPending} disabled={mutation.isPending}>
            Upload
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
