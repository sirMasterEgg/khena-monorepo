import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Card, PasswordInput, Stack, TextInput, Title } from "@mantine/core";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { container } from "../../../container";
import { codeOf } from "../../lib/error-message";
import { useSession } from "../../stores/session.store";

const schema = z.object({
  email: z.email("Email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
});
type Values = z.infer<typeof schema>;

export function LoginPage() {
  const [failed, setFailed] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const setMe = useSession((state) => state.setMe);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setFailed(false);
    try {
      await container.auth.signIn(values.email, values.password);
      const me = await container.auth.getMe();
      setMe(me);
      container.logger.log("auth.sign_in.success");
      const next = searchParams.get("next");
      navigate(next?.startsWith("/") ? next : "/", { replace: true });
    } catch (error) {
      container.logger.log("auth.sign_in.failure", { errorCode: codeOf(error) }, "warn");
      setFailed(true);
    }
  }

  return (
    <Stack align="center" mt={80}>
      <Card withBorder w={380} p="lg">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack>
            <Title order={3}>Masuk ke Khena Admin</Title>
            {failed && (
              <Alert color="red" data-testid="login-error">
                Email atau password salah
              </Alert>
            )}
            <TextInput
              label="Email"
              type="email"
              autoComplete="username"
              error={errors.email?.message}
              {...register("email")}
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register("password")}
            />
            <Button type="submit" loading={isSubmitting}>
              Masuk
            </Button>
          </Stack>
        </form>
      </Card>
    </Stack>
  );
}
