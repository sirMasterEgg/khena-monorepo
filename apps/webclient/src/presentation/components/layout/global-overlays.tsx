import { Suspense } from "react";
import type { NavCollection, NavRoomGroup } from "@/domain/entities/navigation";
import { AccountDrawer } from "@/presentation/components/account/account-drawer";
import { CartDrawer } from "@/presentation/components/cart/cart-drawer";
import { MobileMenu } from "@/presentation/components/layout/mobile-menu";
import { UrlOverlayTrigger } from "@/presentation/components/layout/url-overlay-trigger";
import { SearchOverlay } from "@/presentation/components/search/search-overlay";

/**
 * Overlay global yang dipasang sekali di root layout — mobile menu, search, drawer keranjang, dan drawer akun.
 * `SearchOverlay` tidak lagi menerima produk/kategori/koleksi lewat props
 * (bagian fitur search product): ia mengambil hasil pencariannya sendiri
 * dari API lewat `apiClient`, bukan dari data yang di-fetch Server Component
 * di sini.
 */
export function GlobalOverlays({
  shopGroups,
  navCollections,
}: {
  shopGroups: NavRoomGroup[];
  navCollections: NavCollection[];
}) {
  return (
    <>
      <Suspense fallback={null}>
        <MobileMenu shopGroups={shopGroups} collections={navCollections} />
      </Suspense>
      <SearchOverlay />
      <CartDrawer />
      <AccountDrawer />
      {/* useSearchParams butuh boundary Suspense supaya halaman statis tetap bisa di-prerender. */}
      <Suspense fallback={null}>
        <UrlOverlayTrigger />
      </Suspense>
    </>
  );
}
