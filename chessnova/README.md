# ChessNova

Schach-App für iPhone, iPad und jeden modernen Browser. Die ganze Oberfläche steckt in **einer** Datei (`index.html` mit HTML, CSS und JavaScript). Daneben liegen die Stockfish-Engine, der Offline-Speicher (`sw.js`) und das komplette Online-Backend (`supabase/schema.sql`).

## Was sofort funktioniert, ohne Server

- Lokales Spiel zu zweit, Spiel gegen den Computer in sieben Stufen, alle Zeitkontrollen
- Analyse mit Stockfish, Auswertung ganzer Partien, PGN- und FEN-Import, PGN-Export
- 12 Lektionen und 179 geprüfte Aufgaben mit gespeichertem Fortschritt
- Vier Bretter, fünf Figurensets, dunkler und heller Modus, Deutsch und Englisch
- Nach dem ersten Laden auch offline

## Was eine Einrichtung braucht

**Online-Partien, Konten, Freunde, Rating und Ranglisten sind fertig programmiert, aber erst aktiv, wenn du ein eigenes Supabase-Projekt verbindest.** Bis dahin sagt die App an diesen Stellen, dass der Server fehlt.

### Online-Server einrichten

1. Auf [supabase.com](https://supabase.com) ein Projekt anlegen und das Datenbank-Passwort sicher aufbewahren. Die App braucht es nicht.
2. Im Projekt den **SQL Editor** öffnen, den Inhalt von `supabase/schema.sql` einfügen und ausführen. Das Skript legt Tabellen, Rechte, Schachregeln, Matchmaking und Echtzeit an. Es darf mehrfach laufen, auch als Update.
3. Unter **Authentication → URL Configuration** die Adresse der App als **Site URL** und unter **Redirect URLs** eintragen, zum Beispiel `https://leomax2014-lgtm.github.io/world-conquest/chessnova/`.
4. Unter **Authentication → Sign In / Providers → Email** entscheiden, ob neue Konten ihre E-Mail bestätigen müssen. Der eingebaute E-Mail-Versand von Supabase ist stark begrenzt. Für echten Betrieb dort einen eigenen SMTP-Dienst eintragen.
5. In den Projekteinstellungen (API / API Keys) zwei Werte kopieren und in `config.js` eintragen:

```js
window.CHESSNOVA_CONFIG = {
  supabaseUrl: 'https://DEIN-PROJEKT.supabase.co',
  supabaseKey: 'DEIN-ANON-ODER-PUBLISHABLE-KEY',
};
```

6. `config.js` hochladen und die App neu laden. Zum Ausprobieren geht es auch ohne Datei: Einstellungen → Online-Server.

| Zugangsdaten | Wohin |
| --- | --- |
| Projekt-URL | `config.js` |
| anon- oder publishable-Key | `config.js`, darf öffentlich sein |
| service_role- oder secret-Key | **nirgends**, niemals in die App oder ins Repository |

## Starten und veröffentlichen

```sh
cd chessnova
node tools/serve.mjs        # http://localhost:4173
```

Zum Veröffentlichen den Ordner auf einen beliebigen HTTPS-Webserver legen, etwa GitHub Pages. Nötig sind `index.html`, `config.js`, `sw.js`, `manifest.webmanifest`, die Icons und `engine/`. Auf dem iPhone oder iPad: in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

`index.html` läuft auch direkt per Doppelklick. Dann rechnet die eingebaute ChessNova-Engine statt Stockfish.

## Entwickeln

```sh
npm install
npm run build               # erzeugt index.html und sw.js aus src/
npm run dev                 # baut bei jeder Änderung neu
npm test                    # Engine und Übersetzungen
npm run test:e2e            # Bedienung im Browser (Playwright)
docker compose -f tests/docker-compose.yml up -d
npm run test:online         # Regeln, API und Bedienung gegen echte Supabase-Dienste
```

`index.html` und `sw.js` werden erzeugt. Änderungen gehören nach `src/`.

| Ordner | Inhalt |
| --- | --- |
| `src/core` | Regeln, Uhr, lokale Partie, PGN |
| `src/engine` | Stockfish-Anbindung, eigene Engine, Partieauswertung |
| `src/online` | Supabase-Zugriff, Online-Partie, Synchronisierung |
| `src/data` | Einstellungen, Verlauf, Training, Aufgaben |
| `src/skins` | Bretter und Figuren |
| `src/ui` | Brett, Bausteine, Bildschirme |
| `src/i18n` | Übersetzung |
| `supabase` | Backend und Datenbank |
| `tests`, `tools` | Prüfungen, Aufgaben-Generator, Build-Helfer |

## Backend und Sicherheit

- Der **Server** prüft jeden Zug nach den vollständigen Schachregeln, führt die Uhren und entscheidet Matt, Remis und Zeitablauf. Clients können Tabellen nicht direkt ändern, nur geprüfte Funktionen aufrufen.
- Passwörter verwaltet Supabase Auth als bcrypt-Hash.
- Elo-Rating getrennt nach Bullet, Blitz, Rapid und Klassisch. Start 1200, K-Faktor 40, 20 oder 10.

| Tabelle | Zweck |
| --- | --- |
| `profiles`, `presence` | Benutzername, Avatar, Privatsphäre, Online-Status |
| `ratings`, `rating_history` | Rating je Spielmodus und Verlauf |
| `games` | Partien mit Stellung, Zügen, Uhren und Ergebnis |
| `rooms` | Private Räume, Codes, Einladungen |
| `friendships` | Anfragen und Freunde |
| `user_data`, `saved_games` | Synchronisierte Einstellungen, Trainingsstand, Offline-Partien |
| `private.queue`, `private.positions` | Matchmaking und Stellungswiederholung, für Clients unsichtbar |

## Grenzen

- Mitteilungen kommen nur, solange ChessNova geöffnet ist, auch im Hintergrund. Push bei geschlossener App ist nicht enthalten.
- Das Übungsrating gegen den Computer ist vom Online-Rating getrennt. Die Elo-Angaben der Stufen sind Schätzwerte.
- iOS unterstützt im Browser keine Vibration.
- Es gibt keine automatische Erkennung von Engine-Betrug im Online-Spiel.

## Lizenzen

- Stockfish 10 (`engine/`): GPLv3, Text in `engine/Copying.txt`, Quellcode: [stockfish.js](https://github.com/nmrugg/stockfish.js). Die Engine läuft als eigenständiges Programm in einem Worker.
- chess.js: BSD-2-Clause · supabase-js: MIT · Schrift Unbounded: SIL OFL 1.1
