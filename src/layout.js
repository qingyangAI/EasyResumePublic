import { hasContent, sections } from './model.js'
export const width = 794
export const height = 1123
export const family = '"PingFang SC","Microsoft YaHei",Arial,sans-serif'
const ctx = document.createElement('canvas').getContext('2d')
const ink = '#1a2230',
  muted = '#536174'
function measure(text, size, bold = false) {
  ctx.font = (bold ? '600 ' : '400 ') + size + 'px ' + family
  return ctx.measureText(text).width
}
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
function wrap(text, max, size, bold = false) {
  const words = []
  for (const part of segmenter.segment(text)) {
    if (words.length && /^[，。！？、；：）】》”%]/.test(part.segment))
      words[words.length - 1] += part.segment
    else words.push(part.segment)
  }
  const out = []
  let line = ''
  function append(token) {
    if (measure(line + token, size, bold) > max) {
      if (line.trim()) out.push(line.trimEnd())
      line = ''
      if (measure(token, size, bold) > max && token.length > 1) {
        Array.from(token).forEach(append)
        return
      }
    }
    line += line || token.trim() ? token : ''
  }
  words.forEach(append)
  if (line.trim()) out.push(line.trimEnd())
  // Keep closing punctuation and very short endings with preceding words.
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1]
    if (!/^[，。！？、；：）】》”]/.test(out[i]) && measure(out[i], size, bold) > size * 6) continue
    const parts = Array.from(segmenter.segment(prev))
    const boundary = parts
      .reverse()
      .find((part) => part.isWordLike && measure(prev.slice(part.index), size, bold) > size * 5)
    if (!boundary || !boundary.index) continue
    const tail = prev.slice(boundary.index) + (/^[a-z0-9]/i.test(out[i]) ? ' ' : '') + out[i]
    if (measure(tail, size, bold) <= max) {
      out[i - 1] = prev.slice(0, boundary.index).trimEnd()
      out[i] = tail
    }
  }
  return out
}
export function layout(doc) {
  const s = doc.style,
    d = doc.data,
    p = d.personalInfo
  const margin = s.margin,
    right = width - margin,
    space = right - margin
  const accent = s.theme === 'minimal' ? ink : s.color
  const size = s.size,
    step = size * s.spacing
  const top = margin - 4,
    limit = height - margin - (s.brand ? 18 : 0)
  const pages = [[]]
  let y = top,
    key = 'personalInfo',
    index = 0
  const emit = (op) => pages.at(-1).push({ ...op, key, index })
  function fit(h) {
    if (y + h <= limit) return
    pages.push([])
    y = top
  }
  function text(label, x, baseline, px = size, bold = false, color = ink, continuation = false) {
    if (!label) return
    emit({
      type: 'text',
      label,
      x,
      y: baseline,
      size: px,
      bold,
      color,
      continuation,
      w: measure(label, px, bold),
    })
  }
  const rect = (x, at, w, h, color) => emit({ type: 'rect', x, y: at, w, h, color })
  function paragraph(value, bullet = false) {
    for (const segment of value.split('\n')) {
      const lines = wrap(segment, space - (bullet ? 19 : 0), size)
      if (lines.length > 1) fit(step * 2)
      lines.forEach((line, i) => {
        fit(step)
        if (!i && bullet) emit({ type: 'dot', x: margin + 5, y: y + size * 0.7, r: 2.3, color: accent })
        text(line, margin + (bullet ? 19 : 0), y + size, size, false, '#313949', i > 0)
        y += step
      })
      if (lines.length) y += 2
    }
  }
  function heading(name) {
    y += step * 0.85
    fit(42 + step * 2)
    const modern = s.theme === 'modern'
    const offset = modern ? 14 : 0
    const px = size + 3.5
    const titles = wrap(name, space - offset, px, true)
    const title = titles.pop() || ''
    for (const part of titles) {
      fit(px + 8)
      text(part, margin + offset, y + px, px, true, accent)
      y += px + 8
    }
    fit(px + 14 + step)
    if (modern) rect(margin, y + 3, 4, px, accent)
    text(title, margin + offset, y + px, px, true, accent)
    const start = margin + offset + measure(title, px, true) + 15
    if (s.theme === 'editorial') rect(margin, y + px + 7, space, 1, accent)
    else if (right > start) rect(start, y + px * 0.64, right - start, 1, '#dee1e9')
    y += px + 14
  }
  function subtitle(name, position, period) {
    const detail = [name, position].filter(Boolean).join('   ·   ')
    const side = measure(period, size - 1)
    const compact = side < space * 0.42
    const titleWidth = space - (compact && period ? side + 18 : 0)
    const title = wrap(detail, titleWidth, size + 1, true)
    fit(step * 2.2)
    const at = y + size + 1
    title.forEach((line) => {
      fit(step)
      text(line, margin, y + size + 1, size + 1, true)
      y += step
    })
    if (compact) text(period, right - side, at, size - 1, false, muted)
    if (!title.length && compact && period) y += step
    if (!compact) paragraph(period)
    y += 4
  }
  if (s.theme === 'editorial') rect(0, 0, width, 7, accent)
  if (s.photo && !s.anonymous) emit({ type: 'photo', x: right - 78, y, w: 78, h: 96, url: s.photo })
  const usePhoto = !!s.photo && !s.anonymous
  const headerWidth = space - (usePhoto ? 96 : 0)
  const name = s.anonymous ? '候选人' : p.name.trim()
  const title = p.title.trim()
  const nameSize = s.theme === 'editorial' ? 37 : 34
  const together = measure(name, nameSize, true) + measure(title, 18) + 40 < headerWidth
  if (!name && !title && !p.email && !p.phone) {
    emit({ type: 'empty', x: margin, y: y + 36, label: '点击填写姓名和求职岗位', size: 23 })
    y += 60
  }
  if (name) {
    for (const part of wrap(name, headerWidth, nameSize, true)) {
      fit(50)
      text(part, margin, y + nameSize, nameSize, true)
      y += nameSize + 9
    }
  }
  if (together && title && name) {
    const x = margin + measure(name, nameSize, true) + 18
    rect(x, y - 28, 1, 19, '#c8cdd9')
    text(title, x + 17, y - 11, 18, false, accent)
  } else if (title) {
    for (const part of wrap(title, headerWidth, 19)) {
      fit(27)
      text(part, margin, y + 19, 19, true, accent)
      y += 27
    }
  }
  y += 9
  if (!s.anonymous) {
    const contact = [
      ['phone', p.phone],
      ['mail', p.email],
      ['map', p.targetCity],
      ['link', p.blog],
      ['link', p.github],
      ['age', p.age],
    ]
    let x = margin
    contact
      .filter((a) => a[1])
      .forEach(([icon, value]) => {
        const parts = wrap(value, headerWidth - 23, 14)
        parts.forEach((part, i) => {
          const w = measure(part, 14) + 21
          if (x > margin && x + w > margin + headerWidth) {
            x = margin
            y += 24
          }
          fit(24)
          if (!i) emit({ type: 'icon', icon, x, y: y + 2, color: muted })
          text(part, x + 20, y + 14, 14, false, muted)
          x += w + 19
        })
      })
    if (x > margin) y += 24
    if (usePhoto) y = Math.max(y, top + 100)
    p.works.forEach((w) => paragraph([w.name, w.url].filter(Boolean).join(' · ')))
  }
  for (const id of d.sectionOrder) {
    if (s.hidden.includes(id) || !hasContent(d, id)) continue
    key = id
    index = 0
    const content = d[id]
    if (id === 'custom') {
      content.forEach((row, i) => {
        index = i
        heading(row.name || '自定义模块')
        paragraph(row.body)
      })
      continue
    }
    heading(sections[id])
    if (id === 'workExperiences' || id === 'projects') {
      content.forEach((row, i) => {
        index = i
        if (i > 0) y += step * 0.5
        if (id === 'workExperiences') {
          subtitle(row.company, row.position, row.period)
          const details = [
            row.companyType,
            row.promotionPath,
            row.reportTo && '汇报对象 ' + row.reportTo,
            row.subordinates && '团队 ' + row.subordinates,
          ].filter(Boolean)
          if (details.length) paragraph(details.join(' · '))
          ;[...row.achievements, ...row.responsibilities].forEach((line) => paragraph(line, true))
        } else {
          subtitle(row.name, row.role, row.period)
          row.description.forEach((line) => paragraph(line, true))
        }
      })
    } else if (id === 'education') {
      const edu = content
      subtitle(
        edu.school,
        [edu.major, edu.degree, edu.level, edu.duration && edu.duration + ' 年制']
          .filter(Boolean)
          .join(' · '),
        edu.period,
      )
      edu.achievements.forEach((line) => paragraph(line, true))
    } else if (id === 'tags') paragraph(content.filter(Boolean).join('  ·  '))
    else if (id === 'careerObjective') paragraph(content)
    else content.forEach((line) => paragraph(line, id !== 'advantages'))
  }
  pages.forEach((page, i) => {
    if (s.brand)
      page.push({
        type: 'text',
        x: margin,
        y: height - 26,
        label: s.brand,
        size: 11,
        w: measure(s.brand, 11),
        color: muted,
      })
    const label = i + 1 + ' / ' + pages.length
    if (pages.length > 1)
      page.push({
        type: 'text',
        x: right - measure(label, 11),
        y: height - 26,
        label,
        size: 11,
        w: measure(label, 11),
        color: muted,
      })
  })
  return pages
}
export function compact(doc) {
  for (const size of [doc.style.size, 15, 14, 13, 12].filter((n) => n <= doc.style.size)) {
    for (const spacing of [1.5, 1.4, 1.3]) {
      const style = {
        ...doc.style,
        size,
        spacing: Math.min(doc.style.spacing, spacing),
        margin: Math.min(doc.style.margin, 40),
      }
      if (layout({ ...doc, style }).length === 1) return style
    }
  }
  return null
}
