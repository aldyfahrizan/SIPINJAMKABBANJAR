#!/usr/bin/env bash
# Pemakaian: bash scripts/still.sh <berkas-props.json> <folder-keluar> <frame...>
# Membundel sekali, lalu merender still PNG ukuran penuh bernama f-<frame>.png.
# Pesan render masuk ke <folder-keluar>/still.log. Baris 404 untuk petak di luar kotak cakupan
# unduhan itu wajar dan disaring; galat lain tetap tercatat di log itu.
set -euo pipefail
props="$1"; keluar="$2"; shift 2
mkdir -p "$keluar"
log="$keluar/still.log"; : >"$log"
bundel=$(mktemp -d)
npx remotion bundle src/index.ts --out-dir="$bundel" >/dev/null
for f in "$@"; do
	n=$(printf '%04d' "$f")
	npx remotion still "$bundel" PetaSebaran "$keluar/f-$n.png" --frame="$f" --props="$props" 2>&1 \
		| grep -v -E '404|Not Found' >>"$log" || true
	echo "$keluar/f-$n.png"
done
rm -rf "$bundel"
