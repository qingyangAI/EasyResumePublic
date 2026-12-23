import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { sample } from '../src/model.js'
import { annual, attach, careerContext, detach, logEvent, makeEdition, newJob } from '../src/career.js'
import { coachRequest } from '../server/assistant.mjs'
const record = sample()
record.note = '隐私笔记'
record.style.hidden = ['projects']
const role = newJob({
  title: '产品设计师',
  company: '云鲸科技',
  jd: '负责设计和增长',
  contact: '不要泄露联系人',
  offer: { base: '98765', months: '12', fixed: '600' },
})
const first = attach(role, record.id)
const special = makeEdition(record, first, [{ kind: '荣誉证书', title: '一等设计奖', detail: '用户研究' }])
const second = attach(first, special.id, true)
assert.equal(attach(first, record.id).links.length, 1)
assert.equal(detach(second, record.id).primary, special.id)
assert.equal(record.data.honors.includes('一等设计奖 · 用户研究'), false)
assert.equal(special.data.honors.at(-1), '一等设计奖 · 用户研究')
assert.equal(annual(role.offer), 1185780)
const applied = logEvent(first, { at: '2026-03-01T11:30', stage: '已投递' }, record)
const old = record.name
record.name = '改变原文件'
assert.equal(applied.events[0].snapshot.name, old)
assert.equal(applied.events[0].snapshot.note, '')
assert.equal(logEvent(applied, { at: '2026-02-28T11:30', stage: '准备中' }).stage, '已投递')
const request = coachRequest({
  ...careerContext(role, record, [{ id: 'abc', title: '未授权经历', detail: '' }]),
  question: '',
  notes: '',
  private: '秘密',
})
for (const secret of [
  record.note,
  role.contact,
  role.offer.base,
  '未授权经历',
  '秘密',
  record.data.projects[0].name,
  record.data.personalInfo.email,
])
  assert.ok(!request.content.includes(secret))
console.log('links, immutable application snapshot, salary and AI context isolation passed')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'zh-CN' })
page.setDefaultTimeout(6000)
const dir = '../test-results/career/'
await mkdir(dir, { recursive: true })
const shot = (name) => page.screenshot({ path: dir + name + '.png' })
const btn = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
const click = (name, root = page) => btn(name, root).click()
const modal = page.locator('dialog[open]').last()
const field = (name) => modal.locator('[name="' + name + '"]')
const fill = (name, value) => field(name).fill(value)
const save = async (name = '保存') => {
  await click(name, modal)
  await page.locator('dialog[open]').last().waitFor({ state: 'hidden' })
}
const route = process.env.TEST_URL || 'http://127.0.0.1:4618'
const jd =
  '高级产品设计师，负责 B 端 AI 助手、权限管理和企业协作设计。要求用户研究、可用性测试、数据分析、设计系统和跨团队协作，具备五年经验。'
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('dialog', async (dialog) => {
  console.log('dialog', dialog.message())
  await dialog.accept()
})
const sizes = async (name) => {
  for (const width of [320, 390, 768, 871, 1080, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 844 })
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.career,.career-top,.career-rail,.career-detail,.career-page,.journey,.career-block,.career-tabs,.career-heading,.modal-inner,.career-path,.career-trio,.career-file,dialog',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
    )
    assert.deepEqual(overflow, [], name + width + JSON.stringify(overflow))
    if (width === 390 || width === 1440) await shot(name + '-' + width)
  }
}
async function create(title, company, description) {
  await click('新建岗位')
  await fill('title', title)
  await fill('company', company)
  await fill('jd', description)
  await fill('contact', '未发送的联系人')
  await fill('channel', '内推')
  await fill('url', 'https://example.com/role')
  await save('创建岗位')
  await click('关联简历')
  await click('关联通用版', modal)
  await modal.waitFor({ state: 'hidden' })
}
async function log(stage, note) {
  await click('记录进展')
  await modal.locator('select').first().selectOption({ label: stage })
  if (stage === '一面') await fill('questions', '用户访谈样本如何选取？如何量化设计成效？')
  await fill('note', note)
  await save('保存进展')
}
async function salary(amount) {
  await click('薪酬与入职')
  await click('记录条件')
  await fill('base', amount)
  await fill('months', '14')
  await fill('deadline', '2027-01-01')
  await fill('terms', '弹性时间，浮动奖金另计')
  await save()
}
try {
  await page.goto(route)
  await page.locator('.career-entry').click()
  await sizes('empty')
  await create('高级产品设计师', '云鲸科技', jd)
  await sizes('files')
  await click('经历与奖励')
  await click('新素材')
  await field('kind').selectOption('荣誉证书')
  await fill('title', '年度体验设计奖')
  await fill('detail', '后台权限设计项目')
  await save()
  await click('另存素材专版')
  await page.locator('.career-file').nth(1).waitFor()
  await click('进展')
  await log('已投递', '官网提交，简历已查收')
  await log('一面', '明确个人贡献，二面准备权限管理改版的落地数据。')
  await click('安排下一步')
  await fill('task', '二面 · 作品集讲解与项目答辩')
  await fill('at', '2027-01-04T10:30')
  await save()
  const calendar = page.waitForEvent('download')
  await click('加入日历')
  assert.match((await calendar).suggestedFilename(), /ics$/)
  await sizes('journey')
  console.log('job creation, shared resume, linked award, edition, real interview and iCalendar passed')
  await page.reload()
  await page.getByText('二面 · 作品集讲解与项目答辩', { exact: true }).last().waitFor()
  await salary('35000')
  await create('产品设计专家', '见山工作室', '负责移动端搜索体验和协作。')
  await click('进展')
  assert.equal(await page.locator('.timeline article').count(), 0)
  await log('谈薪', '初次沟通薪酬')
  await salary('30000')
  await click('Offer 对比')
  await sizes('compare')
  assert.ok((await page.locator('.story-grid').innerText()).includes('490,000'))
  await click('我的岗位')
  await page.locator('.career-list > button').filter({ hasText: '云鲸科技' }).click()
  await sizes('many')
  if (process.env.COMPARE) {
    const variation = await page.addStyleTag({
      content:
        '.career-split{flex-direction:column;overflow:auto}.career-rail{width:100%;flex:none}.career-rail-head{display:flex;justify-content:space-between}.career-list{display:flex}.career-local{display:none}.career-detail{overflow:visible}',
    })
    await shot('horizontal-1440')
    await variation.evaluate((el) => el.remove())
  }
  await click('简历与 JD')
  assert.equal(await page.locator('.career-file').count(), 2)
  await click('模拟面试', page.locator('.career-file').first())
  await page.locator('.practice .bound-jd').waitFor()
  assert.ok((await modal.innerText()).includes('权限管理'))
  await page.keyboard.press('Escape')
  await page.locator('.career-entry').click()
  await click('进展')
  for (const stage of ['二面', '三面', '终面', '谈薪', '已获 Offer', '待入职', '试用期'])
    await log(stage, '记录 ' + stage)
  await click('薪酬与入职')
  await click('添加目标')
  await fill('title', '30 天内完成需求梳理')
  await fill('result', '梳理出六条改进建议并逐项验收')
  await save()
  await click('完成目标')
  await page.getByText('已完成', { exact: true }).waitFor()
  await click('存入经历库')
  await page.locator('.goal-item button:disabled').waitFor()
  await sizes('goals')
  await click('求职数据备份')
  const file = page.waitForEvent('download')
  await click('导出求职备份')
  await modal.locator('input[type=file]').setInputFiles(await (await file).path())
  await save('确认恢复副本')
  await page.locator('.career-list > button').nth(3).waitFor()
  await page.getByLabel('岗位操作').click()
  await click('归档岗位')
  await page.locator('.career-list > button').nth(3).waitFor({ state: 'detached' })
  await page.getByLabel('筛选岗位').selectOption('已归档')
  await page.getByLabel('岗位操作').click()
  await click('恢复岗位')
  await page.locator('.career-list > button').first().waitFor({ state: 'detached' })
  assert.equal(await page.locator('.career-list > button').count(), 0)
  await page.getByLabel('筛选岗位').selectOption('全部')
  assert.equal(await page.locator('.career-list > button').count(), 4)
  await page.getByLabel('岗位操作').click()
  await click('归档岗位')
  await page.locator('.career-list > button').nth(3).waitFor({ state: 'detached' })
  await page.getByLabel('筛选岗位').selectOption('已归档')
  await page.getByLabel('岗位操作').click()
  await click('删除岗位')
  await page.locator('.career-list > button').nth(2).waitFor()
  await page.reload()
  await page.locator('.career-list > button').nth(2).waitFor()
  assert.equal(await page.locator('.career-list > button').count(), 3)
  assert.deepEqual(errors, [])
  console.log(
    'shared resume isolation, scoped practice, interview rounds, negotiation, offer comparison, probation, restore and archive passed',
  )
} catch (e) {
  await shot('failure')
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
