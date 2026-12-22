import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  ImagePlus,
  ChevronLeft,
  Sparkles,
} from 'lucide-react'
import { asText, fields, itemFor, multiple, sections } from './model.js'

export function Field({ name, value, change, large = false, placeholder = '', hint = '', rows = 5 }) {
  const props = { value: asText(value), placeholder, onChange: (e) => change(e.target.value) }
  return (
    <label className="field">
      <span>{name}</span>
      {large ? <textarea rows={rows} {...props} /> : <input {...props} />}
      {hint && <small>{hint}</small>}
    </label>
  )
}
async function portrait(file) {
  const img = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = 312
  canvas.height = 384
  const ctx = canvas.getContext('2d')
  const scale = Math.max(312 / img.width, 384 / img.height)
  const w = img.width * scale,
    h = img.height * scale
  ctx.drawImage(img, (312 - w) / 2, (384 - h) / 2, w, h)
  img.close()
  return canvas.toDataURL('image/jpeg', 0.84)
}
export function Editor({ doc, section, index, change, edit, back, notify, ask, show }) {
  const rows = doc.data[section]
  const many = multiple.includes(section)
  const item = itemFor(doc, section, index)
  const [confirm, setConfirm] = useState(false)
  const isPersonal = section === 'personalInfo'
  const isHidden = doc.style.hidden.includes(section)
  function add() {
    change((d) =>
      d.data[section].push(
        Object.fromEntries(
          Object.keys(fields[section]).map((k) => [
            k,
            ['description', 'responsibilities', 'achievements'].includes(k) ? [] : '',
          ]),
        ),
      ),
    )
    edit(section, rows.length)
  }
  function toggle() {
    change(
      (d) =>
        (d.style.hidden = isHidden
          ? d.style.hidden.filter((k) => k !== section)
          : [...d.style.hidden, section]),
    )
  }
  function update(k, v, list) {
    change((d) => {
      const entry = itemFor(d, section, index)
      entry[k] = list ? v.split('\n') : v
      if (section === 'education' && k === 'period') {
        const parts = v.match(/(\d{4})(?:[./年-](\d{1,2}))?/g) || []
        ;['start', 'end'].forEach((part, i) => {
          const numbers = parts[i]?.match(/\d+/g)
          entry[part + 'Year'] = Number(numbers?.[0]) || null
          entry[part + 'Month'] = Number(numbers?.[1]) || null
        })
      }
    })
  }
  function reorder(dir) {
    change((d) => {
      const list = d.data[section]
      list.splice(index + dir, 0, ...list.splice(index, 1))
    })
    edit(section, index + dir)
  }
  return (
    <>
      <div className="panel-title">
        <button onClick={back} aria-label="返回助手">
          <ChevronLeft />
        </button>
        <b>{sections[section]}</b>
        <span className="flex" />
        {!isPersonal && (
          <button title={isHidden ? '显示模块' : '隐藏模块'} onClick={toggle}>
            {isHidden ? <EyeOff /> : <Eye />}
          </button>
        )}
        <button className="tint" onClick={back}>
          <Check />
          完成
        </button>
      </div>
      <div className="panel-scroll form">
        {isHidden && (
          <button className="notice" onClick={toggle}>
            当前模块已隐藏，点击恢复显示
          </button>
        )}
        {many && (
          <div className="wrap">
            {rows.map((r, i) => (
              <button className={i === index ? 'tint' : 'soft'} key={i} onClick={() => edit(section, i)}>
                {(r.name || r.company || '第 ' + (i + 1) + ' 项').slice(0, 12)}
              </button>
            ))}
            <button className="soft" onClick={add}>
              <Plus />
              添加
            </button>
          </div>
        )}
        {many && !item && <p>添加第一项{sections[section]}，填写你亲身参与的内容。</p>}
        {isPersonal && (
          <div className="row">
            <label className="pick">
              <ImagePlus />
              {doc.style.photo ? '替换照片' : '上传证件照'}
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files[0]
                  if (!file) return
                  const photo = await portrait(file).catch(() => null)
                  if (photo && photo.length < 250000) change((d) => (d.style.photo = photo))
                  else notify('图片无法读取，请更换较小的照片')
                }}
              />
            </label>
            {doc.style.photo && (
              <button className="danger" onClick={() => change((d) => (d.style.photo = ''))}>
                移除
              </button>
            )}
          </div>
        )}
        {fields[section] ? (
          item &&
          Object.entries(fields[section]).map(([k, name]) => {
            const list = Array.isArray(item[k])
            return (
              <Field
                key={k}
                large={list || k === 'body'}
                value={item[k]}
                name={name}
                hint={list ? '每行一条，自动排版' : null}
                change={(v) => update(k, v, list)}
                placeholder={k === 'period' ? '例如 2023.06 — 至今' : '填写' + name}
              />
            )
          })
        ) : (
          <Field
            name={sections[section]}
            rows={section === 'advantages' ? 8 : 6}
            large
            value={item}
            hint={section !== 'careerObjective' ? '每行一项' : ''}
            change={(v) => change((d) => (d.data[section] = Array.isArray(item) ? v.split('\n') : v))}
          />
        )}
        {isPersonal && (
          <>
            {item.works.map((w, i) => (
              <div key={i} className="subbox">
                {['name', 'url'].map((k) => (
                  <Field
                    key={k}
                    name={k === 'name' ? '作品名称' : '链接'}
                    value={w[k]}
                    change={(v) => change((d) => (d.data.personalInfo.works[i][k] = v))}
                  />
                ))}
                <button
                  className="danger"
                  onClick={() => change((d) => d.data.personalInfo.works.splice(i, 1))}
                >
                  移除作品
                </button>
              </div>
            ))}
            <button
              className="soft"
              onClick={() => change((d) => d.data.personalInfo.works.push({ name: '', url: '' }))}
            >
              <Plus />
              添加作品链接
            </button>
          </>
        )}
        {many && item && (
          <div className="row">
            <button title="上移" disabled={!index} onClick={() => reorder(-1)}>
              <ArrowUp />
            </button>
            <button title="下移" disabled={index === rows.length - 1} onClick={() => reorder(1)}>
              <ArrowDown />
            </button>
            <span className="flex" />
            <button
              className="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                change((d) => d.data[section].splice(index, 1))
                edit(section, 0)
                setConfirm(false)
              }}
            >
              <Trash2 />
              {confirm ? '确认移除' : '移除此项'}
            </button>
          </div>
        )}
        <button className="textlink" onClick={show}>
          调整模块顺序与显示
        </button>
      </div>
      {item !== undefined && !isPersonal && (
        <div className="bottom-action">
          <button className="primary wide" onClick={ask}>
            <Sparkles />用 AI 改写这一段
          </button>
        </div>
      )}
    </>
  )
}
