import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clipboard, LoaderCircle, Sparkles } from 'lucide-react'
import { Modal } from './Modal.jsx'
import { api } from './api.js'
import { annual, attach, makeEdition, careerContext, localTime, logEvent, newJob, stages } from './career.js'

export function Form({ title, close, submit, action = '保存', children, large = false }) {
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    fail('')
    try {
      await submit(Object.fromEntries(new FormData(event.currentTarget)))
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal {...{ title, large, close }}>
      <form className="form career-form" onSubmit={save}>
        {children}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        <div className="row form-tail">
          <span className="flex" />
          <button type="button" onClick={close}>
            取消
          </button>
          <button className="primary" type="submit" disabled={busy}>
            <Check />
            {action}
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function Input({ label, name, value = '', rows = 0, ...props }) {
  const attrs = { name, defaultValue: value, ...props }
  return (
    <label className="field">
      <span>{label}</span>
      {rows ? <textarea {...attrs} rows={rows} /> : <input {...attrs} />}
    </label>
  )
}
function details(fields) {
  if (!fields.title.trim()) throw Error('请填写岗位名称')
  if (fields.url && !/^https?:\/\//i.test(fields.url))
    throw Error('请填写以 https:// 或 http:// 开头的招聘链接')
  return { ...fields, title: fields.title.trim(), company: fields.company.trim(), jd: fields.jd.trim() }
}
function JobFields({ job }) {
  return (
    <>
      <div className="career-pair">
        <Input
          label="岗位名称"
          name="title"
          value={job.title}
          required
          maxLength={110}
          placeholder="例如 高级产品设计师"
        />
        <Input label="公司" name="company" value={job.company} maxLength={100} placeholder="公司或团队" />
      </div>
      <Input
        label="岗位描述（JD）"
        name="jd"
        rows={5}
        value={job.jd}
        maxLength={8000}
        placeholder="粘贴职责、任职要求和加分项，也可以稍后补充"
      />
      <Input label="招聘链接" name="url" value={job.url} type="url" maxLength={2000} placeholder="https://" />
      <div className="career-pair">
        <Input
          label="渠道"
          name="channel"
          value={job.channel}
          maxLength={80}
          placeholder="内推、官网、招聘平台"
        />
        <Input
          label="联系人"
          name="contact"
          value={job.contact}
          maxLength={200}
          placeholder="姓名、联系方式"
        />
      </div>
    </>
  )
}
export function EditJob({ job, close, save }) {
  return (
    <Form
      title={job ? '编辑岗位' : '新建岗位'}
      close={close}
      action={job ? '保存修改' : '创建岗位'}
      submit={async (fields) => {
        const next = details(fields)
        if (
          job?.benchmark &&
          job.jd !== next.jd &&
          !window.confirm('更新 JD 后，原来的对照简历将标记为历史版本。继续吗？')
        )
          return
        await save(job ? { ...job, ...next } : newJob(next))
      }}
    >
      <JobFields job={job || {}} />
    </Form>
  )
}
export function PinJob({ board, doc, report, close, save }) {
  const jd = report?.jd || doc.jd.trim()
  const jobs = board.jobs.filter((j) => !j.archived && (!report || !j.jd || j.jd === jd))
  const [id, pick] = useState(jobs.find((j) => j.jd === jd && jd)?.id || jobs[0]?.id || '')
  const target = jobs.find((j) => j.id === id)
  const bound = board.jobs.find((j) => j.links.some((link) => link.exclusive && link.id === doc.id))
  return (
    <Form
      title={report ? '将三档简历关联到岗位' : '关联到岗位'}
      close={close}
      action="确认关联"
      submit={async (fields) => {
        const job = target || newJob(details(fields))
        if (report && job.benchmark && !window.confirm('此岗位已有对照简历，确认替换三档示例？')) return
        if (bound && bound.id !== job.id && !report) {
          const copy = makeEdition(doc, job)
          return save(attach(job, copy.id, true), [copy])
        }
        const linked = bound && bound.id !== job.id ? job : attach(job, doc.id)
        await save({
          ...linked,
          jd: job.jd || jd,
          ...(report ? { benchmark: report.benchmark, benchmarkJD: jd } : {}),
        })
      }}
    >
      <label className="field">
        <span>选择岗位</span>
        <select value={id} onChange={(e) => pick(e.target.value)}>
          {jobs.map((j) => (
            <option value={j.id} key={j.id}>
              {j.company} · {j.title}
            </option>
          ))}
          <option value="">＋ 新建岗位</option>
        </select>
      </label>
      {!target && <JobFields job={{ title: report?.benchmark.role || doc.data.personalInfo.title, jd }} />}
      {report && <small>仅展示 JD 相同或尚未填写 JD 的岗位。三档虚构简历只作参考。</small>}
      {bound && bound.id !== id ? (
        <small>
          {report
            ? '当前简历是其他岗位的专版，仅关联三档示例。'
            : '当前简历是其他岗位的专版，将另存一份新专版。'}
        </small>
      ) : (
        <small>同时关联「{doc.name}」，保留简历原文。</small>
      )}
    </Form>
  )
}
export function Progress({ job, linked, save, close, initial }) {
  const [stage, setStage] = useState(initial || job.stage)
  const [resume, pick] = useState(job.primary)
  const interview = stages.slice(2, 6).includes(stage)
  return (
    <Form
      title="记录进展"
      close={close}
      action="保存进展"
      submit={(fields) => {
        const doc = stage === '已投递' ? linked.find((item) => item.id === resume) : null
        const next = logEvent(job, { stage, ...fields }, doc)
        return save(fields.task ? { ...next, next: { task: fields.task, at: fields.due } } : next)
      }}
    >
      <div className="career-pair">
        <label className="field">
          <span>求职阶段</span>
          <select value={stage} onChange={(e) => setStage(e.target.value)}>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <Input label="发生时间" name="at" type="datetime-local" value={localTime()} required />
      </div>
      {stage === '已投递' && (
        <>
          <label className="field">
            <span>实际投递的版本</span>
            <select value={resume} onChange={(e) => pick(e.target.value)}>
              {linked.map((doc) => (
                <option value={doc.id} key={doc.id}>
                  {doc.name}
                </option>
              ))}
              <option value="">仅记录进度</option>
            </select>
          </label>
          <small>请在招聘渠道完成投递后再记录。选中的简历将保存为独立快照。</small>
        </>
      )}
      {interview && (
        <>
          <Input label="面试官与形式" name="person" maxLength={200} placeholder="业务负责人 · 视频面试" />
          <Input
            label="实际问了什么"
            name="questions"
            rows={3}
            maxLength={3000}
            placeholder="记下题目、追问和对方关注的细节"
          />
        </>
      )}
      <Input
        label={interview ? '回答、反馈与待补证据' : '进展备注'}
        name="note"
        rows={3}
        maxLength={4000}
        placeholder={interview ? '哪部分最有说服力？哪里还缺事实？' : '沟通结果、条件变化或决定原因'}
      />
      <details>
        <summary>同时安排下一步</summary>
        <div className="form">
          <Input
            label="下个行动"
            name="task"
            maxLength={160}
            placeholder={job.next?.task || '例如 准备下一轮面试'}
          />
          <Input label="计划时间" name="due" type="datetime-local" />
          {job.next && <small>填写后将替换当前安排。</small>}
        </div>
      </details>
    </Form>
  )
}
export function Offer({ job, save, close }) {
  const offer = job.offer || {}
  return (
    <Form title="薪酬与 Offer" close={close} submit={(fields) => save({ ...job, offer: fields })}>
      <div className="career-pair">
        <Input
          label="税前月薪（元）"
          type="number"
          min="0"
          max="99999999"
          step="0.01"
          name="base"
          value={offer.base}
          required
        />
        <Input
          label="保证发薪月数"
          type="number"
          min="1"
          max="36"
          step="0.1"
          name="months"
          value={offer.months || '12'}
          required
        />
        <Input
          label="年度固定补贴（元）"
          type="number"
          min="0"
          max="99999999"
          step="0.01"
          name="fixed"
          value={offer.fixed}
        />
        <Input
          label="期望固定年薪（元）"
          type="number"
          min="0"
          max="999999999"
          step="0.01"
          name="target"
          value={offer.target}
        />
        <Input label="回复期限" name="deadline" type="date" value={offer.deadline} />
        <Input label="预计入职" name="start" type="date" value={offer.start} />
      </div>
      <Input
        label="浮动奖金、股权、地点与其他条件"
        name="terms"
        rows={3}
        maxLength={2000}
        value={offer.terms}
      />
      <small>固定年薪按月薪 × 保证月数 + 固定补贴计算。浮动收入单列，保存条件不会改变求职阶段。</small>
    </Form>
  )
}
export function Terms({ job }) {
  const offer = job.offer
  const total = annual(offer)
  return (
    <div className="career-terms">
      <b>
        ¥{total.toLocaleString('zh-CN')} <small>固定年薪</small>
      </b>
      <p>
        月薪 {Number(offer.base).toLocaleString('zh-CN')} × {offer.months} 个月
        {Number(offer.fixed) > 0 ? ' + ' + offer.fixed + ' 补贴' : ''}
      </p>
      {offer.target && (
        <p>
          {total >= +offer.target
            ? '已达到期望'
            : '距期望还差 ¥' + (+offer.target - total).toLocaleString('zh-CN')}
        </p>
      )}
      {offer.deadline && <p>回复期限 · {offer.deadline}</p>}
      {offer.start && <p>预计入职 · {offer.start}</p>}
      {offer.terms && <p>{offer.terms}</p>}
    </div>
  )
}
export function Coach({ job, doc, board, status, save, close, login, seed }) {
  const [busy, setBusy] = useState(false)
  const [prompt, remember] = useState({ question: '', notes: seed })
  const [copied, mark] = useState(false)
  const [response, set] = useState(null)
  const [error, fail] = useState('')
  const abort = useRef(null)
  useEffect(() => () => abort.current?.abort(), [])
  async function ask(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    remember({ question: String(fields.question), notes: String(fields.notes) })
    mark(false)
    setBusy(true)
    fail('')
    const controller = new AbortController()
    abort.current = controller
    try {
      const data = await api(
        'assist',
        { ...careerContext(job, doc, board.stories), ...fields },
        controller.signal,
      )
      set(data.answer)
    } catch (e) {
      if (!controller.signal.aborted) fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  const title = job.stage + ' · AI 求职教练'
  return (
    <Modal title={title} close={close} large>
      {response ? (
        <div className="form career-form">
          <div className="assessment">
            <h4>当前重点</h4>
            <p>{response.focus}</p>
          </div>
          <h4>建议的下一步</h4>
          {response.actions.map((task, i) => (
            <div className="row" key={i}>
              <p className="flex">{task}</p>
              <button
                className="tint"
                onClick={() => {
                  if (!job.next || window.confirm('替换当前的下一步安排吗？'))
                    save({ ...job, next: { task, at: '' } })
                }}
              >
                设为下一步
              </button>
            </div>
          ))}
          <h4>沟通草稿 · 请核对后使用</h4>
          <textarea
            aria-label="沟通草稿"
            value={response.draft}
            rows={5}
            onChange={(e) => {
              mark(false)
              set({ ...response, draft: e.target.value })
            }}
          />
          <p>{response.question}</p>
          <div className="wrap">
            <button className="soft" onClick={() => set(null)}>
              重新提问
            </button>
            <button
              className="soft"
              onClick={async () => {
                await navigator.clipboard
                  .writeText(response.draft)
                  .then(() => mark(true))
                  .catch(() => fail('请选中草稿手动复制'))
              }}
            >
              <Clipboard />
              {copied ? '已复制' : '复制草稿'}
            </button>
            <span className="flex" />
            <button
              className="primary"
              onClick={() =>
                save(
                  logEvent(job, {
                    stage: job.stage,
                    at: localTime(),
                    kind: '教练建议',
                    note: [response.focus, ...response.actions, response.draft, response.question].join('\n'),
                  }),
                )
              }
            >
              保存到进展
            </button>
          </div>
        </div>
      ) : (
        <form className="form career-form" onSubmit={ask}>
          <p>
            {job.company} · {job.title}
            {doc ? '　/　' + doc.name : ''}
          </p>
          <Input
            label="想解决什么问题"
            name="question"
            value={prompt.question}
            rows={2}
            maxLength={1500}
            placeholder="留空则根据当前阶段给出建议和沟通草稿"
          />
          <Input
            label="补充背景（可选）"
            name="notes"
            rows={4}
            maxLength={5000}
            value={prompt.notes}
            placeholder="可粘贴面试题、自己的回答，或希望沟通的条件"
          />
          <small>
            发送岗位、阶段、JD、主简历可见经历、关联素材和上方输入给{status?.remote ? '云端' : '本地'}
            模型。其他进展和薪酬表不会自动发送。
          </small>
          {!status?.allowed || !status.configured ? (
            <button type="button" onClick={login} className="primary">
              {status?.expired ? '选择套餐' : '查看账号与连接'}
            </button>
          ) : busy ? (
            <button type="button" className="soft" onClick={() => abort.current.abort()}>
              <LoaderCircle className="spin" />
              停止生成
            </button>
          ) : (
            <button className="primary">
              <Sparkles />
              获取建议 · 1 次<ArrowRight />
            </button>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
    </Modal>
  )
}
