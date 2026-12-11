#!/usr/bin/env bash
# Membuat ulang baseline website/backpanel lama (project `old`), satu test per proses Playwright.
#
# Kenapa satu per satu: `next dev` website lama menyimpan hasil fetch `revalidate` di memori selama
# server hidup, jadi skenario berikutnya pada URL API yang sama mendapat data skenario sebelumnya.
# Playwright mematikan server yang ia nyalakan di akhir tiap proses, sehingga tiap test mulai dari
# cache kosong.
#
# Test yang gagal tidak menghentikan skrip (dilaporkan di akhir dengan kode keluar 1), supaya satu
# spec yang salah tidak membuat baseline lain tertinggal.
#
# Pemakaian: ./update-old-baselines.sh [pola-grep]   (default: semua test webclient)
set -uo pipefail
cd "$(dirname "$0")"
# Tanpa "/" di belakang: di Windows path pada judul test memakai backslash.
pattern="${1:-webclient}"
mapfile -t titles < <(bunx playwright test --project=old --list --grep "$pattern" 2>/dev/null \
  | sed -n 's/^.*parity\.ts:[0-9]*:[0-9]* › //p')
if [ "${#titles[@]}" -eq 0 ]; then
  echo "tidak ada test yang cocok dengan pola: $pattern" >&2
  exit 1
fi
failed=0
for title in "${titles[@]}"; do
  echo "== $title"
  if ! bunx playwright test --project=old --update-snapshots=all --grep "${title}\$" >/dev/null; then
    echo "GAGAL: $title"
    failed=1
  fi
done
exit "$failed"
