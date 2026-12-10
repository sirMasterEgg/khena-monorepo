#!/usr/bin/env bash
# Membuat ulang baseline website/backpanel lama (project `old`), satu test per proses Playwright.
#
# Kenapa satu per satu: `next dev` website lama menyimpan hasil fetch `revalidate` di memori selama
# server hidup, jadi skenario berikutnya pada URL API yang sama mendapat data skenario sebelumnya.
# Playwright mematikan server yang ia nyalakan di akhir tiap proses, sehingga tiap test mulai dari
# cache kosong.
#
# Pemakaian: ./update-old-baselines.sh [pola-grep]   (default: semua test webclient)
set -euo pipefail
cd "$(dirname "$0")"
pattern="${1:-webclient/}"
mapfile -t titles < <(bunx playwright test --project=old --list --grep "$pattern" 2>/dev/null \
  | sed -n 's/^.*parity\.ts:[0-9]*:[0-9]* › //p')
for title in "${titles[@]}"; do
  echo "== $title"
  bunx playwright test --project=old --update-snapshots=all --grep "${title}\$" >/dev/null
done
