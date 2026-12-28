"use client";

import { useMutation } from "@tanstack/react-query";
import { containerClient } from "@/container.client";

const auth = containerClient.auth;

// meta.action → log `<aksi>.success` / `<aksi>.failure` otomatis (auth.sign_up.success, dst.).
export const useSignUp = () =>
  useMutation({
    mutationFn: ({
      captchaToken,
      ...input
    }: {
      name: string;
      email: string;
      phone: string;
      password: string;
      captchaToken: string;
    }) => auth.signUp(input, captchaToken),
    meta: { action: "auth.sign_up" },
  });
export const useSignIn = () =>
  useMutation({
    mutationFn: (v: { email: string; password: string; captchaToken: string }) =>
      auth.signIn(v.email, v.password, v.captchaToken),
    meta: { action: "auth.sign_in" },
  });
export const useSignOut = () =>
  useMutation({ mutationFn: () => auth.signOut(), meta: { action: "auth.sign_out" } });
export const useUpdateProfile = () =>
  useMutation({
    mutationFn: (input: { name?: string; phone?: string }) => auth.updateProfile(input),
    meta: { action: "auth.update_profile" },
  });
export const useChangePassword = () =>
  useMutation({
    mutationFn: (input: {
      currentPassword: string;
      newPassword: string;
      revokeOtherSessions: boolean;
    }) => auth.changePassword(input),
    meta: { action: "auth.change_password" },
  });
export const useRequestPasswordReset = () =>
  useMutation({
    mutationFn: (v: { email: string; redirectTo: string; captchaToken: string }) =>
      auth.requestPasswordReset(v.email, v.redirectTo, v.captchaToken),
    meta: { action: "auth.request_password_reset" },
  });
export const useResetPassword = () =>
  useMutation({
    mutationFn: (v: { token: string; newPassword: string }) =>
      auth.resetPassword(v.token, v.newPassword),
    meta: { action: "auth.reset_password" },
  });
