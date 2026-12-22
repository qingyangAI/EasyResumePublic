import { chromium } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createDoc, sample, normalize } from '../src/model.js'
import { evidenceFor, introduced, validRevision, suggestions, tailoredCopy } from '../src/interview.js'
import { interviewRequest } from '../server/interview.mjs'

const jd =
  '高级产品设计师 · 企业协作平台。负责 B 端 AI 助手和数据分析产品体验，结合用户研究、可用性测试和转化数据优化工作流。推动跨团队设计系统落地，要求 5 年经验、熟练 Figma。有 SQL 实验分析和多人团队管理经验优先。'
const doc = sample()
doc.jd = jd
doc.note = '私密记录'
doc.style.hidden = ['projects']
const input = evidenceFor(doc)
const context = interviewRequest(input.request).content
for (const excluded of [
  doc.note,
  doc.data.personalInfo.name,
  doc.data.personalInfo.phone,
  doc.data.personalInfo.email,
  doc.data.projects[0].name,
])
  assert.ok(!context.includes(excluded))
assert.deepEqual(interviewRequest({ mode: 'benchmark', jd, doc }).content, JSON.stringify({ jd }))
assert.throws(() => interviewRequest({ mode: 'benchmark', jd: ' ' }))
assert.throws(() => interviewRequest({ mode: 'benchmark', jd: 'x'.repeat(8001) }))
assert.throws(() => interviewRequest({ mode: 'tailor', jd, context: '', lines: [] }))
assert.equal(evidenceFor(createDoc()).lines.length, 0)
assert.equal(validRevision('参与用户调研', '主导用户调研'), false)
assert.equal(validRevision('参与用户调研', '独自完成用户调研'), false)
assert.equal(validRevision('覆盖 10 名用户', '服务 10 万名用户'), false)
assert.equal(validRevision('周期 12 天', '周期为 12 年'), false)
assert.equal(validRevision('从 68% 提升至 91%', '由 91% 降至 68%'), false)
const duties = sample()
duties.data.workExperiences[0].responsibilities = ['整理客服反馈']
const duty = evidenceFor(duties).lines.find((row) => row.duties)
assert.equal(
  tailoredCopy(duties, '产品', [{ ...duty, rewrite: '汇总客服反馈' }]).data.workExperiences[0]
    .responsibilities[0],
  '汇总客服反馈',
)
assert.equal(validRevision('访谈 12 名用户', '访谈用户'), false)
assert.equal(validRevision('带来 20% 增长', '带来 25% 增长'), false)
assert.deepEqual(introduced('可用性测试', '开展可用性测试和转化数据分析', '转化数据分析'), ['转化数据分析'])
const rows = suggestions(input.lines, [
  { id: 1, rewrite: '假的 8%' },
  { id: 2, rewrite: '交付周期缩短 30%，推动 4 条产品线落地，沉淀 86 个基础组件与 12 套业务模式。' },
  { id: 999, rewrite: '不应出现' },
])
assert.equal(rows.length, 1)
const copy = tailoredCopy(doc, '设计师', rows)
assert.notEqual(copy.id, doc.id)
assert.equal(copy.data.workExperiences[0].achievements[1], rows[0].rewrite)
assert.equal(copy.data.workExperiences[0].achievements[0], doc.data.workExperiences[0].achievements[0])
assert.notEqual(doc.data.workExperiences[0].achievements[1], rows[0].rewrite)
assert.deepEqual(copy.style, doc.style)
assert.equal(copy.note, doc.note)
assert.equal(normalize(copy).jd, jd)
assert.throws(() => tailoredCopy(copy, '设计师', rows))
console.log('Evidence isolation, JD limits, unsupported numbers, scope, stale lines, copy integrity passed')
if (process.env.TEST_AI !== '1') process.exit(0)

const root = process.env.TEST_URL || 'http://127.0.0.1:4618'
const dir = process.env.TEST_OUTPUT || fileURLToPath(new URL('../test-results/interview/', import.meta.url))
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'zh-CN' })
const errors = []
const calls = []
const log = []
const report = (s) => {
  console.log(s)
  log.push(s)
}
const text = (label) => page.getByText(label, { exact: true }).first()
const click = (label) => text(label).click()
const shot = (name) => page.screenshot({ path: resolve(dir, name + '.png') })
const sizes = async (name) => {
  for (const width of [320, 390, 700, 768, 1140, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 844 })
    await page.waitForFunction(() =>
      [
        ...document.querySelectorAll(
          'dialog,.comparison-body,.candidate-paper,.jd-revision,.interview,.candidate-switch,.comparison-actions',
        ),
      ].every((el) => el.scrollWidth <= el.clientWidth + 1),
    )
    if ([390, 768, 1440].includes(width)) await shot(name + '-' + width)
  }
}
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (request) => {
  if (request.url().includes('action=assist')) calls.push(request.postDataJSON())
})
page.on('response', (r) => {
  if (r.url().includes('action=assist')) console.log('AI', r.status())
})
page.setDefaultTimeout(20000)
const analyze = async (selector) => {
  await page
    .locator(selector + ', .interview [role=alert]')
    .first()
    .waitFor({ timeout: 120000 })
  const alert = page.locator('.interview [role=alert]')
  if (await alert.count()) throw Error(await alert.innerText())
}
try {
  report('Chrome ' + browser.version())
  await page.goto(root)
  await text('已保存至本机').waitFor({ state: 'attached' })
  const original = page.url()
  if (process.env.TEST_SEAT) {
    await page.getByTitle('AI 设置').click()
    await page.locator('input[type=password]').fill((await readFile(process.env.TEST_SEAT, 'utf8')).trim())
    await click('检测连接')
    await page.locator('dialog').waitFor({ state: 'hidden' })
  }
  await page.locator('.dot.ready').waitFor({ state: 'attached' })
  await click('JD 岗位分析')
  const jdBox = page.getByLabel('岗位描述（JD）')
  await jdBox.fill('x'.repeat(8001))
  assert.ok(await text('分析 JD，生成 3 份简历').isDisabled())
  await jdBox.fill(jd)
  await text('✓ Figma').waitFor()
  await shot('input')
  await click('分析 JD，生成 3 份简历')
  await page.getByText(/正在拆解岗位/).waitFor()
  await shot('loading')
  await analyze('.candidate-paper')
  assert.deepEqual(calls, [{ mode: 'benchmark', jd }])
  await sizes('candidate')
  const papers = new Set()
  for (const grade of ['有待验证', '符合预期', '超出预期']) {
    await page.locator('.candidate-switch button').filter({ hasText: grade }).click()
    assert.equal(await page.locator('.criterion').count(), 3)
    assert.ok((await page.locator('.assessment p').first().innerText()).length > 5)
    papers.add(await page.locator('.candidate-paper ul').innerText())
  }
  assert.equal(papers.size, 3)
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click('示例 PDF')])
  await file.saveAs(resolve(dir, 'candidate.pdf'))
  report('Three distinct resumes, requirements, interviewer notes and sample PDF verified')
  await page.getByRole('dialog').getByText('优化我的简历', { exact: true }).click()
  await click('开始优化 · 1 次 AI 用量')
  await analyze('.personal-review h3')
  assert.equal(calls.length, 2)
  assert.equal(calls[1].mode, 'tailor')
  assert.deepEqual(calls[1], evidenceFor({ ...sample(), jd }).request)
  await sizes('personal')
  const first = page.locator('.jd-revision').first()
  assert.ok(await first.count(), 'No usable suggestions')
  const checkbox = first.getByRole('checkbox')
  const editor = first.locator('textarea')
  const approved = await editor.inputValue()
  await checkbox.check()
  await editor.fill(approved + ' 增加 999%')
  assert.equal(await checkbox.isChecked(), false)
  assert.ok(await checkbox.isDisabled())
  await editor.fill(approved + '。')
  await page.keyboard.press('Escape')
  await click('智能写作')
  await click('岗位匹配')
  await click('查看我的优化建议')
  assert.equal(await editor.inputValue(), approved + '。')
  await editor.fill(approved)
  await checkbox.check()
  await shot('confirmed')
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await page.reload()
  await click('JD 岗位分析')
  await text('查看我的优化建议').waitFor()
  await jdBox.fill('另一份新的 JD')
  await text('分析 JD，生成 3 份简历').waitFor()
  assert.equal(await text('查看我的优化建议').count(), 0)
  await jdBox.fill(jd)
  await click('查看我的优化建议')
  await first.waitFor()
  assert.equal(calls.length, 2)
  report(
    'Private optimization, numeric guard, report reload, changed JD invalidation and mobile widths passed',
  )
  await checkbox.check()
  await click('另存投递版 · 1 条')
  await page.waitForURL((u) => u.href !== original)
  await text('已保存至本机').waitFor({ state: 'attached' })
  const saved = async () =>
    page.evaluate(async () => {
      const req = indexedDB.open('easyresume-studio')
      const db = await new Promise((r) => (req.onsuccess = () => r(req.result)))
      const read = db
        .transaction('documents')
        .objectStore('documents')
        .get(location.pathname.split('/').at(-1))
      return new Promise((r) => (read.onsuccess = () => r(read.result)))
    })
  const next = await saved()
  assert.ok(next.name.endsWith('投递版'))
  const personal = sample().data.personalInfo
  assert.deepEqual(next.data.personalInfo, personal)
  assert.equal(next.jd, jd)
  assert.ok(JSON.stringify(next.data).includes(JSON.stringify(approved).slice(1, -1)))
  await page.goto(original)
  await text('已保存至本机').waitFor({ state: 'attached' })
  assert.deepEqual((await saved()).data, sample().data)
  assert.deepEqual(errors, [])
  report('Optimized draft persisted, original unchanged, no page errors')
  await writeFile(resolve(dir, 'result.json'), JSON.stringify(log, null, 2))
} catch (e) {
  await shot('failure')
  console.log('Page errors', errors)
  throw e
} finally {
  await browser.close()
}
