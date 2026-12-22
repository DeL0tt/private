# Wochenplaner

Web-App: Mahlzeiten planen, Einkaufsliste mit Budget daraus ableiten. Daten liegen nur im Browser, es gibt keinen Server.

`AUFTRAG.md` ist der gültige Auftrag. Bei Widersprüchen geht er dieser Datei vor.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm test`: Vitest, einzelne Datei mit `npx vitest run <Pfad>`
- `npm run lint`, `npm run build` (prüft auch die Typen)
- `npm run test:e2e`: Playwright gegen den gebauten Stand, auf neuen Geräten vorher `npx playwright install chromium`. Vite erlaubt nur einen Vorschauserver gleichzeitig.

Nach jeder Etappe laufen Tests, Browsertests, Lint und Build fehlerfrei, danach folgt ein Commit.

Tests und Lint gleichzeitig starten, danach `npm run test:e2e`. Das baut die App selbst samt Typprüfung, ein eigener Build davor ist nicht nötig. Keine Prüfung weglassen, um Zeit zu sparen.

`.github/workflows/pages.yml` prüft jeden Pull Request und veröffentlicht `default` über GitHub Pages. Fehlschläge verhindern die Veröffentlichung.

## Architektur

- `src/domain/`: reine Rechenlogik und Typen. Kein React, keine Datenbank, kein Netz (ESLint erzwingt das).
- `src/data/`: `repository.ts` definiert die Schnittstellen, `dexieStorage.ts` setzt sie um. Nur hier wird Dexie importiert. `loadPlan.ts` verbindet Daten und Rechenlogik.
- Neue Felder oder Tabellen brauchen eine neue Version in `dexieStorage.ts`, das passende Schema in `transferSchema.ts` und einen Platz in `exportData.ts`. Ändert sich der Dateiaufbau, steigt `FILE_VERSION`, ältere Dateien müssen lesbar bleiben.
- `importData.ts` läuft nur auf der Importseite und wird nachgeladen, weil Zod groß ist. Nirgends sonst importieren.
- `src/seed/`: Ketten, Zutaten mit Schätzpreisen, Rezepte und Beispielwoche als JSON. Neue Einträge erreichen bestehende Nutzer erst mit höherer Version in `data/seed.ts`.
- `src/features/`: Ansichten. `src/ui/`: Formatierung, Stile, Datenzugriff für React.
- Seiten laufen über Adressen hinter `#` (`ui/router.ts`). Daten liest `useWatch`, Änderungen gehen über `data/actions.ts`.
- Pläne ändern nur die Funktionen in `domain/planEdit.ts`, gespeichert über `updatePlan`. So bleiben Portionen und Kochvorgänge stimmig.
- Dialoge nie in ein `<form>` legen, verschachtelte Formulare verschlucken das Absenden.
- `src/i18n/de.json`: alle sichtbaren Texte.
- `e2e/`: `app.spec.ts` prüft die wichtigsten Abläufe samt Offline-Betrieb, `accessibility.spec.ts` jede Seite mit axe bei 320 px Breite in Hell und Dunkel. Neue Seiten dort eintragen.

`src/data/acceptance.test.ts` prüft die Abnahmekriterien 1 bis 4. Diese Beträge ändern sich nie nebenbei.

## Fachregeln

- Geld in ganzen Cent, Mengen in g, ml oder Stück, Daten als `JJJJ-MM-TT`.
- Zutaten verbraucht nur der Kochvorgang (`CookBatch`). Felder verteilen seine Portionen.
- Sichtbar ist nur die gerundete Schätzung im Budget-Ring (`features/budget/BudgetRing.tsx`), gerechnet wird auf den Cent. Nach dem Einkauf zeigt er die Kassensumme, falls eingetragen.
- Ein eigener Preis geht dem Schätzpreis vor, gilt aber nie in einer anderen Filiale.
- Die Preise in `seed/ingredients.json` sind grobe Schätzungen ohne Quelle (Stand Dezember 2026, einfache Eigenmarken). Nie als echte Preise darstellen.
- Abhaken speichert die gekaufte Menge (`ListState.bought`), kein bloßes Häkchen. Braucht der Plan später mehr, ist der Posten wieder offen.
- "Einkauf abschließen" bucht haltbare Reste in den Vorrat. Die abgeschlossene Liste rechnet weiter mit dem Vorrat von vorher (`completed.stockBefore`).
- Feste Preisunterschiede zwischen Ketten gibt es nicht. Gelernt wird je Filiale aus der Kassensumme (`domain/learning.ts`). Der Faktor gilt nur für Schätzpreise, nie für eigene Preise.
- `Receipt.estimated` steht immer ohne gelernten Faktor, sonst würde die App aus sich selbst lernen.
- Tauschvorschläge (`domain/suggest.ts`, Paare in `seed/swaps.json`) rechnen die ganze Woche mit ganzen Packungen durch. `swapInWeek` ändert nur den Plan, nie das Rezept.
- Eigene Preise werden anteilig umgerechnet, wenn sich die Packungsgröße der Zutat ändert. Ohne Preis bleibt `null` und wird gezählt, nie 0.
- Eigene Preise werden nur ergänzt, nie überschrieben. Einträge lassen sich löschen.
- `allergens: null` heißt "nicht eingetragen" und erzeugt bei Allergien einen Hinweis. Mitgelieferte Mischprodukte bleiben deshalb eher `null`, als unvollständige Angaben zu machen.
- Welcher Haushalt (Profil) gilt, sagt nur `activeProfile`, welche Woche nur `activePlan`.
- Importieren überschreibt nichts ungefragt und löscht nie. Woche mit Liste und Haushalt mit Vorrat wandern immer zusammen. Geteilte Dateien enthalten keine Angaben zu Haushalt, Allergien, Vorrat oder Markt.
- `Recipe.needs` nennt nötige Geräte, der Plan weist auf fehlende hin.
- Plan, Liste und Vorrat gehören zu einem Profil. Rezepte, Zutaten, Märkte und Preise teilen sich alle.

## Gestaltung

Emaille-Geschirr: kühles Weiß, kobaltblauer Rand, der Budget-Ring ist ein Topf von oben. Farbige Felder im Plan zeigen, was gemeinsam vorgekocht ist, der Text sagt es zusätzlich. Farben stehen in `ui/styles.css`.

## Grenzen

- Kein "Live-Preis", kein Scraping, kein Tracking, keine Logos.
- Keine Kette ist im Code ein Sonderfall.
- Version 1 ruft keine fremden Daten ab.
- Eine neue Version der App lädt erst nach Tipp auf "Neu laden" (`ui/UpdateNotice.tsx`), nie von selbst beim Einkaufen.
- Oberfläche zuerst fürs Handy, keine Emojis als Icons, keine Karten in Karten, Kontrast nach WCAG AA.
- `aria-label` enthält immer den sichtbaren Text des Knopfs. Dialoge geben den Fokus zurück (`ui/controls.tsx`).

## Stand

Version 1 ist fertig, alle 6 Etappen sind umgesetzt. Ideen für später stehen in der `README.md`.
