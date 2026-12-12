/**
 * Pratinjau SKU varian salinan, rumus yang sama dengan backend: base SKU baru + akhiran lama.
 * Contoh: `SOFA01-GRY` dengan base `SOFA01` → `SOFA02-GRY`.
 */
export function duplicatedSku(sku: string, sourceBaseSku: string, baseSku: string): string {
  return `${baseSku}${sku.slice(sourceBaseSku.length)}`;
}
