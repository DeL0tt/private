# Wochenplaner

Web-App: Mahlzeiten planen, Einkaufsliste mit Budget daraus ableiten. Daten liegen nur im Browser, es gibt keinen Server.

`AUFTRAG.md` ist der gültige Auftrag. Bei Widersprüchen geht er dieser Datei vor.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm test`: Vitest, einzelne Datei mit `npx vitest run <Pfad>`
- `npm run lint`, `npm run build` (prüft auch die Typen)

Nach jeder Etappe laufen Tests, Lint und Build fehlerfrei, danach folgt ein Commit.

## Architektur

- `src/domain/`: reine Rechenlogik und Typen. Kein React, keine Datenbank, kein Netz (ESLint erzwingt das).
- `src/data/`: `repository.ts` definiert die Schnittstellen, `dexieStorage.ts` setzt sie um. Nur hier wird Dexie importiert. `loadPlan.ts` verbindet Daten und Rechenlogik.
- `src/seed/`: Ketten, Zutaten mit Schätzpreisen, Rezepte und Beispielwoche als JSON. Neue Einträge erreichen bestehende Nutzer erst mit höherer Version in `data/seed.ts`.
- `src/features/`: Ansichten. `src/ui/`: Formatierung, Stile, Datenzugriff für React.
- Seiten laufen über Adressen hinter `#` (`ui/router.ts`). Daten liest `useWatch`, Änderungen gehen über `data/actions.ts`.
- Pläne ändern nur die Funktionen in `domain/planEdit.ts`, gespeichert über `updatePlan`. So bleiben Portionen und Kochvorgänge stimmig.
- Dialoge nie in ein `<form>` legen, verschachtelte Formulare verschlucken das Absenden.
- `src/i18n/de.json`: alle sichtbaren Texte.

`src/data/acceptance.test.ts` prüft die Abnahmekriterien 1 bis 4. Diese Beträge ändern sich nie nebenbei.

## Fachregeln

- Geld in ganzen Cent, Mengen in g, ml oder Stück, Daten als `JJJJ-MM-TT`.
- Zutaten verbraucht nur der Kochvorgang (`CookBatch`). Felder verteilen seine Portionen.
- Sichtbar ist nur die gerundete Schätzung im Budget-Ring (`ui/BudgetRing.tsx`), gerechnet wird auf den Cent.
- Ein eigener Preis geht dem Schätzpreis vor, gilt aber nie in einer anderen Filiale.
- Die Preise in `seed/ingredients.json` sind grobe Schätzungen ohne Quelle (Stand Dezember 2026, einfache Eigenmarken). Nie als echte Preise darstellen.
- Abhaken speichert die gekaufte Menge (`ListState.bought`), kein bloßes Häkchen. Braucht der Plan später mehr, ist der Posten wieder offen.
- "Einkauf abschließen" bucht haltbare Reste in den Vorrat. Die abgeschlossene Liste rechnet weiter mit dem Vorrat von vorher (`completed.stockBefore`).
- Feste Preisunterschiede zwischen Ketten gibt es nicht. Gelernt wird je Filiale aus der Kassensumme.
- Ein Angebot muss am Einkaufstag noch gelten. Danach zählt der normale Preis.
- Schätzpreise werden anteilig auf andere Packungsgrößen umgerechnet. Ohne Preis bleibt `null` und wird gezählt, nie 0.
- Eigene Preise werden nur ergänzt, nie überschrieben.
- `allergens: null` heißt "nicht eingetragen" und erzeugt bei Allergien einen Hinweis. Mitgelieferte Mischprodukte bleiben deshalb eher `null`, als unvollständige Angaben zu machen.
- Plan, Liste und Vorrat gehören zu einem Profil. Rezepte, Zutaten, Märkte und Preise teilen sich alle.

## Gestaltung

Emaille-Geschirr: kühles Weiß, kobaltblauer Rand, der Budget-Ring ist ein Topf von oben. Farbige Felder im Plan zeigen, was gemeinsam vorgekocht ist, der Text sagt es zusätzlich. Farben stehen in `ui/styles.css`.

## Grenzen

- Kein "Live-Preis", kein Scraping, kein Tracking, keine Logos.
- Keine Kette ist im Code ein Sonderfall.
- Version 1 ruft keine fremden Daten ab.
- Oberfläche zuerst fürs Handy, keine Emojis als Icons, keine Karten in Karten, Kontrast nach WCAG AA.

## Stand

Etappe 3 von 6 fertig: Wochenplan, Rezepte, Zutaten, Vorlagen, Einkaufsliste, Vorrat, Märkte, Anzeige des Budget-Rings. Der gewählte Markt beeinflusst die Schätzung erst ab Etappe 4.

Für Etappe 4 offen: Tauschvorschläge am Ring, eigene Preise, Lernen aus der Kassensumme.

In Etappe 4 aufräumen: gemeldete Preise (`ReportedPrice`, `ext_prices`) und `domain/compare.ts` gehören nicht mehr zu Version 1.
