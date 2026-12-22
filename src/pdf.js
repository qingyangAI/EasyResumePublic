import { jsPDF } from 'jspdf'
import normal from '../public/fonts/Noto_Sans_SC/static/NotoSansSC-Regular.ttf?url'
import heavy from '../public/fonts/Noto_Sans_SC/static/NotoSansSC-Bold.ttf?url'
import { width } from './layout.js'

async function load(pdf, url, weight) {
  const res = await fetch(url)
  if (!res.ok) throw Error('字体加载失败')
  const bytes = new Uint8Array(await res.arrayBuffer())
  const chunks = []
  for (let i = 0; i < bytes.length; i += 16384)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 16384)))
  const filename = weight + '.ttf'
  pdf.addFileToVFS(filename, btoa(chunks.join('')))
  pdf.addFont(filename, 'Noto', weight)
}
export async function download(pages, name) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true })
  const ratio = pdf.internal.pageSize.getWidth() / width
  await Promise.all([load(pdf, normal, 'normal'), load(pdf, heavy, 'bold')])
  pages.forEach((page, i) => {
    if (i) pdf.addPage()
    for (const op of page) {
      const x = op.x * ratio,
        y = op.y * ratio
      if (op.type === 'text') {
        pdf.setFont('Noto', op.bold ? 'bold' : 'normal')
        pdf.setFontSize(op.size * ratio)
        pdf.setTextColor(op.color)
        const length = pdf.getTextWidth(op.label)
        pdf.text(op.label, x, y, { horizontalScale: length ? (op.w * ratio) / length : 1 })
      }
      if (op.type === 'rect') pdf.setFillColor(op.color).rect(x, y, op.w * ratio, op.h * ratio, 'F')
      if (op.type === 'dot') pdf.setFillColor(op.color).circle(x, y, op.r * ratio, 'F')
      if (op.type === 'icon') {
        pdf.setDrawColor(op.color).setLineWidth(0.9)
        const stroke = (points) =>
          points
            .slice(1)
            .forEach((pt, i) =>
              pdf.line(
                x + points[i][0] * ratio,
                y + points[i][1] * ratio,
                x + pt[0] * ratio,
                y + pt[1] * ratio,
              ),
            )
        if (op.icon === 'mail') {
          pdf.rect(x, y + 2 * ratio, 13 * ratio, 9 * ratio)
          stroke([
            [0, 2],
            [6.5, 7],
            [13, 2],
          ])
        }
        if (op.icon === 'phone')
          stroke([
            [1, 1],
            [4, 1],
            [5, 4],
            [4, 6],
            [7, 9],
            [9, 8],
            [12, 9],
            [12, 12],
            [9, 12],
            [5, 10],
            [2, 7],
            [1, 4],
            [1, 1],
          ])
        if (op.icon === 'map') {
          pdf.circle(x + 6 * ratio, y + 5 * ratio, 4 * ratio)
          stroke([
            [2.5, 7],
            [6, 13],
            [9.5, 7],
          ])
        }
        if (op.icon === 'link') {
          pdf.ellipse(x + 4 * ratio, y + 7 * ratio, 4 * ratio, 3 * ratio)
          pdf.ellipse(x + 10 * ratio, y + 7 * ratio, 4 * ratio, 3 * ratio)
        }
        if (op.icon === 'age') {
          pdf.circle(x + 6 * ratio, y + 3 * ratio, 2.6 * ratio)
          stroke([
            [1, 13],
            [1, 10],
            [4, 8],
            [8, 8],
            [11, 10],
            [11, 13],
          ])
        }
      }
      if (op.type === 'photo') pdf.addImage(op.url, 'JPEG', x, y, op.w * ratio, op.h * ratio)
    }
  })
  pdf.save(name + '.pdf')
}
