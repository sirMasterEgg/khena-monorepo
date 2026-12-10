import { notifications } from "@mantine/notifications";
import { errorMessage } from "./error-message";

/**
 * Wrapper tipis di atas `@mantine/notifications` (disalin dari backpanel lama) supaya pemanggilan
 * seragam dan bisa dipanggil dari mana saja, termasuk callback di luar komponen.
 */
export const notify = {
  success: (message: string, title = "Success") =>
    notifications.show({ message, title, color: "green" }),
  error: (message: string, title = "Failed") =>
    notifications.show({ message, title, color: "red" }),
  info: (message: string, title?: string) => notifications.show({ message, title, color: "blue" }),
};

// Pemakai halaman 07; dirombak bertahap di instruksi 12–16.
export const notifySuccess = (message: string) => notifications.show({ color: "green", message });
export const notifyError = (error: unknown) =>
  notifications.show({ color: "red", message: errorMessage(error) });
