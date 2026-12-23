import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Lightbulb,
  LoaderCircle,
  MessagesSquare,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Modal } from './Modal.jsx'
import { Field } from './Editor.jsx'
import { loadPractice, savePractice } from './storage.js'
import { api } from './api.js'
import { highlights, practiceCopy, practiceMaterial, reviewIssue } from './practice.js'
import { introduced } from './interview.js'

export function Practice({ job, doc, show, change, status, add, notify }) {
  const key = job ? job.id + ':' + doc.id : doc.id
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, fail] = useState('')
  const [chosen, choose] = useState([])
  const [reading, read] = useState(false)
  const control = useRef(null)
  const scroll = useRef(null)
  const { input, destinations } = practiceMaterial(doc)
  const source = JSON.stringify(input)
  const stale = session && session.source !== source
  const history = session?.history || []
  const next = session?.next
  const recap = session?.recap
  const draft = session?.draft || ''
  const selected =
    recap?.highlights.filter((item, i) => chosen.includes(i) && !reviewIssue(item, history)) || []
  const finished = !!recap && !reading
  const allowed = status?.allowed && status.configured
  const limit = history.length >= 11
  const length = JSON.stringify([...history, { question: next?.question, answer: draft }]).length
  const invalid =
    input.jd.length > 8000 ||
    !input.jd ||
    !input.lines.length ||
    !destinations.length ||
    destinations.length > 150 ||
    input.lines.length > 150 ||
    input.lines.some((row) => row.text.length > 3000) ||
    input.context.length > 8000 ||
    JSON.stringify(input.lines).length + input.context.length > 16000
  useEffect(() => {
    loadPractice(key)
      .then((value) => setSession(value || null))
      .catch(() => fail('无法读取面试记录，请稍后再试。'))
      .finally(() => setReady(true))
    return () => control.current?.abort()
  }, [key])
  useEffect(() => {
    const area = scroll.current
    if (area) area.scrollTop = recap || reading ? 0 : area.scrollHeight
  }, [next, recap, reading, busy, ready])
  function remember(value) {
    setSession(value)
    savePractice(key, value).catch(() => fail('本机保存失败，请暂时不要关闭窗口。'))
  }
  function reset() {
    if (!window.confirm('清除本次面试的回答和复盘？已另存的简历会保留。')) return
    remember(null)
    choose([])
    read(false)
    fail('')
  }
  async function ask(mode) {
    if (busy) return
    if (!allowed) return show('settings')
    if (
      recap &&
      !window.confirm('继续提问将保留本场问答，下次复盘会重新生成建议。请先另存需要的修改。继续吗？')
    )
      return
    const rounds =
      next && draft.trim() ? [...history, { question: next.question, answer: draft.trim() }] : history
    const abort = new AbortController()
    control.current = abort
    setBusy(mode)
    fail('')
    try {
      const { answer } = await api('assist', { ...input, mode, history: rounds }, abort.signal)
      if (abort.signal.aborted) return
      if (mode === 'recap') {
        remember({
          source,
          history: rounds,
          draft: '',
          recap: { ...answer, highlights: highlights(answer, rounds, destinations) },
        })
        choose([])
        read(false)
      } else remember({ source, history: rounds, next: answer, draft: '' })
    } catch (e) {
      if (!abort.signal.aborted) fail(e.message + '。原稿和已输入的回答都已保留。')
    } finally {
      setBusy('')
    }
  }
  function revise(index, patch) {
    const items = recap.highlights.map((item, i) => (i === index ? { ...item, ...patch } : item))
    remember({ ...session, recap: { ...recap, highlights: items } })
    choose(chosen.filter((i) => i !== index))
  }
  async function apply() {
    try {
      const copy = practiceCopy(doc, session, selected)
      if (!(await add(copy))) return
      notify('已另存面试优化版，原稿和面试记录已保留')
    } catch (e) {
      fail(e.message)
    }
  }
  return (
    <Modal title="模拟面试" large close={() => show('')}>
      <div className="practice">
        <div className="practice-bar">
          <span className="row">
            <MessagesSquare />
            {finished ? '面试复盘' : next ? '第 ' + (history.length + 1) + ' 问' : '面试准备'}
            {history.length > 0 && ' · 已答 ' + history.length + ' 题'}
          </span>
          <span className="flex" />
          {recap && (
            <button className="textlink" onClick={() => read(!reading)}>
              {reading ? '返回复盘' : '回看问答'}
            </button>
          )}
          {session && !busy && (
            <button aria-label="清除面试记录" title="清除面试记录" onClick={reset}>
              <Trash2 />
            </button>
          )}
        </div>
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {stale && (
          <div className="notice">
            岗位或简历正文已变更，旧记录仅供回看。恢复原内容后可继续，或清除记录重新面试。
          </div>
        )}
        <div className="practice-scroll" ref={scroll}>
          {!ready ? (
            <p>正在读取本机面试记录…</p>
          ) : !session ? (
            <div className="practice-start">
              <div className="interviewer">
                <span className="ai-logo">
                  <Sparkles />
                </span>
                <div>
                  <h3>从一次具体经历聊起</h3>
                  <p>
                    我会结合目标岗位和「{doc.name}」逐轮追问。聊到关键细节后，我们一起挑出值得写进简历的成果。
                  </p>
                </div>
              </div>
              {job ? (
                <div className="bound-jd">
                  <b>
                    {job.company} · {job.title}
                  </b>
                  <p>{doc.jd}</p>
                </div>
              ) : (
                <Field
                  name="目标岗位 JD"
                  value={doc.jd}
                  large
                  rows={5}
                  placeholder="粘贴职位描述，包含岗位职责、技能要求和加分项…"
                  change={(v) => change((d) => (d.jd = v))}
                />
              )}
              {invalid && (
                <small>
                  {!input.jd
                    ? '请先填写岗位描述。'
                    : input.jd.length > 8000
                      ? '岗位描述最多 8,000 字。'
                      : !input.lines.length || !destinations.length
                        ? '请先在简历中补充并显示个人简介、工作成果或项目经历。'
                        : '简历正文过长，请精简或隐藏次要栏目。'}
                </small>
              )}
              <div className="practice-disclosure">
                每次提问或复盘消耗 1 次 AI 用量。{status?.remote ? '云端模型' : '本地模型'}会收到
                JD、可见履历正文和本场问答。请先移除敏感信息。面试记录仅保存在此浏览器中，不随简历导出或共享。
              </div>
            </div>
          ) : finished ? (
            <div className="practice-report">
              <div className="assessment">
                <h4>
                  <Lightbulb />
                  这次面试发现了什么
                </h4>
                <p>{recap.summary}</p>
              </div>
              {!!recap.missing.length && (
                <details>
                  <summary>还有哪些细节值得补充</summary>
                  {recap.missing.map((item, i) => (
                    <p key={i}>{item}</p>
                  ))}
                </details>
              )}
              {!recap.highlights.length ? (
                <p>目前没有足够证据写入简历。可以补充一次实际行动、结果或他人反馈后重新复盘。</p>
              ) : (
                <h3>可以写进简历的亮点</h3>
              )}
              {recap.highlights.map((item, i) => {
                const issue = reviewIssue(item, history)
                const extra = introduced(
                  item.rounds.map((n) => history[n - 1].answer).join(' '),
                  item.bullet,
                  doc.jd,
                )
                return (
                  <article className="jd-revision" key={i}>
                    <h4>{item.title}</h4>
                    <p>{item.reason}</p>
                    <details>
                      <summary>核对第 {item.rounds.join('、')} 轮回答</summary>
                      {item.rounds.map((round) => (
                        <p key={round}>
                          第 {round} 轮 · {history[round - 1].answer}
                        </p>
                      ))}
                    </details>
                    {!stale && (
                      <label className="row">
                        追加到
                        <select
                          aria-label={'写入位置 ' + (i + 1)}
                          value={item.target}
                          onChange={(e) => revise(i, { target: Number(e.target.value) })}
                        >
                          {destinations.map((d, index) => (
                            <option value={index} key={index}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown />
                      </label>
                    )}
                    <textarea
                      aria-label={'简历亮点 ' + (i + 1)}
                      disabled={!!stale}
                      rows={3}
                      value={item.bullet}
                      onChange={(e) => revise(i, { bullet: e.target.value })}
                    />
                    {issue ? (
                      <p className="caution">{issue}</p>
                    ) : (
                      !!extra.length && (
                        <p className="caution">请核实回答中未明确写出的措辞 · {extra.join('、')}</p>
                      )
                    )}
                    <label className="row">
                      <input
                        type="checkbox"
                        disabled={!!issue || !!stale}
                        checked={chosen.includes(i)}
                        onChange={(e) =>
                          choose(e.target.checked ? [...chosen, i] : chosen.filter((j) => j !== i))
                        }
                      />
                      已核实来源、职责和结果，加入新简历
                    </label>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="practice-chat">
              {history.map((turn, i) => (
                <div key={i} className="practice-exchange">
                  <div>
                    <small>面试官 · 第 {i + 1} 问</small>
                    <p>{turn.question}</p>
                  </div>
                  <div className="my-answer">{turn.answer}</div>
                </div>
              ))}
              {next && (
                <div className="current-question">
                  {next.discovery && !!history.length && (
                    <div className="discovery">
                      <Lightbulb size={16} />
                      <span>{next.discovery}</span>
                    </div>
                  )}
                  <div className="interviewer">
                    <span className="ai-logo">
                      <Sparkles />
                    </span>
                    <div>
                      <small>面试官 · {next.focus}</small>
                      <h3>{next.question}</h3>
                    </div>
                  </div>
                  <details>
                    <summary>想不起来？看一个提示</summary>
                    <p>{next.hint}</p>
                  </details>
                </div>
              )}
            </div>
          )}
        </div>
        {ready && (
          <div className="practice-controls">
            {busy ? (
              <div role="status" className="row">
                <LoaderCircle className="spin" />
                {busy === 'recap'
                  ? '在你的回答中核对亮点…'
                  : next
                    ? '根据你的回答准备追问…'
                    : '正在阅读简历和 JD…'}
                <div className="flex" />
                <button onClick={() => control.current.abort()}>停止</button>
              </div>
            ) : stale ? (
              <button onClick={reset} className="soft wide">
                <RotateCcw />
                清除记录并重新准备
              </button>
            ) : !allowed ? (
              <button className="primary wide" onClick={() => show('settings')}>
                {status?.expired ? '选择套餐' : status?.login ? '登录清扬账号' : '检查模型连接'}
              </button>
            ) : !session ? (
              <button className="primary wide" disabled={invalid} onClick={() => ask('probe')}>
                开始模拟面试
                <ArrowRight />
              </button>
            ) : recap ? (
              <div className="wrap">
                {history.length < 12 && (
                  <button className="textlink" onClick={() => ask('probe')}>
                    继续深挖
                  </button>
                )}
                <div className="flex" />
                {reading ? (
                  <button className="primary" onClick={() => read(false)}>
                    返回复盘
                  </button>
                ) : (
                  <button disabled={!selected.length} className="primary" onClick={apply}>
                    <Check />
                    另存面试优化版 · {selected.length} 条
                  </button>
                )}
              </div>
            ) : (
              <>
                <textarea
                  aria-label="我的面试回答"
                  rows={3}
                  maxLength={1600}
                  value={draft}
                  placeholder="用自己的话说，不需要提前整理。记不清数字也可以描述当时的变化…"
                  onChange={(e) => remember({ ...session, draft: e.target.value })}
                  onKeyDown={(event) => {
                    if (
                      !event.nativeEvent.isComposing &&
                      event.key === 'Enter' &&
                      (event.metaKey || event.ctrlKey) &&
                      draft.trim() &&
                      length <= 24000
                    ) {
                      event.preventDefault()
                      ask(limit ? 'recap' : 'probe')
                    }
                  }}
                />
                <div className="wrap">
                  <small>{length > 24000 ? '对话已较长，请精简本轮回答。' : draft.length + ' / 1600'}</small>
                  <span className="flex" />
                  <button
                    className={limit ? 'primary' : 'soft'}
                    disabled={(!history.length && !draft.trim()) || length > 24000}
                    onClick={() => ask('recap')}
                  >
                    结束并复盘
                  </button>
                  {!limit && (
                    <button
                      disabled={!draft.trim() || length > 24000}
                      className="primary"
                      onClick={() => ask('probe')}
                    >
                      <Send />
                      回答并追问
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
