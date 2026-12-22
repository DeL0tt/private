# Wochenplaner

Web-App für Menschen mit wenig Geld und wenig Kocherfahrung: Mahlzeiten planen, daraus eine Einkaufsliste bekommen und früh sehen, ob das Budget reicht.

- Wochenplan mit Vorkochen: einmal kochen, Portionen auf mehrere Tage verteilen
- Einkaufsliste nach Abteilungen, Vorrat ist schon abgezogen
- Budget-Ring mit grober Schätzung und Vorschlägen, was günstiger geht
- Lernt aus der Kassensumme, ob dein Markt teurer oder günstiger ist
- Hinweise bei Abneigungen, Allergien, Ernährungsweise, alten Resten und fehlenden Küchengeräten
- Mehrere Haushalte auf einem Gerät
- Wochen und Rezepte als Datei teilen, alles als Sicherung speichern
- Läuft auch ohne Netz und lässt sich als App installieren

## Starten

Voraussetzung ist Node.js 22 oder neuer.

```sh
npm install
npm run dev
```

Offline funktioniert nur der gebaute Stand:

```sh
npm run build
npm run preview
```

## Veröffentlichen

Jede Änderung am Zweig `default` wird geprüft, gebaut und über GitHub Pages veröffentlicht (`.github/workflows/pages.yml`). Dafür muss im Repo einmalig unter "Settings", "Pages" als Quelle "GitHub Actions" eingestellt sein.

Die Daten hängen an der Adresse der App. Vor einem Umzug oder dem Umbenennen des Repos eine Sicherung speichern und danach wieder einlesen.

Es geht auch von Hand: `npm run build` legt die fertige App in `dist` ab. Diesen Ordner kannst du auf jeden Webspace für statische Dateien legen, auch in einen Unterordner. Es gibt keinen Server, keine Schlüssel und keine laufenden Dienste.

Installieren und offline nutzen geht nur über eine `https`-Adresse oder auf dem eigenen Rechner (`localhost`).

## Deine Daten

Alles liegt im Browser deines Geräts. Die App sendet nichts, zählt nichts mit und braucht kein Konto. Wer die Browserdaten löscht, löscht auch die Pläne. Unter "Einstellungen" kannst du deshalb eine Sicherung speichern, sie wieder einlesen oder alles löschen.

Eine geteilte Woche enthält Plan, Budget, Liste und Rezepte, aber nichts über Haushalt, Allergien, Vorrat oder Markt.

## Was die App nicht weiß

- **Preise:** Die mitgelieferten Schätzpreise sind grob geschätzt (Stand Dezember 2026, Preisniveau einfacher Eigenmarken). Sie stammen aus keiner Preisdatenbank und sind keine Preise einer Kette. Deshalb zeigt der Ring nur ganze Euro.
- **Allergien:** Hinweise beruhen nur auf eingetragenen Angaben. Prüfe immer die Packung.

## Entwickeln

| Befehl | Zweck |
|---|---|
| `npm test` | Rechenlogik und Datenschicht (Vitest) |
| `npm run test:e2e` | Wichtigste Abläufe, Offline-Betrieb und Barrierefreiheit (Playwright) |
| `npm run lint` | ESLint |
| `npm run build` | Typen prüfen und bauen |

Vor dem ersten Browsertest einmal `npx playwright install chromium` ausführen.

Aufbau und Regeln stehen in [CLAUDE.md](CLAUDE.md), der Auftrag in [AUFTRAG.md](AUFTRAG.md). Alle sichtbaren Texte liegen in `src/i18n/de.json`, Ketten, Zutaten und Rezepte in `src/seed/`.

## Ideen für später

Noch nicht gebaut:

- Konten und Synchronisierung zwischen Geräten
- Gemeinsame Listen
- Preise mit anderen teilen
- Barcode-Scan
- Produktsuche über Open Food Facts
- Gemeldete Preise über Open Prices
- Marktvergleich
- Kassenbon-Scan
- Rezeptvorschläge durch KI
