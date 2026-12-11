import { zodResolver } from "@hookform/resolvers/zod";
import type { MeDto } from "@khena/shared";
import {
  Badge,
  Button,
  Container,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "react-hook-form";
import { PageHeader } from "../../components/PageHeader";
import { useUpdateMyProfile } from "../../hooks/access";
import { usePageTitle } from "../../hooks/usePageTitle";
import { errorMessage } from "../../lib/error-message";
import { applyServerErrors } from "../../lib/form-errors";
import { notify } from "../../lib/notify";
import { useSession } from "../../stores/session.store";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { type ProfileFormData, profileSchema } from "./profileSchema";

/** Nama bisa diubah; email dan role hanya ditampilkan (K37). */
function AccountDetailsForm({ me }: { me: MeDto }) {
  const update = useUpdateMyProfile();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: me.name },
  });
  const changed = watch("name").trim() !== me.name;

  const onSubmit = (data: ProfileFormData) =>
    update.mutate(data.name, {
      onSuccess: (updated) => {
        reset({ name: updated.name });
        notify.success("Profile updated");
      },
      onError: (error) => {
        if (applyServerErrors(error, setError)) return;
        notify.error(errorMessage(error));
      },
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="md">
        <TextInput label="Name" error={errors.name?.message} {...register("name")} />
        <TextInput label="Email" value={me.email} readOnly />
        <Group gap="xs">
          <Text size="sm" fw={500}>
            Role
          </Text>
          <Badge variant="light">{me.role.name}</Badge>
        </Group>
        <Group justify="flex-end">
          <Button type="submit" loading={update.isPending} disabled={!changed || update.isPending}>
            Save changes
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

export function ProfilePage() {
  usePageTitle("Profile");
  const me = useSession((state) => state.me);

  return (
    <Container size="xl">
      <PageHeader title="Profile" subtitle="Manage your account details and password" />
      <Stack gap="lg" maw={520}>
        <Paper withBorder p="lg">
          <Title order={4} mb="md">
            Account details
          </Title>
          {me && <AccountDetailsForm me={me} />}
        </Paper>
        <Paper withBorder p="lg">
          <Title order={4} mb="md">
            Change password
          </Title>
          <ChangePasswordForm />
        </Paper>
      </Stack>
    </Container>
  );
}
