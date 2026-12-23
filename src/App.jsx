import { useState, useEffect, useRef, useMemo } from 'react'
import {
  ArrowDownToLine,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleUserRound,
  CloudCheck,
  Download,
  Eye,
  FileStack,
  FileText,
  FolderClosed,
  GraduationCap,
  History,
  LayoutGrid,
  ScanSearch,
  ListOrdered,
  Maximize,
  Menu,
  MessagesSquare,
  Minimize,
  Minus,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  Plus,
  Redo2,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  Trophy,
  Undo2,
  UserRound,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'
import { Career } from './Career.jsx'
import { PinJob } from './CareerForms.jsx'
import { attach, detach, saveJob } from './career.js'
import { Assistant } from './Assistant.jsx'
import { api, silentLogin } from './api.js'
import { Editor } from './Editor.jsx'
import { Practice } from './Practice.jsx'
import { Dialogs, Style } from './Dialogs.jsx'
import { Canvas, Reading } from './Canvas.jsx'
import { createDoc, hasContent, sections, normalize } from './model.js'
import { compact, layout } from './layout.js'
import { store, remove, activate, saveCareer } from './storage.js'

const icons = {
  personalInfo: UserRound,
  workExperiences: BriefcaseBusiness,
  education: GraduationCap,
  projects: FolderClosed,
  advantages: FileText,
  tags: Zap,
  honors: Trophy,
  careerObjective: Target,
  reusableCapabilities: Star,
  custom: FileStack,
}
function firstModal() {
  if (location.search.includes('login=failed')) return 'settings'
  if (location.pathname === '/templates') return 'templates'
  if (location.pathname === '/resumes') return 'library'
  return ''
}
const start = { key: 'advantages', index: 0 }
export default function App({ library }) {
  const [doc, setDoc] = useState(library.active)
  const [records, setRecords] = useState(library.list)
  const [board, setBoard] = useState(library.career)
  const [binding, bind] = useState(() => new URLSearchParams(location.search).get('job'))
  const [hub, enter] = useState(() =>
    location.pathname === '/jobs' ||
    (location.pathname === '/' && library.career.jobs.length && !location.search)
      ? { initial: binding, view: new URLSearchParams(location.search).get('view') || '' }
      : null,
  )
  const [seed, prefill] = useState('')
  const [pinning, setPin] = useState(null)
  const job = board.jobs.find((j) => j.id === binding && j.links.some((link) => link.id === doc.id))
  const scoped = job ? { ...doc, jd: job.jd } : doc
  const [saved, saveState] = useState('已保存至本机')
  const [modal, open] = useState(firstModal)
  const [message, tell] = useState(
    location.search.includes('login=failed')
      ? '登录未完成，请再试一次'
      : library.failed
        ? '部分旧版记录无法读取，原始数据已保留。请导入备份。'
        : '',
  )
  const [preview, previewMode] = useState(false)
  const [zoom, scale] = useState(0)
  const [reading, readMode] = useState(true)
  const [context, setContext] = useState(start)
  const [target, focus] = useState(null)
  const [editing, setEditing] = useState(false)
  const [styling, styleMode] = useState(false)
  const [tab, setTab] = useState('write')
  const [nav, setNav] = useState(false)
  const [left, collapse] = useState(false)
  const [right, hide] = useState(false)
  const [mobile, showMobile] = useState(false)
  const [status, setStatus] = useState(null)
  const history = useRef({ past: [], future: [], time: 0 })
  const timer = useRef(null)
  const version = useRef(0)
  const pending = useRef(null)
  useEffect(() => {
    if (hub) return
    if (!nav && (!mobile || !matchMedia('(max-width: 880px)').matches)) return
    const panel = document.querySelector(nav ? '.sidebar' : '.right-panel')
    const before = document.activeElement
    const controls = () =>
      Array.from(panel.querySelectorAll('button:not(:disabled),textarea,select,input'))
        .filter((el) => el instanceof HTMLElement)
        .filter((el) => el.getClientRects().length)
    controls()[0]?.focus()
    function trap(e) {
      if (modal || e.key !== 'Tab') return
      const list = controls()
      const outside = !panel.contains(document.activeElement)
      if (outside || document.activeElement === (e.shiftKey ? list[0] : list.at(-1))) {
        e.preventDefault()
        const target = e.shiftKey ? list.at(-1) : list[0]
        target?.focus()
      }
    }
    document.addEventListener('keydown', trap)
    return () => {
      document.removeEventListener('keydown', trap)
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [nav, mobile, modal, hub])
  const pages = useMemo(() => layout(doc), [doc])
  const list = [doc, ...records.filter((d) => d.id !== doc.id)]
  function notify(text) {
    clearTimeout(timer.current)
    tell(text)
    timer.current = setTimeout(() => tell(''), 3800)
  }
  async function reload() {
    const next = await api('status').catch(() => null)
    setStatus(next)
    return next
  }
  useEffect(() => {
    sessionStorage.removeItem('studio-seat')
    let cancel
    reload().then((state) => {
      if (window.top === window && state?.login && !state.seat && !sessionStorage.getItem('signed-out')) {
        cancel = silentLogin(reload)
      }
    })
    window.addEventListener('resume-usage', reload)
    const onPop = () => open(firstModal())
    window.addEventListener('popstate', onPop)
    return () => {
      cancel?.()
      window.removeEventListener('resume-usage', reload)
      window.removeEventListener('popstate', onPop)
    }
  }, [])
  useEffect(() => {
    function keep() {
      const item = pending.current
      if (item)
        sessionStorage.setItem(
          'pending-resume',
          JSON.stringify({ ...item, doc: { ...item.doc, versions: [] } }),
        )
    }
    window.addEventListener('pagehide', keep)
    return () => window.removeEventListener('pagehide', keep)
  }, [])
  function persist(value, base) {
    const next = { ...value, revision: crypto.randomUUID() }
    const request = { doc: next, base }
    pending.current = request
    setDoc(next)
    saveState('正在保存')
    store(next, base)
      .then((result) => {
        if (pending.current !== request) return
        if (result?.conflict) {
          const copy = createDoc({ ...next, name: next.name + ' · 并行编辑副本' })
          setRecords((items) => [
            ...(result.current ? [result.current] : []),
            ...items.filter((item) => item.id !== next.id),
          ])
          history.current = { past: [], future: [], time: 0 }
          persist(copy)
          notify('其他页面已更改这份简历，本次修改已另存副本')
          return
        }
        pending.current = null
        saveState('已保存至本机')
      })
      .catch(() => {
        if (pending.current === request) saveState('保存失败 · 点击重试')
      })
  }
  useEffect(() => {
    if (hub) return
    const url =
      modal === 'templates'
        ? '/templates'
        : modal === 'library'
          ? '/resumes'
          : '/editor/' + doc.id + (job ? '?job=' + job.id : '')
    window.history.replaceState(null, '', url)
  }, [doc.id, modal, hub, job?.id])
  function show(id) {
    setNav(false)
    open(id)
  }
  function select(next, bound = null, stored = false) {
    if (saved.includes('失败') && !window.confirm('当前修改未保存，确定离开吗？')) return
    prefill('')
    bind(
      bound?.id ||
        board.jobs.find((j) => j.links.some((link) => link.id === next.id && link.exclusive))?.id ||
        '',
    )
    setRecords([next, ...list.filter((r) => r.id !== next.id)])
    if (stored || list.some((r) => r.id === next.id)) {
      activate(next.id)
      setDoc(next)
    } else persist(next)
    history.current = { past: [], future: [], time: 0 }
    version.current = 0
    setEditing(false)
    styleMode(false)
    show('')
    setTab('write')
    setContext(start)
    scale(0)
    showMobile(false)
    previewMode(false)
    hide(false)
  }
  async function commit(next, docs = [], association = null) {
    try {
      const updated = await saveCareer(next, docs, association)
      setBoard(updated)
      if (docs.length) setRecords((items) => [...docs, ...items])
    } catch (e) {
      window.alert('未能保存求职数据。' + e.message)
      throw e
    }
  }
  function pin(value, report = null) {
    setPin({ doc: value, report })
  }
  function workspace(initial = job?.id, view = '') {
    prefill('')
    setPin(null)
    show('')
    back()
    enter({ initial, view })
  }
  function fromJob(value, selectedJob, mode) {
    enter(null)
    select(value, selectedJob)
    if (mode === 'practice') show('practice')
    if (mode === 'match') {
      assistant('match')
      show('interview')
    }
  }
  async function copy(value) {
    if (!job) {
      select(value)
      return true
    }
    const next = { ...attach(job, value.id, true), primary: value.id }
    const record = { ...value, jd: job.jd }
    await commit(saveJob(board, next), [record])
    select(record, next, true)
    return true
  }
  const career = {
    job,
    pin,
    back: () => workspace(job?.id, 'files'),
    storeBenchmark: (benchmark) => commit(saveJob(board, { ...job, benchmark, benchmarkJD: job.jd })),
  }
  async function drop(id) {
    if (board.jobs.some((j) => j.links.some((l) => l.id === id))) {
      await commit({ ...board, jobs: board.jobs.map((j) => detach(j, id)) })
    }
    const rest = list.filter((r) => r.id !== id)
    const next = id === doc.id ? rest[0] || createDoc() : doc
    if (id === doc.id) select(next)
    setRecords(rest.length ? rest : [next])
    await remove(id)
    notify('已删除简历')
  }
  function change(mutate, label) {
    const now = Date.now()
    const next = { ...doc, data: structuredClone(doc.data), style: structuredClone(doc.style), updated: now }
    const stack = history.current
    if (label || !stack.past.length || now - stack.time > 650) {
      stack.past = [...stack.past.slice(-49), doc]
    }
    stack.time = label ? 0 : now
    stack.future = []
    if (label || now - version.current > 60000) {
      next.versions = [
        { snap: normalize(doc), label: label || '自动存档', time: now },
        ...doc.versions,
      ].slice(0, 20)
      version.current = now
    }
    mutate(next)
    persist(next, doc.revision || doc.updated)
  }
  function undo(forward = false) {
    const stack = history.current
    const source = forward ? stack.future : stack.past
    const dest = forward ? stack.past : stack.future
    if (!source.length) return
    dest.push(doc)
    stack.time = 0
    persist({ ...source.pop(), versions: doc.versions, updated: Date.now() }, doc.revision || doc.updated)
  }
  function edit(key, index = 0) {
    tell('')
    const value = { key, index }
    show('')
    setContext(value)
    focus(value)
    styleMode(false)
    setEditing(true)
    setNav(false)
    showMobile(true)
    hide(false)
  }
  function assistant(view = tab) {
    tell('')
    show('')
    setEditing(false)
    styleMode(false)
    setTab(view)
    hide(false)
    showMobile(true)
  }
  function fit() {
    if (pages.length === 1) return notify('当前内容已经在一页内')
    const style = compact(doc)
    if (!style) return notify('保留可读字号仍超过一页，建议精简内容。未删除任何文字。')
    change((d) => (d.style = style), '一页优化前')
    notify('已压缩为一页，内容保持完整')
  }
  function back() {
    setEditing(false)
    styleMode(false)
    showMobile(false)
  }
  function togglePreview() {
    scale(0)
    showMobile(false)
    previewMode(!preview)
  }
  useEffect(() => {
    function keydown(e) {
      if (hub || pinning || modal || e.isComposing) return
      if (e.key === 'Escape') {
        if (preview) togglePreview()
        else if (nav) setNav(false)
        else back()
        return
      }
      if (!e.metaKey && !e.ctrlKey) return
      if (e.key === 's') {
        e.preventDefault()
        change(() => {}, '手动存档')
        notify('已创建历史版本')
      }
      if (e.key === 'p') {
        e.preventDefault()
        show('export')
      }
      if (e.key.toLowerCase() === 'z' && !['TEXTAREA', 'INPUT'].includes(e.target.tagName)) {
        e.preventDefault()
        undo(e.shiftKey)
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  if (hub)
    return (
      <Career
        board={board}
        list={list}
        commit={commit}
        open={fromJob}
        draft={(text) => {
          prefill(text)
          bind('')
          enter(null)
          assistant('draft')
        }}
        exit={() => enter(null)}
        status={status}
        login={() => {
          enter(null)
          show('settings')
        }}
        {...hub}
      />
    )
  const active = [
    'personalInfo',
    ...doc.data.sectionOrder.filter(
      (k) =>
        hasContent(doc.data, k) ||
        context.key === k ||
        ['advantages', 'workExperiences', 'projects', 'education', 'tags'].includes(k),
    ),
  ]
  const selected = editing ? context.key + '-' + context.index : ''
  return (
    <div
      className={[
        'studio',
        left ? 'left-off' : '',
        right ? 'right-off' : '',
        preview ? 'preview' : '',
        mobile ? 'show-panel' : '',
        nav ? 'show-nav' : '',
      ].join(' ')}
    >
      {nav && <button aria-label="关闭侧边栏" className="shade" onClick={() => setNav(false)} />}
      <aside className="sidebar">
        <div className="logo">
          <img src="/mark.svg" alt="" />
          EasyResume
          <button className="mobile-only" aria-label="关闭导航" onClick={() => setNav(false)}>
            <X />
          </button>
        </div>
        <nav>
          <button className="career-entry" onClick={() => workspace()}>
            <BriefcaseBusiness />
            我的岗位
            <span className="flex" />
            <span className="count">{board.jobs.filter((j) => !j.archived).length}</span>
          </button>
          <button onClick={() => show('library')}>
            <FileStack />
            我的简历
            <span className="flex" />
            <span className="count">{list.length}</span>
          </button>
          <button onClick={() => show('templates')}>
            <LayoutGrid />
            模板中心
          </button>
          <button
            onClick={() => {
              setNav(false)
              previewMode(false)
              assistant('match')
            }}
          >
            <ScanSearch />
            JD 岗位分析
          </button>
          <button onClick={() => show('practice')}>
            <MessagesSquare />
            模拟面试
          </button>
          {(status?.team || !status?.login) && (
            <button onClick={() => show('team')}>
              <Building2 />
              顾问工作台
            </button>
          )}
        </nav>
        <div className="outline-label">
          简历大纲
          <span className="flex" />
          <button title="管理简历模块" onClick={() => show('outline')}>
            <SlidersHorizontal />
          </button>
        </div>
        <nav className="outline">
          {active.map((k) => {
            const Icon = icons[k]
            return (
              <button key={k} className={context.key === k ? 'active' : ''} onClick={() => edit(k)}>
                <Icon />
                {sections[k]}
                <span className="flex" />
                {doc.style.hidden.includes(k) ? '隐藏' : context.key === k ? <i /> : null}
              </button>
            )
          })}
          <button className="add-section" onClick={() => show('outline')}>
            <Plus />
            添加模块
          </button>
        </nav>
        <div className="side-bottom">
          <button className="create" onClick={() => show('templates')}>
            <Plus />
            新建简历
          </button>
          <button className="workspace" onClick={() => show('settings')}>
            <span className="avatar">{status?.seat?.name?.[0] || <CircleUserRound />}</span>
            <div>
              <span>{status?.seat?.name || (status?.login ? '登录清扬账号' : '个人工作区')}</span>
              <small>
                {status?.expired
                  ? '套餐已到期'
                  : status?.plans?.[status.plan]?.name || (status?.login ? '账号与套餐' : '本地存储')}
              </small>
            </div>
            <span className="flex" />
            <Settings />
          </button>
        </div>
      </aside>
      <div className="desk">
        <header className="topbar">
          {!preview ? (
            <>
              <button title="切换导航" className="desktop-nav" onClick={() => collapse(!left)}>
                {left ? <PanelLeftOpen /> : <PanelLeftClose />}
              </button>
              <button className="mobile-only" title="菜单" onClick={() => setNav(true)}>
                <Menu />
              </button>
              <span className="divide" />
              <button className="filename" title="重命名简历" onClick={() => show('rename')}>
                <b>{doc.name}</b>
                <ChevronDown />
              </button>
              {job && (
                <button className="job-badge tint" onClick={career.back} title="返回岗位">
                  <BriefcaseBusiness />
                  <span>{job.company || job.title}</span>
                </button>
              )}
              <button
                className={'saved ' + (saved.includes('失败') ? 'failed' : '')}
                onClick={() =>
                  pending.current ? persist(doc, pending.current.base) : notify('已保存到此浏览器')
                }
              >
                <CloudCheck />
                {saved}
              </button>
            </>
          ) : (
            <button onClick={togglePreview}>
              <ChevronLeft />
              返回编辑
            </button>
          )}
          <span className="flex" />
          {!preview && (
            <>
              <div className="undo-group">
                <button title="撤销" onClick={() => undo()} disabled={!history.current.past.length}>
                  <Undo2 />
                </button>
                <button title="重做" onClick={() => undo(true)} disabled={!history.current.future.length}>
                  <Redo2 />
                </button>
                <button title="历史版本" onClick={() => show('history')}>
                  <History />
                </button>
              </div>
              <span className="divide" />
              <button className="preview-btn" title="预览" onClick={togglePreview}>
                <Eye />
                <span>预览</span>
              </button>
            </>
          )}
          <button className="primary export" onClick={() => show('export')}>
            <Download />
            导出<span>简历</span>
          </button>
          {!preview && (
            <button className="toggle-right" title="切换编辑面板" onClick={() => hide(!right)}>
              {right ? <PanelRightOpen /> : <PanelRightClose />}
            </button>
          )}
        </header>
        <div className="body">
          <main className="stage">
            <div className="tools">
              {preview && (
                <button className="reading-toggle" onClick={() => readMode(!reading)}>
                  {reading ? '查看 A4 排版' : '切换舒适阅读'}
                </button>
              )}
              {!preview && (
                <>
                  <button
                    onClick={() => {
                      styleMode(true)
                      setEditing(false)
                      hide(false)
                      showMobile(true)
                    }}
                  >
                    <Palette />
                    排版样式
                  </button>
                  <button title="自动收紧间距和字号" onClick={fit}>
                    <WandSparkles />
                    一页优化
                  </button>
                  <button className="mobile-only" title="历史版本" onClick={() => show('history')}>
                    <History />
                  </button>
                  <span className="divide" />
                </>
              )}
              <button
                title="缩小"
                className="zoom-step"
                onClick={() => scale(Math.max(40, (zoom || 100) - 10))}
              >
                <Minus />
              </button>
              <button
                title="适应窗口"
                onClick={() => {
                  readMode(false)
                  scale(zoom ? 0 : 100)
                }}
              >
                {zoom ? zoom + '%' : '自适应'}
                {zoom ? <Minimize /> : <Maximize />}
              </button>
              <button
                title="放大"
                className="zoom-step"
                onClick={() => scale(Math.min(160, (zoom || 100) + 10))}
              >
                <Plus />
              </button>
              <span className="divide" />
              <span className="sheet-count">{pages.length} 页</span>
            </div>
            {preview && reading && <Reading pages={pages} />}
            <Canvas key={doc.id} {...{ pages, zoom, edit, selected, preview, focusId: target }} />
            {!preview && (
              <div className="mobile-actions">
                <button onClick={() => workspace()}>
                  <BriefcaseBusiness />
                  岗位
                </button>
                <button onClick={() => setNav(true)}>
                  <ListOrdered />
                  大纲
                </button>
                <button onClick={() => edit(context.key, context.index)}>
                  <PenLine />
                  编辑
                </button>
                <button className="primary" onClick={() => assistant()}>
                  <Sparkles />
                  AI 助手
                </button>
              </div>
            )}
          </main>
          <aside className="right-panel">
            <button aria-label="收起面板" className="panel-close" onClick={back}>
              <ArrowDownToLine />
            </button>
            {styling && (
              <>
                <div className="panel-title">
                  <Palette size={18} />
                  <b>排版样式</b>
                  <span className="flex" />
                  <button className="tint" onClick={back}>
                    <Check />
                    完成
                  </button>
                </div>
                <div className="panel-scroll">
                  <Style doc={doc} change={change} />
                </div>
              </>
            )}
            {editing && (
              <Editor
                key={selected}
                {...{ doc, change, edit, back, notify }}
                section={context.key}
                index={context.index}
                ask={() => assistant('write')}
                show={() => show('outline')}
              />
            )}
            <div className="assistant-host" hidden={editing || styling}>
              <Assistant
                key={doc.id + (job?.id || '')}
                seed={seed}
                {...{
                  doc: scoped,
                  career,
                  context,
                  setContext,
                  edit,
                  change,
                  show,
                  modal,
                  status,
                  tab,
                  setTab,
                  notify,
                }}
                add={copy}
              />
            </div>
          </aside>
        </div>
      </div>
      {modal === 'practice' && (
        <Practice {...{ job, doc: scoped, change, show, status, notify }} add={copy} />
      )}
      {modal && modal !== 'interview' && modal !== 'practice' && (
        <Dialogs
          key={modal}
          {...{ modal, show, doc, list, change, select, drop, notify, edit, reload, status, board, pin }}
          add={select}
          aiDraft={() => assistant('draft')}
          restore={(v) => {
            change((d) => Object.assign(d, structuredClone(v.snap)), '恢复前')
            back()
            show('')
            notify('已恢复到选定版本')
          }}
        />
      )}
      {pinning && (
        <PinJob
          board={board}
          {...pinning}
          close={() => setPin(null)}
          save={async (next, docs = []) => {
            await commit(saveJob(board, next), docs, {
              job: next.id,
              doc: pinning.doc.id,
              report: pinning.report,
            })
            workspace(next.id, 'files')
          }}
        />
      )}
      {message && (
        <button className="toast" role="status" onClick={() => tell('')}>
          <Check />
          {message}
          <X />
        </button>
      )}
    </div>
  )
}
