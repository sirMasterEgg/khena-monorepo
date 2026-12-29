import type { AppConfig } from "../config/env";

type S3Config = Pick<
  AppConfig["storage"],
  "endpoint" | "region" | "bucket" | "accessKeyId" | "secretAccessKey"
>;

const sha256 = (data: string | Uint8Array) =>
  new Bun.CryptoHasher("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) =>
  new Bun.CryptoHasher("sha256", key).update(data).digest();
/** Encoding RFC 3986 yang dipakai SigV4 (lebih ketat dari encodeURIComponent). */
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** ETag datang kembali dari browser dan disisipkan ke XML: hanya karakter yang aman di XML. */
const ETAG = /^[\w+/=.-]{1,200}$/;

/**
 * Multipart upload S3 asli (Create/UploadPart/Complete/Abort). `Bun.S3Client` tidak membuka API ini, dan
 * menggabungkan part sendiri memuat seluruh file ke memori (500 MB → ±900 MB RSS). Request ditandatangani
 * SigV4 dan dikirim dengan `fetch`, tanpa SDK. Berlaku untuk S3, R2, dan MinIO (path-style).
 */
export class S3MultipartClient {
  constructor(private readonly config: S3Config) {}

  async create(key: string, contentType: string): Promise<{ uploadId: string }> {
    const response = await this.send("POST", key, { uploads: "" }, "", contentType);
    const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await response.text())?.[1];
    if (!uploadId) throw new Error("s3 multipart create returned no upload id");
    return { uploadId };
  }

  async uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Uint8Array,
  ): Promise<{ etag: string }> {
    const query = { partNumber: String(partNumber), uploadId };
    const response = await this.send("PUT", key, query, body);
    await response.body?.cancel();
    const etag = response.headers.get("etag")?.replaceAll('"', "");
    if (!etag) throw new Error("s3 upload part returned no etag");
    return { etag };
  }

  async complete(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<void> {
    const xml = [...parts]
      .sort((a, b) => a.partNumber - b.partNumber)
      .map(({ partNumber, etag }) => {
        if (!ETAG.test(etag)) throw new Error("invalid multipart etag");
        return `<Part><PartNumber>${partNumber}</PartNumber><ETag>"${etag}"</ETag></Part>`;
      })
      .join("");
    const body = `<CompleteMultipartUpload>${xml}</CompleteMultipartUpload>`;
    const response = await this.send("POST", key, { uploadId }, body);
    // S3 bisa menjawab 200 lalu mengirim <Error> di body.
    const text = await response.text();
    if (text.includes("<Error")) throw new Error(`s3 multipart complete failed: ${codeOf(text)}`);
  }

  async abort(key: string, uploadId: string): Promise<void> {
    const response = await this.send("DELETE", key, { uploadId }, "");
    await response.body?.cancel();
  }

  private async send(
    method: "POST" | "PUT" | "DELETE",
    key: string,
    query: Record<string, string>,
    body: Uint8Array | string,
    contentType?: string,
  ): Promise<Response> {
    const { accessKeyId, secretAccessKey, region, bucket } = this.config;
    const endpoint = new URL(this.config.endpoint);
    const path = `${endpoint.pathname.replace(/\/+$/, "")}/${bucket}/${key.split("/").map(encode).join("/")}`;
    const search = Object.entries(query)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, value]) => `${encode(name)}=${encode(value)}`)
      .join("&");
    const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    const day = timestamp.slice(0, 8);
    const payloadHash = sha256(body);
    const signedHeaders: [string, string][] = [
      ...(contentType ? [["content-type", contentType] as [string, string]] : []),
      ["host", endpoint.host],
      ["x-amz-content-sha256", payloadHash],
      ["x-amz-date", timestamp],
    ];
    const headerNames = signedHeaders.map(([name]) => name).join(";");
    const canonicalRequest = [
      method,
      path,
      search,
      ...signedHeaders.map(([name, value]) => `${name}:${value}`),
      "",
      headerNames,
      payloadHash,
    ].join("\n");
    const scope = `${day}/${region}/s3/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", timestamp, scope, sha256(canonicalRequest)].join(
      "\n",
    );
    const signingKey = [region, "s3", "aws4_request"].reduce(
      (derived, part) => hmac(derived, part),
      hmac(`AWS4${secretAccessKey}`, day),
    );
    const signature = hmac(signingKey, stringToSign).toString("hex");

    const response = await fetch(`${endpoint.origin}${path}?${search}`, {
      method,
      body: body.length > 0 ? body : undefined,
      headers: {
        ...Object.fromEntries(signedHeaders.filter(([name]) => name !== "host")),
        Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${headerNames}, Signature=${signature}`,
      },
    });
    if (!response.ok) {
      throw new Error(`s3 ${method} failed: ${response.status} ${codeOf(await response.text())}`);
    }
    return response;
  }
}

/** Hanya kode error S3 (mis. NoSuchUpload): body lengkapnya memuat nama bucket dan key. */
function codeOf(xml: string): string {
  return /<Code>([^<]+)<\/Code>/.exec(xml)?.[1] ?? "unknown";
}
