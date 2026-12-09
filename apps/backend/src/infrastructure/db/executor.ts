import type { Db } from "./client";

/** Transaksi Drizzle. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Yang diterima constructor repository: koneksi biasa ATAU transaksi. */
export type DbExecutor = Db | Tx;
