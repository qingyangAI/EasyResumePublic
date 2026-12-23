import { useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Download,
  FileText,
  Goal,
  MessageCircle,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { calendar, closed, downloadText, hints, localTime, logEvent, phase, stages } from './career.js'
import { Form, Input, Terms } from './CareerForms.jsx'
import { layout } from './layout.js'

export function Timing({ at }) {
  if (!at) return null
  const date = new Date(at)
  const now = localTime()
  const day = at.slice(0, 10)
  const label =
    day === now.slice(0, 10)
      ? '今天'
      : day.slice(0, 4) === now.slice(0, 4)
        ? date.getMonth() + 1 + '月' + date.getDate() + '日'
        : day
  return (
    <time className={at < now ? 'due' : ''} dateTime={at}>
      {at < now ? '已过期 · ' : ''}
      {label} {at.slice(11, 16)}
    </time>
  )
}
export function Journey({ job, doc, open, save, popup, tab, coach }) {
  const [edit, setEdit] = useState(null)
  const [error, fail] = useState('')
  const ended = closed(job.stage)
  const interview = phase(job.stage) === 2
  const next = job.next
  const events = job.events
  async function pdf(event) {
    fail('')
    try {
      const { download } = await import('./pdf.js')
      await download(layout(event.snapshot), event.snapshot.name + ' · 投递快照')
    } catch {
      fail('无法生成快照 PDF，请稍后重试')
    }
  }
  const key = phase(job.stage)
  return (
    <div className="journey">
      <div className="career-stack">
        {!ended && (
          <section className="next-step">
            <div className="row">
              <CalendarClock />
              <b className="flex">下一步</b>
              {next && (
                <button title="调整安排" onClick={() => popup('next')}>
                  <Pencil />
                </button>
              )}
            </div>
            {next ? (
              <>
                <h3>{next.task}</h3>
                <Timing at={next.at} />
                <div className="wrap">
                  {next.at && (
                    <button
                      className="textlink"
                      onClick={() =>
                        downloadText('求职安排.ics', calendar(job), 'text/calendar;charset=utf-8')
                      }
                    >
                      <CalendarPlus />
                      加入日历
                    </button>
                  )}
                  <span className="flex" />
                  <button
                    className="primary"
                    onClick={() => {
                      const updated = logEvent(job, {
                        kind: '已完成',
                        scheduled: next.at,
                        note: next.task,
                        stage: job.stage,
                        at: localTime(),
                      })
                      save({ ...updated, next: null })
                    }}
                  >
                    <Check />
                    完成
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>{hints[key]}</p>
                <button className="tint" onClick={() => popup('next')}>
                  <Plus />
                  安排下一步
                </button>
              </>
            )}
          </section>
        )}
        <section className="career-block timeline">
          <div className="row">
            <h3 className="flex">进展记录</h3>
            <button className="textlink" onClick={() => popup('progress')}>
              <Plus />
              补记
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {!events.length && <p>记录实际投递、面试和沟通结果。每次记录都会保留当时的阶段。</p>}
          {events.map((event, i) => (
            <article key={event.id}>
              <div className="row">
                <b>{event.kind || event.stage}</b>
                {event.kind && <small>{event.stage}</small>}
                <span className="flex" />
                <small>{event.at.replace('T', ' ')}</small>
                <button title="修改记录" onClick={() => setEdit(event)}>
                  <Pencil />
                </button>
              </div>
              {event.person && <small>{event.person}</small>}
              {event.questions && <p className="real-questions">{event.questions}</p>}
              {event.note && <p className="career-lines">{event.note}</p>}
              {event.snapshot && (
                <button className="textlink" onClick={() => pdf(event)}>
                  <Download />
                  投递快照 · {event.snapshot.name}
                </button>
              )}
              {!event.kind && (event.questions || event.note) && (
                <button
                  className="textlink"
                  onClick={() =>
                    coach(
                      [event.stage, event.questions, event.note].filter(Boolean).join('\n').slice(0, 5000),
                    )
                  }
                >
                  <Sparkles />
                  带入教练复盘
                </button>
              )}
              {i === 0 && event.kind === '已完成' && !next && (
                <button
                  className="textlink"
                  onClick={() =>
                    save({
                      ...job,
                      next: { task: event.note, at: event.scheduled || '' },
                      events: events.slice(1),
                    })
                  }
                >
                  撤销完成
                </button>
              )}
            </article>
          ))}
        </section>
      </div>
      <div className="career-stack">
        <section className="career-block journey-mini">
          <h4>{ended ? '回顾岗位' : interview ? '准备下一轮' : '岗位材料'}</h4>
          <button onClick={() => tab('files')}>
            <FileText />
            <span className="flex">{doc?.name || '关联一份简历'}</span>
            <ChevronRight />
          </button>
          {!ended && doc && job.jd && (
            <button onClick={() => open(doc, 'practice')}>
              <MessageCircle />
              <span className="flex">模拟面试</span>
              <ChevronRight />
            </button>
          )}
          {!ended && key >= 3 && (
            <button onClick={() => tab('terms')}>
              <Goal />
              <span className="flex">{key === 5 ? '试用期目标' : '薪酬与 Offer'}</span>
              <ChevronRight />
            </button>
          )}
          {job.url && (
            <a href={job.url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight />
              打开招聘页
            </a>
          )}
        </section>
        {(job.channel || job.contact) && (
          <section className="career-block">
            <h4>联系信息</h4>
            <p>{job.channel}</p>
            <p>{job.contact}</p>
          </section>
        )}
        {!ended && job.offer?.deadline && key <= 4 && (
          <div className="career-block">
            <div className="row">
              <Clock3 />
              Offer 回复期限
            </div>
            <b>{job.offer.deadline}</b>
          </div>
        )}
        {!ended && key === 5 && job.goals.length > 0 && (
          <div className="career-block">
            <h4>试用期目标</h4>
            <p>
              已完成 {job.goals.filter((g) => g.done).length} / {job.goals.length} 项
            </p>
          </div>
        )}
      </div>
      {edit && (
        <Form
          title="修改记录"
          close={() => setEdit(null)}
          submit={async (fields) => {
            const updated = events.map((e) => (e.id === edit.id ? { ...e, ...fields } : e))
            await save({ ...job, events: updated })
            setEdit(null)
          }}
        >
          <p>
            {edit.stage} · {edit.at.replace('T', ' ')}
          </p>
          {edit.questions !== undefined && (
            <Input label="实际问了什么" rows={3} value={edit.questions} name="questions" maxLength={3000} />
          )}
          <Input label="记录内容" name="note" rows={5} value={edit.note} maxLength={8000} />
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (!window.confirm('删除本条记录及附带快照？进度将回到剩余记录中的最新阶段。')) return
              const updated = events.filter((e) => e.id !== edit.id)
              await save({ ...job, events: updated, stage: updated[0]?.stage || stages[0] })
              setEdit(null)
            }}
          >
            删除这条记录
          </button>
        </Form>
      )}
    </div>
  )
}

export function Employment({ job, popup, save, compare, offers, board, harvest }) {
  const [goal, choose] = useState(null)
  const goals = job.goals
  return (
    <div className="career-stack">
      <div className="career-block">
        <div className="wrap">
          <h3 className="flex">薪酬与 Offer</h3>
          {offers.length > 1 && (
            <button className="soft" onClick={compare}>
              比较 Offer
            </button>
          )}
          <button className="tint" onClick={() => popup('offer')}>
            <Pencil />
            {job.offer ? '编辑条件' : '记录条件'}
          </button>
        </div>
        {job.offer ? <Terms job={job} /> : <p>记录期望、书面条件和回复期限。收到多个方案后可并排比较。</p>}
      </div>
      <div className="career-block">
        <div className="wrap">
          <h3 className="flex">入职与试用期</h3>
          <button className="tint" onClick={() => choose({})}>
            <Plus />
            添加目标
          </button>
        </div>
        {!goals.length && (
          <p>按 30、60、90 天拆解目标，写清验收方式。完成后补充实际结果，作为下一次更新简历的依据。</p>
        )}
        {goals.map((g) => (
          <div className="row goal-item" key={g.id}>
            <button
              aria-label={g.done ? '恢复目标' : '完成目标'}
              aria-pressed={g.done}
              onClick={() =>
                save({
                  ...job,
                  goals: goals.map((item) => (item.id === g.id ? { ...g, done: !g.done } : item)),
                })
              }
            >
              {g.done ? <CheckCircle2 /> : <Circle />}
            </button>
            <div className="flex">
              <b>{g.title}</b>
              <p>{g.result}</p>
              <small>{g.done ? '已完成' : g.due ? '目标日期 · ' + g.due : '待完成'}</small>
            </div>
            {g.done && g.result && (
              <button
                className="textlink"
                disabled={board.stories.some((s) => s.title === g.title && s.detail === g.result)}
                onClick={() => harvest(g.title, g.result)}
              >
                存入经历库
              </button>
            )}
            <button title="编辑目标" onClick={() => choose(g)}>
              <Pencil />
            </button>
          </div>
        ))}
      </div>
      {goal && (
        <Form
          title="试用期目标"
          close={() => choose(null)}
          submit={async (fields) => {
            if (!fields.title.trim()) throw Error('请填写具体目标')
            const item = { id: goal.id || crypto.randomUUID(), done: !!goal.done, ...fields }
            await save({
              ...job,
              goals: [...goals.filter((g) => g.id !== goal.id), item].sort((a, b) =>
                a.due.localeCompare(b.due),
              ),
            })
            choose(null)
          }}
        >
          <Input label="目标与验收标准" name="title" value={goal.title} maxLength={300} required />
          <Input label="目标日期" type="date" name="due" value={goal.due} />
          <Input label="实际结果与主管反馈" name="result" rows={4} value={goal.result} maxLength={2000} />
          {goal.id && (
            <button
              className="danger"
              type="button"
              onClick={async () => {
                if (!window.confirm('确定删除这项目标？')) return
                await save({ ...job, goals: goals.filter((g) => g.id !== goal.id) })
                choose(null)
              }}
            >
              <Trash2 />
              删除目标
            </button>
          )}
        </Form>
      )}
    </div>
  )
}
