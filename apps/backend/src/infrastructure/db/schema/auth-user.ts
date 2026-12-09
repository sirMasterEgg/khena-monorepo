/**
 * Tabel better-auth untuk auth USER webclient (instance di infrastructure/auth/user-auth.ts).
 * Pasangan dari auth-admin.ts. Strukturnya sama persis, kecuali nama tabel dan
 * kolom tambahan `phone` (additionalFields).
 *
 * Isinya setara dengan hasil generate CLI (paket `auth`, BUKAN `@better-auth/cli` yang berhenti
 * di 1.4.x). Kolom `issuer` pada tabel account HANYA ada di better-auth 1.7.0–1.7.2; di versi
 * terpasang (1.7.30) better-auth tidak menulisnya sehingga insert gagal (migrasi 0001 membuangnya):
 *
 *   bunx auth@latest generate --config scripts/auth-cli/user-auth.cli.ts \
 *     --output <file sementara>
 *
 * TAMBAHAN LOKAL (hilang kalau file di-generate ulang, tambahkan kembali): unique index
 * `auth_users_phone_unique`. better-auth tidak punya atribut `unique` untuk additionalFields.
 *
 * Tabel-tabel di sini milik library, jadi konvensi repo (kolom audit
 * `...auditColumns`, PK `uuid`, soft delete) memang tidak berlaku (00 §5.4).
 */
import { relations } from "drizzle-orm";
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const auth_users = pgTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    phone: text("phone").notNull(),
  },
  // TAMBAHAN LOKAL — hilang kalau file di-generate ulang.
  // Keunikan telepon juga dicek policy (pesan "phone already exists"); index ini pengaman race condition.
  (table) => [uniqueIndex("auth_users_phone_unique").on(table.phone)],
);

export const auth_sessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => auth_users.id, { onDelete: "cascade" }),
  },
  (table) => [index("auth_sessions_userId_idx").on(table.userId)],
);

export const auth_accounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => auth_users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("auth_accounts_userId_idx").on(table.userId)],
);

export const auth_verifications = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);

// Nama relasi `...ss` (dobel `s`) meniru hasil generate CLI. Jangan "dirapikan".
export const auth_usersRelations = relations(auth_users, ({ many }) => ({
  auth_sessionss: many(auth_sessions),
  auth_accountss: many(auth_accounts),
}));

export const auth_sessionsRelations = relations(auth_sessions, ({ one }) => ({
  auth_users: one(auth_users, {
    fields: [auth_sessions.userId],
    references: [auth_users.id],
  }),
}));

export const auth_accountsRelations = relations(auth_accounts, ({ one }) => ({
  auth_users: one(auth_users, {
    fields: [auth_accounts.userId],
    references: [auth_users.id],
  }),
}));
