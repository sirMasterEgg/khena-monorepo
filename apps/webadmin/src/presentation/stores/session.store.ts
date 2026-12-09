import type { MeDto } from "@khena/shared";
import { create } from "zustand";

interface SessionState {
  status: "loading" | "authenticated" | "anonymous";
  me: MeDto | null;
  setMe: (me: MeDto | null) => void;
}

export const useSession = create<SessionState>((set) => ({
  status: "loading",
  me: null,
  setMe: (me) => set({ me, status: me ? "authenticated" : "anonymous" }),
}));
