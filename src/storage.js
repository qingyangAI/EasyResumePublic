import { openDB } from 'idb'
import { createDoc, normalize, sample } from './model.js'

const db = openDB('easyresume-studio', 1, {
  upgrade(database) {
    database.createObjectStore('documents', { keyPath: 'id' })
    database.createObjectStore('settings')
  },
})
export async function loadLibrary() {
  const database = await db
  const transaction = database.transaction(['settings', 'documents'], 'readwrite')
  const settings = transaction.objectStore('settings')
  const documents = transaction.objectStore('documents')
  let failed = 0
  if (!(await settings.get('migrated'))) {
    const list = localStorage.getItem('resumeList')
    const old = localStorage.getItem('resumeData')
    const records = []
    for (const source of [list, old].filter(Boolean)) {
      try {
        const raw = JSON.parse(source)
        records.push(...(Array.isArray(raw) ? raw : [{ name: '旧版简历', data: raw }]))
      } catch {
        failed++
      }
    }
    for (const r of records) {
      try {
        const doc = createDoc(r)
        if (typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(r.id)) doc.id = r.id
        doc.updated = Date.parse(r.updatedAt) || doc.updated
        await documents.put(doc)
      } catch {
        failed++
      }
    }
    if (!(await documents.count())) await documents.put(sample())
    await settings.put(true, 'migrated')
    await settings.put(localStorage.getItem('currentResumeId') || '', 'active')
  }
  const pending = sessionStorage.getItem('pending-resume')
  if (pending) {
    const save = JSON.parse(pending)
    const current = await documents.get(save.doc.id)
    if (current?.revision !== save.doc.revision) {
      const record =
        current && (current.revision || current.updated) !== save.base
          ? createDoc({ ...save.doc, name: save.doc.name + ' · 恢复副本' })
          : { ...save.doc, versions: current?.versions || [] }
      await documents.put(record)
      await settings.put(record.id, 'active')
    }
  }
  const list = (await documents.getAll()).sort((a, b) => b.updated - a.updated)
  const active = await settings.get('active')
  await transaction.done
  const path = location.pathname.split('/')
  if (pending) sessionStorage.removeItem('pending-resume')
  const id = !pending && path[1] === 'editor' ? path[2] : active
  return { list, active: list.find((item) => item.id === id) ?? list[0], failed }
}
export async function activate(id) {
  return (await db).put('settings', id, 'active')
}
export async function store(doc, base) {
  const database = await db
  const tx = database.transaction(['settings', 'documents'], 'readwrite')
  const docs = tx.objectStore('documents')
  const current = await docs.get(doc.id)
  if ((current?.revision || current?.updated) !== base && current?.revision !== doc.revision)
    return { conflict: true, current }
  await docs.put(doc)
  await tx.objectStore('settings').put(doc.id, 'active')
  await tx.done
}
export async function remove(id) {
  const tx = (await db).transaction(['settings', 'documents'], 'readwrite')
  await tx.objectStore('documents').delete(id)
  await tx.objectStore('settings').delete('interview:' + id)
  await tx.objectStore('settings').delete('practice:' + id)
  await tx.done
}
export async function interviewReport(id) {
  return (await db).get('settings', 'interview:' + id)
}
export async function saveInterview(id, report) {
  const database = await db
  if (!report) return database.delete('settings', 'interview:' + id)
  return database.put('settings', report, 'interview:' + id)
}
export function backup(doc) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 2, ...normalize(doc) }, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = doc.name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function readFile(file) {
  if (file.size > 8 * 1024 * 1024) throw Error('请使用不超过 8 MB 的简历文件')
  if (/\.xlsx$/i.test(file.name)) {
    const { ImportResumeExcel } = await import('./utils/excel.js')
    return createDoc({ data: await ImportResumeExcel(file), name: file.name.replace(/\.xlsx$/i, '') })
  }
  const record = JSON.parse(await file.text())
  return createDoc(record.data ? record : { data: record })
}

export async function loadPractice(id) {
  return (await db).get('settings', 'practice:' + id)
}
export async function savePractice(id, value) {
  const database = await db
  if (!value) return database.delete('settings', 'practice:' + id)
  return database.put('settings', value, 'practice:' + id)
}
