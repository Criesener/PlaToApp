# PlaTo - Wartung & Betriebshandbuch

## Architektur-Uebersicht

```
Internet
  |
  v
Cloudflare Tunnel (secondbrain)
  |
  v  plato.sphaerenfluestern.de --> localhost:3000
  |
  v
Vite Dev Server (Port 3000)
  |
  |--> /api/*      --> Proxy zu Backend (localhost:3001)
  |--> /uploads/*  --> Proxy zu Backend (localhost:3001)
  |--> alles andere --> React SPA
  |
  v
NestJS Backend (Port 3001)
  |
  |--> /api/*      --> REST API
  |--> /uploads/*  --> Statische Dateien (Avatare etc.)
  |
  v
PostgreSQL 16 (Docker, Port 5433 --> 5432 intern)
  Container: plato-db
```

### Monorepo-Struktur

```
PlaTo/
  packages/
    shared/     --> Gemeinsame Typen und Utilities
    backend/    --> NestJS 11 + Prisma 6 + TypeScript
    frontend/   --> React 19 + Vite 7 + Tailwind CSS 4 + TypeScript
```

### Ports

| Dienst              | Port  | Beschreibung                          |
|---------------------|-------|---------------------------------------|
| Vite Dev Server     | 3000  | Frontend (React SPA)                  |
| NestJS Backend      | 3001  | REST API + statische Uploads          |
| PostgreSQL (Docker) | 5433  | Datenbank (intern im Container 5432)  |

### Technologie-Stack

- **Node.js**: >= 20.0.0
- **Frontend**: React 19, Vite 7, Tailwind CSS 4, react-router-dom 7, TanStack React Query 5, axios, i18next, lucide-react, dnd-kit, zod
- **Backend**: NestJS 11, Prisma ORM 6, Passport JWT, bcrypt, multer 2, nodemailer
- **Datenbank**: PostgreSQL 16 (als Docker Container)
- **Tunnel**: cloudflared (Cloudflare Tunnel)

---

## Nach Mac-Neustart: Alles starten

### Per Script (empfohlen)

Es gibt ein zentrales Startup-Script unter `~/scripts/services.sh`, das sowohl PlaTo als auch das Second Brain System verwaltet:

```bash
# Alles starten (PlaTo + Second Brain + Cloudflare Tunnel)
~/scripts/services.sh start

# Nur PlaTo starten
~/scripts/services.sh start plato

# Nur Second Brain starten
~/scripts/services.sh start brain

# Status aller Dienste pruefen
~/scripts/services.sh status

# Alles stoppen
~/scripts/services.sh stop

# Logs ansehen
~/scripts/services.sh logs backend
~/scripts/services.sh logs frontend
~/scripts/services.sh logs tunnel
~/scripts/services.sh logs brain
```

> Docker Desktop muss vor dem Start laufen. Oeffne es ueber Spotlight (Cmd + Leertaste, "Docker" eingeben).

### Manuell starten (Schritt fuer Schritt)

Falls das Script nicht verwendet werden soll, muessen 4 Dienste in der richtigen Reihenfolge gestartet werden:

#### Schritt 1: Docker starten

Docker Desktop muss laufen. Oeffne Docker Desktop ueber Spotlight (Cmd + Leertaste, "Docker" eingeben) oder das Launchpad.

Warte bis Docker bereit ist (das Docker-Icon in der Menueleiste hoert auf zu animieren).

#### Schritt 2: Datenbank starten

```bash
cd ~/Projekte/PlaTo
docker compose -f docker-compose.dev.yml up -d
```

Pruefen ob die Datenbank laeuft:

```bash
docker ps
# Sollte "plato-db" mit Status "Up" und "(healthy)" zeigen
```

#### Schritt 3: Backend starten

```bash
cd ~/Projekte/PlaTo/packages/backend
npx nest start --watch
```

Warte bis folgende Meldung erscheint:

```
PlaTo API running on http://localhost:3001/api
```

> Tipp: In einem neuen Terminal-Tab/Fenster starten (Cmd + T)

#### Schritt 4: Frontend starten

```bash
cd ~/Projekte/PlaTo/packages/frontend
npx vite
```

Warte bis folgende Meldung erscheint:

```
VITE v7.x.x ready
Local: http://localhost:3000/
```

> Tipp: In einem neuen Terminal-Tab/Fenster starten (Cmd + T)

#### Schritt 5: Cloudflare Tunnel starten

```bash
cloudflared tunnel run secondbrain
```

> Tipp: In einem neuen Terminal-Tab/Fenster starten (Cmd + T)

Danach ist PlaTo erreichbar unter:
- **Lokal**: http://localhost:3000
- **Oeffentlich**: https://plato.sphaerenfluestern.de

---

## Dienste stoppen

### Per Script (empfohlen)

```bash
~/scripts/services.sh stop          # Alles stoppen
~/scripts/services.sh stop plato    # Nur PlaTo stoppen
~/scripts/services.sh stop brain    # Nur Second Brain stoppen
~/scripts/services.sh stop tunnel   # Nur Tunnel stoppen
```

### Manuell stoppen

- **Frontend/Backend**: Im jeweiligen Terminal `Ctrl + C` druecken
- **Datenbank stoppen** (Daten bleiben erhalten):
  ```bash
  cd ~/Projekte/PlaTo
  docker compose -f docker-compose.dev.yml down
  ```
- **Cloudflare Tunnel**: Im jeweiligen Terminal `Ctrl + C` druecken

### Alles auf einmal stoppen (ohne Script)

```bash
# Prozesse auf den Ports beenden
lsof -ti:3000 | xargs kill -9 2>/dev/null
lsof -ti:3001 | xargs kill -9 2>/dev/null
pkill -f "cloudflared tunnel run" 2>/dev/null

# Datenbank stoppen
cd ~/Projekte/PlaTo && docker compose -f docker-compose.dev.yml down
```

---

## Konfigurationsdateien

### Backend Environment (`packages/backend/.env`)

```
DATABASE_URL="postgresql://plato:plato@localhost:5433/plato?schema=public"
JWT_SECRET="dev-jwt-secret-change-in-production"
JWT_REFRESH_SECRET="dev-refresh-secret-change-in-production"
JWT_EXPIRATION="15m"
JWT_REFRESH_EXPIRATION="7d"
SMTP_HOST="localhost"
SMTP_PORT=587
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM="noreply@plato.local"
SUPERADMIN_EMAIL="admin@plato.local"
SUPERADMIN_PASSWORD="admin123"
```

### Vite Proxy-Konfiguration (`packages/frontend/vite.config.ts`)

Der Vite Dev Server leitet folgende Pfade an das Backend weiter:
- `/api/*` --> `http://localhost:3001`
- `/uploads/*` --> `http://localhost:3001`

Erlaubte Hosts: `plato.sphaerenfluestern.de` (fuer Cloudflare Tunnel)

### Cloudflare Tunnel (`~/.cloudflared/config.yml`)

```yaml
tunnel: 966bea61-3abd-4625-b1f2-d7953d861755
credentials-file: ~/.cloudflared/966bea61-...json

ingress:
  - hostname: plato.sphaerenfluestern.de
    service: http://localhost:3000
  # ... weitere Tunnel-Eintraege
  - service: http_status:404
```

Der Tunnel heisst `secondbrain` und ist **nicht** als System-Service installiert - er muss manuell gestartet werden.

### Docker Compose Entwicklung (`docker-compose.dev.yml`)

Startet nur die PostgreSQL-Datenbank:
- Image: `postgres:16-alpine`
- Container-Name: `plato-db`
- Port: `5433:5432` (Host:Container)
- User/Passwort/DB: `plato` / `plato` / `plato`
- Volume: `plato-db-data` (persistente Daten)
- Restart: `unless-stopped` (startet automatisch mit Docker)

### Docker Compose Produktion (`docker-compose.yml`)

Startet alle 3 Dienste als Container (DB + Backend + Frontend):
- DB: Port 5432 (nicht 5433 wie in dev)
- Backend: Baut mit `Dockerfile.backend`, Port 3001
- Frontend: Baut mit `Dockerfile.frontend`, Port 3000 --> Nginx auf Port 80

---

## Datenbank-Wartung

### Datenbank-Status pruefen

```bash
docker exec plato-db pg_isready -U plato
# Sollte "accepting connections" ausgeben
```

### Prisma Migrationen ausfuehren

Nach Schema-Aenderungen in `packages/backend/prisma/schema.prisma`:

```bash
cd ~/Projekte/PlaTo/packages/backend
npx prisma migrate dev --name beschreibung_der_aenderung
```

### Datenbank-Backup erstellen

```bash
docker exec plato-db pg_dump -U plato plato > ~/backup_plato_$(date +%Y%m%d_%H%M%S).sql
```

### Datenbank-Backup wiederherstellen

```bash
# Achtung: ueberschreibt alle bestehenden Daten!
docker exec -i plato-db psql -U plato plato < ~/backup_plato_DATUM.sql
```

### Datenbank zuruecksetzen (alle Daten loeschen)

```bash
cd ~/Projekte/PlaTo/packages/backend
npx prisma migrate reset
```

Dies loescht alle Daten, fuehrt alle Migrationen neu aus und fuehrt den Seed aus (`prisma/seed.ts`).

### Prisma Studio (Datenbank-GUI)

```bash
cd ~/Projekte/PlaTo/packages/backend
npx prisma studio
```

Oeffnet eine Web-Oberflaeche auf `http://localhost:5555` zum Anzeigen und Bearbeiten der Daten.

---

## Haeufige Probleme & Loesungen

### Port bereits belegt

Wenn ein Dienst nicht startet weil der Port belegt ist:

```bash
# Pruefen welcher Prozess den Port belegt
lsof -i:3000   # Frontend
lsof -i:3001   # Backend
lsof -i:5433   # Datenbank

# Prozess beenden
lsof -ti:3001 | xargs kill -9
```

### Backend startet nicht - Datenbank nicht erreichbar

```bash
# Pruefen ob Docker laeuft
docker info

# Pruefen ob der DB-Container laeuft
docker ps | grep plato-db

# Container-Logs ansehen
docker logs plato-db

# DB-Container neu starten
docker compose -f docker-compose.dev.yml restart
```

### Prisma Client veraltet nach Schema-Aenderung

```bash
cd ~/Projekte/PlaTo/packages/backend
npx prisma generate
```

### Frontend zeigt alte Version / Aenderungen nicht sichtbar

```bash
# Vite Cache loeschen
rm -rf ~/Projekte/PlaTo/packages/frontend/node_modules/.vite

# Neu starten
cd ~/Projekte/PlaTo/packages/frontend && npx vite
```

### node_modules Probleme / Installation kaputt

```bash
cd ~/Projekte/PlaTo
rm -rf node_modules packages/*/node_modules
npm install
```

### Cloudflare Tunnel verbindet nicht

```bash
# Pruefen ob cloudflared installiert ist
cloudflared --version

# Tunnel-Status pruefen
cloudflared tunnel info secondbrain

# Tunnel-Logs anschauen (im Terminal wo er laeuft)
# Bei "connection refused" - pruefen ob Vite auf Port 3000 laeuft
```

### Avatar-Upload funktioniert nicht

- Pruefen ob das `uploads/`-Verzeichnis im Backend existiert:
  ```bash
  ls -la ~/Projekte/PlaTo/packages/backend/uploads/
  ```
- Erlaubte Dateitypen: JPEG, PNG, GIF, WebP
- Maximale Dateigroesse: 5 MB

---

## Nuetzliche Befehle

### Workspace-Befehle (aus dem Root-Verzeichnis)

```bash
cd ~/Projekte/PlaTo

npm run dev:backend    # Backend im Watch-Modus starten
npm run dev:frontend   # Frontend Dev Server starten
npm run build          # Alles bauen (shared + backend + frontend)
npm run build:shared   # Nur shared-Paket bauen
npm run build:backend  # Nur Backend bauen
npm run build:frontend # Nur Frontend bauen
npm run lint           # Alle Workspaces linten
npm run test           # Alle Tests ausfuehren
```

### Backend-spezifische Befehle

```bash
cd ~/Projekte/PlaTo/packages/backend

npx nest start --watch       # Dev-Modus mit Hot-Reload
npx nest start --debug --watch  # Debug-Modus (Port 9229)
npx prisma migrate dev       # Migration erstellen & ausfuehren
npx prisma studio            # Datenbank-GUI
npx prisma generate          # Prisma Client neu generieren
npm test                     # Tests ausfuehren
```

### Produktions-Build (Docker)

```bash
cd ~/Projekte/PlaTo
docker compose up -d --build
```

Dies baut und startet alle Container (DB, Backend mit Migrationen, Frontend mit Nginx).

---

## Login-Daten

| Benutzer          | E-Mail            | Passwort   | Rolle      |
|-------------------|-------------------|------------|------------|
| SuperAdmin        | admin@plato.local | admin123   | SuperAdmin |

---

## Dateistruktur der wichtigsten Konfigurationen

```
PlaTo/
  docker-compose.yml          # Produktion (alle Container)
  docker-compose.dev.yml      # Entwicklung (nur DB)
  Dockerfile.backend          # Backend Container Build
  Dockerfile.frontend         # Frontend Container Build (Nginx)
  nginx.conf                  # Nginx-Konfiguration fuer Produktion
  package.json                # Workspace-Root mit npm Scripts
  packages/
    backend/
      .env                    # Umgebungsvariablen (DB, JWT, SMTP, Admin)
      prisma/
        schema.prisma         # Datenbank-Schema
        seed.ts               # Seed-Daten (SuperAdmin)
      uploads/                # Hochgeladene Dateien (Avatare)
    frontend/
      vite.config.ts          # Vite Proxy + Port-Konfiguration
  ~/.cloudflared/
    config.yml                # Cloudflare Tunnel Konfiguration
```
