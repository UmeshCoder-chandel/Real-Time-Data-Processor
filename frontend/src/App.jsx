import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import VirtualList from './components/VirtualList.jsx'

function reducer(state, action) {
  switch (action.type) {
    case 'append':
      return [...state, ...action.payload]
    case 'reset':
      return action.payload
    default:
      return state
  }
}

export default function App() {
  const [records, dispatch] = useReducer(reducer, [])
  const rafRef = useRef(null)
  const queueRef = useRef([])
  const [paused, setPaused] = useState(false)
  const [showErrorsOnly, setShowErrorsOnly] = useState(false)
  const [sourceFilter, setSourceFilter] = useState('')
  const pausedRef = useRef(false)
  useEffect(() => { pausedRef.current = paused }, [paused])

  useEffect(() => {
    let running = true
    // initial load
    fetch('http://localhost:4000/records/recent?limit=5000')
      .then(r => r.json())
      .then(data => {
        if (!running) return
        dispatch({ type: 'reset', payload: data.reverse() })
      })
      .catch(() => {})
    // SSE stream
    const es = new EventSource('http://localhost:4000/stream')
    es.addEventListener('record', (e) => {
      const rec = JSON.parse(e.data)
      queueRef.current.push(rec)
    })
    es.onerror = () => {
      // keep connection alive; browser will auto-reconnect
    }
    // batch appends aligned with frames
    const pump = () => {
      if (!running) return
      if (!pausedRef.current && queueRef.current.length > 0) {
        const slice = queueRef.current.splice(0, queueRef.current.length)
        dispatch({ type: 'append', payload: slice })
      }
      rafRef.current = requestAnimationFrame(pump)
    }
    rafRef.current = requestAnimationFrame(pump)
    return () => {
      running = false
      es.close()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const itemHeight = 40
  const estimateSize = useMemo(() => () => itemHeight, [])
  const errorCount = useMemo(() => records.filter(r => r.status === 'error').length, [records])
  const filtered = useMemo(() => {
    let arr = records
    if (showErrorsOnly) arr = arr.filter(r => r.status === 'error')
    const f = sourceFilter.trim().toLowerCase()
    if (f) arr = arr.filter(r => r.source.toLowerCase().includes(f))
    return arr
  }, [records, showErrorsOnly, sourceFilter])

  return (
    <div className="page">
      <header className="toolbar">
        <h1>Real-Time Monitoring</h1>
        <div className="stats">
          <span>Total: {records.length}</span>
          <span>Errors: {errorCount}</span>
        </div>
        <div className="controls">
          <input
            className="input"
            placeholder="Filter source..."
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          />
          <label className="checkbox">
            <input
              type="checkbox"
              checked={showErrorsOnly}
              onChange={(e) => setShowErrorsOnly(e.target.checked)}
            />
            Errors only
          </label>
          <button className="btn" onClick={() => setPaused(p => !p)}>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            className="btn"
            onClick={() => {
              queueRef.current = []
              dispatch({ type: 'reset', payload: [] })
            }}
          >
            Clear
          </button>
        </div>
      </header>
      <main className="content">
        <div className="row header">
          <span className="id">ID</span>
          <span className="time">Time</span>
          <span className="src">Source</span>
          <span className="val">Value</span>
          <span className="st">Status</span>
        </div>
        <VirtualList
          items={filtered}
          height={600}
          estimateSize={estimateSize}
          overscan={8}
          renderItem={(rec) => (
            <div className={`row ${rec.status}`}>
              <span className="id">#{rec.id ?? rec.$loki}</span>
              <span className="time">{new Date(rec.ts).toLocaleTimeString()}</span>
              <span className="src">{rec.source}</span>
              <span className="val">{rec.value}</span>
              <span className={`st badge ${rec.status}`}>{rec.status}</span>
            </div>
          )}
        />
      </main>
    </div>
  )
}
