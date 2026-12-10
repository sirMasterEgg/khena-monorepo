/**
 * Data bersama fixture webclient (website lama = set `old`, webclient baru = set `new`).
 * Endpoint publik katalog di backend monorepo sengaja berbentuk sama dengan backend lama
 * (instruksi 11 §6), jadi bodynya identik; perbedaan kecil ditangani per generator.
 */
import { asset, data, type Fixture, list, ok } from "./lib";

export interface RoomFixture {
  id: string;
  name: string;
  slug: string;
  categories: { id: string; name: string; slug: string }[];
}

export const ROOMS: RoomFixture[] = [
  {
    id: "room-living",
    name: "Living Room",
    slug: "living-room",
    categories: [
      { id: "cat-sofa", name: "Sofa", slug: "sofa" },
      { id: "cat-lounge-chair", name: "Lounge Chair", slug: "lounge-chair" },
      { id: "cat-coffee-table", name: "Coffee Table", slug: "coffee-table" },
    ],
  },
  {
    id: "room-dining",
    name: "Dining Room",
    slug: "dining-room",
    categories: [
      { id: "cat-dining-table", name: "Dining Table", slug: "dining-table" },
      { id: "cat-dining-chair", name: "Dining Chair", slug: "dining-chair" },
    ],
  },
  {
    id: "room-bed",
    name: "Bed Room",
    slug: "bed-room",
    categories: [{ id: "cat-bed-frame", name: "Bed Frame", slug: "bed-frame" }],
  },
];

export const COLLECTIONS = [
  {
    id: "col-1",
    name: "Signature",
    slug: "signature",
    coverImage: asset("sofa-1.png"),
    heroImage: asset("sofa-1.png"),
    totalProducts: 6,
    hasSoldOutProduct: false,
  },
  {
    id: "col-2",
    name: "Linen Edit",
    slug: "linen-edit",
    coverImage: null,
    heroImage: null,
    totalProducts: 3,
    hasSoldOutProduct: true,
  },
  {
    id: "col-3",
    name: "Oak Series",
    slug: "oak-series",
    coverImage: asset("sofa-1.png"),
    heroImage: null,
    totalProducts: 4,
    hasSoldOutProduct: false,
  },
];

/** Respons yang dipakai semua halaman webclient: navbar, sesi tamu, dan log. */
export function webclientCommon(): Fixture {
  return {
    "GET /api/categories": ok(list(ROOMS, { limit: 3 })),
    "GET /api/collections": ok(list(COLLECTIONS, { limit: 10 })),
    // better-auth: tamu.
    "GET /api/auth/get-session": { status: 200, body: null },
    "POST /api/logs": ok(data({ accepted: 0 })),
  };
}
