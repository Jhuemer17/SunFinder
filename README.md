# SunFinder

Zeigt, wo in der Nähe heute oder morgen besseres Wetter ist (Österreich). Konzept:
[docs/KONZEPT.md](docs/KONZEPT.md).

- `src/SunFinder.Api`: ASP.NET Core holt die Prognose von GeoSphere Austria, hält sie im
  RAM und liefert Daten und Web-App aus. Keine Datenbank.
- `web`: React-PWA. Bewertung, Suche und Entfernungen rechnet sie selbst, der Standort
  bleibt am Gerät.
- `docs`: [Konzept](docs/KONZEPT.md), [Design](docs/design/DESIGN.md),
  [Betrieb am Server](docs/BETRIEB.md), Rechtstexte.

## Starten und testen

Voraussetzung: .NET SDK 10 und Node.js 22.

```
cd web
npm ci
npm run build
npm test
cd ..
dotnet run --project src/SunFinder.Api -c Release
dotnet test
```

`npm run build` legt die Web-App in `src/SunFinder.Api/wwwroot` ab. Zum Entwickeln
`npm run dev` verwenden (reicht `/api` an Port 5000 weiter) oder `npm run dev:mock` ohne
Backend mit erfundenem Wetter.

Die API läuft auf <http://localhost:5000>. Der erste Abruf dauert etwa eine Minute, bis
dahin antwortet `/api/weather` mit 503. Der letzte Stand liegt in
`src/SunFinder.Api/runtime-data/` und wird beim Neustart geladen.

Einstellungen stehen in `appsettings.json` unter `Weather` und lassen sich per
Umgebungsvariable setzen, z. B. `Weather__DataDirectory=/var/lib/sunfinder`.

## Endpunkte

| Pfad | Inhalt |
|---|---|
| `/api/places` | Ortsliste mit `version`, je Ort auch `population` und `landscape` (`natur`, `haeuser`, `stadt`) |
| `/api/weather` | Werte ab der laufenden Stunde bis Mitternacht (Europe/Vienna) |
| `/api/weather/tomorrow` | dasselbe für den ganzen nächsten Tag, 503 solange die Prognose nicht so weit reicht |
| `/health` | `healthy` oder `degraded`, immer mit HTTP 200 |

Zu beiden Wetter-Endpunkten:

- `values.<parameter>[ort][stunde]`: Orte in der Reihenfolge von `/api/places`, Stunden
  wie in `hours`. Fehlende Werte sind `null`.
- `placesVersion` muss zur `version` der Ortsliste passen. Sonst die Ortsliste am
  Browser-Cache vorbei neu laden.
- `hours` (UTC) nennt jeweils das **Ende** der Stunde: Um 14:20 ist der erste
  Eintrag für heute 15:00.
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

## Karte neu erzeugen

`tools/generate-map.cs` baut `web/public/map/austria.json` aus Natural-Earth-Daten. Die
nötigen Dateien und der Aufruf stehen im Kopf des Programms.

## Datenquellen

- Wetter: [GeoSphere Austria](https://data.hub.geosphere.at/dataset/nwp-v2-1h-1km),
  `nwp-v2-1h-1km`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Werte
  gerundet und auf Orte reduziert.
- Orte: [GeoNames](https://www.geonames.org/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Auf Gemeinden reduziert,
  Hauptorte zugeordnet, Wiener Bezirke umbenannt.
- Karte: [Natural Earth](https://www.naturalearthdata.com/), gemeinfrei.
