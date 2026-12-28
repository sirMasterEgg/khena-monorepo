"use client";

import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { UserProfile } from "@/application/ports/user-auth-gateway.port";
import { containerClient } from "@/container.client";
import {
  useChangePassword,
  useSignIn,
  useSignOut,
  useSignUp,
  useUpdateProfile,
} from "@/presentation/hooks/auth";
import { errorMessage } from "@/presentation/lib/error-message";

export type AuthUser = UserProfile;

export type AuthResult = { ok: true } | { ok: false; message: string };

interface AuthContextValue {
  user: AuthUser | null;
  /** true selama sesi masih diambil dari server: render UI netral dulu. */
  isPending: boolean;
  signIn: (email: string, password: string, captchaToken: string) => Promise<AuthResult>;
  signUp: (input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    captchaToken: string;
  }) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  updateProfile: (input: { name?: string; phone?: string }) => Promise<AuthResult>;
  /** Sesi di perangkat lain dicabut; perangkat ini tetap login dengan sesi baru. */
  changePassword: (input: { currentPassword: string; newPassword: string }) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Sesi dibaca dari satu sumber kebenaran: `useSession()` gateway better-auth. Provider ini hanya
 * pembungkus tipis; tidak ada state atau localStorage sendiri untuk sesi.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = containerClient.auth.useSession();
  const signInMutation = useSignIn();
  const signUpMutation = useSignUp();
  const signOutMutation = useSignOut();
  const updateProfileMutation = useUpdateProfile();
  const changePasswordMutation = useChangePassword();

  const signIn = useCallback(
    async (email: string, password: string, captchaToken: string): Promise<AuthResult> => {
      try {
        await signInMutation.mutateAsync({ email, password, captchaToken });
        return { ok: true };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
    [signInMutation],
  );

  const signUp = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      phone: string;
      captchaToken: string;
    }): Promise<AuthResult> => {
      try {
        await signUpMutation.mutateAsync(input);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
    [signUpMutation],
  );

  const signOut = useCallback(async () => {
    // Sesi di-refetch otomatis oleh klien better-auth setelah sign out.
    await signOutMutation.mutateAsync();
  }, [signOutMutation]);

  const updateProfile = useCallback(
    async (input: { name?: string; phone?: string }): Promise<AuthResult> => {
      try {
        await updateProfileMutation.mutateAsync(input);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
    [updateProfileMutation],
  );

  const changePassword = useCallback(
    async (input: { currentPassword: string; newPassword: string }): Promise<AuthResult> => {
      try {
        await changePasswordMutation.mutateAsync({ ...input, revokeOtherSessions: true });
        return { ok: true };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
    [changePasswordMutation],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, isPending, signIn, signUp, signOut, updateProfile, changePassword }),
    [user, isPending, signIn, signUp, signOut, updateProfile, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam <AuthProvider>");
  return ctx;
}
