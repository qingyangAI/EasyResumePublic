import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const root = process.env.TEST_URL || 'http://127.0.0.1:4618'
const dir = '../test-results/career/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'zh-CN' })
const text = (name) => page.getByText(name, { exact: true }).first()
const click = (name) => text(name).click()
const screenshot = (name) => page.screenshot({ path: dir + name + '.png' })
const modal = page.locator('dialog[open]').last()
const input = (name) => modal.locator('[name="' + name + '"]')
const calls = []
const errors = []
page.on('request', (r) => {
  if (r.url().includes('action=assist')) calls.push(r.postDataJSON())
})
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(9500)
const jd = '高级产品设计师，负责企业权限设计、用户研究、数据分析和跨团队交付，有 B 端项目经验优先。'
try {
  await page.goto(root)
  await page.locator('.dot.ready').waitFor({ state: 'attached' })
  await click('JD 岗位分析')
  await page.getByLabel('岗位描述（JD）').fill(jd)
  await click('分析 JD，生成 3 份简历')
  await page.locator('.candidate-paper').waitFor({ timeout: 120000 })
  await click('挂到岗位')
  await input('title').fill('高级产品设计师')
  await input('company').fill('星河体验')
  await input('contact').fill('私密联系人')
  await click('确认关联')
  await page.locator('.career-trio').waitFor()
  assert.equal(await page.locator('.career-trio button').count(), 3)
  await screenshot('linked')
  await page.reload()
  await click('简历与 JD')
  for (let i = 0; i < 3; i++) {
    await page.locator('.career-trio button').nth(i).click()
    await page.locator('.candidate-paper').waitFor()
    await page.keyboard.press('Escape')
  }
  await click('对照优化主简历')
  await page.locator('.bound-jd').waitFor({ state: 'attached' })

  await page.locator('.personal-review').waitFor()
  assert.equal(calls.length, 1)
  await page.keyboard.press('Escape')
  await page.locator('.career-entry').click()
  await click('进展')
  await click('AI 教练')
  await input('question').fill('我只有参与用户调研的经验，怎么准备下一场面试？')
  await click('获取建议 · 1 次')
  await page.getByLabel('沟通草稿').waitFor({ timeout: 120000 })
  assert.ok(!JSON.stringify(calls[1]).includes('私密联系人'))
  assert.equal(calls[1].mode, 'career')
  assert.equal(calls[1].jd, jd)
  console.log('Coach', await modal.locator('.assessment p').innerText())
  await screenshot('coach')
  await click('保存到进展')
  await page.locator('.timeline article').waitFor()
  await page.reload()
  await text('教练建议').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'real benchmark pinned, reload, cached grades, scoped JD, private contextual coaching and timeline verified',
  )
} catch (e) {
  await screenshot('failure-ai')
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
