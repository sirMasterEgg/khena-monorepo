import { useMemo } from "react";
import { useDepartments, useEmploymentTypes } from "./careers";

/** Opsi dropdown department dan employment type untuk form lowongan. */
export function useJobMasterOptions() {
  const departmentQuery = useDepartments();
  const employmentTypeQuery = useEmploymentTypes();

  const departmentOptions = useMemo(
    () => departmentQuery.data?.map((d) => ({ value: d.id, label: d.name })) ?? [],
    [departmentQuery.data],
  );
  const employmentTypeOptions = useMemo(
    () => employmentTypeQuery.data?.map((e) => ({ value: e.id, label: e.name })) ?? [],
    [employmentTypeQuery.data],
  );

  return {
    departmentOptions,
    employmentTypeOptions,
    isLoading: departmentQuery.isLoading || employmentTypeQuery.isLoading,
  };
}
