# Radpack – Hinweise für Claude

Radpack ist die Planungs-App einer kleinen Radreise-Gruppe (4 Personen): Etappen aus Komoot, Unterkünfte je Nacht, An- und Rückreise je Person, gemeinsame Reisen über Supabase.

## Aufbau
- **Eine Datei**: `index.html` enthält HTML, CSS und JS (kein Build). `sw.js` ist der Service Worker, `manifest.webmanifest` das PWA-Manifest.
- **Veröffentlichung**: GitHub Pages aus `main` → https://stefcollabcode.github.io/tourplanner/ (Adresse bleibt so, Repo nicht umbenennen).
- **Icon**: Quelle sind `icon-quelle.svg` (192/512/apple-touch 180) und `icon-maskable-quelle.svg` (Android, Motiv kleiner für die runde Maske); PNGs daraus mit Chromium erzeugen, keine gemalten Ecken.
- **Version**: Bei jeder Änderung `VERSION` in `index.html` (unter Konto → „Über die App“) und `CACHE` in `sw.js` (`planer-X.Y`) gemeinsam hochzählen.
- **Speicher im Browser**: `localStorage` unter `LS='bikepacking-planer-v2'` (Schlüssel nicht ändern, sonst sind die Daten weg); daneben `-base` (Abgleich-Basis), `-seen`, `-prof`.
- **Supabase**: Tabellen `trips` (id, data jsonb, version, owner), `trip_members` (trip_id, email, invited_by), `profiles` (id, email, fig, nick); Schema und RLS in `supabase/schema.sql`. Registrierung nur mit Einladung (Auth Hook „Before User Created“ → `hook_nur_eingeladene`, eingeschaltet).
- **Mailversand** (Bestätigung, Passwort zurücksetzen): über iCloud-SMTP der Nutzerin, eingerichtet in Supabase (Authentication › SMTP). Das App-Passwort liegt nur dort; Änderungen daran macht die Nutzerin selbst.

## Datenmodell (Kurzfassung)
- Reise: `name, start, persons, rooms, tent, komoot, notes, fin, days[]` (`fin` = „Angekommen …“-Text je Person, Schlüssel wie bei `tix`) (`todos` gibt es nicht mehr; wird beim Laden geleert).
- Tag: `type` = `ride` | `rest` | `travel`; `acc` = Unterkunft der Nacht (`status` offen/angefragt/gebucht/spontan/entfällt), `cands` = Optionen, jede mit eigener `id` (ältere ohne Kennung bekommen in `fixDay` eine feste aus Tag-ID und Position, `candId`).
- `done` an der Etappe: gefahrene Werte je Person `{km,min,up,dn,src: komoot|gpx|hand, alt?, tour?, at?, st?}` (`at` = Ankunft „HH:MM“, `st` = von Hand gewählte Stempel-Szene aus `STK`); Schlüssel `*` = von der Erstellerin für alle. Angezeigt werden eigene, sonst `*`, sonst geplante Werte (`doneOf`).
- Reisetag vor der ersten Etappe = Anreise, nach der letzten = Rückreise (`dayName`).
- `tix` am Reisetag: je Person (Schlüssel E-Mail, ohne Anmeldung `ich`) `{m: zug|auto|rad|andere, s: offen|gebucht, n, ab, an}` (`ab`/`an` = Abfahrt/Ankunft „HH:MM“, nur bei zug/andere). Jede Person ändert nur ihren Eintrag.
- Daten aus Cloud/Datei laufen immer durch `fixTrip`/`fixDay` (Bereinigung, Schutz vor kaputten Daten).

## Abgleich
- `cloudPull`/`cloudPush` mit Versionsprüfung; Konflikte per Drei-Wege-Zusammenführung `merge3` (Objekte je Schlüssel, Listen mit `id` je Eintrag – Tage und Unterkunft-Optionen; gleiches Feld beidseitig geändert → eigene Eingabe gilt). Keine „(meine Fassung)“-Kopien mehr.
- Neue Felder so anlegen, dass gleichzeitige Änderungen verschiedener Personen in verschiedenen Schlüsseln landen.

## Oberfläche (Stand 8.20)
- Tour: große km-Zahl oben zeigt die aktive Karte (Startkarte → Gesamte Tour, Etappe → deren km/hm/Zeit/Datum), Grat, Kartenleiste. Erste Karte = **Startkarte** (Sonderkarte ohne farbigen Rand, ohne Profil und ohne graue Felder): Start → Ziel, Zeitraum, Countdown, Gesamtwerte als Zeile, Etappen/Nächte/Buchungsstand, Länder, Text „Es geht los …“ (= `notes`, ungekürzt; im Assistenten gleich benannt). Antippen öffnet Reise bearbeiten mit Fokus in diesem Text; nicht verschiebbar. Danach Etappen-Karten (Knopf „Gefahrene Tour hochladen“ unter der Unterkunft, immer sichtbar, vor dem Etappentag nur Hinweis „geht erst ab …“; sonst Komoot-Link, GPX oder von Hand; danach zeigt die Karte die gefahrenen Werte mit „✓ Gefahren“, oben bleiben die geplanten mit „· geplant“). Letzte Karte = **Zielkarte**, Aufbau wie die Startkarte: Ziel, Stand geplant/unterwegs/geschafft, gefahrene Gesamtwerte (fehlende Etappen mit Planwerten, „N von M gefahren“), Länder, „Angekommen …“ je Person (auf der Karte 3 Zeilen, Antippen öffnet das Blatt mit ganzem Text). Am Rand der Kartenleiste runde Knöpfe « » (`railNav`/`railEnd`): springen zur Start- bzw. Zielkarte, sichtbar nur, wenn es in diese Richtung weitergeht. Unterwegs zeigt die Leiste beim Öffnen einer Reise (einmal je Reise und Tag, `TODAYK`/`todayK`) die heutige Etappe, an Ruhe-/Reisetagen die nächste. Karten verschieben (lange drücken, ziehen): Platz unter den Etappen wird in den Tag-Index umgerechnet; gleicher Platz → nichts verschieben (sonst sprang Etappe 1 vor die Anreise). Nächte-Liste chronologisch mit An-/Rückreise (Zeile: Titel + Verkehrsmittel-Symbol ohne Text, darunter Strecke, darunter fett „Ab 8:12 · An 9:35“; Notizen nur im Tag selbst), Ampel nur als Punkt (grün/gelb/rot, kein Text), darunter „+ Anreise / + Etappe / + Ruhetag / + Rückreise“.
- **Stempel** (8.18): Jede Etappenkarte trägt oben rechts (146 px, darf Datum und Ende des Ortsnamens überdecken – so gewollt, 8.20) einen runden Stempel, je Etappe fest, aber unterschiedlich gedreht und leicht versetzt (`stampPose` aus der Tag-ID, 8.19) (Rollenkette, oben „RADPACK“, Mitte Szene + Ankunftszeit, unten Spruch). Ohne Eintrag blasses Wasserzeichen (Grundstempel „Kontrolle n“); sobald irgendjemand aus der Gruppe die gefahrene Tour einträgt (`stampDone`: eigener, sonst `*`, sonst irgendeiner), gestempelt in der Farbe der Szene (`STC`: hell/dunkel; hell mit multiply, dunkel mit screen, damit Text lesbar bleibt). Szene: von Hand (`st`) oder automatisch (`stampAuto`, Reihenfolge: letzte Etappe → Zielbier, ≥1.500 hm → Bergziege, ≥100 km oder ≥6 h → „Angekommen. Irgendwie.“, >20 % langsamer als geplant → Kuchen, Zeltnacht → Zelt, sonst Grundstempel). Gemeinsame SVG-Teile (Tintenfilter `#stF`, Kette `#stCh`) einmal im Dokument (`stDefs`). Blatt „Gefahrene Tour“: unten Abschnitt „Stempel“ mit Ankunftszeit (am Etappentag mit der aktuellen Zeit vorbelegt) und Szenenreihe („Automatisch“ vorausgewählt); bei vorhandenem Eintrag sofort gespeichert, sonst beim Eintragen übernommen.
- **Erst anmelden**: Ohne Anmeldung und ohne Reisen auf dem Gerät zeigt die App direkt die Anmeldemaske als Seite (Formular `#fAuth` des Anmelde-Blatts wird nach `#lpage` verschoben, ohne ✕/Griff, ohne Erklärtext), ohne Reisename oben und ohne Leiste (`locked()`, Klasse `locked`). Reisen auf dem Gerät werden nie versteckt; bis Supabase den Anmeldestand meldet (`AUTHOK`) bleibt die Seite leer statt „Noch keine Reise“ aufblitzen zu lassen.
- Konto: ohne Anmeldung nur „Nicht angemeldet“ + Knöpfe (Erklärung steht im Anmelden-Blatt); unten nur die eingeklappte Zeile „Über die App“ (Version, Dienste, Kartenquellen erst beim Aufklappen).
- Route: Titel, darunter eine Zeile „N Etappen · km · ↗ hm · ↘ hm“, darunter die Karte und der Pflicht-Quellenhinweis der Kartendaten.
- Kein Urheberrechtsvermerk/keine Lizenzdatei – so gewollt.
- Assistent „Neue Reise“: Anreise-, Ruhe- und Rückreisetage entstehen aus den Daten (`wizFrame`) beim Verlassen von Schritt 1 und 2 und beim Speichern – auch wenn die Etappen von Hand angelegt werden; Eingaben an diesen Tagen bleiben erhalten.
- Löschen einer Reise nur durch die Erstellerin (Mitfahrende: „Verlassen“); Sicherung („Konto › Alle Reisen als Datei sichern“) für alle, auch für geteilte Reisen.
- Reisename oben öffnet ein Auswahlmenü. Blätter schließen über den Griff (ziehen, antippen, daneben tippen; Griff 30 px hoch, Blatt am Handy höchstens bis 14 px unter die Statusleiste – `--safet` = `env(safe-area-inset-top)`, in der iPhone-App zählt die Statusleiste zur Bildschirmhöhe); das ✕ ist nur noch für Tastatur/Vorlesen da. Ungespeicherte Änderungen → Rückfrage Speichern / Verwerfen / Weiter bearbeiten.

## Arbeitsweise mit der Nutzerin
- Antworten auf Deutsch, direkt, kritisch; Vorschläge mit Empfehlung.
- **Link zur App mitgeben**, wann immer sie die App öffnen, prüfen oder neu installieren soll (z. B. nach dem Mergen): https://stefcollabcode.github.io/tourplanner/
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
- `abgleich` (Cloud-Abgleich, Einladen, Profile), `zusammenfuehren` (gleichzeitige Änderungen), `reisetage` (An-/Rückreise je Person, Menü), `ruhetage`, `startkarte`, `zielkarte`, `einladungen`, `aufgaben`, `zeitzonen`, `fokus`, `blaetter` (Griff, Rückfrage, Abstand zur Statusleiste), `zugzeiten`, `konto` (Anmeldeseite, Konto-Seite knapp, nur „Über die App“, eingeklappt), `spitzname` (neues Gerät: Spitznamen statt E-Mail-Teil auf den Karten), `pruefung` (Assistent ohne Komoot behält Ruhetag/Rückreise, Import als Kopie geht in die Cloud, ↑/↓ am Rand gesperrt, Einladungstext, Mail-Fehlertexte), `kartenleiste` (« » zu Start/Ziel, unterwegs heutige Etappe, langes Drücken verschiebt nichts), `optionen` (Unterkunft-Optionen: gleichzeitig hinzugefügt/geändert/gelöscht, ältere ohne Kennung), `sicherheit` (HTML/Skript in allen Feldern, Schlüsseln, Mitglieder-Adressen und Profilen wird nur als Text gezeigt; nur http(s)-Links; Kontrolle des Prüfers), `stempel` (Wasserzeichen, gestempelt durch Eintrag einer anderen Person, automatische Szenen, Szene/Uhrzeit im Blatt, Bereinigung, Zusammenführung, Dunkelmodus).
- Tests warten auf den tatsächlichen Zustand (`waitForFunction`/`waitForSelector`), nicht auf feste Pausen – sonst schlagen sie unter Last sporadisch fehl.
- Neue Funktionen bekommen einen eigenen `*.test.js` im selben Stil (Ausgabe endet mit „N bestanden, M fehlgeschlagen“).
