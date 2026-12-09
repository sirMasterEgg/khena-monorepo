DROP INDEX "admin_auth_accounts_issuer_accountId_uidx";--> statement-breakpoint
DROP INDEX "auth_accounts_issuer_accountId_uidx";--> statement-breakpoint
ALTER TABLE "admin_auth_accounts" DROP COLUMN "issuer";--> statement-breakpoint
ALTER TABLE "auth_accounts" DROP COLUMN "issuer";