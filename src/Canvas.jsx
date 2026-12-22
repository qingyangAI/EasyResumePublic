import { useLayoutEffect, useRef, useState } from 'react'
import { Phone, Mail, MapPin, Link2, UserRound } from 'lucide-react'
import { width, height, family } from './layout.js'

const icons = { phone: Phone, mail: Mail, map: MapPin, link: Link2, age: UserRound }
function Shape({ op }) {
  if (op.type === 'rect') return <rect x={op.x} y={op.y} width={op.w} height={op.h} fill={op.color} />
  if (op.type === 'photo') return <image href={op.url} x={op.x} y={op.y} width={op.w} height={op.h} />
  if (op.type === 'dot') return <circle cx={op.x} cy={op.y} r={op.r} fill={op.color} />
  if (op.type === 'icon') {
    const Glyph = icons[op.icon]
    return <Glyph size={14} x={op.x} y={op.y} color={op.color} strokeWidth={1.7} />
  }
  return (
    <text
      x={op.x}
      y={op.y}
      fontSize={op.size}
      fontWeight={op.bold ? 600 : 400}
      textLength={op.w}
      lengthAdjust="spacingAndGlyphs"
      fill={op.color || '#9498aa'}
      xmlSpace="preserve"
    >
      {op.label}
    </text>
  )
}
export function Canvas({ pages, zoom, edit, selected, preview, focusId }) {
  const wrap = useRef(null)
  const [available, setAvailable] = useState(width)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width))
    observer.observe(wrap.current)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!focusId) return
    wrap.current
      .querySelector('[data-id="' + focusId.key + '-' + focusId.index + '"]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focusId])
  return (
    <div className="viewport" ref={wrap}>
      <div className="sheets" style={{ width: zoom ? (width * zoom) / 100 : Math.min(available, width) }}>
        {pages.map((page, i) => {
          const groups = Object.groupBy(page, (op) => (op.key || 'footer') + '-' + op.index)
          return (
            <div key={i} className="sheet">
              <svg
                viewBox={'0 0 ' + width + ' ' + height}
                fontFamily={family}
                aria-label={'第 ' + (i + 1) + ' 页'}
              >
                {Object.entries(groups).map(([id, ops]) => {
                  const first = ops[0],
                    section = first.key
                  const min = Math.min(...ops.map((op) => op.y - (op.size || 0)))
                  const max = Math.max(...ops.map((op) => op.y + (op.h || 0)))
                  const interactive = section && !preview
                  return (
                    <g
                      key={id}
                      data-id={id}
                      className={interactive ? 'editable' + (selected === id ? ' selected' : '') : ''}
                      onClick={interactive ? () => edit(section, first.index) : undefined}
                    >
                      {interactive && (
                        <rect
                          className="target"
                          rx="7"
                          x="16"
                          width={width - 32}
                          y={min - 7}
                          height={max - min + 14}
                        />
                      )}
                      {ops.map((op, n) => (
                        <Shape key={n} op={op} />
                      ))}
                    </g>
                  )
                })}
              </svg>
              {!preview && (
                <span className="pagenum">
                  {i + 1} / {pages.length}
                </span>
              )}
            </div>
          )
        })}
      </div>
      {!preview && <p className="endnote">A4 · 共 {pages.length} 页 点击简历中的任一模块进行编辑</p>}
    </div>
  )
}

export function Reading({ pages }) {
  const paragraphs = []
  for (const op of pages.flat()) {
    if (op.type !== 'text' || !op.key) continue
    const prev = paragraphs.at(-1)
    if (op.continuation && prev)
      prev.label += (/[a-z]$/i.test(prev.label) && /^[a-z]/i.test(op.label) ? ' ' : '') + op.label
    else paragraphs.push({ ...op })
  }
  return (
    <article className="reading">
      {paragraphs.map((item, i) =>
        item.bold ? (
          <h3 key={i} style={{ color: item.color }}>
            {item.label}
          </h3>
        ) : (
          <p key={i}>{item.label}</p>
        ),
      )}
    </article>
  )
}
