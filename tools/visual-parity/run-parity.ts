/** Jalankan parity: baseline dari app lama dibuat ulang, lalu app baru dibandingkan. Argumen tambahan (mis. --grep) diteruskan ke kedua langkah. */
const extra = process.argv.slice(2);

async function run(args: string[]): Promise<number> {
  const proc = Bun.spawn(["bunx", "playwright", "test", ...args, ...extra], {
    cwd: import.meta.dirname,
    stdout: "inherit",
    stderr: "inherit",
  });
  return await proc.exited;
}

const old = await run(["--project=old", "--update-snapshots"]);
if (old !== 0) process.exit(old);
// Beri waktu dev server (vite) dari langkah pertama melepas kunci port sebelum langkah kedua.
await Bun.sleep(3000);
process.exit(await run(["--project=new", "--no-deps"]));
