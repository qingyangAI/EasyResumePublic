import { chromium } from 'playwright'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = process.env.TEST_URL || 'http://127.0.0.1:4618'
const dir = process.env.TEST_OUTPUT || fileURLToPath(new URL('../test-results/', import.meta.url))
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'zh-CN' })
const errors = []
const logs = []
const report = (label, value) => {
  logs.push([label, value])
  console.log(label, value)
}
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(10000)
const text = (value) => page.getByText(value, { exact: true }).first()
const click = (value) => text(value).click()
const button = (title) => page.getByTitle(title, { exact: true }).first().click()
const snap = (name) => page.screenshot({ path: resolve(dir, name + '.png') })
async function stored() {
  await text('已保存至本机').waitFor({ state: 'attached' })
}
const close = () => page.keyboard.press('Escape')
async function file(label, name) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 40000 }), click(label)])
  await file.saveAs(resolve(dir, name))
}
const exportMenu = () => page.locator('.export').click()
async function upload(name) {
  await page.getByRole('button', { name: /我的简历/ }).click()
  await page.locator('dialog input[type=file]').setInputFiles(resolve(dir, name))
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await stored()
}
try {
  report('browser', browser.version())
  await page.goto(root)
  await stored()
  await page.locator('.dot.ready').waitFor({ state: 'attached' })
  await snap('studio')
  const sampleUrl = page.url()
  for (const width of [320, 390, 768, 881, 1024, 1081, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 820 })
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('body,.viewport,.topbar,.right-panel,.tools')).every(
        (el) => el.scrollWidth <= el.clientWidth + 2,
      ),
    )
    if (width === 390 || width === 1280) await snap('studio-' + width)
  }
  await page.locator('[data-id=personalInfo-0]').click()
  await page.getByLabel('姓名', { exact: true }).fill('林小满')
  await stored()
  await page.reload()
  await text('林小满').waitFor()
  await button('重命名简历')
  await page.getByLabel('文件名称').fill('测试简历')
  await click('保存名称')
  await button('撤销')
  await text('产品设计师 · 示例简历').waitFor()
  await button('重做')
  await text('测试简历').waitFor()
  await page.keyboard.press('Meta+s')
  await button('历史版本')
  await page.locator('.file-row button').first().waitFor()
  await close()
  await click('排版样式')
  await click('杂志')
  await close()
  await page.getByLabel('给 AI 的指令').fill('请精简介绍')
  await button('预览')
  await snap('preview')
  await click('返回编辑')
  assert.equal(await page.getByLabel('给 AI 的指令').inputValue(), '请精简介绍')
  await page.getByLabel('给 AI 的指令').fill('')
  report('autosave / refresh / keyboard / history / style / preview', true)
  await exportMenu()
  await file('JSON 完整备份', 'original.json')
  await file('Excel 内容表格', 'content.xlsx')
  await file('可编辑 Word 文档', 'sample.docx')
  await file('下载 PDF', 'resume.pdf')
  await exportMenu()
  await page.getByRole('checkbox').check()
  await file('下载 PDF', 'anonymous.pdf')
  await click('从零起草一份简历')
  for (const filename of ['sample.docx', 'resume.pdf']) {
    await page.locator('.assistant input[type=file]').setInputFiles(resolve(dir, filename))
    await page.getByText('本机已提取 ' + filename, { exact: false }).waitFor()
    const raw = await page.getByLabel('给 AI 的指令').inputValue()
    assert.ok(raw.includes('林小满') && raw.includes('Framer'))
    report(filename + ' local import', raw.length)
  }
  await click('← 回到分段改写')
  await upload('content.xlsx')
  await text('林小满').waitFor()
  await upload('original.json')
  await exportMenu()
  await file('JSON 完整备份', 'roundtrip.json')
  const json = async (name) => JSON.parse(await readFile(resolve(dir, name), 'utf8'))
  assert.deepEqual(await json('original.json'), await json('roundtrip.json'))
  await close()
  report('PDF / XLSX / JSON roundtrip', true)
  await click('岗位匹配')
  await page.locator('.assistant textarea').fill('产品设计、设计系统、Figma、Python、用户研究')
  await text('✓ Figma').waitFor()
  await snap('match')
  await click('创建投递副本')
  await text('测试简历 · 定向版').waitFor()
  await page.getByRole('button', { name: /简历检查/ }).click()
  await snap('check')
  await click('智能写作')
  if (process.env.TEST_AI === '1') {
    await click('专业润色')
    const suggested = page.getByLabel('建议稿')
    await suggested.waitFor({ timeout: 115000 })
    assert.ok((await suggested.inputValue()).length > 3)
    await snap('rewrite')
    const value = await suggested.inputValue()
    await click('岗位匹配')
    await click('智能写作')
    assert.equal(await suggested.inputValue(), value)
    const ack = page.locator('.proposal input')
    await suggested.fill('使用 AI 与反馈改进产品体验。')
    if (await ack.count()) await ack.check()
    await click('采用建议')
    assert.ok(
      (await page
        .locator('.sheet')
        .innerText()
        .catch(() => '')) || (await page.locator('.sheet').textContent()),
    )
    await text('使用 AI 与反馈改进产品体验。').first().waitFor()
    await button('历史版本')
    await page.locator('.file-row').filter({ hasText: 'AI 改写前' }).getByRole('button').click()
    assert.ok(!(await page.locator('.sheet').textContent()).includes('使用 AI 与反馈改进产品体验。'))
    await page.getByLabel('改写段落').selectOption('workExperiences:0')
    await page.getByLabel('改写范围').selectOption('1')
    await click('专业润色')
    await suggested.waitFor({ timeout: 115000 })
    await suggested.fill('仅修改第二行。')
    await page.locator('.proposal input').check()
    await click('采用建议')
    const revised = await page.locator('.sheet').textContent()
    assert.ok(
      revised.includes('仅修改第二行。') &&
        revised.includes('32 位企业用户') &&
        revised.includes('AI 助手的对话体验'),
    )
    report('one achievement edit with missing number warning', true)
    await click('从零起草一份简历')
    await page
      .getByLabel('给 AI 的指令')
      .fill(
        '我叫顾安，应聘前端工程师，熟悉 React、TypeScript。在明月公司任前端工程师，2022 年至今。参与重构，首屏时间缩短 20%。',
      )
    await page.getByLabel('发送指令').click()
    await text('存为新简历').waitFor({ timeout: 115000 })
    await snap('draft')
    if (await ack.count()) await ack.check()
    await click('存为新简历')
    await page.locator('.sheet').getByText('顾安', { exact: true }).waitFor()
    report('live AI / acceptance / restore / draft', true)
  }
  await page.goto(root + '/templates')
  await page.locator('dialog').waitFor()
  assert.equal(await page.locator('.grid-cards button').count(), 21)
  await page.locator('.grid-cards button').first().click()
  await page.goto(root + '/resumes')
  await page.locator('dialog').waitFor()
  await close()
  await page.goto(sampleUrl)
  await text('林小满').waitFor()
  const long = await json('original.json')
  long.data.workExperiences = Array.from({ length: 12 }, (_, i) => ({
    ...long.data.workExperiences[0],
    company: '第 ' + (i + 1) + ' 家企业',
  }))
  long.data.tags = ['尾部标志']
  await writeFile(resolve(dir, 'long.json'), JSON.stringify(long))
  const compact = { ...long, data: { ...long.data, workExperiences: long.data.workExperiences.slice(0, 4) } }
  await writeFile(resolve(dir, 'compact.json'), JSON.stringify(compact))
  await upload('compact.json')
  assert.ok((await page.locator('.sheet').count()) > 1)
  await click('一页优化')
  assert.equal(await page.locator('.sheet').count(), 1)
  assert.ok((await page.locator('.sheet').textContent()).includes('尾部标志'))
  report('one page compact retained last section', true)
  await upload('long.json')
  assert.ok((await page.locator('.sheet').count()) > 1)
  await click('一页优化')
  await page.locator('.toast').filter({ hasText: '未删除' }).waitFor()
  await exportMenu()
  await file('下载 PDF', 'long.pdf')
  await page.pdf({ path: resolve(dir, 'print.pdf'), preferCSSPageSize: true })
  report('routes / pagination', await page.locator('.sheet').count())
  await page.setViewportSize({ width: 390, height: 844 })
  await button('预览')
  await page.locator('.reading').waitFor()
  assert.ok((await page.locator('.reading').textContent()).includes('尾部标志'))
  await snap('reading')
  await click('查看 A4 排版')
  await page.locator('.viewport').waitFor()
  await click('返回编辑')
  await page.locator('.mobile-actions').getByRole('button', { name: '编辑', exact: true }).click()
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.right-panel')), true)
  await page.locator('.field textarea').first().fill('手机端改写内容')
  await snap('mobile-edit')
  await click('完成')
  await page.reload()
  await text('手机端改写内容').waitFor()
  await click('AI 助手')
  await snap('mobile-assistant')
  await click('从零起草一份简历')
  await page.getByLabel('给 AI 的指令').fill('手机端整份起草')
  await page.getByLabel('收起面板').click()
  await click('AI 助手')
  await text('把经历讲给我听').waitFor()
  assert.equal(await page.getByLabel('给 AI 的指令').inputValue(), '手机端整份起草')
  await page.getByLabel('收起面板').click()
  await button('菜单')
  await page.getByRole('button', { name: /我的简历/ }).click()
  await snap('mobile-library')
  await close()
  await snap('mobile')
  report('mobile edit / reload / AI panel / library', true)
  const importContext = await browser.newContext()
  const migrated = await importContext.newPage()
  await migrated.goto(root + '/mark.svg')
  await migrated.evaluate(
    (data) => localStorage.setItem('resumeList', JSON.stringify([{ name: '旧版简历', id: 'legacy', data }])),
    long.data,
  )
  await migrated.goto(root + '/editor/legacy')
  await migrated.getByText('旧版简历', { exact: true }).waitFor()
  await migrated.reload()
  await migrated.getByText('旧版简历', { exact: true }).waitFor()
  assert.ok(await migrated.evaluate(() => !!localStorage.getItem('resumeList')))
  report('legacy migration retained', true)
  const other = await migrated.context().newPage()
  await other.goto(migrated.url())
  await other.getByText('旧版简历', { exact: true }).waitFor()
  for (const [i, tab] of [migrated, other].entries()) {
    await tab.locator('[data-id=personalInfo-0]').click()
    await tab.getByLabel('姓名', { exact: true }).fill(i ? '并行稿' : '本机稿')
    await tab.getByText('已保存至本机', { exact: true }).waitFor({ state: 'attached' })
  }
  await other
    .getByText(/旧版简历 · 并行编辑副本/)
    .first()
    .waitFor()
  await migrated.reload()
  await migrated.locator('.sheet').getByText('本机稿', { exact: true }).waitFor()
  await other.reload()
  await other.locator('.sheet').getByText('并行稿', { exact: true }).waitFor()
  report('two tabs both retained', true)
  assert.deepEqual(errors, [])
  await writeFile(resolve(dir, 'results.json'), JSON.stringify(logs, null, 2))
} catch (e) {
  await snap('failure')
  console.error('Page errors', errors)
  throw e
} finally {
  await browser.close()
}
