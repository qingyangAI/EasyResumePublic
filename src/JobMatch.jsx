import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CopyPlus,
  Download,
  FileCheck2,
  LoaderCircle,
  MessagesSquare,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Trash2,
  WandSparkles,
} from 'lucide-react'
import { api } from './api.js'
import { createDoc, keywords } from './model.js'
import { evidenceFor, introduced, levels, suggestions, tailoredCopy, validRevision } from './interview.js'
import { interviewReport, saveInterview } from './storage.js'
import { Modal } from './Modal.jsx'
import { Field } from './Editor.jsx'
import { layout } from './layout.js'

export function JobMatch({ career, doc, change, add, modal, show, notify, status, section, rewrite }) {
  const [cache, setCache] = useState(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState(career.job && modal === 'interview' ? 3 : 1)
  const [busy, setBusy] = useState('')
  const [warning, warn] = useState('')
  const [failure, fail] = useState('')
  const [chosen, choose] = useState({})
  const controller = useRef(null)
  const job = career.job
  const key = job ? job.id + ':' + doc.id : doc.id
  const jd = doc.jd.trim()
  const linked = job?.benchmarkJD === jd && job?.benchmark
  const report = linked
    ? { ...(cache?.jd === jd ? cache : {}), jd, benchmark: linked }
    : cache?.jd === jd
      ? cache
      : null
  const target = keywords(doc)
  const evidence = evidenceFor(doc)
  const source = JSON.stringify(evidence.request)
  const review = report?.source === source ? report.review : null
  const benchmark = report?.benchmark
  const mine = page === 3
  const person = benchmark?.candidates[page]
  const cloud = status?.remote ? '云端模型' : '本地模型'
  const rows = review
    ? suggestions(evidence.lines, review.revisions).map((row) => ({
        ...row,
        rewrite: report.edits?.[row.id] ?? row.rewrite,
      }))
    : []
  const selected = rows.filter((row) => chosen[row.id] && validRevision(row.text, row.rewrite))
  const oversized =
    evidence.request.context.length > 8000 ||
    evidence.lines.length > 150 ||
    evidence.lines.some((row) => row.text.length > 3000) ||
    JSON.stringify(evidence.request.lines).length + evidence.request.context.length > 16000

  useEffect(() => {
    let current = true
    interviewReport(key)
      .then((item) => {
        if (current) setCache(item)
      })
      .catch(() => warn('无法读取本机报告，可重新分析。'))
      .finally(() => setReady(true))
    return () => {
      current = false
      controller.current?.abort()
    }
  }, [key])
  function close() {
    controller.current?.abort()
    show('')
  }
  function remember(next) {
    setCache(next)
    saveInterview(key, next).catch(() => warn('本机报告保存失败，请保留当前页面。'))
  }
  async function run(mode) {
    if (busy) return
    if (!status?.allowed || !status.configured) return show('settings')
    const compare = mode === 'benchmark'
    if (
      compare &&
      !report &&
      cache?.edits &&
      !window.confirm('分析新岗位会替换这份简历上一次的分析报告和手改建议。继续吗？')
    )
      return
    if (!compare && report?.edits && !window.confirm('重新优化会替换你编辑过的建议稿，原简历不变。继续吗？'))
      return
    const abort = new AbortController()
    controller.current = abort
    warn('')
    fail('')
    setBusy(mode)
    show('interview')
    try {
      const response = await api('assist', compare ? { mode, jd } : evidence.request, abort.signal)
      if (abort.signal.aborted) return
      if (compare && job) await career.storeBenchmark(response.answer)
      choose({})
      remember(
        compare
          ? { ...report, jd, benchmark: response.answer }
          : { jd, benchmark, source, review: response.answer },
      )
      setPage(compare ? 1 : 3)
    } catch (error) {
      if (!abort.signal.aborted) {
        warn(error.message)
        fail(mode)
      }
    } finally {
      setBusy('')
    }
  }
  function open() {
    if (!report) return run('benchmark')
    fail('')
    warn('')
    setPage(1)
    show('interview')
  }
  async function apply() {
    const next = tailoredCopy(doc, benchmark.role, selected)
    if (!(await add(next))) return
    notify('已另存投递版，原简历已保留')
  }
  const action = review ? '查看我的优化建议' : '优化我的简历'
  return (
    <>
      <div className="match-heading">
        <h3>{job ? '当前目标' : '面试官会看什么？'}</h3>
        {!job && <p>粘贴 JD，看三档候选人的简历和面试追问，再对照自己的经历优化。</p>}
      </div>
      {job ? (
        <div className="bound-jd">
          <b>
            {job.company} · {job.title}
          </b>
          <p>{jd}</p>
          <button className="textlink" onClick={career.back}>
            查看岗位
          </button>
        </div>
      ) : (
        <Field
          name="岗位描述（JD）"
          value={doc.jd}
          large
          rows={6}
          change={(v) => change((d) => (d.jd = v))}
          placeholder="粘贴目标岗位的职责、任职要求和加分项…"
        />
      )}
      {!job && jd && jd.length <= 8000 && (
        <button className="textlink" onClick={() => career.pin(doc, report)}>
          关联到岗位
        </button>
      )}
      <div className="jd-entry">
        <button className="primary wide" disabled={!ready || !jd || jd.length > 8000} onClick={open}>
          <ScanSearch />
          {report ? '查看三档候选人简历' : '分析 JD，生成 3 份简历'}
          <ArrowRight />
        </button>
        <small>
          {jd.length > 8000
            ? '岗位描述最多 8,000 字，请精简后再试。'
            : report
              ? '报告保存在本机，查看不消耗 AI 次数。'
              : status?.allowed
                ? '只将 JD 发送至' + cloud + '，成功后计 1 次。'
                : status?.expired
                  ? '套餐已到期，请选择套餐。'
                  : '登录清扬账号后可用，个人版自动开通。'}
        </small>
        {report && (
          <div className="row">
            <button
              className="tint wide"
              onClick={() => {
                warn('')
                fail('')
                setPage(3)
                show('interview')
              }}
            >
              <Sparkles />
              {action}
            </button>
            {!job && (
              <button
                aria-label="删除本机分析报告"
                title="删除本机分析报告"
                onClick={() => {
                  if (window.confirm('删除这份简历在本机的分析报告？岗位描述和简历会保留。')) remember(null)
                }}
              >
                <Trash2 />
              </button>
            )}
          </div>
        )}
        {cache && !report && (
          <button
            className="textlink"
            onClick={() => {
              if (window.confirm('删除此前 JD 在本机保存的报告和建议稿？')) remember(null)
            }}
          >
            删除旧岗位报告
          </button>
        )}
        {warning && !modal && <small role="alert">{warning}</small>}
      </div>
      <button className="tint wide" onClick={() => show('practice')}>
        <MessagesSquare />
        模拟面试 · 从回答中发现亮点
        <ArrowRight />
      </button>
      {!!target.length && (
        <>
          <h4>
            已覆盖 {target.filter((k) => k.hit).length} / {target.length} 个关键词
          </h4>
          <div className="wrap">
            {target.map((t) => (
              <span className={t.hit ? 'hit chip' : 'chip'} key={t.name}>
                {t.hit ? '✓ ' : ''}
                {t.name}
              </span>
            ))}
          </div>
          <small>本地字面匹配，灰色词未在简历中找到。</small>
        </>
      )}
      <button className="soft wide" onClick={() => add(createDoc({ ...doc, name: doc.name + ' · 定向版' }))}>
        <CopyPlus />
        创建投递副本
      </button>
      <button className="tint wide" disabled={!jd || jd.length > 8000} onClick={rewrite}>
        <WandSparkles />
        针对岗位改写 · {section}
      </button>
      {modal === 'interview' && (
        <Modal title={benchmark?.role || '面试官视角'} close={close} large>
          <div className="interview">
            {busy ? (
              <div className="analysis-progress" role="status">
                <LoaderCircle className="spin" />
                <h3>{busy === 'benchmark' ? '正在拆解岗位，撰写三份简历…' : '正在逐条核对你的简历证据…'}</h3>
                <p>
                  {busy === 'benchmark' ? '本次只分析岗位描述。' : '本次只对照岗位和你的经历，不引用示例。'}
                  原稿会保留。
                </p>
                <button className="soft" onClick={close}>
                  停止分析
                </button>
              </div>
            ) : (
              <>
                {warning && (
                  <div className="notice" role="alert">
                    {warning}
                    {failure && (
                      <button className="textlink" onClick={() => run(failure)}>
                        再试一次
                      </button>
                    )}
                  </div>
                )}
                {benchmark && (
                  <>
                    <div className="candidate-switch" role="group" aria-label="切换对照简历">
                      {[...levels, '我的简历'].map((label, i) => (
                        <button
                          key={label}
                          aria-pressed={page === i}
                          onClick={() => {
                            setPage(i)
                            warn('')
                            fail('')
                          }}
                        >
                          {i < 3 ? <span>{'ABC'[i]}</span> : <FileCheck2 />}
                          {label}
                        </button>
                      ))}
                    </div>
                    <div
                      key={page}
                      className="comparison-body"
                      tabIndex={0}
                      role="region"
                      aria-label={mine ? '我的简历诊断' : '候选人简历与评语'}
                    >
                      {mine ? (
                        <div className="personal-review">
                          {!review ? (
                            <div className="review-start">
                              <Sparkles size={29} />
                              <h3>对照岗位，优化「{doc.name}」</h3>
                              <p>
                                找出已有优势和证据缺口，逐条核对原文与改写。你可以编辑建议，只把确认过的内容另存为投递版。
                              </p>
                              {evidence.lines.length === 0 ? (
                                <p className="notice">
                                  请先在简历中填写个人简介、工作成果或项目经历，再回来分析。
                                </p>
                              ) : oversized ? (
                                <p className="notice">可见正文过长，请先精简或隐藏次要栏目后再试。</p>
                              ) : (
                                <>
                                  <small>
                                    将向{cloud}发送 JD
                                    和可见经历正文。不会附上个人联系方式栏、隐藏模块、私人笔记或虚构样例。请先移除正文中的敏感信息。
                                  </small>
                                  <button className="primary" onClick={() => run('tailor')}>
                                    <Sparkles />
                                    开始优化 · 1 次 AI 用量
                                  </button>
                                </>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="assessment">
                                <h4>
                                  <MessagesSquare />
                                  面试官初评
                                </h4>
                                <p>{review.assessment}</p>
                              </div>
                              <div className="assessment-columns">
                                <div>
                                  <h4>已有证据</h4>
                                  {review.strengths.length ? (
                                    review.strengths.map((item, i) => (
                                      <p key={i}>
                                        {item.replace(
                                          /[（(]\s*lines?\s*[:#]?\s*\d+(?:\s*[,、-]\s*\d+)*\s*[）)]/gi,
                                          '',
                                        )}
                                      </p>
                                    ))
                                  ) : (
                                    <p>当前材料缺少直接证明。</p>
                                  )}
                                </div>
                                <div>
                                  <h4>还会被追问</h4>
                                  {review.gaps.length ? (
                                    review.gaps.map((gap, i) => (
                                      <p key={i}>
                                        <b>{gap.missing}</b> {gap.question}
                                      </p>
                                    ))
                                  ) : (
                                    <p>本次未发现明确的证据缺口。</p>
                                  )}
                                </div>
                              </div>
                              <button className="tint wide" onClick={() => show('practice')}>
                                <MessagesSquare />
                                通过模拟面试补充证据
                                <ArrowRight />
                              </button>
                              <h3>
                                逐条优化 <small>仅勾选本人已核实的改写</small>
                              </h3>
                              {review.revisions.length > rows.length && (
                                <small>已过滤无法定位、重复或存在数字、职责变化等问题的建议。</small>
                              )}
                              {!rows.length && (
                                <p>没有可直接替换的建议。请根据上面的追问补充真实经历，再重新优化。</p>
                              )}
                              {rows.map((row, i) => {
                                const changed = introduced(row.text, row.rewrite, jd)
                                const valid = validRevision(row.text, row.rewrite)
                                return (
                                  <article className="jd-revision" key={row.id}>
                                    <h4>
                                      {row.label} · 第 {row.line + 1} 条
                                    </h4>
                                    <p>{row.reason}</p>
                                    <div className="revision-pair">
                                      <div>
                                        <small>原文</small>
                                        <div>{row.text}</div>
                                      </div>
                                      <label>
                                        <small>建议稿 · 可编辑</small>
                                        <textarea
                                          aria-label={'建议稿 ' + (i + 1)}
                                          rows={4}
                                          value={row.rewrite}
                                          onChange={(event) => {
                                            remember({
                                              ...report,
                                              edits: { ...report.edits, [row.id]: event.target.value },
                                            })
                                            choose({ ...chosen, [row.id]: false })
                                          }}
                                        />
                                      </label>
                                    </div>
                                    {!valid ? (
                                      <p className="caution">
                                        请用单行改写，保留原文的数字、单位和变化方向，不要扩大职责。
                                      </p>
                                    ) : (
                                      !!changed.length && (
                                        <p className="caution">
                                          原句未写明，需核实或删改 · {changed.join('、')}
                                        </p>
                                      )
                                    )}
                                    <label className="row">
                                      <input
                                        type="checkbox"
                                        disabled={!valid}
                                        checked={!!chosen[row.id]}
                                        onChange={(event) =>
                                          choose({ ...chosen, [row.id]: event.target.checked })
                                        }
                                      />
                                      我已核实这条经历，加入投递版
                                    </label>
                                  </article>
                                )
                              })}
                            </>
                          )}
                        </div>
                      ) : (
                        <Candidate person={person} benchmark={benchmark} page={page} jd={jd} />
                      )}
                    </div>
                    <div className="comparison-actions">
                      {!mine && (
                        <button className="soft" onClick={job ? career.back : () => career.pin(doc, report)}>
                          {job ? '查看岗位' : '挂到岗位'}
                        </button>
                      )}
                      <button
                        className="textlink"
                        onClick={() => run(mine ? 'tailor' : 'benchmark')}
                        hidden={mine && !review}
                      >
                        <RefreshCw />
                        重新{mine ? '优化' : '分析'} · 1 次
                      </button>
                      <div className="flex" />
                      {mine ? (
                        review ? (
                          <button disabled={!selected.length} className="primary" onClick={apply}>
                            <Check />
                            另存投递版 · {selected.length} 条
                          </button>
                        ) : (
                          <button className="soft" onClick={() => setPage(1)}>
                            返回候选人对照
                          </button>
                        )
                      ) : (
                        <button className="primary" onClick={() => setPage(3)}>
                          <Sparkles />
                          {action}
                          <ArrowRight />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

export function Candidate({ person, benchmark, page, jd }) {
  const [state, setState] = useState('')
  const name = '虚构候选人 ' + 'ABC'[page]
  async function downloadSample() {
    setState('busy')
    try {
      const { download } = await import('./pdf.js')
      const doc = createDoc({
        data: {
          personalInfo: { name, title: benchmark.role },
          advantages: [person.summary],
          tags: person.skills,
          workExperiences: [
            {
              company: person.company,
              position: person.position,
              period: person.period,
              achievements: person.achievements,
            },
          ],
          projects: [{ name: person.project, description: [person.contribution] }],
          education: { school: person.education },
          custom: [
            {
              name: '模拟面试官评语 · ' + levels[page],
              body: person.verdict + '\n追问 · ' + person.question,
            },
          ],
        },
      })
      doc.style.brand = 'AI 虚构示例 · 仅供对照'
      await download(layout(doc), name + ' · ' + levels[page] + ' · 示例')
      setState('')
    } catch {
      setState('error')
    }
  }
  return (
    <div className="candidate-layout">
      <div className="judgement">
        <div className="assessment">
          <h4>
            <MessagesSquare />
            面试官评语
          </h4>
          <p>{person.verdict}</p>
          <b>下一句会问</b>
          <p>{person.question}</p>
        </div>
        <details open={!window.matchMedia('(max-width: 700px)').matches}>
          <summary>这份 JD 最看重什么</summary>
          {benchmark.criteria.map((criterion, i) => (
            <div key={i} className="criterion">
              <span>0{i + 1}</span>
              <div>
                <b>{criterion.requirement}</b> <small>{criterion.priority}</small>
                <p>{criterion.evidence}</p>
              </div>
            </div>
          ))}
        </details>
        <details className="jd-source">
          <summary>查看 JD 原文</summary>
          <p>{jd}</p>
        </details>
      </div>
      <article className="candidate-paper">
        <div className="wrap">
          <h3>候选人 {'ABC'[page]}</h3>
          <small>AI 虚构示例 · 仅供对照</small>
          <div className="flex" />
          <button className="textlink" disabled={state === 'busy'} onClick={downloadSample}>
            <Download />
            {state === 'busy' ? '正在生成…' : '示例 PDF'}
          </button>
        </div>
        {state === 'error' && <p role="alert">下载失败，请再试一次。</p>}
        <p>{person.summary}</p>
        <div className="wrap">
          {person.skills.map((skill, i) => (
            <span key={i} className="chip">
              {skill}
            </span>
          ))}
        </div>
        <h4>工作经历</h4>
        <b>
          {person.company} · {person.position}
        </b>
        <small>{person.period}</small>
        <ul>
          {person.achievements.map((point, i) => (
            <li key={i}>{point}</li>
          ))}
        </ul>
        <h4>代表项目</h4>
        <b>{person.project}</b>
        <p>{person.contribution}</p>
        <h4>教育背景</h4>
        <p>{person.education}</p>
      </article>
    </div>
  )
}
