import type { OrderCompanyDto } from "@khena/shared";

/** Identitas toko pada invoice dan label pengiriman (sama dengan backend lama). */
export const COMPANY_INFO: OrderCompanyDto = {
  name: "Khena",
  address: "Jl. Contoh No. 1, Bandung, Jawa Barat",
  phone: "+62 800 0000 0000",
  email: "hello@khena.id",
  zipCode: "40111",
};
