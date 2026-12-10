import type { NavigationMenu } from "../../domain/entities/navigation";
import type { NavigationRepository } from "../ports/navigation-repository.port";

/**
 * Navbar dirender di root layout, jadi error di sini merusak SELURUH situs. Fallback sengaja kosong
 * (bukan data hardcode): link statis navbar tetap berfungsi, hanya dropdown yang tanpa isi.
 */
export const NAVIGATION_FALLBACK: NavigationMenu = { shopGroups: [], collections: [] };

/** Tidak pernah melempar. */
export async function getNavigationMenu(repo: NavigationRepository): Promise<NavigationMenu> {
  try {
    return await repo.get();
  } catch (error) {
    console.error("[navigation] gagal memuat menu, memakai fallback kosong", error);
    return NAVIGATION_FALLBACK;
  }
}
