import { createDoc, multiple, readPart, sections, setPart } from './model.js'

export const levels = ['有待验证', '符合预期', '超出预期']

// Keep line addresses in the browser. The model can only point to the numbered text it saw.
export function evidenceFor(doc) {
  const rows = doc.data.sectionOrder
    .filter((key) => !doc.style.hidden.includes(key))
    .flatMap((key) => {
      const items = multiple.includes(key) ? doc.data[key] : [doc.data[key]]
      return items.map((item, index) => {
        const label = [sections[key], item.company || item.name, item.position || item.role]
          .filter(Boolean)
          .join(' · ')
        return { key, index, label: label.slice(0, 160), item }
      })
    })
  const context = [
    !doc.style.hidden.includes('personalInfo') && doc.data.personalInfo.title,
    ...rows.flatMap(({ key, item, label }) => {
      if (key === 'education') return [item.school, item.major, item.degree, item.period]
      if (key === 'tags' || key === 'honors') return item
      if (multiple.includes(key))
        return [
          label,
          item.period,
          item.companyType,
          item.promotionPath,
          item.subordinates && '团队 ' + item.subordinates,
        ]
      return []
    }),
  ]
    .filter(Boolean)
    .join('\n')
  const lines = rows
    .filter((row) => !['tags', 'honors'].includes(row.key))
    .flatMap(({ key, index, label, item }) => [
      ...readPart(doc, key, index)
        .split('\n')
        .map((text, line) => ({ key, index, label, line, text: text.trim(), duties: false })),
      ...(item.responsibilities || []).map((text, line) => ({
        key,
        index,
        label: label + ' · 职责',
        line,
        text: text.trim(),
        duties: true,
      })),
    ])
    .filter((row) => row.text)
  const request = {
    mode: 'tailor',
    jd: doc.jd.trim(),
    context,
    lines: lines.map(({ label, text }) => ({ label: label.slice(0, 160), text })),
  }
  return { lines, request }
}

// Keep units with counts. Reordering independent results is fine, reversing a range isn't.
function quantities(value) {
  const text = value.replace(/(\d)\s+(?=\D)/g, '$1').replaceAll('％', '%')
  const amounts =
    text.match(
      /\d+(?:[.,]\d+)*(?:万亿|百万|千万|[万亿千百])?(?:个百分点|小时|分钟|人次|人天|美元|亿元|万元|[人名位家个年天日周月元次倍条部套轮秒项场%])?/g,
    ) || []
  const transitions =
    text.match(/\d+(?:\.\d+)?%?[^\d，。；]{0,10}(?:至|到|→|->|~|—)\s*\d+(?:\.\d+)?%?/g) || []
  return [
    amounts.sort().join('|'),
    ...transitions.map((t) => t.match(/\d+(?:\.\d+)?%?/g).join('→')).sort(),
  ].join('|')
}
export function validRevision(source, rewrite) {
  return (
    !!rewrite.trim() &&
    !/[\r\n]/.test(rewrite) &&
    source !== rewrite.trim() &&
    quantities(source) === quantities(rewrite) &&
    !['主导', '负责', '独自', '独立', '全权', '带队', '牵头', '领导', '首创', '带领'].some(
      (term) => rewrite.includes(term) && !source.includes(term),
    )
  )
}

export function suggestions(lines, revisions) {
  return revisions.flatMap((revision, i) => {
    const row = lines[revision.id]
    if (
      !row ||
      !validRevision(row.text, revision.rewrite) ||
      revisions.slice(0, i).some((prev) => prev.id === revision.id)
    )
      return []
    return [{ ...revision, ...row }]
  })
}

export function tailoredCopy(doc, role, chosen) {
  const next = createDoc({ ...structuredClone(doc), name: doc.name + ' · ' + role + '投递版', stage: '草稿' })
  for (const row of chosen) {
    const lines = row.duties
      ? next.data.workExperiences[row.index].responsibilities
      : readPart(next, row.key, row.index).split('\n')
    if (lines[row.line]?.trim() !== row.text || !validRevision(row.text, row.rewrite))
      throw Error('原文或建议已变更，请重新核对。')
    lines[row.line] = row.rewrite.trim()
    if (!row.duties) setPart(next, row.key, row.index, lines.join('\n'))
  }
  return next
}

// Surface wording copied from the job ad that isn't supported by this particular sentence.
export function introduced(source, rewrite, jd) {
  const normalize = (s) => s.toLowerCase().replace(/\s/g, '')
  const original = normalize(source)
  const job = normalize(jd)
  const terms = rewrite.match(/[A-Za-z][a-zA-Z0-9+#.-]*|[\u4e00-\u9fa5]+/g) || []
  const matches = terms.flatMap((term) => {
    if (/^[A-Za-z]/.test(term)) return original.includes(normalize(term)) ? [] : [term]
    const words = []
    for (let start = 0; start <= term.length - 2; start++) {
      let end = start + 2
      if (!job.includes(term.slice(start, end))) continue
      while (end < term.length && job.includes(term.slice(start, end + 1))) end++
      const word = term.slice(start, end)
      if (!original.includes(word)) words.push(word)
      start = end - 1
    }
    return words
  })
  return [...new Set(matches)].slice(0, 8)
}
