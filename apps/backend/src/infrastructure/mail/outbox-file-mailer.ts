import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Mailer, MailMessage } from "../../application/ports/mailer.port";

/**
 * Mailer "outbox": setiap email ditulis sebagai satu file JSON, tanpa SMTP. Dipakai development
 * dan e2e (spec membaca file terbaru untuk mengambil link reset). Isi email boleh memuat link
 * reset, tapi isi itu TIDAK boleh masuk logger (00 §7.3), jadi kelas ini sengaja tidak punya logger.
 */
export class OutboxFileMailer implements Mailer {
  constructor(
    private readonly deps: { dir: string; from: string; nextId: () => string; now: () => Date },
  ) {}

  async send(message: MailMessage): Promise<void> {
    await mkdir(this.deps.dir, { recursive: true });
    const stamp = this.deps.now().toISOString().replace(/[:.]/g, "-");
    const file = join(this.deps.dir, `${stamp}-${this.deps.nextId()}.json`);
    const body = { from: this.deps.from, ...message };
    await writeFile(file, `${JSON.stringify(body, null, 2)}\n`, "utf8");
  }
}
