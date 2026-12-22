import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const contract = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(70),
  org: z.string().trim().min(1).max(80),
  role: z.enum(['personal', 'reviewer', 'editor', 'admin']),
  expires: z.iso.date(),
  monthly: z.number().int().min(1),
})
export function seats() {
  const file = process.env.RESUME_SEATS_FILE
  const value = file ? readFileSync(file, 'utf8') : process.env.RESUME_SEATS
  if (!value) return null
  return z.record(z.string().min(20), contract).parse(JSON.parse(value))
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.env.RESUME_SEATS_FILE
  if (!file) throw Error('请设置 RESUME_SEATS_FILE 为站点目录之外的文件路径')
  const entries = existsSync(file) ? seats() : {}
  const args = process.argv.slice(2)
  if (args[0] === 'list') {
    console.table(Object.values(entries))
  } else {
    let token
    if (args[0] === 'issue') {
      const item = contract.parse({
        id: randomUUID(),
        org: args[1],
        name: args[2],
        role: args[3],
        expires: args[4],
        monthly: Number(args[5]),
      })
      token = randomBytes(24).toString('base64url')
      entries[token] = item
    } else if (args[0] === 'revoke') {
      const match = Object.keys(entries).find((key) => entries[key].id === args[1])
      if (!match) throw Error('未找到席位')
      delete entries[match]
    } else throw Error('用法 issue 机构 姓名 角色 到期日 每月次数 / list / revoke 席位ID')
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const tmp = file + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(entries), { mode: 0o600 })
    renameSync(tmp, file)
    if (token) console.log(token)
  }
}
