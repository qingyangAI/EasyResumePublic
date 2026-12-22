import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FilePlus2,
  FileText,
  History,
  LoaderCircle,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sheet,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { createDoc, sections, hasContent, defaultStyle } from './model.js'
import { backup, readFile } from './storage.js'
import { Field } from './Editor.jsx'
import { api } from './Assistant.jsx'
import { JobTemplates } from './utils/templates.js'
import { layout } from './layout.js'

const titles = {
  library: '我的简历',
  templates: '新建简历',
  history: '历史版本',
  style: '排版与样式',
  outline: '管理简历模块',
  export: '导出简历',
  settings: 'AI 与工作区设置',
  team: '顾问工作台',
  rename: '简历名称',
}
export function Modal({ close, title, large, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      className={large ? 'large' : ''}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-body">
        <div className="panel-title">
          <b>{title}</b>
          <span className="flex" />
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-inner">{children}</div>
      </div>
    </dialog>
  )
}
function Team({ doc, status, add, change, show, notify }) {
  const [reviews, setReviews] = useState([])
  const [pending, setPending] = useState(false)
  const [comment, setComment] = useState('')
  const [active, activate] = useState('')
  const [error, setError] = useState('')
  const [remove, setRemove] = useState('')
  async function load(body) {
    setPending(true)
    setError('')
    try {
      const result = await api('team', body)
      setReviews(result.entries)
      if (body) {
        notify('团队记录已更新')
        setComment('')
        setRemove('')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setPending(false)
    }
  }
  useEffect(() => {
    if (status?.team) load()
  }, [status])
  return (
    <>
      <div className="subbox form">
        <b>当前档案 · {doc.name}</b>
        <label className="field">
          <span>跟进状态</span>
          <select value={doc.stage} onChange={(e) => change((d) => (d.stage = e.target.value))}>
            {['草稿', '待审阅', '需修改', '已定稿', '已投递'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <Field
          name="私人跟进笔记 · 不进入 PDF 和团队审阅"
          large
          rows={3}
          value={doc.note}
          change={(v) => change((d) => (d.note = v))}
        />
        <Field
          name="交付页脚 · 机构或顾问名称"
          value={doc.style.brand}
          change={(v) => change((d) => (d.style.brand = v.slice(0, 42)))}
        />
        <button className="soft" onClick={() => show('export')}>
          制作脱敏 PDF
          <ChevronRight />
        </button>
      </div>
      {!status?.team ? (
        <>
          <h3>多人审阅</h3>
          <p>连接企业服务后，可以在机构内共享快照、批注和另存副本。当前档案仅在本机。</p>
          <button className="soft" onClick={() => show('settings')}>
            连接机构席位
          </button>
        </>
      ) : (
        <>
          <div className="row">
            <h3>{status.seat.org} · 团队审阅</h3>
            <span className="flex" />
            <button disabled={pending} onClick={() => load()}>
              刷新
            </button>
          </div>
          {status.seat.role !== 'reviewer' && (
            <>
              <p>
                发布将向机构内所有成员共享整份简历和岗位描述，包含联系方式、照片和隐藏字段。请先确认候选人授权。
              </p>
              <button
                className="primary"
                disabled={pending}
                onClick={() => load({ action: 'publish', doc: { ...doc, versions: [], note: '' } })}
              >
                发布当前快照到机构
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          {!pending && !reviews.length && <p>机构内暂无审阅记录。</p>}
          {reviews.map((r) => (
            <div className="review subbox" key={r.id}>
              <b>{r.doc.name}</b>
              <small>
                {r.author} · {new Date(r.created).toLocaleString()}
              </small>
              <div className="row wrap">
                <button className="soft" onClick={() => add(createDoc(r.doc))}>
                  另存到本机并查看
                </button>
                <button
                  onClick={() => {
                    activate(r.id)
                    setComment('')
                  }}
                >
                  批注 ({r.comments.length})
                </button>
                {status.seat.role === 'admin' && (
                  <button
                    className="danger"
                    onClick={() => (remove === r.id ? load({ action: 'remove', id: r.id }) : setRemove(r.id))}
                  >
                    {remove === r.id ? '确认撤回' : '撤回'}
                  </button>
                )}
              </div>
              {active === r.id && (
                <>
                  {r.comments.map((c, i) => (
                    <p key={i}>
                      <b>{c.name}</b> {c.comment}
                    </p>
                  ))}
                  <Field name="审阅意见" large rows={2} value={comment} change={setComment} />
                  <button
                    className="primary"
                    disabled={pending || !comment.trim()}
                    onClick={() => load({ action: 'feedback', comment, id: r.id })}
                  >
                    提交批注
                  </button>
                </>
              )}
            </div>
          ))}
        </>
      )}
    </>
  )
}
export function Style({ doc, change }) {
  const s = doc.style
  return (
    <div className="form">
      <div className="theme-grid">
        {[
          ['modern', '现代'],
          ['editorial', '杂志'],
          ['minimal', '极简'],
        ].map(([key, name]) => (
          <button
            key={key}
            className={s.theme === key ? 'chosen' : ''}
            onClick={() => change((d) => (d.style.theme = key))}
          >
            <div className={'miniature ' + key} style={{ color: s.color }}>
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            {name}
          </button>
        ))}
      </div>
      <b>强调色</b>
      <div className="wrap">
        {['#4f51b5', '#087968', '#1956ac', '#9d473d', '#906423', '#252a35'].map((color) => (
          <button
            className="swatch"
            key={color}
            style={{ background: color }}
            aria-label={'强调色 ' + color}
            onClick={() =>
              change((d) => {
                d.style.color = color
                if (d.style.theme === 'minimal') d.style.theme = 'modern'
              })
            }
          >
            {s.color === color && <Check />}
          </button>
        ))}
      </div>
      {[
        ['size', '正文字号', 12, 19, 1],
        ['spacing', '正文行距', 1.2, 2, 0.05],
        ['margin', '页面边距', 32, 80, 2],
      ].map(([key, name, min, max, step]) => (
        <label className="field" key={key}>
          <span>
            {name} {s[key]}
          </span>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={s[key]}
            onChange={(e) => change((d) => (d.style[key] = Number(e.target.value)))}
          />
        </label>
      ))}
      <button
        className="soft"
        onClick={() =>
          change((d) => (d.style = { ...defaultStyle, brand: s.brand, photo: s.photo, hidden: s.hidden }))
        }
      >
        <RotateCcw />
        恢复默认排版
      </button>
    </div>
  )
}
export function Dialogs({
  modal,
  show,
  doc,
  list,
  change,
  select,
  add,
  drop,
  notify,
  edit,
  aiDraft,
  reload,
  status,
  restore,
}) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('全部')
  const [password, setPassword] = useState('')
  const [warning, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const [anon, mask] = useState(false)
  const [remove, setRemove] = useState('')
  const [name, setName] = useState(doc.name)
  const close = () => show('')
  const templates = Object.entries(JobTemplates)
  const matches = list.filter(
    (r) =>
      [r.name, r.data.personalInfo.name, r.data.personalInfo.title]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === '全部' || r.stage === filter),
  )
  async function run(action) {
    if (busy) return
    setBusy(true)
    warn('')
    try {
      await action()
    } catch (e) {
      warn(
        e.name === 'ZodError' || e instanceof SyntaxError
          ? '简历结构不正确，请使用 EasyResume 备份文件。'
          : e.message || '操作未完成，请重试',
      )
    } finally {
      setBusy(false)
    }
  }
  const importButton = (
    <label className="pick">
      <Upload />
      导入文件
      <input
        hidden
        type="file"
        accept=".json,.xlsx"
        onChange={(e) => {
          const file = e.target.files[0]
          e.target.value = ''
          if (file) run(async () => add(await readFile(file)))
        }}
      />
    </label>
  )
  async function pdf() {
    const { download } = await import('./pdf.js')
    const data = { ...doc, style: { ...doc.style, anonymous: anon } }
    await download(layout(data), anon ? '候选人简历' : doc.name)
    close()
    notify('已生成 PDF')
  }
  return (
    <Modal title={titles[modal]} close={close} large={['library', 'templates', 'team'].includes(modal)}>
      {warning && (
        <div className="notice" role="alert">
          {warning}
        </div>
      )}
      {busy && (
        <p className="row">
          <LoaderCircle className="spin" />
          正在处理，请稍候…
        </p>
      )}
      {modal === 'rename' && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            change((d) => (d.name = name.trim()))
            close()
          }}
        >
          <Field name="文件名称" value={name} change={setName} />
          <button className="primary" disabled={!name.trim() || name.length > 100}>
            保存名称
          </button>
        </form>
      )}
      {modal === 'templates' && (
        <>
          <div className="row wrap">
            <button className="primary" onClick={aiDraft}>
              <FilePlus2 />
              AI 起草
            </button>
            <button className="soft" onClick={() => add(createDoc())}>
              <Plus />
              空白简历
            </button>
            {importButton}
          </div>
          <p>
            可导入旧版 JSON 或 Excel。Word 和 PDF 请在 AI
            起草里导入。也可以选择岗位内容模板，再替换为你的真实经历。
          </p>
          <div className="wrap">
            {['全部', ...new Set(templates.map((t) => t[1].category))].map((k) => (
              <button key={k} className={filter === k ? 'tint' : 'soft'} onClick={() => setFilter(k)}>
                {k}
              </button>
            ))}
          </div>
          <div className="grid-cards">
            {templates
              .filter((t) => filter === '全部' || t[1].category === filter)
              .map(([key, t]) => (
                <button
                  className="issue"
                  key={key}
                  onClick={() => add(createDoc({ name: t.name, data: { ...t.data(), sectionOrder: [] } }))}
                >
                  <b>
                    {t.name}
                    <Plus />
                  </b>
                  <span>{t.description}</span>
                </button>
              ))}
          </div>
        </>
      )}
      {modal === 'library' && (
        <>
          <div className="row wrap">
            <div className="row search">
              <Search />
              <input
                type="search"
                aria-label="搜索简历"
                value={query}
                placeholder="搜索姓名或岗位"
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select aria-label="筛选进度" value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['全部', '草稿', '待审阅', '需修改', '已定稿', '已投递'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {importButton}
            <button className="primary" onClick={() => show('templates')}>
              <Plus />
              新建
            </button>
          </div>
          <p>保存于此浏览器。更换设备前，请导出 JSON 备份。</p>
          {!matches.length && <p>没有找到匹配的简历。</p>}
          {matches.map((r) => (
            <div className="file-row" key={r.id}>
              <button onClick={() => select(r)} className="flex">
                <FileText />
                <div>
                  <b>{r.name}</b>
                  <small>
                    {r.data.personalInfo.name} {r.stage} · {new Date(r.updated).toLocaleDateString()}
                  </small>
                </div>
              </button>
              <button title="复制简历" onClick={() => add(createDoc({ ...r, name: r.name + ' 副本' }))}>
                <Copy />
              </button>
              <button title="备份简历" onClick={() => backup(r)}>
                <Download />
              </button>
              <button
                title="删除简历"
                className="danger"
                onClick={() => (remove === r.id ? drop(r.id) : setRemove(r.id))}
              >
                {remove === r.id ? '确认删除' : <Trash2 />}
              </button>
            </div>
          ))}
        </>
      )}
      {modal === 'outline' &&
        doc.data.sectionOrder.map((key, i, list) => (
          <div className="file-row" key={key}>
            <button className="flex" onClick={() => edit(key, 0)}>
              {sections[key]}
              {!hasContent(doc.data, key) && <small>未填写</small>}
            </button>
            {[-1, 1].map((dir) => (
              <button
                title={dir < 0 ? '上移' : '下移'}
                key={dir}
                disabled={!list[i + dir]}
                onClick={() =>
                  change((d) => {
                    const order = d.data.sectionOrder
                    order.splice(i + dir, 0, ...order.splice(i, 1))
                  })
                }
              >
                {dir < 0 ? <ArrowUp /> : <ArrowDown />}
              </button>
            ))}
            <button
              title="切换模块显示"
              onClick={() =>
                change((d) => {
                  d.style.hidden = d.style.hidden.includes(key)
                    ? d.style.hidden.filter((k) => k !== key)
                    : [...d.style.hidden, key]
                })
              }
            >
              {doc.style.hidden.includes(key) ? <EyeOff /> : <Eye />}
            </button>
          </div>
        ))}
      {modal === 'history' && (
        <>
          <p>保留最近 20 个版本，恢复时会先保存当前内容。</p>
          <button
            className="soft"
            onClick={() => {
              change(() => {}, '手动存档')
              notify('已存档')
            }}
          >
            <History />
            保存当前版本
          </button>
          {doc.versions.map((version, i) => (
            <div key={i} className="file-row">
              <div className="flex">
                <b>{version.label}</b>
                <small>{new Date(version.time).toLocaleString()}</small>
              </div>
              <button onClick={() => restore(version)}>
                <RotateCcw />
                恢复
              </button>
            </div>
          ))}
        </>
      )}

      {modal === 'export' && (
        <div className="form">
          <label className="row">
            <input type="checkbox" checked={anon} onChange={(e) => mask(e.target.checked)} />
            PDF 和 Word 隐去姓名、照片、联系方式与个人链接
          </label>
          {anon && (
            <div className="notice">
              仅遮盖个人信息栏，正文、机构页脚可能含身份信息，请先核对。备份文件仍保留原文。
            </div>
          )}
          <button disabled={busy} className="primary" onClick={() => run(pdf)}>
            <Download />
            下载 PDF
          </button>
          <button
            disabled={busy}
            className="soft"
            onClick={() =>
              run(async () => {
                const { word } = await import('./documents.js')
                await word(doc, anon)
              })
            }
          >
            <FileText />
            可编辑 Word 文档
          </button>
          <button
            disabled={anon}
            className="soft"
            onClick={() => {
              close()
              setTimeout(() => window.print(), 180)
            }}
          >
            <Printer />
            打印 / 另存为 PDF
          </button>
          <button className="soft" onClick={() => backup(doc)}>
            <FileJson />
            JSON 完整备份
          </button>
          <button
            className="soft"
            onClick={() =>
              run(async () => {
                const { ExportResumeExcel } = await import('./utils/excel.js')
                if (!(await ExportResumeExcel(doc.data))) throw Error('表格导出失败')
              })
            }
          >
            <Sheet />
            Excel 内容表格
          </button>
          <small>JSON 包含当前内容、私人笔记、岗位描述和样式，不含版本历史。Excel 仅导出结构化字段。</small>
        </div>
      )}
      {modal === 'settings' && (
        <div className="form">
          <b>{status?.configured && status.allowed ? '已连接 · ' + status.model : 'AI 尚未连接'}</b>
          <p>
            {status?.remote ? 'AI 请求将发送到管理员指定的云端模型。' : '本地服务通过 Ollama 处理 AI 请求。'}{' '}
            分段改写会使用正文、岗位描述与指令。整份起草只发送你输入的材料。请先移除敏感信息。
          </p>
          {status?.remote && !status.allowed && (
            <small>可免费编辑、保存和导出。使用 AI 或参与团队审阅，请填写工作区访问码。</small>
          )}
          <strong>{status?.seat ? status.seat.org + ' · ' + status.seat.name : '个人工作区'}</strong>
          {status?.seat && (
            <small>
              有效期至 {status.seat.expires} · 本月 AI 已用 {status.used} / {status.seat.monthly} 次
            </small>
          )}
          <label className="field">
            <span>工作区访问码 · 仅本次标签页有效</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="row">
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  if (password.trim()) sessionStorage.setItem('studio-seat', password.trim())
                  const state = await reload()
                  if (!state?.allowed) throw Error('请检查访问码或有效期')
                  if (!state.configured && !state.team) throw Error('模型尚未启动，请检查模型服务')
                  close()
                  notify('已连接 ' + state.model)
                })
              }
            >
              检测连接
            </button>
            <button
              className="soft"
              onClick={() => {
                sessionStorage.removeItem('studio-seat')
                reload()
                close()
              }}
            >
              退出席位
            </button>
          </div>
        </div>
      )}
      {modal === 'team' && <Team {...{ doc, status, add, change, show, notify }} />}
    </Modal>
  )
}
