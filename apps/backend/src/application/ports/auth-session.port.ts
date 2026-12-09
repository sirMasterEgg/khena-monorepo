/** Sesi better-auth USER yang valid. */
export interface UserSession {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
}

/** Sesi better-auth ADMIN yang valid (belum dicek ke tabel administrators). */
export interface AdminAuthSession {
  sessionId: string;
  authUserId: string;
}

export interface SessionReader<T> {
  /** null kalau tidak ada sesi / sesi tidak valid. `headers` = request.headers (objek Headers). */
  read(headers: Headers): Promise<T | null>;
}
