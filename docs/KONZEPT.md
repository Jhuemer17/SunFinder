# SunFinder – Konzept V1

Stand: 26.12.2026

## Ziel

SunFinder zeigt, wo in der Nähe **heute oder morgen** besseres Wetter ist als am
eigenen Standort. Web-App, als PWA installierbar, ohne Login und ohne
Nutzerdaten am Server.

**Nicht in V1:** Webcams, Tage nach morgen, Fahrzeit per Routing, Ausflugsziele,
Benachrichtigungen.

## Ansicht

Aufbau und User-Flow zeigt der [Klick-Dummy](klickdummy/index.html), das Aussehen der
[Design-Prototyp](design/index.html) mit den [Designregeln](design/DESIGN.md).

- **Eigener Standort:** aktuelles Wetter; tagsüber die restlichen Sonnenstunden,
  abends die Aussichten bis Mitternacht.
- **Trefferliste:** bessere Orte im Umkreis mit Entfernung und Vorteil, z. B.
  „42 km, +3 h Sonne, sonnig bis 15:30“ oder abends „18 km, klar statt
  bewölkt, 3 °C milder“.
- **Reihenfolge:** In der Liste steht der nächste Ort oben. Welche Orte überhaupt
  erscheinen, entscheidet die Bewertung; die Karte beginnt mit dem besten.
- **Heute oder Morgen:** Umschalter über den Treffern. Die App startet immer mit
  Heute. Spät am Abend, wenn sich heute nichts mehr lohnt, bietet sie Morgen an.
- **Liste oder Karte:** Umschalter über den Treffern, beide zeigen dieselben Orte.
  Ein Tipp auf der Karte wählt den Ort aus, darunter erscheint sein Eintrag, immer
  ohne Scrollen sichtbar. Die gewählte Ansicht bleibt erhalten.
- **Umkreis:** Regler von 10 km bis ganz Österreich (600 km Luftlinie), nah in feinen und
  fern in groben Schritten. Jede neue Suche stellt ihn selbst ein:
  auf 50 km oder, wenn dort nichts besser ist, so weit wie bis zum nächsten Treffer.
  Danach lässt er sich frei verschieben.
- **Kein besserer Ort:** „Bei dir ist es gerade am schönsten.“
- **Kein Standort freigegeben:** Ort per Suche wählen.
- **Datenstand:** immer sichtbar, mit Warnung bei veralteten Daten.

## Bewertung

**Heute** gibt es zwei Modi. Maßgeblich ist der Sonnenuntergang am eigenen Standort; alle
Orte werden im selben Modus verglichen.

| | Tag | Abend |
|---|---|---|
| Aktiv | Mitternacht bis 1 h vor Sonnenuntergang | 1 h vor Sonnenuntergang bis Mitternacht |
| Zeitfenster | ab Ankunft, frühestens Sonnenaufgang, bis Sonnenuntergang | ab Ankunft bis Mitternacht |
| Zählt am meisten | Sonnenstunden | trocken |
| Zählt mittel | Regen und Böen (Abzug) | klarer Himmel |
| Zählt leicht | Temperatur | mild, Böen (Abzug) |

- **Morgen:** Es zählt der ganze Tag von Sonnenaufgang bis Sonnenuntergang, bei dir wie
  am Zielort. Die Anfahrt spielt keine Rolle, weil die Abfahrt noch offen ist. Einen
  Abendvergleich gibt es für morgen nicht.
- **Wechsel:** eine Stunde vor Sonnenuntergang, weil sich ab dann keine Stunde mehr
  Sonne gewinnen lässt.
- **Ausdünnen:** Nachbarorte haben fast dasselbe Wetter. Von nahe beieinander
  liegenden Treffern bleibt der beste. Der Mindestabstand wächst mit der Entfernung
  (4 km, weiter weg 30 % der Entfernung). Gewählt wird von nah nach fern: Ein größerer
  Umkreis bringt nur Orte dazu und verdrängt keine nahen.
- **Spät am Abend:** Bleibt weniger als eine Stunde bis Mitternacht, sagt die App, dass
  es sich heute nicht mehr lohnt.
- **Ankunft:** jetzt + Luftlinie × 1,3 bei 60 km/h. Der eigene Standort zählt ab
  jetzt.
- **Kein Zeitfenster mehr:** Orte, die man erst nach dessen Ende erreicht,
  fallen weg.
- **Schwelle Tag:** ein Ort erscheint ab etwa 1 h mehr Sonne.
- **Schwelle Abend:** ein Ort erscheint nur bei spürbarem Vorteil: trocken statt
  Regen, deutlich weniger Wolken oder mehrere Grad milder.
- Gewichte und Schwellen sind Startwerte und werden mit echten Daten abgestimmt.

## Daten

**Quelle:** GeoSphere Austria, Datensatz `nwp-v2-1h-1km` (CC BY 4.0, Namensnennung
in der App). Stündliche Werte im 1-km-Raster, neuer Modelllauf alle 3 h, kein
API-Key.

| Parameter | Bedeutung | Einheit |
|---|---|---|
| `sund` | Sonnenscheindauer | s |
| `tcc` | Bewölkung | % |
| `tp` | Niederschlag | kg/m² (= mm) |
| `2t` | Temperatur | °C |
| `10fg` | Böen | m/s |
| `sy` | Wettersymbol | Code |

- **Limits:** 5 Requests/s, 240/h, 1 Mio. Werte pro JSON-Request.
- **Verbrauch:** 300 Orte pro Request sind getestet (ca. 10 s), 1.000 sind zu
  viele (URL zu lang). 2.114 Orte ergeben 8 Requests pro Lauf, also etwa 64
  am Tag, unabhängig von der Nutzerzahl.
- **Stundenangabe:** Der Zeitstempel nennt das Ende der Stunde, 14:00 steht also für
  13 bis 14 Uhr.
- **Wettersymbole:** Bedeutung der `sy`-Codes in
  [wettersymbole.md](wettersymbole.md). Nachtsymbole gibt es keine.
- **„Jetzt“ ist eine Prognose** für die aktuelle Stunde, keine Messung.
- **Veraltete Daten:** Der Vorgänger v1 antwortet noch, liefert aber seit
  04.11.2026 nichts Neues. Der Server prüft daher das Alter des Modelllaufs und
  verlässt sich nicht auf HTTP 200.

**Ortsliste:** 2.114 Einträge aus GeoNames (CC BY 4.0, Namensnennung in der App):
alle österreichischen Gemeinden, Wien nach Bezirken. Als Koordinate dient der
Hauptort, nicht die Mitte der Gemeindefläche. Die Liste liegt fertig im Repo.
Grenzregionen deckt das Wettermodell ab, sie können später dazukommen.

## Architektur

```
GeoSphere --alle 3 h--> ASP.NET Core --eine JSON-Datei--> React-PWA
                        (RAM + Datei)                     (Entfernung + Ranking)
```

- **Backend:** ASP.NET Core, ein Prozess. Ein Hintergrunddienst holt die Daten,
  hält sie im RAM und sichert sie als Datei für Neustarts. Keine Datenbank.
- **Fehlerfall:** Schlägt ein Abruf fehl, bleibt der letzte Stand aktiv.
- **Frontend:** React-PWA, vom selben Prozess ausgeliefert. Entfernung und
  Ranking laufen im Browser, der **Standort wird nicht übertragen**.
- **Karte:** eigene schlanke Karte aus Natural-Earth-Daten (gemeinfrei) mit Grenzen,
  Flüssen und Seen, vom eigenen Server. Fremde Kartendienste würden IP-Adresse und
  Kartenausschnitt und damit ungefähr den Standort erfahren.
- **Offline:** letzte Daten aus dem Cache, mit Datenstand.
- **Betrieb:** Docker Compose am Ubuntu-Server hinter HTTPS (für Standortabfrage und PWA nötig).
  RAM-Ziel: unter 100 MB. Unter Windows gemessen: 84 MB, auf Ubuntu noch offen.

## Rechtliches

Texte für die Seiten `/impressum` und `/datenschutz`, übernommen aus der Kochkartei
und angepasst: [Impressum](rechtliches/impressum.md),
[Datenschutz](rechtliches/datenschutz.md). Die Datenschutzerklärung verspricht
Folgendes, das muss die Umsetzung einhalten:

- Der Standort wird nie an den Server gesendet, auch die Ortssuche läuft lokal.
- Weder die App noch der Reverse Proxy schreiben IP-Adressen in Protokolle.
- Keine Cookies, kein Tracking, keine Dateien von fremden Servern.
- Hosting bei Hetzner in Deutschland.

## Offene Punkte

1. Gewichte und Schwellen für Tag und Abend abstimmen.
2. IP-Filter für Caddys Fehlerprotokoll setzen, siehe [BETRIEB.md](BETRIEB.md).

## Nach V1: Webcams

Zu einem Treffer kann man ein aktuelles Bild aus der Nähe öffnen und die Prognose
so selbst prüfen. Die Bilder fließen nicht in die Bewertung ein.

**Quelle:** Windy Webcams API, Gratis-Stufe. Die Bedingungen und was daraus folgt:

- **API-Key darf nicht öffentlich werden:** Die Abfrage läuft über unser Backend.
- **Bild-Links laufen nach 10 bis 15 Minuten ab** (Windy nennt beide Werte): Das
  Backend fragt sie beim Öffnen frisch ab, Bilder werden nicht gespeichert.
- **Pflicht:** Link vom Bild zur Windy-Seite der Kamera und der Hinweis „Webcams
  provided by windy.com“.
- **Werbung:** Windy darf in der Gratis-Stufe Werbung einblenden, Blockieren ist
  verboten.
- **Nur kleine Bilder.** Die Bezahlstufe kostet 9.990 € im Jahr und ist keine
  Option.

**Datenschutz:** Webcams werden erst beim Antippen geladen. Das Backend erfährt nur
den angetippten Ort, nicht den Standort. Windy sieht beim Laden des Bildes die
IP-Adresse des Geräts. Vor dem Einbau muss die Datenschutzerklärung ergänzt werden.

**Andere Anbieter:** Bei foto-webcam.eu, Panomax, feratel und ASFINAG haben wir keine
Erlaubnis zum Einbinden gefunden. Ohne schriftliche Zustimmung zeigen wir deren
Bilder nicht. Die Webcam-Bedingungen der ASFINAG (PDF) sind noch ungelesen.

**Vorher zu klären:** Windy mit eigenem API-Key testen (Umkreissuche,
Abfragelimits, Bildgröße, Abdeckung in Österreich) und die allgemeinen
Windy-Bedingungen lesen.

## Ideen für später

Ausflugsziele (Seen, Berge), echte Fahrzeit, Abgleich von „jetzt“ mit den
rund 285 GeoSphere-Messstationen.
