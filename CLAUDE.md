# Radpack – Hinweise für Claude

Radpack ist die Planungs-App einer kleinen Radreise-Gruppe (4 Personen): Etappen aus Komoot, Unterkünfte je Nacht, An- und Rückreise je Person, gemeinsame Reisen über Supabase.

## Aufbau
- **Eine Datei**: `index.html` enthält HTML, CSS und JS (kein Build). `sw.js` ist der Service Worker, `manifest.webmanifest` das PWA-Manifest.
- **Veröffentlichung**: GitHub Pages aus `main` → https://stefcollabcode.github.io/tourplanner/ (Adresse bleibt so, Repo nicht umbenennen).
- **Version**: Bei jeder Änderung `VERSION` in `index.html` (wird unter Konto angezeigt) und `CACHE` in `sw.js` (`planer-X.Y`) gemeinsam hochzählen.
- **Speicher im Browser**: `localStorage` unter `LS='bikepacking-planer-v2'` (Schlüssel nicht ändern, sonst sind die Daten weg); daneben `-base` (Abgleich-Basis), `-seen`, `-prof`.
- **Supabase**: Tabellen `trips` (id, data jsonb, version, owner), `trip_members` (trip_id, email, invited_by), `profiles` (id, email, fig, nick); Schema und RLS in `supabase/schema.sql`. Registrierung nur mit Einladung.

## Datenmodell (Kurzfassung)
- Reise: `name, start, persons, rooms, tent, komoot, notes, days[]` (`todos` gibt es nicht mehr; wird beim Laden geleert).
- Tag: `type` = `ride` | `rest` | `travel`; `acc` = Unterkunft der Nacht (`status` offen/angefragt/gebucht/spontan/entfällt), `cands` = Optionen.
- Reisetag vor der ersten Etappe = Anreise, nach der letzten = Rückreise (`dayName`).
- `tix` am Reisetag: je Person (Schlüssel E-Mail, ohne Anmeldung `ich`) `{m: zug|auto|rad|andere, s: offen|gebucht, n}`. Jede Person ändert nur ihren Eintrag.
- Daten aus Cloud/Datei laufen immer durch `fixTrip`/`fixDay` (Bereinigung, Schutz vor kaputten Daten).

## Abgleich
- `cloudPull`/`cloudPush` mit Versionsprüfung; Konflikte per Drei-Wege-Zusammenführung `merge3` (Objekte je Schlüssel, Listen mit `id` je Eintrag; gleiches Feld beidseitig geändert → eigene Eingabe gilt). Keine „(meine Fassung)“-Kopien mehr.
- Neue Felder so anlegen, dass gleichzeitige Änderungen verschiedener Personen in verschiedenen Schlüsseln landen.

## Oberfläche (Stand 8.0)
- Tour: große Gesamt-km (bleiben stehen), Grat, Etappen-Karten (nur Etappen). Nächte-Liste chronologisch mit An-/Rückreise, Ampel nur als Punkt (grün/gelb/rot), darunter „+ Anreise / + Etappe / + Ruhetag / + Rückreise“.
- Reisename oben öffnet ein Auswahlmenü. Blätter schließen über den Griff (ziehen, antippen, daneben tippen); das ✕ ist nur noch für Tastatur/Vorlesen da. Ungespeicherte Änderungen → Rückfrage Speichern / Verwerfen / Weiter bearbeiten.

## Arbeitsweise mit der Nutzerin
- Antworten auf Deutsch, direkt, kritisch; Vorschläge mit Empfehlung.
- **Bei „erst Screenshots“ / „noch nicht umbauen“ die App nicht ändern**: Entwürfe nur per eingespritztem CSS/JS im Testbrowser zeigen.
- Änderungen als Branch + Pull Request; **mergen nur, wenn sie es ausdrücklich sagt**.
- Vor dem PR: `tests/run.sh` laufen lassen und Screenshots der echten App zeigen.

## Sicherheit (verbindlich)
- **Niemals** den Supabase Secret-/service_role-Schlüssel, das Datenbank-Passwort oder das iCloud-App-Passwort anfordern oder annehmen. Publishable Key und Projekt-URL sind öffentlich und in Ordnung.
- **Kein SQL in Supabase über Werkzeuge** (auch nicht über ein Supabase-MCP): SQL-Skripte schreiben, die Nutzerin führt sie selbst aus.
- Persönliche Daten (E-Mail-Adressen, Namen) nicht in Commits, Tests oder externe Anfragen; in Tests nur `@example.org`/`@x.de`.
- Einstellungen in Supabase (Mail-Absender, Vorlagen, erlaubte Adressen) ändert die Nutzerin selbst.

## Tests
- `tests/run.sh` führt alle Tests aus (Node + Playwright + Chromium; in der Cloud-Umgebung vorhanden). Jeder Test startet einen eigenen Server und eine nachgebaute Supabase (`tests/lib/fake-sb.js`), keine echten Daten.
- `abgleich` (Cloud-Abgleich, Einladen, Profile), `zusammenfuehren` (gleichzeitige Änderungen), `reisetage` (An-/Rückreise je Person, Menü), `ruhetage`, `einladungen`, `aufgaben`, `zeitzonen`, `fokus`, `blaetter` (Griff, Rückfrage).
- Neue Funktionen bekommen einen eigenen `*.test.js` im selben Stil (Ausgabe endet mit „N bestanden, M fehlgeschlagen“).
