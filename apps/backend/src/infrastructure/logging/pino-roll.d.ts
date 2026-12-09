// pino-roll tidak menyertakan tipe. Deklarasi minimal untuk opsi yang kita pakai
// (lihat node_modules/pino-roll/README.md). Menambah opsi: tambahkan di sini.
declare module "pino-roll" {
  import type { DestinationStream } from "pino";

  interface PinoRollOptions {
    file: string;
    frequency?: "daily" | "hourly" | number | string;
    size?: number | string;
    dateFormat?: string;
    extension?: string;
    mkdir?: boolean;
    symlink?: boolean;
    limit?: { count?: number; removeOtherLogFiles?: boolean };
  }

  export default function pinoRoll(options: PinoRollOptions): Promise<DestinationStream>;
}
