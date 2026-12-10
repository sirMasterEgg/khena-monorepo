import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  createRoomType,
  deleteRoomType,
  listRoomTypes,
} from "../../application/catalog/room-type.use-cases";
import { container } from "../../container";

export const roomTypeKeys = { all: ["room-types"] as const };

export function useRoomTypes() {
  return useQuery({
    queryKey: roomTypeKeys.all,
    queryFn: () => listRoomTypes(container.roomTypes),
  });
}

export function useCreateRoomType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createRoomType(container.roomTypes, name),
    meta: { action: "catalog.room_type.create" },
    // Ditunggu supaya <Select> sudah punya opsi barunya saat pemanggil men-set nilainya.
    onSuccess: () => qc.invalidateQueries({ queryKey: roomTypeKeys.all }),
  });
}

export function useDeleteRoomType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRoomType(container.roomTypes, id),
    meta: { action: "catalog.room_type.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: roomTypeKeys.all }),
  });
}

/** Opsi room type untuk `<Select>` (value = id, label = nama). */
export function useRoomTypeOptions() {
  const { data, isLoading } = useRoomTypes();
  const options = useMemo(
    () => data?.data.map((rt) => ({ value: rt.id, label: rt.name })) ?? [],
    [data],
  );
  const nameById = useMemo(() => new Map(options.map((o) => [o.value, o.label])), [options]);
  return { options, nameById, isLoading };
}
