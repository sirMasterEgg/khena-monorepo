/** Kolom audit entitas domain (00 §5.2), versi domain: waktu sebagai Date, pelaku sebagai string actor. */
export interface AuditInfo {
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}
