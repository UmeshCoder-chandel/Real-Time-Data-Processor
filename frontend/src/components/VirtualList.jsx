import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react'

export default function VirtualList({
  items,
  height,
  estimateSize,
  overscan = 6,
  renderItem
}) {
  const containerRef = useRef(null)
  const [scrollTop, setScrollTop] = useState(0)

  const layout = useMemo(() => {
    const n = items.length
    const arr = new Array(n)
    for (let i = 0; i < n; i++) arr[i] = estimateSize(i)
    const offsets = new Array(n)
    let acc = 0
    for (let i = 0; i < n; i++) {
      offsets[i] = acc
      acc += arr[i]
    }
    return { sizes: arr, offsets, totalSize: acc }
  }, [items, estimateSize])

  const onScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop)
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let raf = 0
    const handler = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setScrollTop(el.scrollTop))
    }
    el.addEventListener('scroll', handler, { passive: true })
    return () => {
      el.removeEventListener('scroll', handler)
      cancelAnimationFrame(raf)
    }
  }, [])

  const startIndex = useMemo(() => {
    const { offsets, sizes } = layout
    let low = 0, high = offsets.length - 1, mid
    while (low <= high) {
      mid = (low + high) >> 1
      if (offsets[mid] + sizes[mid] < scrollTop) {
        low = mid + 1
      } else {
        high = mid - 1
      }
    }
    return Math.max(0, low - overscan)
  }, [scrollTop, layout, overscan])

  const endIndex = useMemo(() => {
    const limit = scrollTop + height
    const { offsets, sizes } = layout
    let i = startIndex
    while (i < items.length && offsets[i] < limit) {
      i++
    }
    return Math.min(items.length, i + overscan)
  }, [scrollTop, height, layout, items.length, overscan, startIndex])

  const visible = useMemo(() => {
    return items.slice(startIndex, endIndex)
  }, [items, startIndex, endIndex])

  return (
    <div
      ref={containerRef}
      className="virtual-container"
      style={{ height }}
      onScroll={onScroll}
    >
      <div style={{ height: layout.totalSize, position: 'relative' }}>
        {visible.map((item, idx) => {
          const i = startIndex + idx
          return (
            <div
              key={item.id ?? i}
              style={{
                position: 'absolute',
                top: layout.offsets[i],
                height: layout.sizes[i],
                left: 0,
                right: 0
              }}
            >
              {renderItem(item, i)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
