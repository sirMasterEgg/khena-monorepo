import type { PrivateFileStorage } from "../../src/application/ports/private-file-storage.port";
import { InMemoryFileStorage } from "./in-memory-file-storage";

/** Bucket privat palsu, terpisah dari `InMemoryFileStorage` (bucket publik) di container test. */
export class InMemoryPrivateFileStorage extends InMemoryFileStorage implements PrivateFileStorage {
  readonly visibility = "private";
}
