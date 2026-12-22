import { createDoc, itemFor } from './model.js'
import { evidenceFor } from './interview.js'

export function practiceMaterial(doc) {
  const input = evidenceFor(doc).request
  const destinations = doc.data.sectionOrder.flatMap((key) => {
    if (doc.style.hidden.includes(key)) return []
    if (key === 'advantages') return [{ key, label: '个人简介', index: 0 }]
    if (!['workExperiences', 'projects'].includes(key)) return []
    return doc.data[key].map((row, index) => ({
      key,
      index,
      label:
        (key === 'projects' ? '项目' : '工作') +
        ' · ' +
        (row.company || row.name || '第 ' + (index + 1) + ' 段') +
        (row.position ? ' · ' + row.position : ''),
    }))
  })
  return {
    input: {
      jd: input.jd,
      context: input.context,
      lines: input.lines,
      destinations: destinations.map((d) => d.label.slice(0, 180)),
    },
    destinations,
  }
}
export function highlights(result, history, destinations) {
  return result.highlights.flatMap((item) => {
    const rounds = [...new Set(item.rounds)].filter((n) => history[n - 1])
    if (!rounds.length) return []
    const target = destinations[item.target]
      ? item.target
      : Math.max(
          0,
          destinations.findIndex((d) => d.key === 'advantages'),
        )
    return [{ ...item, rounds, target }]
  })
}
export function reviewIssue(item, history) {
  const text = item.bullet.trim()
  if (!text || /[\n\r]/.test(text)) return '请填写单行的简历表述'
  const evidence = item.rounds.map((n) => history[n - 1].answer).join('\n')
  const amounts = (s) =>
    s
      .replaceAll('％', '%')
      .replace(/(\d)\s+/g, '$1')
      .match(
        /\d+(?:[.,]\d+)*(?:万亿|百万|千万|[万亿千百])?(?:个百分点|小时|分钟|人次|人天|美元|亿元|万元|[人名位家个年天日周月元次倍条部套轮秒项场%])?/g,
      ) || []
  const facts = amounts(evidence)
  const unsupported = amounts(text).filter((value) => !facts.includes(value))
  if (unsupported.length) return '回答未提供这些数字或单位，请删改 · ' + unsupported.join('、')
  const verbs = ['主导', '牵头', '全权', '带领', '独立', '独自', '负责', '首创', '带队', '领导']
  const extra = verbs.filter((word) => text.includes(word) && !evidence.includes(word))
  return extra.length ? '请核对并删改未说明的职责 · ' + extra.join('、') : ''
}
export function practiceCopy(doc, session, selected) {
  const { input, destinations } = practiceMaterial(doc)
  if (JSON.stringify(input) !== session.source) throw Error('岗位或简历已经变化，请重新面试。')
  const next = createDoc({ ...structuredClone(doc), name: doc.name + ' · 面试优化版', stage: '草稿' })
  for (const item of selected) {
    if (reviewIssue(item, session.history)) throw Error('请先核对新增内容。')
    const dest = destinations[item.target]
    const location = itemFor(next, dest.key, dest.index)
    const values =
      dest.key === 'advantages'
        ? location
        : dest.key === 'projects'
          ? location.description
          : location.achievements
    const text = item.bullet.trim()
    if (values.includes(text)) throw Error('该栏目已有相同内容，请修改或取消勾选。')
    values.push(text)
  }
  return next
}
