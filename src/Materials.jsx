import { useState } from 'react'
import { BookOpen, Check, FilePlus2, Pencil, Plus, Search, Trash2, Trophy } from 'lucide-react'
import { Form, Input } from './CareerForms.jsx'
import { Modal } from './Modal.jsx'
import { createDoc } from './model.js'
import { makeEdition } from './career.js'

function fromDoc(doc) {
  return [
    ...doc.data.honors.map((title) => ({ kind: '荣誉证书', title, detail: '' })),
    ...doc.data.workExperiences.flatMap((row) =>
      row.achievements.map((detail) => ({
        kind: '工作成果',
        title: row.company || row.position || '工作成果',
        detail,
      })),
    ),
    ...doc.data.projects.map((row) => ({
      kind: '项目经历',
      title: row.name,
      detail: row.description.join('\n'),
    })),
    ...doc.data.advantages.map((detail) => ({
      kind: '个人亮点',
      title: doc.data.personalInfo.title || '个人亮点',
      detail,
    })),
  ].filter((item) => item.title.trim())
}
export function Materials({ board, job, list, commit, save, edition, doc, draft }) {
  const [editor, edit] = useState(null)
  const [query, filter] = useState('')
  const [writing, write] = useState(false)
  const [source, select] = useState('')
  const [choices, choose] = useState([])
  const stories = board.stories
  const match = stories.filter((item) =>
    (item.title + item.detail + item.kind).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const linked = stories.filter((item) => job?.storyIds.includes(item.id))
  const imports = source
    ? fromDoc(list.find((d) => d.id === source)).filter(
        (item) => !stories.some((s) => s.title === item.title && s.detail === item.detail),
      )
    : []
  async function store(items) {
    const ids = items.map((item) => item.id)
    const next = {
      ...board,
      stories: [...items, ...stories.filter((item) => !ids.includes(item.id))],
      jobs: board.jobs.map((j) =>
        j.id === job?.id ? { ...j, storyIds: [...new Set(j.storyIds.concat(ids))] } : j,
      ),
    }
    await commit(next)
    edit(null)
    select('')
    choose([])
  }
  async function remove(item) {
    if (!window.confirm('从经历库和所有关联岗位移除这条素材？已写入的简历保留。')) return
    await commit({
      ...board,
      stories: stories.filter((s) => s.id !== item.id),
      jobs: board.jobs.map((j) => ({ ...j, storyIds: j.storyIds.filter((id) => id !== item.id) })),
    })
    edit(null)
  }
  return (
    <div className="career-materials">
      <div className="wrap">
        <div className="flex">
          <h3>{job ? '经历与奖励' : '我的经历库'}</h3>
          <p>
            {job
              ? '勾选与岗位有关的素材，供教练分析或写入专版。'
              : '把工作成果、项目和获奖经历整理一次，在多个岗位复用。'}
          </p>
        </div>
        {!job && !!stories.length && (
          <button className="tint" onClick={() => write(true)}>
            <FilePlus2 />
            用经历写简历
          </button>
        )}
        <button className="soft" onClick={() => select(doc?.id || list[0].id)}>
          <BookOpen />
          从简历提取
        </button>
        <button className="primary" onClick={() => edit({})}>
          <Plus />
          新素材
        </button>
      </div>
      {stories.length > 0 && (
        <div className="row career-find">
          <Search />
          <input
            aria-label="搜索经历"
            placeholder="搜索成果、项目或荣誉"
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
      )}
      {job && !!linked.length && (
        <div className="wrap career-hint">
          <span className="flex">已选 {linked.length} 条 · 荣誉写入证书栏，其他经历写入个人简介</span>
          <button
            className="tint"
            onClick={() => edition(makeEdition(doc || createDoc({ name: job.title }), job, linked))}
          >
            <FilePlus2 />
            另存素材专版
          </button>
        </div>
      )}
      {!match.length && (
        <div className="career-void">
          <Trophy />
          <h3>{stories.length ? '没有匹配的素材' : '先记下一件做成的事'}</h3>
          <p>例如，是什么问题让你决定改流程？你做了什么？后来发生了什么变化？</p>
        </div>
      )}
      <div className="story-grid">
        {[...match]
          .sort((a, b) => Number(linked.includes(b)) - Number(linked.includes(a)))
          .map((item) => {
            const on = linked.includes(item)
            const targets = board.jobs.filter((j) => j.storyIds.includes(item.id))
            return (
              <article key={item.id} className={on ? 'picked' : ''}>
                <div className="row">
                  <small className="flex">{item.kind}</small>
                  <button title="编辑素材" onClick={() => edit(item)}>
                    <Pencil />
                  </button>
                  {job && (
                    <button
                      className={on ? 'tint' : 'soft'}
                      aria-pressed={on}
                      onClick={() =>
                        save({
                          ...job,
                          storyIds: on
                            ? job.storyIds.filter((id) => id !== item.id)
                            : [...job.storyIds, item.id],
                        })
                      }
                    >
                      {on ? <Check /> : <Plus />}
                      {on ? '已关联' : '关联'}
                    </button>
                  )}
                </div>
                <h4>{item.title}</h4>
                <p>{item.detail}</p>
                {!job && !!targets.length && (
                  <small>用于 {targets.map((j) => j.company || j.title).join('、')}</small>
                )}
              </article>
            )
          })}
      </div>
      {editor && (
        <Form
          title={editor.id ? '编辑素材' : '新素材'}
          close={() => edit(null)}
          submit={(fields) => {
            if (!fields.title.trim()) throw Error('请填写素材名称')
            return store([{ ...fields, title: fields.title.trim(), id: editor.id || crypto.randomUUID() }])
          }}
        >
          <label className="field">
            <span>类型</span>
            <select name="kind" defaultValue={editor.kind}>
              {['工作成果', '项目经历', '荣誉证书', '个人亮点', '面试复盘'].map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </label>
          <Input
            name="title"
            label="素材名称"
            value={editor.title}
            required
            maxLength={300}
            placeholder="例如 年度技术创新奖"
          />
          <Input
            name="detail"
            label="经历与证据"
            rows={5}
            value={editor.detail}
            maxLength={4000}
            placeholder="背景与难点、个人行动、结果、可验证的数据或出处"
          />
          {editor.id && (
            <button type="button" className="danger" onClick={() => remove(editor)}>
              <Trash2 />
              删除素材
            </button>
          )}
        </Form>
      )}
      {writing && (
        <Form
          title="选择起草素材"
          action="带入 AI 写作"
          close={() => write(false)}
          submit={(fields) => {
            const selected = stories.filter((item) => fields[item.id])
            if (!selected.length) throw Error('请先选一条素材')
            const text = selected.map((item) => [item.kind, item.title, item.detail].join(' · ')).join('\n')
            if (text.length > 10000) throw Error('素材超过一万字，请减少选择')
            draft(text)
          }}
        >
          <p>勾选后可继续补充姓名、教育背景和时间。点击生成后才会发给 AI。</p>
          {stories.map((item) => (
            <label key={item.id} className="row story-choice">
              <input name={item.id} type="checkbox" />
              <span>
                {item.title} · {item.detail || item.kind}
              </span>
            </label>
          ))}
        </Form>
      )}
      {source && (
        <Modal
          title="提取已有经历"
          close={() => {
            select('')
            choose([])
          }}
        >
          <select
            className="wide"
            aria-label="来源简历"
            value={source}
            onChange={(e) => {
              select(e.target.value)
              choose([])
            }}
          >
            {list.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <p>本机提取，含隐藏栏目。请核对真实经历，勿将示例当作个人成果。</p>
          {!imports.length && <p>暂无新的可提取经历。</p>}
          {imports.map((item, i) => (
            <label className="row story-choice" key={i}>
              <input
                type="checkbox"
                checked={choices.includes(i)}
                onChange={() =>
                  choose(choices.includes(i) ? choices.filter((n) => n !== i) : [...choices, i])
                }
              />
              <span>
                {item.title} · {item.detail || item.kind}
              </span>
            </label>
          ))}
          <button
            className="primary wide"
            disabled={!choices.length}
            onClick={() => store(choices.map((i) => ({ ...imports[i], id: crypto.randomUUID() })))}
          >
            保存到经历库 · {choices.length} 条
          </button>
        </Modal>
      )}
    </div>
  )
}
