/**
 * Data identitas & kontak toko (K35). SATU-SATUNYA tempat nilai ini ditulis; halaman menyusun
 * format tampilannya sendiri. Nomor WhatsApp TIDAK di sini: ada di env (beda per environment).
 */
export const SITE_INFO = {
  brandName: "Khena",
  email: "hello@khena.co.id",
  phone: "+62 812 3486 7890",
  hours: { days: "Monday–Friday", time: "09.00–18.00" },
  address: { street: "Jl. Senopati No. 25", district: "Jakarta Selatan", country: "Indonesia" },
  showroomCity: "Jakarta",
  mapsUrl: "https://maps.google.com/?q=Jl.+Senopati+No.+25+Jakarta+Selatan",
  instagramUrl: "https://instagram.com/khena.living",
} as const;
