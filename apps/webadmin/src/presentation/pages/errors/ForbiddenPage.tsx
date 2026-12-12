import { ErrorStatePage } from "./ErrorStatePage";

export function ForbiddenPage() {
  return (
    <div data-testid="forbidden-page">
      <ErrorStatePage
        title="Access denied"
        text="You don't have permission to view this page. Contact an owner if you need access."
      />
    </div>
  );
}
