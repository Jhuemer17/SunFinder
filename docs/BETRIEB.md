# Betrieb

SunFinder läuft als ein Container auf dem Ubuntu-Server bei Hetzner. Der Container ist nur
auf dem Server selbst erreichbar (`127.0.0.1:8085`), davor sitzt der Reverse Proxy mit
HTTPS. Ohne HTTPS gibt es im Browser weder Standortabfrage noch Installation als App.

Voraussetzung: Docker mit Compose (`docker compose version`) und Git.

## So läuft es am Server

Seit 27.12.2026 live unter <https://sunfinder.jellex.at>.

- **Code:** `~/sunfinder` beim Benutzer `jellex`, geklont von GitHub.
- **Reverse Proxy:** Caddy, Eintrag in `/etc/caddy/sites/sunfinder.caddy`. Ohne
  Zugriffsprotokoll, wie die anderen Seiten dort.
- **Neue Version einspielen**, nachdem sie auf `main` gepusht ist:

  ```
  ssh jellex@jellex.at "cd ~/sunfinder && git pull && docker compose up -d --build"
  ```

- **Offen:** Ist der Container einmal nicht erreichbar, schreibt Caddy die Anfrage samt
  IP-Adresse in sein allgemeines Protokoll. Der globale Filter dagegen (siehe unten bei
  Caddy) ist noch nicht gesetzt, er würde für alle Seiten am Server gelten.

## Erstes Mal einrichten

1. **DNS:** `A`-Record `sunfinder.jellex.at` auf die IPv4-Adresse des Servers, `AAAA` auf die
   IPv6-Adresse. Hat der Server kein IPv6, den `AAAA` weglassen.
2. **App starten:**

   ```
   git clone https://github.com/Jhuemer17/SunFinder.git
   cd SunFinder
   docker compose up -d --build
   curl http://127.0.0.1:8085/health
   ```

   Nach etwa einer Minute steht dort `"status":"healthy"`. Vorher ist `degraded` normal, weil
   die Wetterdaten noch geladen werden.
3. **Reverse Proxy** einrichten, siehe unten.

Ist Port 8085 schon belegt, eine Datei `.env` neben `docker-compose.yml` anlegen und den
Port auch im Proxy ändern:

```
SUNFINDER_PORT=8086
```

## Aktualisieren

```
git pull
docker compose up -d --build
docker image prune -f
```

Dabei ist die App ein paar Sekunden weg. Die Wetterdaten bleiben im Volume erhalten. Hat
sich die Ortsliste geändert, werden sie neu geladen, das dauert etwa eine Minute.
`docker image prune` löscht alle unbenannten alten Images auf dem Server, nicht nur die von
SunFinder.

## Nachsehen, ob alles läuft

| Frage | Befehl |
|---|---|
| Läuft der Container? | `docker compose ps` |
| Sind die Wetterdaten aktuell? | `curl http://127.0.0.1:8085/health` |
| Was steht im Protokoll? | `docker compose logs -t -f --tail 100` |
| Wie viel RAM braucht er? | `docker stats --no-stream` |

`/health` antwortet immer mit HTTP 200. `degraded` heißt: keine Wetterdaten oder der
Modelllauf ist älter als 12 Stunden. Ein Neustart hilft dann nicht, meistens liegt es an
GeoSphere. Der Grund steht im Protokoll.

Protokolle sind auf 3 × 5 MB begrenzt. Der Container darf höchstens 256 MB RAM belegen.

## Reverse Proxy

Wichtig: **Der Proxy darf keine IP-Adressen protokollieren**, das verspricht die
Datenschutzerklärung. Die Einstellungen gelten nur für `sunfinder.jellex.at`, die andere App
am Server bleibt, wie sie ist. Nimm den Proxy, der dort schon läuft.

Läuft der Proxy selbst in Docker, erreicht er `127.0.0.1:8085` nicht. Dann müssen beide in ein
gemeinsames Docker-Netz, und das Ziel heißt `sunfinder:8080`.

### nginx

Das Zertifikat zuerst holen, z. B. mit `sudo certbot certonly --nginx -d sunfinder.jellex.at`.
Dann `/etc/nginx/sites-available/sunfinder` anlegen:

```nginx
# Zeitpunkt, Adresse, Status, Größe. Keine IP, kein User-Agent, kein Referrer.
log_format sunfinder '$time_iso8601 "$request_method $uri" $status $body_bytes_sent';

server {
    listen 80;
    listen [::]:80;
    server_name sunfinder.jellex.at;
    access_log /var/log/nginx/sunfinder.log sunfinder;
    error_log /dev/null crit;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name sunfinder.jellex.at;

    ssl_certificate /etc/letsencrypt/live/sunfinder.jellex.at/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sunfinder.jellex.at/privkey.pem;
    add_header Strict-Transport-Security "max-age=31536000" always;

    access_log /var/log/nginx/sunfinder.log sunfinder;
    # Das Format des Fehlerprotokolls ist fix und enthält immer die IP, deshalb ist es aus.
    error_log /dev/null crit;

    location / {
        proxy_pass http://127.0.0.1:8085;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
}
```

`http2 on;` gibt es ab nginx 1.25.1. Bei älteren Versionen (Ubuntu 24.04 liefert 1.24) die
Zeile löschen und stattdessen `listen 443 ssl http2;` schreiben, bei `[::]` ebenso.

```
sudo ln -s /etc/nginx/sites-available/sunfinder /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Scheitert schon der Verbindungsaufbau (Scanner, kaputtes TLS), kennt nginx die Seite noch nicht
und schreibt ins allgemeine Fehlerprotokoll `/var/log/nginx/error.log`, je nach Einstellung mit
IP. Das betrifft den ganzen Server, nicht nur SunFinder.

### Caddy

Caddy holt das Zertifikat selbst. Im `Caddyfile` ergänzen:

```caddy
sunfinder.jellex.at {
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:8085 {
		header_up -X-Forwarded-For
	}
	log {
		output file /var/log/caddy/sunfinder.log
		format filter {
			wrap json
			fields {
				request>remote_ip delete
				request>remote_port delete
				request>client_ip delete
				request>headers delete
			}
		}
	}
}
```

Dann `sudo caddy validate --config /etc/caddy/Caddyfile` und `sudo systemctl reload caddy`.

Achtung: Der `log`-Block gilt nur für das Zugriffsprotokoll. Ist der Container nicht
erreichbar, schreibt Caddy einen Fehler samt Anfrage in sein allgemeines Protokoll. Dafür
ganz oben im `Caddyfile` in den globalen Block (gilt für alle Seiten am Server):

```caddy
{
	log default {
		format filter {
			wrap json
			fields {
				request>remote_ip delete
				request>remote_port delete
				request>client_ip delete
				request>headers delete
			}
		}
	}
}
```

### Danach prüfen

Einmal vom Handy aus aufrufen, dann im Protokoll nach IP-Adressen suchen. Es darf nichts
herauskommen:

```
sudo grep -E '([0-9]{1,3}\.){3}[0-9]{1,3}|([0-9a-f]{1,4}:){4,}' /var/log/nginx/sunfinder.log
docker compose logs | grep -E '([0-9]{1,3}\.){3}[0-9]{1,3}'
```

Für Caddy den Pfad anpassen. Läuft am Server ein weiteres Werkzeug, das Zugriffe mitschreibt
(z. B. eine Firewall mit Logging), gilt dafür dasselbe.
