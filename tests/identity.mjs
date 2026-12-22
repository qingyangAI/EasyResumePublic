import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { setTimeout } from 'node:timers/promises'
const container = 'easyresume-test-' + randomUUID().slice(0, 8)
const temp = await mkdtemp(join(tmpdir(), 'resume-oidc-'))
const dir = fileURLToPath(new URL('../test-results/identity/', import.meta.url))
await mkdir(dir, { recursive: true })
const origin = 'http://127.0.0.1:14618'
const issuer = 'http://127.0.0.1:18762/realms/studio'
const secret = randomUUID()
const dbPath = join(temp, 'test.db')
const users = ['owner', 'member'].map((username) => ({
  id: randomUUID(),
  username,
  firstName: 'Studio',
  lastName: username,
  email: username + '@example.test',
  enabled: true,
  emailVerified: true,
  credentials: [{ type: 'password', value: randomUUID(), temporary: false }],
}))
const browser = await chromium.launch({ channel: 'chrome' })
const server = spawn(process.execPath, ['server/start.mjs'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: {
    ...process.env,
    RESUME_ORIGIN: origin,
    RESUME_ISSUER: issuer,
    RESUME_CLIENT_ID: 'studio',
    RESUME_CLIENT_SECRET: secret,
    RESUME_OWNER: users[0].id,
    RESUME_DATABASE: dbPath,
    PORT: '14618',
  },
  stdio: ['ignore', 'ignore', 'inherit'],
})
const docker = (...args) => execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] })
let page
try {
  await writeFile(
    join(temp, 'studio-realm.json'),
    JSON.stringify({
      realm: 'studio',
      enabled: true,
      sslRequired: 'none',
      users,
      clients: [
        {
          clientId: 'studio',
          enabled: true,
          protocol: 'openid-connect',
          publicClient: false,
          secret,
          redirectUris: [origin + '/api/callback'],
          standardFlowEnabled: true,
          directAccessGrantsEnabled: false,
          attributes: { 'pkce.code.challenge.method': 'S256' },
        },
      ],
    }),
  )
  docker(
    'run',
    '--rm',
    '-d',
    '--name',
    container,
    '-p',
    '127.0.0.1:18762:8080',
    '-v',
    join(temp, 'studio-realm.json') + ':/opt/keycloak/data/import/studio-realm.json:ro',
    'quay.io/keycloak/keycloak:26.8.2',
    'start-dev',
    '--import-realm',
  )
  for (let i = 0; i < 90; i++) {
    if (
      await fetch(issuer + '/.well-known/openid-configuration')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await setTimeout(1000)
  }
  assert.ok((await fetch(issuer + '/.well-known/openid-configuration')).ok)
  console.log('real isolated identity server ready')
  const api = async (tab, action, body) => {
    const r = await tab.request.fetch(origin + '/api/studio?action=' + action, {
      method: body ? 'POST' : 'GET',
      data: body,
    })
    return { code: r.status(), ...(await r.json()) }
  }
  async function sign(user) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 950 } })
    page = await context.newPage()
    page.setDefaultTimeout(8000)
    console.log('Testing', user.username)
    const ready = page.waitForResponse((r) => r.url() === origin + '/sso-return.html')
    await page.goto(origin)
    await ready
    assert.equal((await api(page, 'status')).allowed, false)
    await page.getByText('登录清扬账号', { exact: true }).first().click()
    await page.getByText('统一登录', { exact: true }).click()
    await page.locator('#username').fill(user.username)
    await page.locator('#password').fill(user.credentials[0].value)
    await page.locator('#kc-login').click()
    await page.waitForURL(origin + '/editor/**')
    await page.locator('.dot.ready').waitFor({ state: 'attached', timeout: 10000 })
    return page
  }
  const member = await sign(users[1])
  const personal = await api(member, 'status')
  assert.equal(personal.plan, 'personal')
  assert.equal(personal.team, false)
  assert.equal(personal.used, 0)
  assert.equal((await api(member, 'team')).code, 403)
  assert.equal(
    (await api(member, 'plan', { action: 'approve', id: personal.seat.id, plan: 'team' })).code,
    403,
  )
  await member.getByTitle('AI 设置').click()
  await member.screenshot({ path: join(dir, 'member.png') })
  await member.getByText('申请开通', { exact: true }).first().click()
  await member.getByText('已提交申请', { exact: true }).waitFor()
  const owner = await sign(users[0])
  const status = await api(owner, 'status')
  assert.ok(status.owner && status.team && status.plan === 'team' && status.seat.monthly === 1000)
  await owner.getByTitle('AI 设置').click()
  await owner.getByText('批准开通', { exact: true }).waitFor()
  await owner.screenshot({ path: join(dir, 'owner.png') })
  await owner.getByText('批准开通', { exact: true }).click()
  await owner.getByText('套餐申请 · 0', { exact: true }).waitFor()
  assert.equal((await api(member, 'status')).plan, 'pro')
  console.log('SSO, automatic personal / owner, application, approval and member separation passed')
  const db = new DatabaseSync(dbPath)
  db.prepare('UPDATE sessions SET checked=0').run()
  assert.equal((await api(member, 'status')).allowed, true)
  db.prepare("UPDATE accounts SET expires='2000-01-01' WHERE id=?").run(personal.seat.id)
  assert.ok((await api(member, 'status')).expired)
  assert.equal((await api(member, 'assist', { mode: 'probe' })).code, 401)
  await member.getByText('刷新套餐状态').click()
  await member.getByText('立即开通').click()
  await member.getByText('当前套餐', { exact: true }).waitFor()
  assert.equal((await api(member, 'status')).plan, 'personal')
  await api(member, 'plan', { action: 'request', plan: 'team' })
  assert.equal(
    (
      await api(owner, 'plan', {
        action: 'approve',
        id: personal.seat.id,
        plan: 'team',
        organization: status.seat.org,
      })
    ).code,
    200,
  )
  const team = await api(member, 'status')
  assert.equal(team.seat.org, status.seat.org)
  assert.equal(team.seat.role, 'editor')
  console.log('Administrator-approved team membership verified')
  db.close()
  await member.getByText('退出本站').click()
  await member.getByText('登录清扬账号', { exact: true }).waitFor()
  assert.equal((await api(member, 'status')).allowed, false)
  const other = await member.context().newPage()
  page = other
  await other.goto(origin)
  await other.locator('.dot.ready').waitFor({ state: 'attached', timeout: 15000 })
  assert.equal((await api(other, 'status')).seat.id, personal.seat.id)
  console.log('refresh, expiry, free activation, logout and silent SSO reuse passed')
} catch (error) {
  if (page) await page.screenshot({ path: join(dir, 'failure.png') })
  console.log(
    error.name,
    error.message.split('\n')[0].slice(0, 100),
    error.stack.match(/identity.mjs:[0-9]+/)?.[0],
  )
  process.exitCode = 1
} finally {
  server.kill()
  await browser.close()
  await Promise.resolve()
    .then(() => docker('rm', '-f', container))
    .catch(() => null)
  await rm(temp, { recursive: true, force: true })
}
