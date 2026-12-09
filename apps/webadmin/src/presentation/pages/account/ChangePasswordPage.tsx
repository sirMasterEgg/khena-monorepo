import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Card, Checkbox, PasswordInput, Stack } from "@mantine/core";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "../../components/PageHeader";
import { useChangePassword } from "../../hooks/access";
import { notifyError, notifySuccess } from "../../lib/notify";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Password lama wajib diisi"),
    newPassword: z
      .string()
      .min(8, "Minimal 8 karakter")
      .max(128, "Maksimal 128 karakter")
      .regex(/[A-Za-z]/, "Harus ada huruf")
      .regex(/[0-9]/, "Harus ada angka"),
    confirm: z.string(),
    revokeOtherSessions: z.boolean(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "Konfirmasi password tidak sama",
  });
type Values = z.infer<typeof schema>;

export function ChangePasswordPage() {
  const change = useChangePassword();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "", revokeOtherSessions: true },
  });

  async function onSubmit(values: Values) {
    try {
      await change.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        revokeOtherSessions: values.revokeOtherSessions,
      });
      notifySuccess("Password diubah");
      reset();
    } catch (error) {
      notifyError(error);
    }
  }

  return (
    <>
      <PageHeader title="Ganti password" />
      <Card withBorder maw={420}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack>
            <PasswordInput
              label="Password lama"
              autoComplete="current-password"
              error={errors.currentPassword?.message}
              {...register("currentPassword")}
            />
            <PasswordInput
              label="Password baru"
              autoComplete="new-password"
              error={errors.newPassword?.message}
              {...register("newPassword")}
            />
            <PasswordInput
              label="Konfirmasi password baru"
              autoComplete="new-password"
              error={errors.confirm?.message}
              {...register("confirm")}
            />
            <Controller
              control={control}
              name="revokeOtherSessions"
              render={({ field }) => (
                <Checkbox
                  label="Keluarkan dari perangkat lain"
                  checked={field.value}
                  onChange={(e) => field.onChange(e.currentTarget.checked)}
                />
              )}
            />
            <Button type="submit" loading={change.isPending}>
              Simpan
            </Button>
          </Stack>
        </form>
      </Card>
    </>
  );
}
