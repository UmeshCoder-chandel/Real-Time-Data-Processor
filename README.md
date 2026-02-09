# Scalable Real‑Time Data Processor

A full‑stack demo that streams high‑frequency data into a virtualized React dashboard, backed by a secure Node.js API with custom rate limiting, request validation, and persisted storage.

## Features
- Real‑time monitoring UI with a virtualized list that stays smooth beyond 5,000 records
- Server‑Sent Events (SSE) for live updates
- Custom token‑bucket rate limiter (no third‑party libs)
- Request validator middleware for API input safety
- LokiJS persistence with indices for fast “recent” queries

## Requirements
- Node.js 18+
- Windows PowerShell or a Unix shell

## Quick Start
1. Start the backend (with a synthetic data generator):

   Windows PowerShell:
   ```powershell
   cd backend
   npm install
   $env:SEED = '1'
   npm start
   ```

   The API will listen on: `http://localhost:4000`

2. Start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open the dashboard at: `http://localhost:5173`

## Frontend
- Tech: React 18 + Vite
- Entry: `frontend/src/main.jsx`
- App: `frontend/src/App.jsx`
- Virtualization: `frontend/src/components/VirtualList.jsx`
- Styles: `frontend/src/styles.css`

Behavior:
- On load, fetches up to 5,000 recent records
- Subscribes to `/stream` via SSE
- Batches incoming records per animation frame to reduce re‑renders
- Controls: filter by source, show errors only, pause/resume, clear

## Backend
- Tech: Express + CORS + LokiJS
- Server code: `backend/server.js`
- Persistence: Loki collection with indices on `ts` and `source`

Rate Limiter:
- Token bucket per key (`req.ip`)
- Defaults: `windowMs=1000`, `max=30`, `burst=60`
- Idle bucket cleanup to manage memory

Request Validator:
- Ensures body is an object with:
  - `ts: number`
  - `source: string`
  - `value: number`
  - `status: 'ok' | 'error'`
  - `metadata?: string`

## API
- `GET /records/recent?limit=5000`
  - Returns latest records (id, ts, source, value, status, metadata)
- `POST /records`
  - Inserts a record; validated by middleware; broadcasts via SSE
- `GET /stream`
  - Server‑Sent Events channel emitting `record` message

## Production Schema Suggestion (PostgreSQL)
- Table: `records(id BIGSERIAL, ts TIMESTAMPTZ, source TEXT, value DOUBLE PRECISION, status TEXT CHECK (status IN ('ok','error')), metadata TEXT)`
- Indexes:
  - `CREATE INDEX idx_records_ts_desc ON records (ts DESC);`
  - `CREATE INDEX idx_records_source_ts ON records (source, ts DESC);`
  - Optional partial: `CREATE INDEX idx_records_error_ts ON records (ts DESC) WHERE status = 'error';`
- Consider time‑partitioning and retention policies for very high volume.

## Development Scripts
- Backend: `npm start`
- Frontend: `npm run dev`, `npm run build`, `npm run preview`

## GitHub Setup
```bash
git init
git add backend frontend
git commit -m "Initial commit: Scalable Real-Time Data Processor"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```

## Notes
- CORS is configured for `http://localhost:5173`
- Adjust rate limits and validator constraints based on your environment
