import { type ReactNode, Suspense } from "react";
import { PageView } from "@/presentation/components/PageView";
import { AuthProvider } from "@/presentation/providers/auth-provider";
import { CartProvider } from "@/presentation/providers/cart-provider";
import { QueryProvider } from "@/presentation/providers/query-provider";
import { ToastProvider } from "@/presentation/providers/toast-provider";
import { UiProvider } from "@/presentation/providers/ui-provider";
import { WishlistProvider } from "@/presentation/providers/wishlist-provider";

/**
 * Satu titik komposisi seluruh provider client. `QueryProvider` memasang logger aksi (00 §7.4);
 * `PageView` mencatat `page.view`.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <ToastProvider>
        <UiProvider>
          <AuthProvider>
            <WishlistProvider>
              <CartProvider>
                {/* usePathname/useParams butuh Suspense supaya cangkang halaman tetap bisa diprerender. */}
                <Suspense fallback={null}>
                  <PageView />
                </Suspense>
                {children}
              </CartProvider>
            </WishlistProvider>
          </AuthProvider>
        </UiProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
