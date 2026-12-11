import { zodResolver } from "@hookform/resolvers/zod";
import {
  Anchor,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  Radio,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { useCreateJob, useJob, useUpdateJob } from "@/presentation/hooks/careers";
import { useJobMasterOptions } from "@/presentation/hooks/useJobMasterOptions";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { type JobFormData, jobSchema } from "./jobSchema";

export function JobEditor() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { can } = usePermissions();
  const canSave = isEdit ? can("job.update") : can("job.create");

  usePageTitle(isEdit ? "Edit Position" : "Add Position");

  const { data: job, isLoading, isError, error } = useJob(id);

  // ID ngawur / backend mati → tampilkan alasan gagalnya, jangan diam saja
  // membiarkan form kosong seolah-olah mode create.
  useEffect(() => {
    if (isError) notify.error(errorMessage(error));
  }, [isError, error]);

  const {
    departmentOptions,
    employmentTypeOptions,
    isLoading: isLoadingOptions,
  } = useJobMasterOptions();

  // `values` (bukan `defaultValues`) supaya form ikut ter-update saat data detail datang.
  const values = useMemo<JobFormData | undefined>(
    () =>
      job
        ? {
            jobTitle: job.jobTitle,
            departmentId: job.department.id,
            location: job.location,
            employmentTypeId: job.employmentType.id,
            status: job.status,
            roleDescription: job.roleDescription,
            requirements: job.requirements,
            benefits: job.benefits ?? "",
          }
        : undefined,
    [job],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      jobTitle: "",
      departmentId: "",
      location: "",
      employmentTypeId: "",
      status: "open",
      roleDescription: "",
      requirements: "",
      benefits: "",
    },
    values,
  });

  const createMutation = useCreateJob();
  const updateMutation = useUpdateJob();
  const mutation = isEdit ? updateMutation : createMutation;

  const onSubmit = (form: JobFormData) => {
    const benefits = form.benefits.trim();
    const body = {
      jobTitle: form.jobTitle,
      departmentId: form.departmentId,
      location: form.location,
      employmentTypeId: form.employmentTypeId,
      status: form.status,
      roleDescription: form.roleDescription,
      requirements: form.requirements,
      // Create: kosong → jangan kirim (server simpan null).
      // Edit: kosong → kirim null supaya nilai lama benar-benar dihapus.
      ...(benefits ? { benefits } : isEdit ? { benefits: null } : {}),
    };
    const callbacks = {
      onSuccess: () => {
        notify.success(isEdit ? "Position updated" : "Position created");
        navigate("/jobs");
      },
      onError: (error: unknown) => notify.error(errorMessage(error)),
    };
    if (isEdit) updateMutation.mutate({ id: id as string, body }, callbacks);
    else createMutation.mutate(body, callbacks);
  };

  if (isEdit && isLoading) {
    return (
      <Container size="xl">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/jobs")}>
          Team
        </Anchor>
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/jobs")}>
          Jobs
        </Anchor>
        <Text size="sm" c="dimmed">
          {isEdit ? "Edit Position" : "Add Position"}
        </Text>
      </Breadcrumbs>

      <PageHeader
        title={isEdit ? "Edit Position" : "Add Position"}
        actions={
          <Group gap="sm">
            <Button type="button" variant="default" onClick={() => navigate("/jobs")}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmit(onSubmit)}
              loading={mutation.isPending}
              disabled={mutation.isPending || !canSave}
            >
              Save
            </Button>
          </Group>
        }
      />

      <Card withBorder>
        <Stack gap="md">
          <TextInput
            label="Position title"
            placeholder="e.g., Backend Engineer"
            {...register("jobTitle")}
            error={errors.jobTitle?.message}
          />

          <Grid gap="md">
            <Grid.Col span={6}>
              <Controller
                name="departmentId"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Department"
                    placeholder="Select department"
                    data={departmentOptions}
                    nothingFoundMessage={
                      isLoadingOptions
                        ? undefined
                        : "No departments yet. Add one in Departments & Types."
                    }
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? "")}
                    error={errors.departmentId?.message}
                  />
                )}
              />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput
                label="Location"
                placeholder="e.g., Jakarta"
                {...register("location")}
                error={errors.location?.message}
              />
            </Grid.Col>
          </Grid>

          <Grid gap="md">
            <Grid.Col span={6}>
              <Controller
                name="employmentTypeId"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Employment type"
                    placeholder="Select employment type"
                    data={employmentTypeOptions}
                    nothingFoundMessage={
                      isLoadingOptions
                        ? undefined
                        : "No employment types yet. Add one in Departments & Types."
                    }
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? "")}
                    error={errors.employmentTypeId?.message}
                  />
                )}
              />
            </Grid.Col>
            <Grid.Col span={6}>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Radio.Group label="Status" value={field.value} onChange={field.onChange}>
                    <Group gap="lg" mt="xs">
                      <Radio value="open" label="Open" />
                      <Radio value="closed" label="Closed" />
                    </Group>
                  </Radio.Group>
                )}
              />
            </Grid.Col>
          </Grid>

          <Textarea
            label="Role description"
            autosize
            minRows={4}
            {...register("roleDescription")}
            error={errors.roleDescription?.message}
          />

          <Textarea
            label="Requirements"
            autosize
            minRows={4}
            {...register("requirements")}
            error={errors.requirements?.message}
          />

          <Textarea
            label="Benefits (optional)"
            autosize
            minRows={3}
            {...register("benefits")}
            error={errors.benefits?.message}
          />
        </Stack>
      </Card>
    </Container>
  );
}
