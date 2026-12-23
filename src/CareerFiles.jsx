import { useState, useRef, useEffect } from 'react'
import {
  Check,
  CopyPlus,
  FileText,
  Link2,
  LoaderCircle,
  MessagesSquare,
  ScanSearch,
  Star,
  Unlink,
} from 'lucide-react'
import { levels } from './interview.js'
import { Candidate } from './JobMatch.jsx'
import { Modal } from './Modal.jsx'
import { attach, detach, makeEdition } from './career.js'
import { api } from './api.js'
import { loadPractice } from './storage.js'

export function CareerFiles({ board, job, list, linked, doc, save, open, edition, status, login, edit }) {
  const [show, pick] = useState(-1)
  const [adding, set] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [sessions, count] = useState({})
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    Promise.all(
      job.links.map(async (link) => {
        const practice = await loadPractice(job.id + ':' + link.id)
        return [link.id, practice?.recap ? '查看复盘' : practice ? '继续面试' : '模拟面试']
      }),
    )
      .then((items) => count(Object.fromEntries(items)))
      .catch(() => fail('无法读取面试状态'))
  }, [job.id, job.links])
  const candidates = job.benchmark?.candidates
  const old = !!candidates && job.benchmarkJD !== job.jd
  const available = list.filter(
    (d) =>
      !job.links.some((l) => l.id === d.id) &&
      !board.jobs.some((j) => j.links.some((l) => l.id === d.id && l.exclusive)),
  )
  async function analyze() {
    if (!job.jd) return edit()
    if (!status?.allowed || !status.configured) return login()
    if (candidates && !window.confirm('生成后会替换此岗位的三档参考简历，继续吗？')) return
    fail('')
    wait(true)
    const controller = new AbortController()
    request.current = controller
    try {
      const result = await api('assist', { mode: 'benchmark', jd: job.jd }, controller.signal)
      if (!controller.signal.aborted) {
        await save({ ...job, benchmark: result.answer, benchmarkJD: job.jd })
        pick(1)
      }
    } catch (e) {
      if (!controller.signal.aborted) fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="career-stack">
      <div className="career-block">
        <div className="wrap">
          <h3 className="flex">我的简历</h3>
          <button className="tint" onClick={() => set(true)}>
            <Link2 />
            关联简历
          </button>
        </div>
        {!linked.length && <p>关联已有简历，或从任意简历创建一份岗位专版。</p>}
        {linked.map((d) => (
          <div key={d.id} className="wrap career-file">
            <button className="file-open flex" onClick={() => open(d, 'write')}>
              <FileText />
              <span>
                <b>{d.name}</b>
                <small>
                  {job.links.find((l) => l.id === d.id)?.exclusive ? '岗位专版' : '通用简历'}
                  {doc === d ? ' · 主简历' : ''}
                </small>
              </span>
            </button>
            <div className="wrap">
              {d !== doc && (
                <button title="设为主简历" onClick={() => save({ ...job, primary: d.id })}>
                  <Star />
                </button>
              )}
              <button title="创建岗位专版" onClick={() => edition(makeEdition(d, job))}>
                <CopyPlus />
                另存专版
              </button>
              <button className="soft" onClick={() => (job.jd ? open(d, 'practice') : edit())}>
                <MessagesSquare />
                {sessions[d.id] || '模拟面试'}
              </button>
              <button
                title="解除关联"
                onClick={() => {
                  if (window.confirm('解除这份简历与岗位的关联？简历和投递快照仍会保留。'))
                    save(detach(job, d.id))
                }}
              >
                <Unlink />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="career-block">
        <div className="wrap">
          <h3 className="flex">面试官视角</h3>
          {busy ? (
            <button className="soft" onClick={() => request.current.abort()}>
              <LoaderCircle className="spin" />
              停止分析
            </button>
          ) : (
            <button className={candidates ? 'soft' : 'primary'} onClick={analyze}>
              <ScanSearch />
              {!job.jd ? '补充 JD' : candidates ? '重新分析 · 1 次' : '分析 JD，生成 3 份简历'}
            </button>
          )}
        </div>
        {!candidates && <p>对照同一岗位的三档虚构候选人，了解差距。仅发送 JD，成功计 1 次。</p>}
        {old && <p className="notice">JD 已更新，下方是旧版对照。重新分析后可用于新岗位要求。</p>}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {candidates && (
          <>
            <div className="career-trio">
              {candidates.map((person, i) => (
                <button key={i} onClick={() => pick(i)}>
                  <b>
                    <i>{'ABC'[i]}</i>
                    {levels[i]}
                  </b>
                  <span>{person.verdict}</span>
                </button>
              ))}
            </div>
            <div className="wrap">
              <small className="flex">AI 虚构示例 · 仅供对照</small>
              {doc && !old && (
                <button className="tint" onClick={() => open(doc, 'match')}>
                  <Check />
                  对照优化主简历
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <details className="career-block" open={!job.jd || !candidates}>
        <summary>岗位描述（JD）</summary>
        <p className="career-lines">{job.jd || '还没有填写职位描述。'}</p>
        <button className="textlink" onClick={edit}>
          编辑岗位
        </button>
      </details>
      {adding && (
        <Modal title="关联简历" close={() => set(false)}>
          <p>通用简历可以关联多个岗位。另存专版后，两份简历独立编辑。</p>
          {!available.length && <p>暂无可直接关联的通用简历。</p>}
          {list.map((d) => (
            <div key={d.id} className="wrap">
              <b className="flex">{d.name}</b>
              {available.includes(d) && (
                <button
                  className="tint"
                  onClick={async () => {
                    await save(attach(job, d.id))
                    set(false)
                  }}
                >
                  关联通用版
                </button>
              )}
              <button
                className="soft"
                onClick={async () => {
                  await edition(makeEdition(d, job))
                  set(false)
                }}
              >
                另存专版
              </button>
            </div>
          ))}
        </Modal>
      )}
      {show >= 0 && candidates && (
        <Modal title="三档参考简历 · 虚构示例" large close={() => pick(-1)}>
          <div className="interview">
            <div className="candidate-switch career-levels">
              {levels.map((text, i) => (
                <button key={i} aria-pressed={show === i} onClick={() => pick(i)}>
                  {text}
                </button>
              ))}
            </div>
            <div className="comparison-body" key={show}>
              <Candidate
                person={candidates[show]}
                page={show}
                benchmark={job.benchmark}
                jd={job.benchmarkJD}
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
