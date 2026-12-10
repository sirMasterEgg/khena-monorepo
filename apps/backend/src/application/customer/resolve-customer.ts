import { normalizeCustomerEmail } from "../../domain/customer/customer";
import type { CustomerRepository } from "../../domain/customer/customer.repository";
import type { Actor } from "../../domain/shared/actor";
import type { IdGenerator } from "../ports/id-generator.port";

/**
 * Menautkan akun website ke customer (dipanggil di dalam UoW checkout user login).
 * Urutan: tautan yang sudah ada, customer tanpa akun dengan email sama, dengan telepon sama,
 * lalu buat baru. Mengembalikan id customer, atau null kalau email/telepon sudah dipakai
 * customer lain yang tertaut ke akun berbeda (order tetap dibuat tanpa customer).
 */
export async function resolveCustomerForUser(
  customers: CustomerRepository,
  ids: IdGenerator,
  user: { id: string; name: string; email: string; phone: string },
  now: Date,
  actor: Actor,
): Promise<string | null> {
  const email = normalizeCustomerEmail(user.email);
  const phone = user.phone.trim();

  await customers.lockUser(user.id);
  const linked = await customers.findByUserId(user.id);
  if (linked) return linked.id;

  const byEmail = await customers.findUnlinkedByEmail(email);
  if (byEmail) return (await customers.linkUser(byEmail.id, user.id, actor)).id;

  const byPhone = await customers.findUnlinkedByPhone(phone);
  if (byPhone) return (await customers.linkUser(byPhone.id, user.id, actor)).id;

  // Email/telepon dimiliki customer yang tertaut ke akun lain: jangan membajak dan jangan gagal.
  if ((await customers.findByEmail(email)) || (await customers.findByPhone(phone))) return null;

  const created = await customers.create(
    { id: ids.next(), name: user.name.trim(), email, phone, joinedAt: now, userId: user.id },
    actor,
  );
  return created.id;
}
