import type { ReactNode } from "react";
import { PageView } from "@/presentation/components/PageView";
import { CartProvider } from "@/presentation/providers/cart-provider";
import { QueryProvider } from "@/presentation/providers/query-provider";
import { ToastProvider } from "@/presentation/providers/toast-provider";
import { UiProvider } from "@/presentation/providers/ui-provider";

/**
 * Satu titik komposisi seluruh provider client. `QueryProvider` memasang logger aksi (00 §7.4);
 * `PageView` mencatat `page.view`.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <ToastProvider>
        <UiProvider>
          <CartProvider>
            <PageView />
            {children}
          </CartProvider>
        </UiProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
