import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createCareInstruction,
  deleteCareInstruction,
  updateCareInstruction,
} from "../../application/catalog/care-instruction.use-cases";
import type { CareInstructionInput } from "../../application/ports/care-instruction-repository.port";
import { container } from "../../container";

// Query daftarnya `useCareInstructions` (hooks/products), dipakai bersama form produk.
const careKey = ["care-instructions"] as const;

export function useCreateCareInstruction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CareInstructionInput) =>
      createCareInstruction(container.careInstructions, input),
    meta: { action: "catalog.care_instruction.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: careKey }),
  });
}

export function useUpdateCareInstruction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CareInstructionInput }) =>
      updateCareInstruction(container.careInstructions, id, input),
    meta: { action: "catalog.care_instruction.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: careKey }),
  });
}

export function useDeleteCareInstruction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCareInstruction(container.careInstructions, id),
    meta: { action: "catalog.care_instruction.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: careKey }),
  });
}
