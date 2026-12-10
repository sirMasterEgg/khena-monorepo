import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import type { CsvCodec } from "../../application/ports/csv-codec.port";

export class NodeCsvCodec implements CsvCodec {
  parse(text: string): Record<string, string>[] {
    return parse(text, { columns: true, skip_empty_lines: true, trim: true });
  }

  stringify(rows: Record<string, string | number>[], columns: readonly string[]): string {
    return stringify(rows, { header: true, columns: [...columns] });
  }
}
