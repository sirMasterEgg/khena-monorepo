// Token CSRF disimpan di memori (cookie CSRF httpOnly tidak bisa dibaca JS). Sengaja bukan state
// React: tidak perlu re-render, dan infrastructure tidak boleh bergantung pada state UI.
let token: string | null = null;

export const csrfStore = {
  get: (): string | null => token,
  set: (value: string): void => {
    token = value;
  },
  clear: (): void => {
    token = null;
  },
};
