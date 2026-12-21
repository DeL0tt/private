# Wochenplaner

Web-App: Mahlzeiten planen, Einkaufsliste mit Budget daraus ableiten. Daten liegen nur im Browser, es gibt keinen Server.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm test`: Vitest, einzelne Datei mit `npx vitest run <Pfad>`
- `npm run lint`, `npm run build` (prüft auch die Typen)

Nach jeder Etappe laufen Tests, Lint und Build fehlerfrei, danach folgt ein Commit.

## Architektur

- `src/domain/`: reine Rechenlogik und Typen. Kein React, keine Datenbank, kein Netz (ESLint erzwingt das).
- `src/data/`: `repository.ts` definiert die Schnittstellen, `dexieStorage.ts` setzt sie um. Nur hier wird Dexie importiert. `loadPlan.ts` verbindet Daten und Rechenlogik.
- `src/seed/`: Ketten mit Eigenmarken und Beispielwoche als JSON.
- `src/features/`: Ansichten. `src/ui/`: Formatierung, Stile, Datenzugriff für React.
- `src/i18n/de.json`: alle sichtbaren Texte.

`src/data/acceptance.test.ts` prüft die Abnahmekriterien 1 bis 4. Diese Beträge ändern sich nie nebenbei.

## Fachregeln

- Geld in ganzen Cent, Mengen in g, ml oder Stück, Daten als `JJJJ-MM-TT`.
- Zutaten verbraucht nur der Kochvorgang (`CookBatch`). Felder verteilen seine Portionen.
- Preisreihenfolge: eigene Filiale, gemeldet in der Filiale, gemeldet in der Kette, Schätzpreis. Ein eigener Preis gilt nie in einer anderen Filiale.
- Ein Angebot muss am Einkaufstag noch gelten. Danach zählt der normale Preis.
- Schätzpreise werden anteilig auf andere Packungsgrößen umgerechnet. Ohne Preis bleibt `null` und wird gezählt, nie 0.
- Eigene Preise werden nur ergänzt, nie überschrieben.
- `allergens: null` heißt "nicht eingetragen" und erzeugt bei Allergien einen Hinweis.
- Der Marktvergleich urteilt erst ab 80 % echten, höchstens 60 Tage alten Preisen in beiden Märkten.
- Plan, Liste und Vorrat gehören zu einem Profil. Rezepte, Zutaten, Märkte und Preise teilen sich alle.

## Grenzen

- Keine erfundenen Preise, kein "Live-Preis", kein Scraping, kein Tracking, keine Logos.
- Keine Kette ist im Code ein Sonderfall.
- Fremde Daten (ODbL) liegen in eigenen Tabellen mit `ext_` im Namen, getrennt von Nutzerdaten.
- Open Food Facts: 15 Produktabrufe und 10 Suchen pro Minute und IP, nicht beim Tippen suchen. Open Prices: 120 pro Minute. Kennung über den Header `X-User-Agent`, ohne private E-Mail-Adresse.
- Oberfläche zuerst fürs Handy, keine Emojis als Icons, keine Karten in Karten, Kontrast nach WCAG AA.

## Stand

Etappe 1 von 6 fertig: Gerüst, Datenmodell, Rechenlogik, Beispielwoche.
