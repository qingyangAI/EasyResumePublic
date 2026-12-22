import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { sample, normalize } from '../src/model.js'
import { highlights, practiceCopy, practiceMaterial, reviewIssue } from '../src/practice.js'
import { practiceRequest } from '../server/interview.mjs'

const doc = sample()
doc.note = '私人备注'
doc.style.hidden = ['projects']
doc.jd = '高级产品设计师。负责企业协作平台和设计系统。重点考察用户研究、跨团队协作、复杂问题解决及效果验证。'
const { input, destinations } = practiceMaterial(doc)
const history = [{ question: '你的贡献是什么？', answer: '参与整理工单，梳理 16 个场景。' }]
const first = practiceRequest({ ...input, mode: 'probe', history })
assert.ok(first.content.includes(history[0].answer))
for (const excluded of [
  doc.note,
  doc.data.personalInfo.email,
  doc.data.personalInfo.phone,
  doc.data.personalInfo.name,
  doc.data.projects[0].name,
])
  assert.ok(!first.content.includes(excluded))
assert.throws(() => practiceRequest({ ...input, mode: 'recap', history: [] }))
const items = highlights(
  { highlights: [{ rounds: [9] }, { rounds: [1], target: 1, bullet: '参与梳理 16 个场景。' }] },
  history,
  destinations,
)
assert.equal(items.length, 1)
const session = { history, source: JSON.stringify(input) }
const copy = practiceCopy(doc, session, items)
assert.equal(copy.data.workExperiences[0].achievements.at(-1), items[0].bullet)
assert.notDeepEqual(normalize(copy), normalize(doc))
assert.throws(() => practiceCopy({ ...doc, jd: '其他岗位' }, session, items))
for (const bullet of ['主导梳理 16 个场景', '参与整理 16 万个场景', '参与整理 18 个场景'])
  assert.ok(reviewIssue({ ...items[0], bullet }, history))
console.log('Practice evidence isolation, invalid rounds, numeric/role guard, stale resume and append passed')
if (process.env.TEST_AI !== '1') process.exit(0)
const root = process.env.TEST_URL || 'http://127.0.0.1:4618'
const dir = fileURLToPath(new URL('../test-results/practice/', import.meta.url))
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'zh-CN' })
const calls = []
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (req.url().includes('action=assist')) calls.push(req.postDataJSON())
})
page.setDefaultTimeout(14000)
const shot = (name) => page.screenshot({ path: dir + name + '.png' })
const text = (t) => page.getByText(t, { exact: true }).first()
const click = (t) => text(t).click()
const waitFor = async (selector) => {
  await page
    .locator(selector + ', .practice [role=alert]')
    .first()
    .waitFor({ timeout: 120000 })
  if (await page.locator('.practice [role=alert]').count())
    throw Error(await page.locator('.practice [role=alert]').first().innerText())
}
const widths = async (name) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 844 })
    await page.waitForFunction(() =>
      [
        ...document.querySelectorAll('.practice,.practice-scroll,.practice-controls,.jd-revision,dialog'),
      ].every((el) => el.scrollWidth <= el.clientWidth + 1),
    )
    if (width === 390 || width === 1440) await shot(name + '-' + width)
  }
}
try {
  await page.goto(root)
  await page.locator('.dot.ready').waitFor({ state: 'attached' })
  const original = page.url()
  await click('模拟面试')
  await page.getByLabel('目标岗位 JD').fill(doc.jd)
  await widths('setup')
  await click('开始模拟面试')
  const question = page.locator('.current-question h3')
  await waitFor('.current-question')
  const initial = await question.innerText()
  const draft = page.getByLabel('我的面试回答')
  const answer =
    '我在云序科技发现批量授权容易误点。我整理了 37 张客服工单，跟客服复盘后，发现问题集中在权限继承的提示上。我设计了变更预览，和研发一起在沙盒中验证。'
  await draft.fill(answer)
  await page.keyboard.press('Escape')
  await page.reload()
  await click('模拟面试')
  assert.equal(await draft.inputValue(), answer)
  await click('回答并追问')
  await page.locator('.my-answer').first().waitFor({ timeout: 110000 })
  const follow = await question.innerText()
  assert.notEqual(initial, follow)
  assert.deepEqual(calls[1].history, [{ question: initial, answer }])
  console.log('Question and grounded follow-up', initial, follow)
  await widths('followup')
  await draft.fill(
    '我先邀请了 6 位一线管理员试用，发现他们看不懂继承路径。我把变更前后的权限并排呈现，加上可撤回入口。上线后客服按同一口径复核，相关工单从 37 张减少到 9 张。',
  )
  await click('回答并追问')
  await page.locator('.my-answer').nth(1).waitFor({ timeout: 110000 })
  console.log('Third question', await question.innerText())
  await draft.fill(
    '这套变更预览后来被其他产品线采用。我把异常样例整理成组件验收清单，方便研发和测试自己排查。',
  )
  await click('结束并复盘')
  await waitFor('.practice-report')
  assert.equal(calls[3].mode, 'recap')
  assert.equal(calls[3].history.length, 3)
  assert.ok(await page.locator('.practice .jd-revision').count())
  await widths('recap')
  const row = page.locator('.practice .jd-revision').first()
  await row.locator('summary').click()
  await row.locator('select').selectOption('1')
  const bullet = row.locator('textarea')
  const generated = await bullet.inputValue()
  console.log('First insight', generated)
  await bullet.fill('主导项目，提升 999%')
  assert.ok(await row.getByRole('checkbox').isDisabled())
  const selected = '将权限变更前后并排展示，补充变更预览与异常验收清单。'
  await bullet.fill(selected)
  await row.getByRole('checkbox').check()
  await shot('confirmed')
  await click('另存面试优化版 · 1 条')
  await page.waitForURL((url) => url.href !== original)
  await text('已保存至本机').waitFor({ state: 'attached' })
  await page.reload()
  await text('产品设计师 · 示例简历 · 面试优化版').waitFor()
  const stored = await page.evaluate(async () => {
    const req = indexedDB.open('easyresume-studio')
    const db = await new Promise((r) => (req.onsuccess = () => r(req.result)))
    const read = db.transaction('documents').objectStore('documents').getAll()
    return new Promise((r) => (read.onsuccess = () => r(read.result)))
  })
  const next = stored.find((item) => item.name.endsWith('面试优化版'))
  assert.equal(next.data.workExperiences[0].achievements.at(-1), selected)
  assert.deepEqual(stored.find((item) => !item.name.endsWith('面试优化版')).data, sample().data)
  assert.ok(!JSON.stringify(stored).includes(answer))
  assert.deepEqual(errors, [])
  assert.equal(calls.length, 4)
  await page.goto(original)
  await click('模拟面试')
  await text('回看问答').waitFor()
  await click('回看问答')
  assert.equal(await page.locator('.my-answer').count(), 3)
  await writeFile(
    dir + 'check.json',
    JSON.stringify({ browser: browser.version(), calls: calls.map((item) => item.mode), errors }, null, 2),
  )
  console.log(
    'Three answers, recap, edit, new resume, original, transcript privacy, reload and mobile verified',
  )
} catch (e) {
  await shot('failure')
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
