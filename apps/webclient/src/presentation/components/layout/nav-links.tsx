"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavCollection, NavRoomGroup } from "@/domain/entities/navigation";
import { MegaMenu } from "@/presentation/components/layout/mega-menu";
import { NAV_LINKS } from "@/presentation/components/layout/nav-data";
import { cn } from "@/presentation/lib/cn";

export function NavLinks({
  shopGroups,
  collections,
}: {
  shopGroups: NavRoomGroup[];
  collections: NavCollection[];
}) {
  const pathname = usePathname();

  return (
    <nav className="hidden items-center justify-center gap-10 lg:flex">
      {NAV_LINKS.map((link) => {
        const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);

        if (link.label === "SHOP" && shopGroups.length > 0) {
          return (
            <MegaMenu
              key={link.href}
              variant="shop"
              label={link.label}
              href={link.href}
              isActive={isActive}
              shopGroups={shopGroups}
            />
          );
        }

        if (link.label === "COLLECTION" && collections.length > 0) {
          return (
            <MegaMenu
              key={link.href}
              variant="collection"
              label={link.label}
              href={link.href}
              isActive={isActive}
              collections={collections}
            />
          );
        }

        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "text-sm uppercase tracking-button transition-colors duration-300 ease-brand",
              isActive ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
