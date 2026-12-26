# SunFinder

Zeigt, wo in der Nähe jetzt und heute besseres Wetter ist (Österreich). Konzept:
[docs/KONZEPT.md](docs/KONZEPT.md).

Derzeit gibt es nur das Backend: Es holt die Prognose von GeoSphere Austria, hält sie im
RAM und liefert sie als JSON aus. Frontend und Bewertung fehlen noch.

## Starten und testen

Voraussetzung: .NET SDK 10.

```
dotnet run --project src/SunFinder.Api -c Release
dotnet test
```

Die API läuft auf <http://localhost:5000>. Der erste Abruf dauert etwa eine Minute, bis
dahin antwortet `/api/weather` mit 503. Der letzte Stand liegt in
`src/SunFinder.Api/runtime-data/` und wird beim Neustart geladen.

Einstellungen stehen in `appsettings.json` unter `Weather` und lassen sich per
Umgebungsvariable setzen, z. B. `Weather__DataDirectory=/var/lib/sunfinder`.

## Endpunkte

| Pfad | Inhalt |
|---|---|
| `/api/places` | Ortsliste mit `version` |
| `/api/weather` | Werte ab der laufenden Stunde bis Mitternacht (Europe/Vienna) |
| `/health` | `healthy` oder `degraded`, immer mit HTTP 200 |

Zu `/api/weather`:

- `values.<parameter>[ort][stunde]`: Orte in der Reihenfolge von `/api/places`, Stunden
  wie in `hours`. Fehlende Werte sind `null`.
- `placesVersion` muss zur `version` der Ortsliste passen. Sonst die Ortsliste am
  Browser-Cache vorbei neu laden.
- `hours` (UTC) nennt jeweils das **Ende** der Stunde: Um 14:20 ist der erste Eintrag 15:00.
- `stale` ist `true`, wenn der Modelllauf älter als 12 h ist. Läufe kommen alle 3 h, aber
  mehrere Stunden verzögert. Ein Alter von knapp 7 h war im Test normal.

| Parameter | Einheit |
|---|---|
| `temperature` | °C |
| `cloudCover` | % |
| `sunshine` | Sekunden in der Stunde |
| `precipitation` | mm in der Stunde |
| `gust` | m/s, Maximum der Stunde |
| `symbol` | Code, siehe [docs/wettersymbole.md](docs/wettersymbole.md) |

Der Standort der Nutzer wird nie an den Server geschickt. Einen Endpunkt mit Koordinaten
gibt es deshalb nicht.

## Ortsliste neu erzeugen

`AT.zip` von <https://download.geonames.org/export/dump/> entpacken, dann:

```
dotnet run tools/generate-places.cs -- <Pfad>/AT.txt src/SunFinder.Api/Data/places.json
```

Das Programm meldet Orte, deren Hauptort nicht eindeutig war oder weit vom
Gemeindepunkt liegt. Diese Zeilen nach einem Update durchsehen.

## Datenquellen

- Wetter: [GeoSphere Austria](https://data.hub.geosphere.at/dataset/nwp-v2-1h-1km),
  `nwp-v2-1h-1km`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Werte
  gerundet und auf Orte reduziert.
- Orte: [GeoNames](https://www.geonames.org/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Auf Gemeinden reduziert,
  Hauptorte zugeordnet, Wiener Bezirke umbenannt.
