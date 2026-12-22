export async function extract(file) {
  if (!file || file.size > 12 * 1024 * 1024) throw Error('请选用 12 MB 以内的文件')
  const buffer = await file.arrayBuffer()
  if (/\.docx$/i.test(file.name)) {
    const { default: mammoth } = await import('mammoth/mammoth.browser.js')
    return (await mammoth.extractRawText({ arrayBuffer: buffer })).value.trim()
  }
  if (/\.pdf$/i.test(file.name)) {
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
    const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    GlobalWorkerOptions.workerSrc = worker
    const task = getDocument({ data: buffer })
    try {
      const pdf = await task.promise
      if (pdf.numPages > 30) throw Error('请选用 30 页以内的简历')
      const pages = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        pages.push(
          content.items
            .filter((item) => 'str' in item)
            .map((item) => (item.str || '') + (item.hasEOL ? '\n' : ''))
            .join(''),
        )
      }
      return pages.join('\n').trim()
    } finally {
      await task.destroy()
    }
  }
  return new TextDecoder().decode(buffer).trim()
}
export async function word(doc, anonymous) {
  const { Document, Packer, Paragraph, TextRun, ImageRun, Footer, BorderStyle, AlignmentType } =
    await import('docx')
  const { sections, hasContent } = await import('./model.js')
  const d = doc.data,
    p = d.personalInfo,
    s = doc.style
  const accent = s.theme === 'minimal' ? '202733' : s.color.slice(1)
  const size = Math.round(s.size * 1.5)
  const children = []
  function add(text, style = {}, options = {}) {
    if (!text?.trim()) return
    children.push(
      new Paragraph({
        spacing: { before: 60, after: 40, line: Math.round(s.spacing * 180) },
        widowControl: true,
        children: [new TextRun({ text, size, color: '303747', ...style })],
        ...options,
      }),
    )
  }
  function heading(label) {
    add(
      label,
      { bold: true, size: size + 5, color: accent },
      {
        keepNext: true,
        spacing: { before: 190, after: 80 },
        border: { bottom: { color: 'DCE0EA', size: 5, style: BorderStyle.SINGLE } },
      },
    )
  }
  const bullet = (value) => add(value, {}, { bullet: { level: 0 } })
  if (!anonymous && s.photo) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new ImageRun({
            data: Uint8Array.from(atob(s.photo.split(',')[1]), (c) => c.charCodeAt(0)),
            type: 'jpg',
            transformation: { width: 64, height: 79 },
          }),
        ],
      }),
    )
  }
  add(
    [anonymous ? '候选人' : p.name, p.title].filter(Boolean).join('  |  '),
    { bold: true, size: 39, color: '1B2331' },
    { keepNext: true },
  )
  if (!anonymous) {
    add([p.phone, p.email, p.targetCity, p.blog, p.github, p.age].filter(Boolean).join('    '), { size: 20 })
    p.works.forEach((w) => add([w.name, w.url].filter(Boolean).join(' · ')))
  }
  for (const key of d.sectionOrder) {
    if (s.hidden.includes(key) || !hasContent(d, key)) continue
    const rows = d[key]
    if (key !== 'custom') heading(sections[key])
    if (key === 'workExperiences' || key === 'projects') {
      rows.forEach((r) => {
        add(
          [r.company || r.name, r.position || r.role, r.period].filter(Boolean).join('    '),
          { bold: true },
          { keepNext: true },
        )
        add(
          [
            r.companyType,
            r.promotionPath,
            r.reportTo && '汇报对象 ' + r.reportTo,
            r.subordinates && '团队 ' + r.subordinates,
          ]
            .filter(Boolean)
            .join(' · '),
        )
        ;[...(r.achievements || []), ...(r.responsibilities || []), ...(r.description || [])].forEach(bullet)
      })
    } else if (key === 'education') {
      add(
        [
          rows.school,
          rows.major,
          rows.degree,
          rows.level,
          rows.duration && rows.duration + ' 年制',
          rows.period,
        ]
          .filter(Boolean)
          .join('    '),
        { bold: true },
      )
      rows.achievements.forEach(bullet)
    } else if (key === 'tags') add(rows.join('  /  '))
    else if (key === 'custom')
      rows.forEach((r) => {
        heading(r.name)
        r.body.split('\n').forEach((t) => add(t))
      })
    else if (key === 'advantages') rows.forEach((t) => add(t))
    else if (key === 'careerObjective') add(rows)
    else rows.forEach(bullet)
  }
  const edge = s.margin * 15
  const output = new Document({
    creator: 'EasyResume',
    styles: {
      default: {
        document: { run: { font: { ascii: 'Arial', hAnsi: 'Arial', eastAsia: 'Microsoft YaHei' } } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: edge, bottom: edge, left: edge, right: edge },
          },
        },
        footers: s.brand
          ? { default: new Footer({ children: [new Paragraph({ text: s.brand })] }) }
          : undefined,
        children,
      },
    ],
  })
  const url = URL.createObjectURL(await Packer.toBlob(output))
  const link = document.createElement('a')
  link.href = url
  link.download = (anonymous ? '候选人简历' : doc.name) + '.docx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
