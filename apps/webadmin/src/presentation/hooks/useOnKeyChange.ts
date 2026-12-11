import { useState } from "react";

/**
 * Menjalankan `onChange` setiap `key` berganti, termasuk saat pertama dipasang. `null` berarti data
 * belum ada: dicatat, tetapi `onChange` tidak dipanggil.
 *
 * Dipanggil saat render (pola React "adjust state during render"), jadi `onChange` HANYA boleh
 * mengubah state milik komponen pemanggil, tanpa efek samping lain.
 */
export function useOnKeyChange(key: string | null, onChange: () => void): void {
  const [previous, setPrevious] = useState<string | null>(null);
  if (previous === key) return;
  setPrevious(key);
  if (key !== null) onChange();
}
