import type { UploadSource } from "../../application/ports/media-repository.port";

/** Membungkus `File` browser sebagai `UploadSource` untuk use case upload. */
export class FileUploadSource implements UploadSource {
  readonly name: string;
  readonly type: string;
  readonly size: number;

  private readonly file: File;

  constructor(file: File) {
    this.file = file;
    this.name = file.name;
    this.type = file.type;
    this.size = file.size;
  }

  async slice(start: number, end: number): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array(await this.file.slice(start, end).arrayBuffer());
  }
}
