import { useState, useEffect } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  ChevronLeft,
  Database,
  Ellipsis,
  FileText,
  ListFilter,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { attach, closed, groups, localTime, phase, saveJob, stages } from './career.js'
import { Coach, EditJob, Form, Input, Offer, Progress, Terms } from './CareerForms.jsx'
import { CareerFiles } from './CareerFiles.jsx'
import { Employment, Journey, Timing } from './Journey.jsx'
import { Materials } from './Materials.jsx'
import { Transfer } from './Transfer.jsx'
import './career.css'

export function Career({ board, list, commit, open, exit, login, status, initial, view, draft }) {
  const [area, go] = useState(['stories', 'compare'].includes(view) ? view : 'jobs')
  const [selected, pick] = useState(initial || '')
  const [panel, tab] = useState(['files', 'materials', 'terms'].includes(view) ? view : 'progress')
  const [modal, popup] = useState('')
  const [seed, fill] = useState('')
  const [query, search] = useState('')
  const [filter, show] = useState(board.jobs.find((j) => j.id === initial)?.archived ? '已归档' : '全部')
  const [detail, expand] = useState(!!initial)
  const all = board.jobs
  const offers = all.filter((j) => j.offer && !j.archived)
  const visible = all
    .filter((j) => {
      if (filter === '已归档' ? !j.archived : j.archived) return false
      if (filter === '待跟进' && (!j.next || closed(j.stage))) return false
      if (filter === '已结束' && !closed(j.stage)) return false
      if (groups.includes(filter) && (closed(j.stage) || groups[phase(j.stage)] !== filter)) return false
      return [j.company, j.title, j.channel, j.contact]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    })
    .sort((a, b) => {
      const time = (j) => (!closed(j.stage) && j.next?.at ? j.next.at : '9999')
      return time(a).localeCompare(time(b)) || b.updated - a.updated
    })
  const job = visible.find((j) => j.id === selected) || visible[0]
  useEffect(() => {
    const params = new URLSearchParams()
    if (area === 'jobs') {
      if (job && detail) params.set('job', job.id)
      if (panel !== 'progress') params.set('view', panel)
    } else params.set('view', area)
    window.history.replaceState(null, '', '/jobs' + (params.size ? '?' + params : ''))
  }, [job?.id, detail, area, panel])
  const linked = job?.links.map((link) => list.find((doc) => doc.id === link.id)).filter(Boolean) || []
  const doc = linked.find((d) => d.id === job?.primary) || linked[0]
  const end = job && closed(job.stage)
  const index = job ? stages.indexOf(job.stage) : 0
  function close() {
    popup('')
  }
  function focus(j, section = 'progress') {
    pick(j.id)
    expand(true)
    go('jobs')
    tab(section)
    if (!visible.includes(j)) {
      search('')
      show(j.archived ? '已归档' : '全部')
    }
  }
  async function save(next, docs = []) {
    await commit(saveJob(board, next), docs)
    close()
    pick(next.id)
    if (!job || next.id !== job.id) focus(next, 'files')
    if (next.archived !== job?.archived && next.id === job?.id) expand(false)
    if (next.stage !== job?.stage && next.id === job?.id && filter !== '全部' && filter !== '已归档')
      show('全部')
  }
  function harvest(title, detail) {
    const story = { id: crypto.randomUUID(), title, detail, kind: '工作成果' }
    return commit({
      ...board,
      stories: [story, ...board.stories],
      jobs: all.map((j) => (j === job ? { ...j, storyIds: [...j.storyIds, story.id] } : j)),
    })
  }
  function edition(next) {
    return save({ ...attach(job, next.id, true), primary: next.id }, [next]).then(() => tab('files'))
  }
  function coach(notes = '') {
    fill(notes)
    popup('coach')
  }
  const tools = {
    harvest,
    draft,
    board,
    list,
    job,
    linked,
    doc,
    commit,
    save,
    edition,
    open: (d, mode) => open(d, job, mode),
    status,
    login,
  }
  const active = all.filter((j) => !j.archived && !closed(j.stage))
  const due = active.filter((j) => j.next?.at && j.next.at.slice(0, 10) <= localTime().slice(0, 10))
  return (
    <div className={'career ' + (detail && job ? 'show-job' : '')}>
      <header className="career-top">
        <button className="career-brand" onClick={exit} title="返回编辑器">
          <img src="/mark.svg" alt="" /> <b>EasyResume</b>
        </button>
        <div className="career-links">
          <button
            aria-pressed={area === 'jobs'}
            onClick={() => {
              go('jobs')
              expand(false)
            }}
          >
            我的岗位
          </button>
          <button aria-pressed={area === 'stories'} onClick={() => go('stories')}>
            经历库
          </button>
          {offers.length > 1 && (
            <button aria-pressed={area === 'compare'} onClick={() => go('compare')}>
              Offer 对比
            </button>
          )}
        </div>
        <span className="flex" />
        <button title="求职数据备份" aria-label="求职数据备份" onClick={() => popup('backup')}>
          <Database />
        </button>
        <button className="soft return-editor" onClick={exit}>
          <FileText />
          简历编辑
        </button>
      </header>
      {area === 'stories' && (
        <div className="career-scroll">
          <div className="career-page">
            <Materials {...tools} job={null} />
          </div>
        </div>
      )}
      {area === 'compare' && (
        <div className="career-scroll">
          <div className="career-page">
            <h2>Offer 对比</h2>
            <p>人民币税前固定年薪，不含奖金、股权或一次性收入。包含谈薪中的条件，以书面约定为准。</p>
            <div className="story-grid">
              {offers.map((j) => (
                <article key={j.id}>
                  <small>{j.stage}</small>
                  <h3>
                    {j.company} · {j.title}
                  </h3>
                  <Terms job={j} />
                  <button className="textlink" onClick={() => focus(j, 'terms')}>
                    查看方案
                    <ArrowRight />
                  </button>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
      {area === 'jobs' && (
        <div className="career-split">
          {!!all.length && (
            <aside className="career-rail">
              <div className="career-rail-head">
                <div className="row">
                  <h3 className="flex">岗位列表</h3>
                  <button className="primary" onClick={() => popup('new')}>
                    <Plus />
                    新建岗位
                  </button>
                </div>
                {all.length > 0 && (
                  <>
                    <div className="row">
                      <div className="row career-find flex">
                        <Search />
                        <input
                          placeholder="搜索岗位、公司"
                          aria-label="搜索岗位"
                          value={query}
                          onChange={(e) => {
                            search(e.target.value)
                            pick('')
                          }}
                        />
                      </div>
                      <label className="find-stage">
                        <ListFilter />
                        <select
                          aria-label="筛选岗位"
                          value={filter}
                          onChange={(e) => {
                            show(e.target.value)
                            pick('')
                          }}
                        >
                          {['全部', '待跟进', ...groups, '已结束', '已归档'].map((text) => (
                            <option key={text}>{text}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="row career-stat">
                      <span className="flex">{active.length} 个进行中</span>
                      {due.length > 0 && (
                        <button
                          className="textlink"
                          onClick={() => {
                            show('待跟进')
                            pick('')
                            search('')
                          }}
                        >
                          {due.length} 个今日或逾期
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="career-list">
                {visible.map((j) => (
                  <button key={j.id} aria-pressed={j === job} onClick={() => focus(j)}>
                    <span className="row">
                      <b className="flex">{j.title}</b>
                      <span className={'stage-label ' + (closed(j.stage) ? 'ended' : '')}>{j.stage}</span>
                    </span>
                    <span>{j.company || '未填写公司'}</span>
                    {j.next && !closed(j.stage) && (
                      <span className="row rail-next">
                        <span className="flex">{j.next.task}</span>
                        <Timing at={j.next.at} />
                      </span>
                    )}
                  </button>
                ))}
                {!visible.length && all.length > 0 && (
                  <div className="career-void">
                    没有符合条件的岗位
                    <button
                      className="textlink"
                      onClick={() => {
                        show('全部')
                        search('')
                      }}
                    >
                      清除筛选
                    </button>
                  </div>
                )}
              </div>
              <div className="career-local">
                仅保存在此浏览器 ·{' '}
                <button className="textlink" onClick={() => popup('backup')}>
                  备份与恢复
                </button>
              </div>
            </aside>
          )}
          {!job ? (
            <div className="career-void first-job">
              <div className="career-illustration">
                <FileText />
                <BriefcaseBusiness />
                <MapPin />
              </div>
              <h2>{all.length ? '选一个岗位查看进度' : '从一个感兴趣的岗位开始'}</h2>
              <p>保存 JD 和简历，记录每轮面试，跟进到入职转正。</p>
              <div className="wrap">
                <button className="primary" onClick={() => popup('new')}>
                  <Plus />
                  新建岗位
                </button>
                <button className="soft" onClick={() => go('stories')}>
                  先整理经历
                </button>
              </div>
            </div>
          ) : (
            <main className="career-scroll career-detail" key={job.id}>
              <div className="career-page">
                <button className="back-to-jobs" onClick={() => expand(false)}>
                  <ChevronLeft />
                  岗位列表
                </button>
                <div className="career-heading">
                  <div className="company-mark">{(job.company || job.title).slice(0, 1)}</div>
                  <div className="flex">
                    <div className="wrap">
                      <h2>{job.title}</h2>
                      <span className="stage-label">{job.archived ? '已归档' : job.stage}</span>
                    </div>
                    <p>{[job.company, job.channel].filter(Boolean).join(' · ') || '尚未填写公司'}</p>
                  </div>
                  <div className="row heading-actions">
                    {!job.archived && (
                      <>
                        <button className="tint" onClick={() => coach()}>
                          <Sparkles />
                          AI 教练
                        </button>
                        <button className="primary" onClick={() => popup('advance')}>
                          <Plus />
                          记录进展
                        </button>
                      </>
                    )}
                    <details className="career-options">
                      <summary aria-label="岗位操作">
                        <Ellipsis />
                      </summary>
                      <div>
                        <button
                          onClick={(e) => {
                            e.currentTarget.closest('details').open = false
                            popup('edit')
                          }}
                        >
                          <Pencil />
                          编辑岗位
                        </button>
                        <button
                          onClick={() => {
                            save({ ...job, archived: !job.archived })
                          }}
                        >
                          {job.archived ? <ArchiveRestore /> : <Archive />}
                          {job.archived ? '恢复岗位' : '归档岗位'}
                        </button>
                        {job.archived && (
                          <button
                            className="danger"
                            onClick={async () => {
                              if (
                                !window.confirm(
                                  '永久删除该岗位、投递快照、所有进展和该岗位下的模拟面试？简历库与经历库中的内容会保留。',
                                )
                              )
                                return
                              await commit({ ...board, jobs: board.jobs.filter((j) => j.id !== job.id) })
                              expand(false)
                              show('全部')
                            }}
                          >
                            <Trash2 />
                            删除岗位
                          </button>
                        )}
                      </div>
                    </details>
                  </div>
                </div>
                {!end && (
                  <div className="career-path" aria-label="求职阶段">
                    {groups.map((name, i) => (
                      <div
                        key={name}
                        className={phase(job.stage) === i ? 'present' : phase(job.stage) > i ? 'past' : ''}
                      >
                        <i>{phase(job.stage) > i ? <Check /> : i + 1}</i>
                        <span>{name}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="career-tabs">
                  {[
                    ['progress', '进展'],
                    ['files', '简历与 JD'],
                    ['materials', '经历与奖励'],
                    ['terms', '薪酬与入职'],
                  ].map(([id, text]) => (
                    <button key={id} aria-pressed={panel === id} onClick={() => tab(id)}>
                      {text}
                    </button>
                  ))}
                </div>
                {panel === 'progress' && <Journey {...tools} popup={popup} tab={tab} coach={coach} />}
                {panel === 'files' && <CareerFiles {...tools} edit={() => popup('edit')} />}
                {panel === 'materials' && <Materials {...tools} />}
                {panel === 'terms' && (
                  <Employment {...tools} popup={popup} offers={offers} compare={() => go('compare')} />
                )}
              </div>
            </main>
          )}
        </div>
      )}
      {(modal === 'new' || modal === 'edit') && (
        <EditJob job={modal === 'edit' ? job : null} close={close} save={save} />
      )}
      {modal === 'backup' && <Transfer board={board} list={list} close={close} commit={commit} />}
      {modal === 'offer' && <Offer {...{ job, save, close }} />}
      {(modal === 'progress' || modal === 'advance') && (
        <Progress
          {...{ job, linked, save, close }}
          initial={modal === 'advance' && !end ? stages[index + 1] : job.stage}
        />
      )}
      {modal === 'coach' && <Coach {...tools} seed={seed} close={close} />}
      {modal === 'next' && (
        <Form
          title="安排下一步"
          close={close}
          submit={(fields) => {
            if (!fields.task.trim()) throw Error('请填写具体行动')
            return save({ ...job, next: fields })
          }}
        >
          <Input
            label="待办事项"
            name="task"
            required
            maxLength={900}
            value={job.next?.task}
            placeholder="例如 周五视频二面，准备增长案例"
          />
          <Input label="计划时间" name="at" type="datetime-local" value={job.next?.at} />
          <small>按本地时间排序。保存后可下载日历文件设置设备提醒。</small>
          {job.next && (
            <button type="button" className="danger" onClick={() => save({ ...job, next: null })}>
              移除安排
            </button>
          )}
        </Form>
      )}
    </div>
  )
}
