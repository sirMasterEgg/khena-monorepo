import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Card, Checkbox, PasswordInput, Stack } from "@mantine/core";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "../../components/PageHeader";
import { useChangePassword } from "../../hooks/access";
import { notifyError, notifySuccess } from "../../lib/notify";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "At least 8 characters")
      .max(128, "At most 128 characters")
      .regex(/[A-Za-z]/, "Must contain a letter")
      .regex(/[0-9]/, "Must contain a number"),
    confirm: z.string(),
    revokeOtherSessions: z.boolean(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "Passwords do not match",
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
      notifySuccess("Password changed");
      reset();
    } catch (error) {
      notifyError(error);
    }
  }

  return (
    <>
      <PageHeader title="Change Password" />
      <Card withBorder maw={420}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack>
            <PasswordInput
              label="Current password"
              autoComplete="current-password"
              error={errors.currentPassword?.message}
              {...register("currentPassword")}
            />
            <PasswordInput
              label="New password"
              autoComplete="new-password"
              error={errors.newPassword?.message}
              {...register("newPassword")}
            />
            <PasswordInput
              label="Confirm new password"
              autoComplete="new-password"
              error={errors.confirm?.message}
              {...register("confirm")}
            />
            <Controller
              control={control}
              name="revokeOtherSessions"
              render={({ field }) => (
                <Checkbox
                  label="Sign out from other devices"
                  checked={field.value}
                  onChange={(e) => field.onChange(e.currentTarget.checked)}
                />
              )}
            />
            <Button type="submit" loading={change.isPending}>
              Save
            </Button>
          </Stack>
        </form>
      </Card>
    </>
  );
}
