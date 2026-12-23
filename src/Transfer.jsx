import { useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { z } from 'zod'
import { Modal } from './Modal.jsx'
import { comparison } from './comparison.js'
import { createDoc, normalize } from './model.js'
import { downloadText, stages } from './career.js'

const text = z.string().max(20000)
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)
const record = z
  .object({ data: z.object({}).passthrough() })
  .passthrough()
  .transform((raw) => normalize(raw))
const stage = z.enum(stages)
const instant = z
  .string()
  .refine((t) => /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t) && Number.isFinite(Date.parse(t)))
const moment = z.union([z.literal(''), instant])
const money = z.string().regex(/^([0-9]+(\.[0-9]+)?)?$/)
const bundle = z.object({
  version: z.literal('career-1'),
  resumes: z.array(z.object({ id, record })),
  stories: z.array(z.object({ id, title: text, kind: text, detail: text })),
  jobs: z.array(
    z.object({
      id,
      title: text,
      company: text,
      contact: text,
      channel: text,
      jd: text.max(8000),
      url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]),
      archived: z.boolean().optional(),
      updated: z.number(),
      stage,
      primary: text,
      storyIds: z.array(id),
      links: z.array(z.object({ id, exclusive: z.boolean() })),
      next: z.object({ task: text, at: moment }).nullish(),
      events: z.array(
        z.object({
          id,
          stage,
          at: instant,
          note: text,
          kind: text.optional(),
          questions: text.optional(),
          person: text.optional(),
          scheduled: moment.optional(),
          snapshot: record.optional(),
        }),
      ),
      goals: z.array(z.object({ id, title: text, done: z.boolean(), result: text, due: text })),
      offer: z
        .object({
          base: money,
          months: money,
          fixed: money,
          target: money,
          deadline: text,
          start: text,
          terms: text,
        })
        .optional(),
      benchmark: comparison.optional(),
      benchmarkJD: text.optional(),
    }),
  ),
})
export function Transfer({ board, list, commit, close }) {
  const [error, fail] = useState('')
  const [ready, set] = useState(null)
  const [busy, wait] = useState(false)
  function exportData() {
    const resumes = list
      .filter((doc) => board.jobs.some((j) => j.links.some((l) => l.id === doc.id)))
      .map((doc) => ({ id: doc.id, record: normalize(doc) }))
    downloadText(
      'EasyResume-求职备份.json',
      JSON.stringify({ version: 'career-1', jobs: board.jobs, stories: board.stories, resumes }),
      'application/json',
    )
  }
  async function read(file) {
    if (!file) return
    set(null)
    fail('')
    if (file.size > 50000000) return fail('备份文件超过 50 MB')
    try {
      set(bundle.parse(JSON.parse(await file.text())))
    } catch {
      fail('无法识别此备份，请选择完整的求职备份 JSON。原数据已保留。')
    }
  }
  async function restore() {
    wait(true)
    const map = new Map()
    const docs = ready.resumes.map((item) => {
      const doc = createDoc(item.record)
      map.set(item.id, doc.id)
      return doc
    })
    const stories = ready.stories.map((item) => {
      const next = crypto.randomUUID()
      map.set(item.id, next)
      return { ...item, id: next }
    })
    const jobs = ready.jobs.map((j) => ({
      ...j,
      id: crypto.randomUUID(),
      storyIds: j.storyIds.map((id) => map.get(id)).filter(Boolean),
      links: j.links.filter((l) => map.has(l.id)).map((l) => ({ ...l, id: map.get(l.id) })),
      primary: map.get(j.primary) || '',
    }))
    try {
      await commit(
        { ...board, stories: [...stories, ...board.stories], jobs: [...jobs, ...board.jobs] },
        docs,
      )
      close()
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal close={close} title="求职数据备份">
      <p>
        含岗位、进展、薪资、联系人、经历库、三档对照和关联简历（含笔记）。不含未关联简历、版本历史、模拟问答及个人改写草稿。文件为明文，请妥善保管。
      </p>
      <button className="primary wide" onClick={exportData}>
        <Download />
        导出求职备份
      </button>
      <label className="pick wide">
        <Upload />
        选择备份恢复
        <input type="file" accept=".json" hidden onChange={(e) => read(e.target.files?.[0])} />
      </label>
      {ready && (
        <>
          <p>
            {ready.jobs.length} 个岗位 · {ready.stories.length} 条素材 · {ready.resumes.length}{' '}
            份简历。恢复将新增副本，已有数据不变。
          </p>
          <button disabled={busy} className="tint wide" onClick={restore}>
            确认恢复副本
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
