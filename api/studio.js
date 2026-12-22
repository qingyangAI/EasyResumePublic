import { seats } from '../server/seats.mjs'
import { assist, engine } from '../server/assistant.mjs'

export default async function handle(req, res) {
  function send(status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const header = req.headers
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(header.host) && !process.env.VERCEL
  const directory = await Promise.resolve()
    .then(seats)
    .catch(() => false)
  if (typeof directory === 'boolean') return send(503, { error: '席位配置错误，请联系服务管理员' })
  const key = header.authorization?.replace(/^Bearer /, '')
  const entry = key && directory && Object.hasOwn(directory, key) ? directory[key] : null
  const seat = entry && entry.expires >= new Date().toISOString().slice(0, 10) ? entry : null
  const allowed = !!seat || (local && !directory)
  const group = !!seat && seat.role !== 'personal' && !process.env.VERCEL
  if (header.origin && (!URL.canParse(header.origin) || new URL(header.origin).host !== header.host))
    return send(403, { error: '请从当前站点使用工作台' })
  const url = new URL(req.url, 'http://localhost')
  const action = url.searchParams.get('action')
  if (req.method === 'GET' && action === 'status') {
    const state = engine()
    if (process.env.VERCEL) state.configured = false
    if (!state.remote && allowed && !process.env.VERCEL) {
      const tags = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(2400) })
        .then((r) => r.json())
        .catch(() => null)
      state.configured = !!tags?.models?.some((m) => m.name === state.model)
    }
    if (seat && !process.env.VERCEL) {
      const { quota } = await import('../server/team.mjs')
      return send(200, { ...state, allowed, seat, team: group, used: quota(seat).used() })
    }
    return send(200, { ...state, allowed, seat, team: group, used: null })
  }
  if (!allowed) return send(401, { error: '请配置有效的工作区访问码' })
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: '不支持此操作' })
  if (req.method === 'POST' && !header['content-type']?.startsWith('application/json'))
    return send(415, { error: '仅支持 JSON' })
  let usage
  const controller = new AbortController()
  res.on('close', () => controller.abort())
  try {
    let body = req.body
    if (req.method === 'POST' && !body) {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 1500000) return send(413, { error: '内容太大，请拆分后再试' })
        chunks.push(chunk)
      }
      body = JSON.parse(Buffer.concat(chunks).toString())
    }
    if (action === 'team') {
      if (!group) return send(403, { error: '需要连接企业版服务' })
      const { team } = await import('../server/team.mjs')
      const result = team(seat, req.method, body)
      return send(result.error ? 403 : 200, result)
    }
    if (req.method !== 'POST' || action !== 'assist') return send(404, { error: '无此操作' })
    if (seat) {
      if (process.env.VERCEL) return send(403, { error: '请连接独立的席位与模型服务' })
      const { quota } = await import('../server/team.mjs')
      usage = quota(seat)
      if (!usage.take()) return send(429, { error: '本月 AI 额度已用完，请联系管理员' })
    }
    const response = await assist(body, AbortSignal.any([controller.signal, AbortSignal.timeout(110000)]))
    send(200, response)
  } catch (error) {
    usage?.refund()
    const message =
      error.name === 'TimeoutError'
        ? '模型响应超时，请稍后重试'
        : error.name === 'ZodError' || error instanceof SyntaxError
          ? '输入过长或回复结构不完整，请精简后重试'
          : '服务暂时不可用，请检查配置后重试'
    send(422, { error: message })
  }
}
