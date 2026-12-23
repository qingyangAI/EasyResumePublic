import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const root = process.env.TEST_URL || 'http://127.0.0.1:4618'
const dir = '../test-results/career/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({
  viewport: { width: 320, height: 763 },
  locale: 'zh-CN',
  hasTouch: true,
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(5000)
const shot = (name) => page.screenshot({ path: dir + name + '.png' })
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const form = page.locator('dialog[open]').last()
const fill = (name, val) => form.locator('[name="' + name + '"]').fill(val)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await page.goto(root)
  await page.locator('.mobile-actions').waitFor()
  await shot('editor320')
  await click('岗位')
  await click('经历库')
  await click('新素材')
  await fill('title', '一线用户访谈')
  await fill('detail', '我对五位用户做了访谈并汇总需求。')
  await click('保存')
  await click('用经历写简历')
  await form.locator('input[type=checkbox]').check()
  await click('带入 AI 写作')
  assert.match(await page.getByLabel('给 AI 的指令').inputValue(), /五位用户/)
  await page.getByLabel('收起面板').click()
  await click('岗位')
  await click('新建岗位')
  await fill('title', '设计师')
  await fill('company', '移动互联')
  await fill('jd', '企业协作体验与用户调研')
  await click('创建岗位')
  await click('关联简历')
  await click('关联通用版')
  await page.locator('.career-file').waitFor()
  await click('经历与奖励')
  await click('关联')
  await page.getByText('已关联', { exact: true }).waitFor()
  await page.reload()
  await page.getByText('已关联', { exact: true }).waitFor()
  await shot('stories320')
  await click('进展')
  await click('记录进展')
  await fill('note', '从内推渠道提交简历')
  await click('保存进展')
  await page.locator('.timeline article').waitFor()
  await shot('progress320')
  await click('岗位列表')
  await page.locator('.career-list>button').first().click()
  await click('安排下一步')
  await fill('task', '下周跟进')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '安排下一步')
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  assert.equal(width, 320)
  assert.deepEqual(errors, [])
  console.log(
    '320px career entry, material selection, AI draft handoff, mobile creation, links, record, reload, Escape focus passed',
  )
} catch (e) {
  await shot('failure-mobile')
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
