/** Data akun webclient: sesi user, wishlist (Saved Pieces), dan error auth untuk drawer akun. */
import { type Fixture, list, ok } from "./lib";
import { PRODUCT_SEEDS, summary } from "./webclient-catalog";

const SAVED = PRODUCT_SEEDS.slice(0, 3).map(summary);

/** Bentuk respons `GET /api/auth/get-session` better-auth untuk user login. */
function signedInSession(): Fixture {
  return {
    "GET /api/auth/get-session": ok({
      session: {
        id: "sess-1",
        userId: "user-1",
        token: "parity-token",
        expiresAt: "2026-12-08T03:00:00.000Z",
        createdAt: "2026-12-01T03:00:00.000Z",
        updatedAt: "2026-12-01T03:00:00.000Z",
        ipAddress: null,
        userAgent: null,
      },
      user: {
        id: "user-1",
        name: "Dewi Lestari",
        email: "dewi@example.com",
        emailVerified: false,
        image: null,
        createdAt: "2026-11-01T03:00:00.000Z",
        updatedAt: "2026-11-01T03:00:00.000Z",
        phone: "081234567890",
      },
    }),
  };
}

/** User login dengan tiga produk tersimpan (Saved Pieces di drawer dan /account). */
export function accountUserFixtures(): Fixture {
  const rows = SAVED.map((product, index) => ({ id: `wl-${index}`, product }));
  return {
    ...signedInSession(),
    // Halaman Saved Pieces (12 per halaman) dan seluruh SKU untuk hati di kartu produk (100).
    "GET /api/wishlists?limit=12&page=1": ok(list(rows, { page: 1, limit: 12 })),
    "GET /api/wishlists?limit=100&page=1": ok(list(rows, { page: 1, limit: 100 })),
  };
}

/** Tamu dengan percobaan sign in/sign up yang ditolak backend. */
export function accountGuestErrorFixtures(): Fixture {
  return {
    "POST /api/auth/sign-in/email": {
      status: 401,
      body: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" },
    },
    "POST /api/auth/sign-up/email": {
      status: 422,
      body: {
        code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        message: "User already exists. Use another email.",
      },
    },
  };
}
