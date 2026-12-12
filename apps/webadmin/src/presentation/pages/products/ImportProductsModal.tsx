import type { ProductImportResultDto } from "@khena/shared";
import { Alert, Button, FileInput, Group, Modal, Stack, Table, Text } from "@mantine/core";
import { IconFileTypeCsv } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useImportProducts } from "@/presentation/hooks/products";
import { errorMessage } from "@/presentation/lib/error-message";

/** Batas ukuran file sesuai contract.md bagian 6 (POST /products/bulk). */
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

interface ImportProductsModalProps {
  opened: boolean;
  onClose: () => void;
}

export function ImportProductsModal({ opened, onClose }: ImportProductsModalProps) {
  const [file, setFile] = useState<File | null>(null);
  // Error validasi sisi client (sebelum request terkirim).
  const [validationError, setValidationError] = useState<string | null>(null);
  // Ringkasan hasil import — modal TIDAK langsung ditutup setelah sukses
  // supaya user bisa melihat baris mana yang gagal (partial success).
  const [result, setResult] = useState<ProductImportResultDto | null>(null);

  const mutation = useImportProducts();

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
    <Modal opened={opened} onClose={onClose} title="Import products" centered>
      <Stack gap="md">
        <FileInput
          label="CSV file"
          description="Same format as the Export result. Maximum 10 MB."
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
            color={result.failed > 0 ? "red" : "green"}
            title={`${result.success} succeeded, ${result.failed} failed out of ${result.total} total`}
          >
            {failedRows.length > 0 && (
              <Table withRowBorders={false} verticalSpacing={4}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Base SKU</Table.Th>
                    <Table.Th>Error</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {failedRows.map((row) => (
                    <Table.Tr key={`${row.row}-${row.baseSku}`}>
                      <Table.Td>{row.baseSku}</Table.Td>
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
