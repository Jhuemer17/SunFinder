# Design

Verbindliche Vorlage ist der Prototyp [index.html](index.html). Aufbau und User-Flow
kommen aus dem [Klick-Dummy](../klickdummy/index.html).

## Leitidee

Die Landschaft ist die App. Sie zeigt den Ort, die Tageszeit und das Wetter. Tippt man
auf einen Treffer, fährt sie dorthin. Alles andere liegt als ruhiges, weiches Glas
darüber.

## Landschaft

| Typ | Regel (Vorschlag) | Merkmale |
|---|---|---|
| Natur | unter 2.000 Einwohner | Wald, Hütte, See |
| Häuser | 2.000 bis 20.000 | Dorf, Zwiebelturmkirche, rauchende Kamine |
| Stadt | ab 20.000, alle Wiener Bezirke | Hochhäuser; Wien mit Stephansdom und Riesenrad |

- **Berge:** Je höher der Ort liegt, desto höher sind sie, ab etwa 400 m mit Schnee.
- **Immer gleich:** Ein Ort sieht bei jedem Öffnen gleich aus (Zufall mit fester
  Vorgabe aus der Orts-Id).
- **Licht:** Himmel, Gelände und Fenster folgen dem echten Sonnenstand am Ort.
- **Wetter:** klar, wolkig, bedeckt, Nebel, Regen, Gewitter, Schnee, abgeleitet aus dem
  GeoSphere-Wettersymbol. Übergänge laufen weich über etwa zwei Sekunden.
- **Noch nötig:** Einwohnerzahl in der Ortsliste ergänzen, sie steht in GeoNames.

## Oberfläche

- **Farbwelt:** klar und kräftig, kein Pastell. Sattes Himmelblau, echtes Grün,
  Ziegelrot. Entfernung dämpft Farben nur leicht.
- **Akzent:** Sonnengelb (`#ffdc5e` bis `#ffc933`, nie orange), im dunklen Design
  gedimmt (`#e6c25a` bis `#d2a63a`). Im Stundenband
  steht Gelb für Sonne, Mondweiß (`#d9e1f0` bis `#b9c5dc`) für klaren Abendhimmel und
  Blau (`#1579f0`) für Regen.
- **Glas:** neutral kühles Weiß oder Nachtblau. Der Hintergrund schimmert nur in
  Helligkeit durch, nie farbig, sonst wird das Blatt über Wiesen mintgrün.
- **Kopfzeile:** Der gewählte Ort steht immer oben links als Knopf mit Pfeil und öffnet
  die Ortsauswahl, auch bei ganz geöffnetem Blatt.
- **Umschalter:** Liste und Karte als zwei Symbole neben der Überschrift, der Umkreis
  darunter als Regler in voller Breite, der gewählte Teil in Sonnengelb. Die Auswahl ist weiß, im dunklen Design
  gedimmt (`#d5deef`), immer mit dunkler Schrift.
- **Vollbild:** Installiert auf Android füllt die Landschaft den ganzen Schirm, Uhrzeit
  und Systemleisten sind ausgeblendet. Werden sie doch angezeigt, sind sie immer sehr
  dunkel (`#0b1020`), genau wie der Startbildschirm beim Öffnen.
- **Hell und dunkel** folgen der Sonne, nicht der Systemeinstellung. Ab
  Sonnenuntergang ist es immer dunkel.
- **Schrift:** die gerundete Systemschrift (auf Apple-Geräten SF Pro Rounded), sonst
  die normale Systemschrift. Nichts wird nachgeladen.
- **Rundungen:** Blatt 36, Karten 26 bis 30, Vorschaubilder 18, Knöpfe ganz rund.
- **Tippflächen** mindestens etwa 44 Punkte hoch.

## Logo

[icon.svg](icon.svg): eine Ortsnadel, die zugleich die Sonne ist, auf Himmelblau über
einem grünen Hügel. Sie steht für „Sonne“ und „Finden“ in einem Zeichen.

- **Startszene:** Beim ersten Start ist das Wetter immer schön, das Licht passt zur
  aktuellen Uhrzeit.
- **Startseite:** Icon mit Schriftzug „SunFinder“. Beim Öffnen landet die Nadel, dann
  gehen die Strahlen auf.
- **App-Icon:** Die Datei ist randlos, das Betriebssystem rundet die Ecken. Nadel und
  Strahlen liegen im sicheren Bereich für runde Android-Icons.
- **Noch nötig:** PNG-Größen für die PWA erzeugen (180, 192, 512).

## Bewegung

- **Blatt:** Federphysik, folgt dem Finger und übernimmt dessen Schwung.
- **Ortswechsel:** Fahrt von 1,7 s, vordere Ebenen legen mehr Weg zurück als hintere.
- **Alles andere:** 0,3 bis 0,9 s mit `cubic-bezier(.32,.72,0,1)`, kleine Teile federn
  minimal nach.
- **Kein Selbstzweck:** Bewegung zeigt, woher etwas kommt oder dass sich ein Wert
  ändert.

## Flüssigkeit und Akku

- Ziel sind 60 Bilder pro Sekunde. Ferne Ebenen werden zwischengespeichert, solange
  sich das Licht nicht ändert.
- Schafft ein Gerät das nicht, sinkt automatisch die Auflösung der Landschaft.
- Bei ganz geöffnetem Blatt läuft sie mit halber Bildrate, im Hintergrund gar nicht.
- Bei „Bewegung reduzieren“ steht die Landschaft still. Bei „Transparenz reduzieren“
  ist das Glas deckend.
