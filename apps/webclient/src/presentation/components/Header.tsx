"use client";

import Link from "next/link";
import { FiShoppingCart, FiUser } from "react-icons/fi";
import { containerClient } from "@/container.client";
import { useCart } from "../hooks/useCart";

/** Header: menu, ikon keranjang (jumlah item ditambah di tahap keranjang), dan menu akun. */
export function Header() {
  const { user } = containerClient.auth.useSession();
  const { count } = useCart();
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-xl font-bold tracking-tight text-stone-900">
          Khena
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/" className="hover:text-amber-700">
            Beranda
          </Link>
          <Link href="/produk" className="hover:text-amber-700">
            Produk
          </Link>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          <Link
            href="/keranjang"
            aria-label="Keranjang"
            className="relative inline-flex items-center gap-1 hover:text-amber-700"
          >
            <FiShoppingCart size={20} />
            {count > 0 && (
              <span
                className="rounded-full bg-amber-600 px-1.5 text-xs text-white"
                data-testid="cart-count"
              >
                {count}
              </span>
            )}
          </Link>
          {user ? (
            <Link
              href="/akun"
              className="inline-flex items-center gap-1 hover:text-amber-700"
              data-testid="account-menu"
            >
              <FiUser size={18} /> {user.name}
            </Link>
          ) : (
            <Link href="/masuk" className="hover:text-amber-700">
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
