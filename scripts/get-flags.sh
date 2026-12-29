#!/bin/bash
# Downloads flag images from Wikimedia Commons into flags/ as 480px-wide PNGs, for the "Flags of the World" set.
# Safe to re-run: files already downloaded are skipped. Failures are listed at the end.
# Most flags are public domain; see each file's page on commons.wikimedia.org for licensing details.
set -u
cd "$(dirname "$0")/.."
mkdir -p flags
UA="flashcards-flag-fetch/1.0 (personal study app; one-off download)"
fail=()
while IFS=$'\t' read -r slug file; do
  [ -s "flags/$slug.png" ] && continue
  ok=""
  for try in 1 2 3; do
    code=$(curl -sL -A "$UA" -o "flags/$slug.png" -w '%{http_code}' "https://commons.wikimedia.org/wiki/Special:FilePath/$file?width=480")
    if [ "$code" = "200" ] && [ -s "flags/$slug.png" ]; then ok=1; break; fi
    [ "$code" = "429" ] && sleep $((try * 5)) || break
  done
  if [ -z "$ok" ]; then rm -f "flags/$slug.png"; fail+=("$slug ($code) $file"); else printf '.'; fi
  sleep 0.4
done < scripts/flag-sources.tsv
echo
echo "Done: $(ls flags/*.png 2>/dev/null | wc -l | tr -d ' ') images in flags/"
if [ ${#fail[@]} -gt 0 ]; then echo "FAILED (${#fail[@]}):"; printf '  %s\n' "${fail[@]}"; fi
