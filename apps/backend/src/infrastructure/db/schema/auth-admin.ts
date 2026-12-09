/**
 * Tabel better-auth untuk auth ADMINISTRATOR (instance di infrastructure/auth/admin-auth.ts).
 * Pasangan dari auth-user.ts. Strukturnya sama persis, kecuali nama tabel dan
 * tanpa kolom `phone`.
 *
 * Isinya setara dengan hasil generate CLI (paket `auth`, BUKAN `@better-auth/cli`
 * yang berhenti di 1.4.x dan tidak punya kolom `issuer`):
 *
 *   bunx auth@latest generate --config scripts/auth-cli/admin-auth.cli.ts \
 *     --output <file sementara>
 *
 * Tabel-tabel di sini milik library, jadi konvensi repo (kolom audit
 * `...auditColumns`, PK `uuid`, soft delete) memang tidak berlaku (00 §5.4).
 */
import { relations } from "drizzle-orm";
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const admin_auth_users = pgTable("admin_auth_users", {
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
});

export const admin_auth_sessions = pgTable(
  "admin_auth_sessions",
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
      .references(() => admin_auth_users.id, { onDelete: "cascade" }),
  },
  (table) => [index("admin_auth_sessions_userId_idx").on(table.userId)],
);

export const admin_auth_accounts = pgTable(
  "admin_auth_accounts",
  {
    id: text("id").primaryKey(),
    issuer: text("issuer").notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => admin_auth_users.id, { onDelete: "cascade" }),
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
  (table) => [
    uniqueIndex("admin_auth_accounts_issuer_accountId_uidx").on(table.issuer, table.accountId),
    index("admin_auth_accounts_userId_idx").on(table.userId),
  ],
);

export const admin_auth_verifications = pgTable(
  "admin_auth_verifications",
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
  (table) => [index("admin_auth_verifications_identifier_idx").on(table.identifier)],
);

// Nama relasi `...ss` (dobel `s`) meniru hasil generate CLI. Jangan "dirapikan".
export const admin_auth_usersRelations = relations(admin_auth_users, ({ many }) => ({
  admin_auth_sessionss: many(admin_auth_sessions),
  admin_auth_accountss: many(admin_auth_accounts),
}));

export const admin_auth_sessionsRelations = relations(admin_auth_sessions, ({ one }) => ({
  admin_auth_users: one(admin_auth_users, {
    fields: [admin_auth_sessions.userId],
    references: [admin_auth_users.id],
  }),
}));

export const admin_auth_accountsRelations = relations(admin_auth_accounts, ({ one }) => ({
  admin_auth_users: one(admin_auth_users, {
    fields: [admin_auth_accounts.userId],
    references: [admin_auth_users.id],
  }),
}));
