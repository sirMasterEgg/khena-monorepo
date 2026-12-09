import { notifications } from "@mantine/notifications";
import { errorMessage } from "./error-message";

export const notifySuccess = (message: string) => notifications.show({ color: "green", message });
export const notifyError = (error: unknown) =>
  notifications.show({ color: "red", message: errorMessage(error) });
