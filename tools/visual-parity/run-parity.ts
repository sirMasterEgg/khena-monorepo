/**
 * Jalankan parity: baseline dari app lama dibuat ulang, app baru dibandingkan, lalu baseline regresi
 * (screenshot app baru yang di-commit) diperiksa. Argumen tambahan (mis. --grep) diteruskan ke semua langkah.
 */
const extra = process.argv.slice(2);

async function run(args: string[]): Promise<number> {
  // --pass-with-no-tests: --grep boleh hanya cocok dengan sebagian langkah.
  const proc = Bun.spawn(
    ["bunx", "playwright", "test", ...args, "--pass-with-no-tests", ...extra],
    {
      cwd: import.meta.dirname,
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  return await proc.exited;
}

const old = await run(["--project=old", "--update-snapshots"]);
if (old !== 0) process.exit(old);
// Beri waktu dev server (vite) dari langkah pertama melepas kunci port sebelum langkah berikutnya.
await Bun.sleep(3000);
const fresh = await run(["--project=new", "--no-deps"]);
await Bun.sleep(3000);
const regression = await run(["--project=regression", "--no-deps"]);
process.exit(fresh !== 0 ? fresh : regression);
