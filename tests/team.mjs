import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
import sirv from 'sirv'
import handle from '../server/studio.mjs'
import { sample } from '../src/model.js'

const temp = await mkdtemp(join(tmpdir(), 'easyresume-team-'))
process.env.RESUME_DATABASE = join(temp, 'review.db')
process.env.RESUME_SEATS_FILE = join(temp, 'seats.json')
const path = fileURLToPath(new URL('../server/seats.mjs', import.meta.url))
const assets = sirv(fileURLToPath(new URL('../dist', import.meta.url)), { single: true })
const server = createServer((req, res) =>
  req.url.startsWith('/api/studio') ? handle(req, res) : assets(req, res),
)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' })
const command = (...args) => execFileSync(process.execPath, [path, ...args], { encoding: 'utf8' }).trim()
const issue = (org, name, role, expires = '2099-12-31') => command('issue', org, name, role, expires, '1')
const invite = async (key, action = 'team', body) => {
  const r = await fetch(url + '/api/studio?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  return { status: r.status, ...(await r.json()) }
}
try {
  const admin = issue('A', '小林', 'admin')
  const editor = issue('A', '小方', 'editor')
  const reviewer = issue('A', '小周', 'reviewer')
  const other = issue('B', '小林', 'admin')
  const personal = issue('A', '小王', 'personal')
  const expired = issue('A', '小林', 'editor', '2020-01-01')
  assert.equal((await invite(expired)).status, 401)
  assert.equal((await invite('')).status, 401)
  assert.equal((await invite(personal)).status, 403)
  const doc = sample()
  doc.note = '私人笔记'
  const publish = { action: 'publish', doc }
  assert.equal((await invite(reviewer, 'team', publish)).status, 403)
  const result = await invite(editor, 'team', publish)
  assert.equal(result.entries.length, 1)
  const first = result.entries[0]
  assert.equal(first.doc.note, '')
  assert.equal((await invite(other)).entries.length, 0)
  const remove = { action: 'remove', id: first.id }
  assert.equal((await invite(reviewer, 'team', remove)).status, 403)
  assert.equal((await invite(other, 'team', remove)).entries.length, 0)
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(url)
  await page.getByTitle('AI 设置').click()
  await page.locator('input[type=password]').fill(reviewer)
  await page.getByText('检测连接').click()
  await page.getByText('顾问工作台', { exact: true }).click()
  await page.getByText('批注 (0)', { exact: true }).click()
  await page.getByLabel('审阅意见').fill('补充项目影响范围')
  await page.getByText('提交批注').click()
  await page.getByText('批注 (1)', { exact: true }).waitFor()
  assert.equal((await invite(admin)).entries[0].comments[0].name, '小周')
  assert.equal((await invite(admin, 'team', remove)).entries.length, 0)
  const account = await invite(personal, 'status')
  assert.equal(account.used, 0)
  assert.equal((await invite(personal, 'assist', { mode: 'invalid' })).status, 422)
  assert.equal((await invite(personal, 'status')).used, 0)
  if (process.env.TEST_AI === '1') {
    const task = {
      mode: 'rewrite',
      section: '简介',
      instruction: '精简',
      jd: '',
      context: '',
      original: '在互联网平台负责产品运营和需求整理。',
    }
    assert.equal((await invite(personal, 'assist', task)).status, 200)
    assert.equal((await invite(personal, 'assist', task)).status, 429)
    console.log('live usage limit verified')
  }
  command('revoke', account.seat.id)
  assert.equal((await invite(personal)).status, 401)
  console.log(
    'seat lifecycle, private notes, team partition, access rules, browser feedback and withdrawal verified',
  )
} finally {
  await browser.close()
  server.close()
  await rm(temp, { recursive: true, force: true })
}
