/** Pembuat id unik (UUID v7). */
export interface IdGenerator {
  next(): string;
}
