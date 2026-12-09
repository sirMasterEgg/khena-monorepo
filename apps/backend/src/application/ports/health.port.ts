export interface DatabaseHealth {
  ping(): Promise<boolean>;
}
