import type { AuditInfo } from "../shared/audit";

export interface Finish extends AuditInfo {
  id: string;
  name: string;
}
