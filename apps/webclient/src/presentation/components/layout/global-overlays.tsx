import type { NavCollection, NavRoomGroup } from "@/domain/entities/navigation";
import { MobileMenu } from "@/presentation/components/layout/mobile-menu";
import { SearchOverlay } from "@/presentation/components/search/search-overlay";

/**
 * Overlay global yang dipasang sekali di root layout — mobile menu & search.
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
      <MobileMenu shopGroups={shopGroups} collections={navCollections} />
      <SearchOverlay />
    </>
  );
}
