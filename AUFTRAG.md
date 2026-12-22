# Auftrag: Wochenplaner für Essen und Einkauf

> Fassung vom 21.12.2026. Geändert gegenüber dem ersten Auftrag: Ein Ring mit gerundeter Schätzung ersetzt die Preise an den Posten, die App lernt aus der Kassensumme. Barcode-Scan, Produktsuche, gemeldete Preise und Marktvergleich sind nicht mehr Teil von Version 1.

Baue mit mir eine Web-App, mit der man Mahlzeiten für einen frei wählbaren Zeitraum plant und daraus automatisch eine Einkaufsliste bekommt, die voraussichtlich ins Budget passt.

Zielgruppe sind Menschen mit wenig Geld und wenig Kocherfahrung, die sich selbst versorgen: Internat, WG, Studium, Ausbildung. Die App darf deshalb nichts fest auf eine Person zuschneiden. Budget, Zeitraum, Mahlzeiten, Abneigungen und Portionen sind immer Einstellungen. Die Beispielwoche unten ist nur ein Demo-Datensatz.

## So gehst du vor

1. Lies den ganzen Auftrag. Stelle mir höchstens 5 Fragen, und nur solche, deren Antwort die Architektur ändert. Sonst triff eine sinnvolle Annahme und notiere sie.
2. Zeig mir einen kurzen Plan mit Datenmodell, Ordnerstruktur und Etappen. Warte auf mein Okay.
3. Baue Etappe für Etappe. Nach jeder Etappe laufen Tests, Lint und Build fehlerfrei, du machst einen Commit und sagst mir in 3 Sätzen, was ich ausprobieren kann.
4. Lege eine kurze `CLAUDE.md` mit Befehlen, Architektur und Projektregeln an und halte sie aktuell.

## Technik

- Vite, React, TypeScript (strict), Tailwind CSS
- PWA: installierbar und offline nutzbar, denn im Supermarkt gibt es oft kein Netz
- Daten lokal im Browser (IndexedDB, z. B. über Dexie), ohne Konto und ohne Server
- Datenzugriff hinter einer eigenen Schicht, damit später Konten und Synchronisierung möglich sind
- Vitest für die Rechenlogik, Playwright für den wichtigsten Ablauf
- Statisch hostbar. Keine kostenpflichtigen Dienste, keine API-Schlüssel.

Schlag eine Alternative vor, wenn du einen klaren Grund hast, aber wechsle nicht ohne mein Okay.

## Funktionen der ersten Version

**Einrichtung (unter einer Minute, überspringbar)**
- Budget und Zeitraum, z. B. Sonntagabend bis Freitagfrüh
- Welche Mahlzeiten im Zeitraum selbst versorgt werden
- Anzahl Personen, Abneigungen, Ernährungsweise, Allergien
- Einkaufstag und Küchenausstattung
- Märkte: Kette und konkrete Filiale, beliebig viele, einer davon als Stammmarkt
- Ketten zur Auswahl: Edeka, Rewe, Aldi Nord, Aldi Süd, Lidl, Kaufland, Netto Marken-Discount, Penny, Norma. Weitere lassen sich selbst anlegen, auch Hofläden oder Wochenmärkte.
- Alle Ketten funktionieren gleich. Keine Kette ist im Code ein Sonderfall, die Liste liegt in einer Datendatei.

**Wochenplan**
- Raster aus Tagen und Mahlzeiten, am Handy als Tagesansicht
- Rezept, einfache Mahlzeit oder "esse auswärts" pro Feld
- Vorkochen: einmal kochen, Portionen auf mehrere Felder verteilen. Zutaten zählen nur einmal.
- Snacks für den ganzen Zeitraum
- Woche als Vorlage speichern und kopieren
- Hinweis, wenn eine Mahlzeit eine Abneigung oder Allergie enthält
- Hinweis, wenn Reste länger als 2 Tage nach dem Kochen eingeplant sind

**Rezepte und Zutaten**
- Anlegen, bearbeiten, Portionen umrechnen
- Zutat mit Einheit, Packungsgröße, Preis pro Packung, Abteilung und "haltbar ja/nein"
- Zutaten tauschen, für eine Mahlzeit oder überall

**Budget-Ring und Schätzung**
- Ein Ring füllt sich mit den geschätzten Kosten. In der Mitte steht der auf ganze Euro gerundete Betrag, z. B. "ca. 32 €", darunter "von 35 €".
- An den einzelnen Posten steht kein Preis
- Warnung ab 90 % des Budgets: "Könnte knapp werden". Ab 100 %: "Voraussichtlich ca. 4 € drüber". Die Warnung steht immer auch als Text da, nie nur als Farbe.
- Tipp auf den Ring zeigt die teuersten Posten und Tauschvorschläge
- Jede Zutat hat einen groben Schätzpreis. Er lässt sich in den Details der Zutat ändern.
- Freiwillig: eigener Preis einer Zutat für eine Filiale. Er ersetzt dort die Schätzung und gilt in keiner anderen Filiale.
- Fehlt ein Schätzpreis, sagt der Ring, wie viele Posten nicht enthalten sind

**Lernen aus der Kassensumme**
- Alle Märkte starten mit derselben Schätzung. Feste Preisunterschiede zwischen Ketten gibt die App nicht vor.
- Nach dem Einkauf lässt sich freiwillig eine Zahl eintragen: die Kassensumme
- Daraus lernt die App je Filiale, ob sie teurer oder günstiger ist als geschätzt, und passt die nächste Schätzung an
- Einzelne Ausreißer verschieben die Schätzung nur begrenzt. Der gelernte Wert ist sichtbar und lässt sich zurücksetzen.

**Einkaufsliste**
- Bedarf aus dem Plan summieren, Vorrat abziehen, auf ganze Packungen aufrunden
- Nach Abteilung sortiert, groß genug zum Abhaken mit einer Hand
- Budget-Ring immer sichtbar
- Eigene Posten ergänzen

**Vorrat**
- Nach dem Einkauf bleiben Reste haltbarer Zutaten im Vorrat und werden nächste Woche abgezogen
- Bestand von Hand korrigierbar

**Teilen**
- Plan, Rezepte und Liste als Datei exportieren und importieren
- Importierte Dateien prüfen und nie bestehende Daten ungefragt überschreiben

## Schätzpreise

- Die mitgelieferten Schätzpreise für rund 100 gängige Zutaten sind grob geschätzt (Stand Dezember 2026, Preisniveau einfacher Eigenmarken). Sie stammen aus keiner Preisdatenbank.
- Die App sagt am Ring, dass es sich um eine Schätzung handelt
- Version 1 ruft keine fremden Daten ab

## Rechenregeln

- Geld als ganze Cent speichern, nie als Kommazahl. Gerundet wird nur bei der Anzeige.
- Mengen intern in g, ml oder Stück
- Packungen = aufrunden((Bedarf minus Vorrat) / Packungsgröße), mindestens 0
- Diese Logik steht in reinen Funktionen ohne UI und ist getestet

## Grenzen

- Stelle eine Schätzung nie als echten Preis dar und nenne nichts "Live-Preis"
- Kein Scraping von Supermarktseiten oder Supermarkt-Apps und keine inoffiziellen Schnittstellen
- Keine Logos der Ketten, nur ihre Namen als Text
- Keine Diätvorgaben, kein Kalorienziel, keine Gewichtsverfolgung in Version 1
- Allergiehinweise beruhen nur auf eingetragenen Daten. Die App sagt das dort, wo der Hinweis erscheint.
- Kein Tracking. Alle Daten lassen sich vollständig exportieren und löschen.

## Gestaltung

- Oberfläche auf Deutsch, Texte aber in Sprachdateien, damit weitere Sprachen möglich sind
- Zuerst für das Handy entwerfen, danach für den Desktop
- Ruhig, eigenständig und schnell. Keine Standard-Farbverläufe, keine Karten in Karten, keine Emojis als Icons, keine Fülltexte, keine doppelten Informationen.
- Hell- und Dunkelmodus, Tastaturbedienung, Kontrast nach WCAG AA
- Leere Zustände erklären den nächsten Schritt

## Demo-Datensatz

Name: "Beispielwoche". Eine Person, 35,00 € Budget, Sonntag 03.01.2027 abends bis Freitag 08.01.2027 früh, Einkauf am Samstag davor. Abneigungen: Tomaten, Magerquark. Markt: Edeka, Beispielfiliale. Alle Preise unten sind Schätzpreise und keine Edeka-Preise.

**Mahlzeiten (14 Felder)**

| Feld | Mahlzeit |
|---|---|
| Mo bis Fr früh | Skyr mit Haferflocken und Banane |
| So abends, Mo und Di mittags | Hähnchencurry, So gekocht, 3 Portionen |
| Di abends, Mi und Do mittags | Reispfanne, Di gekocht, 3 Portionen |
| Mo, Mi, Do abends | Vollkornbrot mit Rohkost |

**Zutaten**

- Skyr mit Haferflocken und Banane, 1 Portion: 250 g Skyr, 50 g Haferflocken, 150 g Banane
- Hähnchencurry, 3 Portionen: 600 g Hähnchenbrust, 750 g TK-Gemüse, 225 g Reis, 50 g Kräuterfrischkäse, Currypulver
- Reispfanne, 3 Portionen: 2 Dosen Kidneybohnen, 500 g Paprika, 750 g TK-Gemüse, 6 Eier, 225 g Reis, Gewürze
- Vollkornbrot mit Rohkost, 1 Portion: 100 g Vollkornbrot, 40 g magerer Aufschnitt, 25 g Kräuterfrischkäse, 200 g Möhren, 130 g Gurke
- Snacks für die Woche: 250 g Skyr, 1 kg Äpfel, 400 g Möhren, 4 Eier

Öl, Currypulver und Gewürze gelten als vorhanden.

**Packungen und geschätzte Preise**

| Zutat | Packung | Preis | Anzahl | Haltbar |
|---|---|---|---|---|
| Skyr | 500 g | 1,49 € | 3 | nein |
| Haferflocken | 500 g | 0,89 € | 1 | ja |
| Eier | 10 Stück | 2,19 € | 1 | nein |
| Hähnchenbrust | 600 g | 5,99 € | 1 | nein |
| TK-Gemüse | 750 g | 1,99 € | 2 | ja |
| Kidneybohnen | 1 Dose | 0,79 € | 2 | ja |
| Reis | 1 kg | 1,49 € | 1 | ja |
| Vollkornbrot | 500 g | 1,29 € | 1 | nein |
| Magerer Aufschnitt | 150 g | 1,59 € | 1 | nein |
| Kräuterfrischkäse | 200 g | 0,99 € | 1 | nein |
| Äpfel | 1 kg | 1,99 € | 1 | nein |
| Bananen | 1 kg | 1,29 € | 1 | nein |
| Möhren | 1 kg | 0,99 € | 1 | nein |
| Gurke | 400 g (1 Stück) | 0,79 € | 1 | nein |
| Paprika | 500 g | 2,29 € | 1 | nein |

## Fertig ist Version 1, wenn

1. die Beispielwoche ohne Vorrat intern genau **31,81 €** kostet, **3,19 €** Restbudget lässt und der Ring "ca. 32 €" von 35 € samt Hinweis "Könnte knapp werden" zeigt.
2. nach dem Übertrag in die Folgewoche 550 g Reis und 250 g Haferflocken im Vorrat liegen und derselbe Plan dann intern **29,43 €** kostet.
3. eine zweite Person mit anderem Budget, Zeitraum und anderen Abneigungen die App ohne Änderung am Code nutzen kann. Teste das mit einem zweiten Profil: 2 Personen, 60 €, Montag bis Sonntag, vegetarisch.
4. ein selbst erfasster Skyr-Preis von 1,79 € in der Beispielfiliale die interne Summe auf **32,71 €** ändert, in einer anderen Filiale aber nicht gilt.
5. die Einkaufsliste im Flugmodus funktioniert und abgehakte Posten nach dem Neuladen erhalten bleiben.
6. der Ablauf Einrichtung, Plan, Liste, Abhaken am Handy ohne Anleitung klappt.

## Etappen

1. Projektgerüst, Datenmodell, Rechenlogik mit Tests und Demo-Daten
2. Wochenplan und Rezepte
3. Einkaufsliste mit Vorrat und Märkten
4. Budget-Ring, Warnung, eigene Preise und Lernen aus der Kassensumme
5. Einrichtung, Export und Import, Offline-Betrieb
6. Feinschliff, Barrierefreiheit, README

Noch nicht bauen, nur als Ideen in der README notieren: Konten und Synchronisierung, gemeinsame Listen, Preise mit anderen teilen, Barcode-Scan, Produktsuche über Open Food Facts, gemeldete Preise über Open Prices, Marktvergleich, Kassenbon-Scan, Rezeptvorschläge durch KI.
