import { zodResolver } from "@hookform/resolvers/zod";
import { Box, Button, Center, PasswordInput, Stack, Text, TextInput, Title } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router";
import { isAppError } from "../../../application/shared/app-error";
import { container } from "../../../container";
import { useCaptcha } from "../../hooks/use-captcha";
import { errorMessage } from "../../lib/error-message";
import { notify } from "../../lib/notify";
import { useSession } from "../../stores/session.store";
import { type SignInFormData, signInSchema } from "./sign-in-schema";

/** Teks error sign in sama dengan backpanel lama ("invalid credentials"). */
function signInErrorMessage(error: unknown): string {
  return isAppError(error) && error.code === "UNAUTHORIZED"
    ? "invalid credentials"
    : errorMessage(error);
}

export function SignInPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setMe = useSession((state) => state.setMe);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInFormData>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const captcha = useCaptcha("admin_sign_in");

  const mutation = useMutation({
    meta: { action: "auth.sign_in" },
    mutationFn: async (data: SignInFormData) => {
      await container.auth.signIn(data.email, data.password, await captcha.getToken());
      return container.auth.getMe();
    },
    onSuccess: (me) => {
      setMe(me);
      const next = searchParams.get("next");
      navigate(next?.startsWith("/") && !next.startsWith("//") ? next : "/", { replace: true });
    },
    onError: (error) => {
      notify.error(signInErrorMessage(error));
    },
  });

  const onSubmit = (data: SignInFormData) => {
    mutation.mutate(data);
  };

  return (
    <Box style={{ minHeight: "100vh", display: "flex" }}>
      {/* Left panel */}
      <Center
        style={{
          flex: 1,
          background: "linear-gradient(135deg, #4a5568, #2d3748)",
        }}
      >
        <Stack gap="lg" align="center" c="white">
          <Title order={1} size={48} fw={700}>
            KHENA
          </Title>
          <Text size="xl" fw={500}>
            LIVING
          </Text>
        </Stack>
      </Center>

      {/* Right panel - Form */}
      <Center style={{ flex: 1 }}>
        <Stack gap="lg" style={{ width: "100%", maxWidth: "400px" }}>
          <Stack gap="xs">
            <Title order={2}>Welcome Back</Title>
            <Text c="dimmed">Sign in to access your KHENA admin panel.</Text>
          </Stack>

          <form onFocus={captcha.preload} onSubmit={handleSubmit(onSubmit)}>
            <Stack gap="md">
              <TextInput
                label="Email Address"
                placeholder="admin@khena.com"
                type="email"
                {...register("email")}
                error={errors.email?.message}
              />
              <PasswordInput
                label="Password"
                placeholder="Enter password"
                {...register("password")}
                error={errors.password?.message}
              />

              {/* Satu Box: container kosong yang berdiri sendiri mendapat jarak dari Stack. */}
              <Box>
                <div ref={captcha.containerRef} />
                <Button
                  type="submit"
                  fullWidth
                  loading={mutation.isPending}
                  disabled={mutation.isPending}
                >
                  Sign in
                </Button>
              </Box>
            </Stack>
          </form>

          <Text size="xs" c="dimmed" ta="center">
            Secure admin access. Only authorized users.
          </Text>
        </Stack>
      </Center>
    </Box>
  );
}
