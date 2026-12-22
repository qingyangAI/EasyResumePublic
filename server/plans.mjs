import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { open } from './team.mjs'

export const plans = {
  personal: { name: '个人版', monthly: 60 },
  pro: { name: '专业版', monthly: 300 },
  team: { name: '团队版', monthly: 1000 },
}

function accounts() {
  const db = open()
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (
    subject TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, name TEXT NOT NULL, org TEXT NOT NULL,
    plan TEXT NOT NULL, expires TEXT, requested TEXT, requested_at INTEGER
  )`)
  return db
}

export function account(identity) {
  const db = accounts()
  const subject = identity.issuer + '#' + identity.sub
  const owner = identity.owner
  const id = (owner && process.env.RESUME_OWNER_ID) || randomUUID()
  const name = owner ? '清扬' : identity.name || '清扬用户'
  db.prepare('INSERT OR IGNORE INTO accounts (subject,id,name,org,plan,expires) VALUES(?,?,?,?,?,?)').run(
    subject,
    id,
    name,
    owner ? 'Qingyang' : '团队-' + id,
    owner ? 'team' : 'personal',
    owner ? '2027-12-31' : null,
  )
  const row = db.prepare('SELECT * FROM accounts WHERE subject=?').get(subject)
  const active = !row.expires || row.expires >= new Date().toISOString().slice(0, 10)
  const plan = plans[row.plan]
  const team = row.plan === 'team'
  const seat = {
    id: row.id,
    name: row.name,
    org: team ? row.org : plan.name,
    role: team ? (owner || row.org === '团队-' + row.id ? 'admin' : 'editor') : 'personal',
    expires: row.expires,
    monthly: plan.monthly,
  }
  return { seat, active, owner, plan: row.plan, requested: row.requested }
}

const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request'), plan: z.enum(['personal', 'pro', 'team']) }),
  z.object({
    action: z.enum(['approve', 'reject']),
    id: z.string().uuid(),
    plan: z.enum(['pro', 'team']),
    organization: z.string().min(1).max(80).optional(),
  }),
])
export function changePlan(current, body) {
  const db = accounts()
  if (!body)
    return {
      teams: current.owner
        ? db
            .prepare("SELECT DISTINCT org FROM accounts WHERE plan='team' AND expires>=date('now')")
            .all()
            .map((row) => row.org)
        : [],
      requests: current.owner
        ? db
            .prepare(
              'SELECT id,name,requested,requested_at FROM accounts WHERE requested IS NOT NULL ORDER BY requested_at',
            )
            .all()
        : [],
    }
  const input = command.parse(body)
  if (input.action === 'request') {
    if (input.plan === 'personal') {
      if (current.active) return { error: '当前套餐仍有效' }
      db.prepare("UPDATE accounts SET plan='personal',expires=NULL,requested=NULL WHERE id=?").run(
        current.seat.id,
      )
      return { ok: true }
    }
    if (current.active && plans[input.plan].monthly <= current.seat.monthly)
      return { error: '当前已包含该套餐权益' }
    if (current.owner) {
      db.prepare('UPDATE accounts SET plan=?,expires=?,requested=NULL WHERE id=?').run(
        input.plan,
        yearEnd(),
        current.seat.id,
      )
      return { ok: true }
    }
    db.prepare('UPDATE accounts SET requested=?,requested_at=? WHERE id=?').run(
      input.plan,
      Date.now(),
      current.seat.id,
    )
    return { ok: true }
  }
  if (!current.owner) return { error: '只有站点管理员可以审批套餐' }
  if (input.action === 'approve' && input.plan === 'team' && input.organization) {
    const org = db
      .prepare("SELECT org FROM accounts WHERE plan='team' AND expires>=date('now') AND org=?")
      .get(input.organization)
    if (!org) return { error: '团队不存在或套餐已过期' }
    const updated = db
      .prepare(
        "UPDATE accounts SET plan='team',expires=?,requested=NULL,org=? WHERE id=? AND requested='team'",
      )
      .run(yearEnd(), org.org, input.id)
    return updated.changes ? { ok: true } : { error: '申请已处理，请刷新' }
  }
  const result =
    input.action === 'approve'
      ? db
          .prepare('UPDATE accounts SET plan=requested,expires=?,requested=NULL WHERE id=? AND requested=?')
          .run(yearEnd(), input.id, input.plan)
      : db.prepare('UPDATE accounts SET requested=NULL WHERE id=? AND requested=?').run(input.id, input.plan)
  return result.changes ? { ok: true } : { error: '申请已处理，请刷新' }
}
function yearEnd() {
  return new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
}
