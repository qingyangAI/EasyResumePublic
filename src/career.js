import { createDoc, normalize } from './model.js'
import { evidenceFor } from './interview.js'

export const stages = [
  '准备中',
  '已投递',
  '一面',
  '二面',
  '三面',
  '终面',
  '谈薪',
  '已获 Offer',
  '待入职',
  '试用期',
  '已转正',
  '未通过',
  '已婉拒',
  '已撤回',
]
export const closed = (stage) => stages.indexOf(stage) >= 10
export const groups = ['准备', '投递', '面试', '谈薪', 'Offer', '入职']
export function phase(stage) {
  const i = stages.indexOf(stage)
  return i <= 1 ? i : i <= 5 ? 2 : i === 6 ? 3 : i === 7 ? 4 : 5
}
export const hints = [
  '整理经历，对照 JD 选出最合适的简历。',
  '保存投递版本，安排下一次跟进。',
  '记录被问到的问题和反馈，为下一轮准备证据。',
  '梳理期望条件，区分固定薪资与浮动奖金。',
  '确认书面条款、回复期限和到岗时间。',
  '和主管对齐试用期目标，持续记录成果。',
]
export function localTime(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export function newJob(fields) {
  return {
    id: crypto.randomUUID(),
    company: '',
    title: '',
    jd: '',
    url: '',
    contact: '',
    channel: '',
    stage: stages[0],
    links: [],
    primary: '',
    storyIds: [],
    events: [],
    goals: [],
    updated: Date.now(),
    ...fields,
  }
}
export function attach(job, id, exclusive = false) {
  if (job.links.some((link) => link.id === id)) return job
  return { ...job, links: [...job.links, { id, exclusive }], primary: job.primary || id }
}
export function detach(job, id) {
  const links = job.links.filter((link) => link.id !== id)
  return { ...job, links, primary: job.primary === id ? links[0]?.id || '' : job.primary }
}
export function saveJob(board, job) {
  return {
    ...board,
    jobs: [{ ...job, updated: Date.now() }, ...board.jobs.filter((item) => item.id !== job.id)],
  }
}
export function logEvent(job, fields, resume) {
  const snapshot = resume ? normalize({ ...resume, note: '', jd: job.jd }) : undefined
  const event = { id: crypto.randomUUID(), ...fields, snapshot }
  const events = [event, ...job.events].sort((a, b) => b.at.localeCompare(a.at))
  return { ...job, stage: events[0].stage, events }
}
export function annual(offer) {
  return Math.round((Number(offer.base) * Number(offer.months) + Number(offer.fixed || 0)) * 100) / 100
}
export function makeEdition(doc, job, stories = []) {
  const next = createDoc({
    ...doc,
    name: doc.name + ' · ' + (job.company || job.title) + '专版',
    jd: job.jd,
    stage: '草稿',
  })
  for (const item of stories) {
    const key = item.kind === '荣誉证书' ? 'honors' : 'advantages'
    const text = [item.title, item.detail].filter(Boolean).join(' · ')
    if (!next.data[key].includes(text)) next.data[key].push(text)
    next.style.hidden = next.style.hidden.filter((k) => k !== key)
  }
  return next
}
export function careerContext(job, resume, stories) {
  const input = resume && evidenceFor(resume).request
  return {
    mode: 'career',
    role: [job.company, job.title].filter(Boolean).join(' · '),
    stage: job.stage,
    jd: job.jd,
    evidence: input
      ? [input.context, ...input.lines.map((line) => line.label + ' ' + line.text)].join('\n').slice(0, 8000)
      : '',
    stories: stories
      .filter((item) => job.storyIds.includes(item.id))
      .map((item) => item.title + ' ' + item.detail)
      .join('\n')
      .slice(0, 5000),
  }
}
export function calendar(job) {
  const date = new Date(job.next.at)
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const escape = (s) => s.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EasyResume//Career//ZH',
    'BEGIN:VEVENT',
    'UID:' + job.id + '-' + date.getTime() + '@easyresume',
    'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(date),
    'DTEND:' + stamp(new Date(date.getTime() + 3600000)),
    'SUMMARY:' + escape([job.company, job.title, job.next.task].filter(Boolean).join(' · ')),
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    'DESCRIPTION:EasyResume',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
export function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
