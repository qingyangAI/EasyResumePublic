import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { normalize } from '../src/model.js'
import { z } from 'zod'

let database
export function open() {
  if (!database) {
    const file = process.env.RESUME_DATABASE || join(homedir(), '.easyresume', 'team.db')
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    database = new DatabaseSync(file)
    database.exec(
      'CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, org TEXT NOT NULL, created INTEGER NOT NULL, author TEXT NOT NULL, snapshot TEXT NOT NULL, comments TEXT NOT NULL)',
    )
    database.exec('CREATE TABLE IF NOT EXISTS usage (id TEXT PRIMARY KEY, calls INTEGER NOT NULL)')
  }
  return database
}
export function quota(seat) {
  const db = open()
  const id = seat.id + '-' + new Date().toISOString().slice(0, 7)
  return {
    used: () => db.prepare('SELECT calls FROM usage WHERE id=?').get(id)?.calls || 0,
    take: () =>
      db
        .prepare('INSERT INTO usage VALUES (?,1) ON CONFLICT(id) DO UPDATE SET calls=calls+1 WHERE calls<?')
        .run(id, seat.monthly).changes > 0,
    refund: () => db.prepare('UPDATE usage SET calls=calls-1 WHERE id=?').run(id),
  }
}
export function team(seat, method, body) {
  open()
  if (method === 'POST') {
    if (body.action === 'publish') {
      if (seat.role === 'reviewer') return { error: '此席位只能审阅' }
      const doc = normalize(body.doc)
      doc.note = ''
      database
        .prepare('INSERT INTO reviews VALUES (?,?,?,?,?,?)')
        .run(randomUUID(), seat.org, Date.now(), seat.name, JSON.stringify(doc), '[]')
    } else if (body.action === 'feedback') {
      const comment = z.string().trim().min(1).max(2000).parse(body.comment)
      const data = JSON.stringify({ comment, name: seat.name, time: Date.now() })
      database
        .prepare("UPDATE reviews SET comments=json_insert(comments,'$[#]',json(?)) WHERE id=? AND org=?")
        .run(data, body.id, seat.org)
    } else if (body.action === 'remove' && seat.role === 'admin') {
      database.prepare('DELETE FROM reviews WHERE id=? AND org=?').run(body.id, seat.org)
    } else return { error: '当前席位无此权限' }
  }
  const entries = database.prepare('SELECT * FROM reviews WHERE org=? ORDER BY created DESC').all(seat.org)
  return {
    seat,
    entries: entries.map((row) => ({
      id: row.id,
      created: row.created,
      author: row.author,
      doc: JSON.parse(row.snapshot),
      comments: JSON.parse(row.comments),
    })),
  }
}
