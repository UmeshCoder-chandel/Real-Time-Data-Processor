import express from 'express'
import cors from 'cors'
import loki from 'lokijs'

const app = express()
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json({ limit: '256kb' }))

// LokiJS setup (file persistence with indices)
const db = new loki('data.db', { autoload: true, autosave: true, autosaveInterval: 2000 })
let records = db.getCollection('records')
if (!records) {
  records = db.addCollection('records', { indices: ['ts', 'source'], autoupdate: true })
}

// In-memory rate limiter: token bucket per key
function createRateLimiter({ windowMs = 1000, max = 20, burst = 40, keyFn }) {
  const buckets = new Map()
  setInterval(() => {
    const now = Date.now()
    for (const [key, b] of buckets) {
      if (now - b.lastSeen > 30_000) buckets.delete(key)
    }
  }, 30_000).unref()
  return (req, res, next) => {
    const key = keyFn(req)
    const now = Date.now()
    let b = buckets.get(key)
    if (!b) {
      b = { tokens: max, lastRefill: now, lastSeen: now }
      buckets.set(key, b)
    }
    const elapsed = now - b.lastRefill
    const refill = (elapsed / windowMs) * max
    b.tokens = Math.min(burst, b.tokens + refill)
    b.lastRefill = now
    b.lastSeen = now
    if (b.tokens < 1) {
      res.status(429).json({ error: 'Too Many Requests' })
      return
    }
    b.tokens -= 1
    next()
  }
}

// Simple request validator middleware from scratch
function validateRecord(req, res, next) {
  const body = req.body
  const errors = []
  if (typeof body !== 'object' || body === null) errors.push('body must be object')
  const { ts, source, value, status, metadata } = body || {}
  if (typeof ts !== 'number' || !Number.isFinite(ts)) errors.push('ts must be number')
  if (typeof source !== 'string' || source.length < 1) errors.push('source required')
  if (typeof value !== 'number' || !Number.isFinite(value)) errors.push('value must be number')
  if (status !== 'ok' && status !== 'error') errors.push('status must be ok|error')
  if (metadata !== undefined && typeof metadata !== 'string') errors.push('metadata must be string if provided')
  if (errors.length) {
    res.status(400).json({ error: 'ValidationError', details: errors })
    return
  }
  next()
}

const limiter = createRateLimiter({
  windowMs: 1000,
  max: 30,
  burst: 60,
  keyFn: (req) => req.ip
})

// SSE clients
const clients = new Set()
app.get('/stream', limiter, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()
  res.write(`event: hello\ndata: ${JSON.stringify({ t: Date.now() })}\n\n`)
  const client = res
  clients.add(client)
  req.on('close', () => {
    clients.delete(client)
  })
})

function broadcast(record) {
  const payload = `event: record\ndata: ${JSON.stringify(record)}\n\n`
  for (const client of clients) {
    try {
      client.write(payload)
    } catch {}
  }
}

// Insert record
app.post('/records', limiter, validateRecord, (req, res) => {
  const rec = req.body
  const saved = records.insert({ ...rec })
  broadcast(saved)
  res.status(201).json(saved)
})

// Query recent
app.get('/records/recent', limiter, (req, res) => {
  const limit = Math.min(5000, Number(req.query.limit) || 1000)
  const rows = records.chain().simplesort('ts', true).limit(limit).data().map(r => ({
    id: r.$loki,
    ts: r.ts,
    source: r.source,
    value: r.value,
    status: r.status,
    metadata: r.metadata ?? null
  }))
  res.json(rows)
})

// Simulated generator to test API (no third-party libs)
if (process.env.SEED === '1') {
  const gen = () => {
    const rec = {
      ts: Date.now(),
      source: `sensor-${(Math.random() * 10 | 0) + 1}`,
      value: Math.round((Math.random() * 100 + Number.EPSILON) * 100) / 100,
      status: Math.random() > 0.95 ? 'error' : 'ok',
      metadata: null
    }
    const saved = records.insert(rec)
    broadcast(saved)
  }
  setInterval(gen, 50).unref()
}

const port = process.env.PORT || 4000
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`)
})
