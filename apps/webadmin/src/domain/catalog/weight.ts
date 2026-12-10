// Form produk memakai kilogram (sama seperti backpanel lama), sedangkan backend menyimpan gram bulat.

/** Kilogram dari form -> gram bulat untuk API (dibulatkan supaya 1,2345 kg tidak kehilangan gramnya). */
export function kgToGrams(kg: number): number {
  return Math.round(kg * 1000);
}

/** Gram dari API -> kilogram untuk ditampilkan di form. */
export function gramsToKg(grams: number): number {
  return grams / 1000;
}
