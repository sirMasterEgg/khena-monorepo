import { ErrorStatePage } from "./ErrorStatePage";

export function NotFoundPage() {
  return (
    <ErrorStatePage title="Page not found" text="The page you are looking for doesn't exist." />
  );
}
