# Wettersymbole (`sy`) und Zeitstempel

Quelle: GeoSphere Austria, Hilfestellung zu `nwp-v2-1h-1km` und `ensemble-v2-1h-1km`
(PDF, verlinkt auf der [Datensatzseite](https://data.hub.geosphere.at/dataset/nwp-v2-1h-1km)):
<https://public.hub.geosphere.at/public/resources/misc/forecast/Hilfestellung_DE_nwp-ensemble-v2-1h-1km.pdf>,
abgerufen am 26.12.2026.

## Codes

Die Bezeichnungen stehen so in der Quelle, die deutsche Spalte ist unsere Übersetzung.

| Code | Quelle | Deutsch |
|---|---|---|
| 1 | clear | klar |
| 2 | mostly_clear | überwiegend klar |
| 3 | partly_cloudy | teilweise bewölkt |
| 4 | mostly_cloudy | überwiegend bewölkt |
| 5 | cloudy | bewölkt |
| 6 | ground_fog | Bodennebel |
| 7 | low_stratus | Hochnebel |
| 8 | light_rain | leichter Regen |
| 9 | moderate_rain | mäßiger Regen |
| 10 | heavy_rain | starker Regen |
| 11, 12, 13 | sleet | Schneeregen |
| 14 | light_snow | leichter Schneefall |
| 15 | moderate_snow | mäßiger Schneefall |
| 16 | heavy_snow | starker Schneefall |
| 17, 18 | rain_shower | Regenschauer |
| 19 | heavy_rain_shower | starker Regenschauer |
| 20, 21, 22 | sleet_shower | Schneeregenschauer |
| 23, 24 | snow_shower | Schneeschauer |
| 25 | heavy_snow_shower | starker Schneeschauer |
| 26, 27 | thunderstorm | Gewitter |
| 28 | severe_thunderstorm | schweres Gewitter |
| 29 | thunderstorm_with_sleet | Gewitter mit Schneeregen |
| 30 | severe_thunderstorm_with_sleet | schweres Gewitter mit Schneeregen |
| 31 | thunderstorm_with_snow | Gewitter mit Schneefall |
| 32 | severe_thunderstorm_with_snow | schweres Gewitter mit Schneefall |

Worin sich Codes mit gleicher Bezeichnung unterscheiden (z. B. 11 bis 13), sagt die
Quelle nicht. Eigene Codes für die Nacht gibt es nicht.

## Zeitstempel

Ein Zeitstempel bezeichnet das **Ende** seiner Stunde: `sund`, `tp` und `10fg` um 14:00
gelten für 13:00 bis 14:00.

- **Dokumentation:** Laut derselben Hilfestellung bezieht sich ein Wert mit dem
  Zeitstempel 14 UTC auf 13–14 UTC. Die
  [Metadaten](https://dataset.api.hub.geosphere.at/v1/grid/forecast/nwp-v2-1h-1km/metadata)
  beschreiben die drei Parameter mit „in the last forecast interval“.
- **Gegenprobe:** Für Klagenfurt am 28.12.2026 lieferte der Lauf vom 26.12., 15 UTC, um
  15:00 UTC 3.222 s Sonne. Die Sonne geht dort gegen 15:22 UTC unter. Für 15–16 UTC
  wären also höchstens rund 1.300 s möglich, der Wert gehört zu 14–15 UTC.

`2t` und `tcc` sind in den Metadaten ohne Intervall beschrieben, wir lesen sie als Werte
zum Zeitpunkt des Stempels. Für `sy` ist der Bezug nicht dokumentiert.
