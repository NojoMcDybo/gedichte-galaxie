# Gedichte — eine Galaxie

321 Gedichte in zehn Regionen: als flache Karte zum Überblicken und als Raum zum Hineinfallen und Durchfliegen.
Live: https://nojomcdybo.github.io/gedichte-galaxie/

## Bedienung

| | Karte (2D) | Flug (3D) |
|---|---|---|
| Handy | ziehen, mit zwei Fingern zoomen, Region oder Gedicht antippen | halten und ziehen = fliegen, loslassen = ausschweben, zwei Finger = umschauen und vor/zurück, Gedicht antippen |
| Maus | ziehen, Mausrad, Region oder Gedicht anklicken | bewegen = umschauen, linke Taste halten = zum Cursor fliegen (ganz nach oben ziehen = Looping), rechte Taste = Looping, Mausrad = gleiten, Gedicht anklicken |
| Tastatur | WASD/Pfeile, Q/E zoomt | W/S Schub, A/D und Pfeile lenken, Leertaste/Umschalt = Boost, T = nächster Trick, L = Looping, R = Rolle (beliebig oft drücken oder halten), F = neu falten, Esc = zurück zur Karte |

Ohne Schub bleibt man von selbst fast stehen. Meistens bleibt es beim Flieger; ab und zu,
oder mit F oder Klick auf ihn, faltet er sich um: zu Kranich, Möwe, Rochen, Drachen oder Gleiter (`FIGUR` in `js/app.js`).
Eine selbst gewählte Figur bleibt beim Springen von Karte zu Karte und wird beim Losfliegen wieder zum Flieger.
Er macht auch von selbst Kunststücke; vor einer Karte dreht er eine Runde um sie herum. Nach 30 Sekunden ohne Eingabe
beginnt eine Rundreise von Gedicht zu Gedicht, die Verweildauer richtet sich nach der Textlänge (`leseZeit` in `js/app.js`).

Im Flug läuft „The Spaces Between“ von Scott Buckley. Der Flieger tanzt dazu, Kunststücke enden auf dem Schlag, Nebel, Karten
und Staub reagieren leicht mit. Hinter dem Lautsprecher-Knopf liegen zwei Regler, einer für die Musik (Taste M schaltet sie stumm) und einer für die Geräusche.
Ohne Musik fliegt er wie zuvor. Bei „Bewegung reduzieren“ läuft die Musik, aber es tanzt nichts.

Gelesen wird im Flug direkt auf der Karte im Raum. Lange Gedichte schiebt man mit Finger, Mausrad oder Pfeiltasten;
nur auf der flachen Karte öffnet sich ein Leseblatt.

„Fall in“ führt in den Raum, „Overview“ zurück zur Karte.

## Aufbau

Kein Bauschritt, keine Bibliotheken: Was hier liegt, wird so ausgeliefert.

- `js/daten.js` – Gedichte und Regionen (hier Texte ändern oder ergänzen)
- `js/welt.js` – Plätze von Gedichten und Wolken, flach und im Raum
- `js/flug.js` – Kamera, Schwerelosigkeit, Kunststücke, Fall
- `js/papier.js` – das Blatt Papier, seine Knicke und die Figuren daraus
- `js/bild.js` – Zeichnen mit WebGL2
- `js/karten.js` – malt Gedichte und Titel als Bilder
- `js/klang.js` – Geräusche: Wind, Boost, Papier. Die Klänge liegen fertig gemischt in `klang/geraeusche.m4a`; wo welcher liegt, steht in `STELLE`
- `js/musik.js` – spielt die Musik ab und führt die Uhr, nach der sich alles richtet
- `js/partitur.js` – Verlauf des Stücks (Lautstärke, Bass, Höhen, Akzente), vorab berechnet; gehört fest zur Tondatei
- `js/tanz.js` – Tanzfiguren und ihre Reihenfolge (`FOLGE`)
- `js/app.js` – Eingaben und Ablauf

Lokal ansehen: `python -m http.server` in diesem Ordner. Direktes Öffnen der Datei reicht nicht.

Damit es auf Handys flüssig bleibt: Wolken werden klein gemalt und hochgezogen, nur die nächsten Gedichte liegen
ausgeschrieben im Speicher, die Karte zeichnet nur bei Bewegung, und die Schärfe passt sich dem Gerät an
(`takten` in `js/app.js`). iPads bekommen die volle Ausstattung, der Stromsparmodus mit 30 Bildern je Sekunde wird erkannt.
