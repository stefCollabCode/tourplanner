#!/usr/bin/env bash
# Alle Radpack-Tests nacheinander. Braucht Node, Playwright und Chromium (in der Cloud-Umgebung vorhanden).
# Jeder Test startet einen eigenen kleinen Server und eine nachgebaute Supabase (lib/fake-sb.js) – keine echten Daten.
cd "$(dirname "$0")" || exit 1
fail=0
for t in *.test.js; do
  out=$(timeout 600 node "$t" 2>&1); line=$(printf '%s\n' "$out" | grep -E 'bestanden, [0-9]+ fehlgeschlagen' | tail -1)
  if printf '%s' "$line" | grep -q ' 0 fehlgeschlagen'; then echo "OK    $t  ($line)"
  else echo "FEHLER $t  ${line:-kein Ergebnis}"; printf '%s\n' "$out" | grep -E '❌|Error' | head -5; fail=1; fi
done
exit $fail
