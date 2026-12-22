import { useRef, useState, useEffect } from 'react'
import {
  ArrowUp,
  ArrowRight,
  Upload,
  Check,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  CornerDownLeft,
  Feather,
  Focus,
  LoaderCircle,
  MessageCirclePlus,
  Minimize2,
  Settings2,
  Sparkles,
  Square,
  WandSparkles,
  RotateCcw,
} from 'lucide-react'
import { checks, createDoc, keywords, multiple, plain, readPart, sections, setPart } from './model.js'
import { Field } from './Editor.jsx'

export async function api(action, body, signal) {
  const key = sessionStorage.getItem('studio-seat')
  const res = await fetch('/api/studio?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: body && JSON.stringify(body),
    signal,
  })
  const data = await res.json().catch(() => ({ error: '请连接 EasyResume 服务' }))
  if (!res.ok || data.error) throw Error(data.error || '服务暂时不可用')
  return data
}
const prompts = [
  {
    Icon: Feather,
    title: '专业润色',
    prompt:
      '重组句式，突出工作领域、具体行动和结果。用动作代替擅长等自评，原文如有参与须保留，不能替换为主导。',
  },
  { Icon: Minimize2, title: '精简内容', prompt: '压缩到原文的约七成，保留关键事实和数据。' },
  { Icon: Focus, title: '突出成果', prompt: '将结果前置，再描述我的行动，不要虚构指标。' },
]
export function Wave() {
  return (
    <svg className="wave" aria-hidden="true" viewBox="0 0 180 90">
      <defs>
        <linearGradient id="wave">
          <stop stopColor="#c5b1ff" stopOpacity="0" />
          <stop offset=".52" stopColor="#8864ff" />
          <stop offset="1" stopColor="#6cacef" />
        </linearGradient>
      </defs>
      {Array.from({ length: 27 }, (_, i) => (
        <path
          key={i}
          d={
            'M -5 ' +
            (46 + i * 1.3) +
            ' C 58 ' +
            (96 - i * 1.8) +
            ' 62 ' +
            (-21 + i * 3.3) +
            ' 117 ' +
            (36 + i * 1.55) +
            ' S 189 ' +
            (26 - i * 1.7) +
            ' 211 ' +
            (8 + i)
          }
          fill="none"
          stroke="url(#wave)"
          strokeWidth=".8"
          opacity=".72"
        />
      ))}
    </svg>
  )
}
export function Assistant({
  doc,
  context,
  setContext,
  edit,
  change,
  add,
  show,
  status,
  tab,
  setTab,
  notify,
}) {
  const [writing, write] = useState('')
  const [material, collect] = useState('')
  const [mode, switchMode] = useState(tab === 'draft' ? 'draft' : 'write')
  useEffect(() => {
    if (tab === 'draft' || tab === 'write') switchMode(tab)
  }, [tab])
  const [importing, setImporting] = useState(false)
  const [source, setSource] = useState('')
  async function parse(file) {
    if (!file) return
    setImporting(true)
    setProblem('')
    try {
      const { extract } = await import('./documents.js')
      const value = await extract(file)
      if (!value) throw Error('未提取到文字，扫描件请先转文字。')
      if (value.length > 10000) throw Error('文档超过一万字，请分段粘贴。')
      collect(value)
      setSource(file.name)
    } catch (error) {
      setProblem(error.message)
    } finally {
      setImporting(false)
    }
  }
  const input = tab === 'draft' ? material : writing
  const setInput = tab === 'draft' ? collect : write
  const [proposal, setProposal] = useState(null)
  const [lastInstruction, remember] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [verified, verify] = useState(false)
  const control = useRef(null)
  useEffect(() => () => control.current?.abort(), [])
  const panel = useRef(null)
  const composer = useRef(null)
  const draft = tab === 'draft'
  const cases = checks(doc)
  const target = keywords(doc)
  const options = Object.keys(sections)
    .filter((k) => k !== 'personalInfo')
    .flatMap((k) => {
      if (!multiple.includes(k)) return [{ key: k, index: 0, label: sections[k] }]
      return doc.data[k].map((row, i) => ({
        key: k,
        index: i,
        label: sections[k] + ' · ' + (row.name || row.company || i + 1),
      }))
    })
  const active = options.find((o) => o.key === context.key && o.index === context.index) || options[0]
  const block = readPart(doc, active.key, active.index)
  const [focus, setFocus] = useState({ id: '', line: -1, value: '' })
  const id = active.key + active.index
  const line = focus.id === id && focus.value === block ? focus.line : block.includes('\n') ? 0 : -1
  const original = line < 0 ? block : block.split('\n')[line]
  const allowed = status?.configured && status.allowed
  function clear() {
    setProposal(null)
    setProblem('')
    verify(false)
    control.current?.abort()
  }
  async function send(instruction) {
    if (!instruction.trim() || busy || importing) return
    if (!allowed) return show('settings')
    if (proposal && !window.confirm('生成新建议将替换当前建议稿，原简历不变。继续吗？')) return
    setProblem('')
    verify(false)
    setBusy(true)
    switchMode(draft ? 'draft' : 'write')
    remember(instruction)
    const controller = new AbortController()
    control.current = controller
    const body = {
      mode: draft ? 'draft' : 'rewrite',
      section: draft ? '简历' : active.label,
      original: draft ? '' : original,
      context: draft ? '' : plain(doc).slice(0, 16000),
      instruction,
      previous: proposal && !proposal.doc && !draft ? proposal.answer.text : '',
      jd: draft ? '' : doc.jd,
    }
    setTab(draft ? 'draft' : 'write')
    panel.current.scrollTop = 0
    try {
      const res = await api('assist', body, controller.signal)
      if (!controller.signal.aborted) {
        setProposal({
          ...res,
          original,
          block,
          line,
          active,
          instruction,
          doc: draft ? createDoc({ data: res.answer }) : null,
        })
        if (!draft && input === instruction) write('')
      }
    } catch (e) {
      if (!controller.signal.aborted) setProblem(e.message)
    } finally {
      setBusy(false)
    }
  }
  const stale =
    proposal && !proposal.doc && readPart(doc, proposal.active.key, proposal.active.index) !== proposal.block
  const lost =
    proposal && !proposal.doc
      ? (proposal.original.match(/\d+(?:\.\d+)?%?/g) || []).filter(
          (n) => !(proposal.answer.text.match(/\d+(?:\.\d+)?%?/g) || []).includes(n),
        )
      : []
  const fewer =
    proposal &&
    !proposal.doc &&
    proposal.original.split('\n').filter(Boolean).length >
      proposal.answer.text.split('\n').filter(Boolean).length
  const unchanged = proposal && !proposal.doc && proposal.answer.text.trim() === proposal.original.trim()
  const review = proposal && (proposal.added.length > 0 || lost.length > 0 || fewer)
  function apply() {
    if (proposal.doc) add(proposal.doc)
    else {
      const value =
        proposal.line < 0
          ? proposal.answer.text
          : proposal.block
              .split('\n')
              .map((part, i) => (i === proposal.line ? proposal.answer.text : part))
              .join('\n')
      change((d) => setPart(d, proposal.active.key, proposal.active.index, value), 'AI 改写前')
    }
    clear()
    setInput('')
    setSource('')
    switchMode('write')
    setTab('write')
    notify(proposal.doc ? '已创建新简历，请检查所有事实' : '已应用改写，可撤销或从历史版本恢复')
  }
  function navigate(value) {
    if (value === 'draft') switchMode('draft')
    if (value === 'write' && tab === 'draft' && !proposal) switchMode('write')
    if (value === 'write' && proposal) return setTab(proposal.doc ? 'draft' : 'write')
    if (value !== tab) setTab(value === 'write' && tab !== 'draft' ? mode : value)
  }
  return (
    <>
      <div className="panel-title">
        <div className="ai-logo">
          <Sparkles />
        </div>
        <b>AI 写作助手</b>
        <span className="flex" />
        <button title="AI 设置" onClick={() => show('settings')}>
          <Settings2 />
        </button>
      </div>
      <div className="tabs">
        {[
          ['write', '智能写作'],
          ['match', '岗位匹配'],
          ['inspect', '简历检查'],
        ].map(([id, label]) => (
          <button
            key={id}
            className={tab === id || (id === 'write' && draft) ? 'on' : ''}
            onClick={() => navigate(id)}
          >
            {label}
            {id === 'inspect' && !!cases.length && <span>{cases.length}</span>}
          </button>
        ))}
      </div>
      <div ref={panel} className="panel-scroll assistant">
        {(tab === 'write' || draft) && (
          <>
            {problem && (
              <div role="alert" className="notice">
                {problem}，原稿已保留。
              </div>
            )}
            {problem && !busy && lastInstruction && (
              <button className="soft" onClick={() => send(lastInstruction)}>
                再试一次
              </button>
            )}
            {busy ? (
              <div className="waiting">
                <LoaderCircle className="spin" />
                正在根据你的材料起草…
                <button onClick={() => control.current.abort()}>
                  <Square />
                  停止
                </button>
              </div>
            ) : proposal ? (
              <div className="proposal">
                <div className="row">
                  <b>{proposal.doc ? '核对初稿' : proposal.active.label}</b>
                  <span className="flex" />
                  <button title="重新生成" onClick={() => send(proposal.instruction)}>
                    <RotateCcw />
                  </button>
                </div>
                {proposal.doc ? (
                  <div className="revision">
                    {[
                      ...Object.values(proposal.doc.data.personalInfo).filter(
                        (v) => typeof v === 'string' && v !== proposal.doc.data.personalInfo.title,
                      ),
                      plain(proposal.doc),
                    ].join('\n')}
                  </div>
                ) : (
                  <>
                    <small>原文</small>
                    <div className="old">{proposal.original || '暂无内容'}</div>
                    <small>{unchanged ? '没有实质变化，可补充要求后再试' : '建议稿 · 可直接修改'}</small>
                    <textarea
                      aria-label="建议稿"
                      rows={Math.min(14, Math.ceil(proposal.answer.text.length / 17) + 3)}
                      value={proposal.answer.text}
                      onChange={(e) => {
                        verify(false)
                        setProposal({ ...proposal, answer: { ...proposal.answer, text: e.target.value } })
                      }}
                    />
                    {proposal.answer.question && <p>{proposal.answer.question}</p>}
                  </>
                )}
                {review && (
                  <label className="notice">
                    <input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} />{' '}
                    我已核对以下变化。
                    {proposal.added.length ? '新增 ' + proposal.added.join('、') + '。' : ''}
                    {lost.length ? '未保留 ' + lost.join('、') + '。' : ''}
                    {fewer ? '改写后的条目减少，请核对遗漏。' : ''}
                  </label>
                )}
                {stale && <p className="notice">原文已更改，请重新生成。</p>}
                <div className="row">
                  <button className="soft" onClick={clear}>
                    放弃
                  </button>
                  <button
                    className="primary flex"
                    disabled={
                      stale ||
                      unchanged ||
                      (review && !verified) ||
                      (!proposal.doc && !proposal.answer.text.trim())
                    }
                    onClick={apply}
                  >
                    <Check />
                    {proposal.doc ? '存为新简历' : '采用建议'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {draft ? (
                  <>
                    <button className="textlink" onClick={() => navigate('write')}>
                      ← 回到分段改写
                    </button>
                    <h3>把经历讲给我听</h3>
                    <label className="pick">
                      <Upload />
                      {importing ? '正在提取文字…' : '读取 Word、PDF 或文本'}
                      <input
                        type="file"
                        hidden
                        disabled={importing}
                        accept=".docx,.pdf,.txt,.md"
                        onChange={(e) => {
                          parse(e.target.files[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {source && <small>本机已提取 {source}，请核对后再发送。</small>}
                    <p>贴入原简历或用几句话写下岗位、项目和成果。AI 会整理成新的简历，保留当前这份。</p>
                    <button
                      className="soft"
                      onClick={() =>
                        setInput(
                          '我想应聘…\n曾在…任职，负责…\n遇到的问题是…\n我采取的行动和实际结果…\n技能和教育经历…',
                        )
                      }
                    >
                      使用提问大纲
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="intro"
                      onClick={() => {
                        navigate('draft')
                        composer.current?.focus()
                      }}
                    >
                      <Wave />
                      <strong>
                        从零起草一份简历
                        <ArrowRight />
                      </strong>
                      <span>讲述经历，或导入 Word / PDF</span>
                    </button>
                    <div className="row smallhead">
                      <b>当前段落</b>
                      <span className="flex" />
                      <button className="textlink" onClick={() => edit(active.key, active.index)}>
                        编辑原文
                        <ChevronRight />
                      </button>
                    </div>
                    <label className="context">
                      <select
                        aria-label="改写段落"
                        value={active.key + ':' + active.index}
                        onChange={(e) =>
                          setContext(options.find((o) => o.key + ':' + o.index === e.target.value))
                        }
                      >
                        {options.map((o) => (
                          <option key={o.key + o.index} value={o.key + ':' + o.index}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown />
                      <span>{original || '在下方输入真实经历，我来帮你整理成稿。'}</span>
                    </label>
                    {block.includes('\n') && (
                      <select
                        aria-label="改写范围"
                        value={line}
                        onChange={(event) => setFocus({ id, line: Number(event.target.value), value: block })}
                      >
                        <option value="-1">改写整段</option>
                        {block.split('\n').map((t, i) => (
                          <option key={i} value={i}>
                            仅改第 {i + 1} 条 · {t.slice(0, 11)}…
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="smallhead">
                      <b>快速改写</b>
                    </div>
                    <div className="shortcuts">
                      {prompts.map(({ Icon, title, prompt }) => (
                        <button key={title} disabled={!original.trim()} onClick={() => send(prompt)}>
                          <Icon />
                          {title}
                          <ArrowRight />
                        </button>
                      ))}
                    </div>
                    {cases[0] && (
                      <button className="new-ai" onClick={() => navigate('inspect')}>
                        检查建议 · {cases[0].title}
                        <ChevronRight />
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
        {tab === 'match' && (
          <>
            <h3>目标职位</h3>
            <p>粘贴职位描述（JD），对照简历中已经写明的技能和经验。</p>
            <Field
              name="岗位描述"
              value={doc.jd}
              large
              rows={7}
              change={(v) => change((d) => (d.jd = v))}
              placeholder="例如：有 B 端产品设计经验，熟悉 Figma、用户研究和设计系统…"
            />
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
            <button
              className="soft wide"
              onClick={() => add(createDoc({ ...doc, name: doc.name + ' · 定向版' }))}
            >
              <CopyPlus />
              创建投递副本
            </button>
            <button
              className="primary wide"
              disabled={!doc.jd.trim()}
              onClick={() => send('根据目标岗位调整当前段落顺序与重点，仅使用简历已证明的事实。')}
            >
              <WandSparkles />
              针对岗位改写 · {sections[active.key]}
            </button>
          </>
        )}
        {tab === 'inspect' && (
          <>
            <h3>{cases.length ? '有 ' + cases.length + ' 处值得检查' : '基础检查已通过'}</h3>
            <p>检查联系方式、经历完整度和可验证的成果。以下为本地规则建议。</p>
            {cases.map((issue, i) => (
              <button key={i} className="issue" onClick={() => edit(issue.key, issue.index)}>
                <b>
                  {issue.title}
                  <ChevronRight />
                </b>
                <span>{issue.tip}</span>
              </button>
            ))}
            <button className="soft wide" onClick={() => show('export')}>
              导出前检查
              <ArrowRight />
            </button>
          </>
        )}
      </div>
      {(tab === 'write' || draft) && (
        <div className="composer-wrap">
          <div className="composer">
            <textarea
              ref={composer}
              aria-label="给 AI 的指令"
              value={input}
              rows={draft ? 7 : 3}
              maxLength={10000}
              placeholder={draft ? '输入个人经历或粘贴已有简历…' : '告诉 AI 你想怎么改…'}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send(input)
                }
              }}
            />
            <div className="row">
              <button title="模型与工作区" onClick={() => show('settings')}>
                <span className={allowed ? 'dot ready' : 'dot'} />
                {allowed ? (status.remote ? '云端模型' : '本地模型') : '连接 AI'}
                <ChevronDown />
              </button>
              <span className="flex" />
              {proposal && (
                <button title="补充指令" onClick={() => composer.current.focus()}>
                  <MessageCirclePlus />
                </button>
              )}
              <button
                className="send"
                aria-label="发送指令"
                disabled={busy || importing || !input.trim()}
                onClick={() => send(input)}
              >
                <ArrowUp />
              </button>
            </div>
          </div>
          <small>
            {status?.remote ? '将发送到云端模型，请先移除隐私信息' : '请核对 AI 生成的内容'} Shift +{' '}
            <CornerDownLeft /> 换行
          </small>
        </div>
      )}
    </>
  )
}
