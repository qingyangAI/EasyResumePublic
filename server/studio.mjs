import { seats } from './seats.mjs'
import { account, changePlan, plans } from './plans.mjs'
import { authorize, identify, logout } from './identity.mjs'
import { assist, engine } from './assistant.mjs'

export default async function handle(req, res) {
  function send(status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const header = req.headers
  const url = new URL(req.url, 'http://localhost')
  const action = url.searchParams.get('action')
  const login = Boolean(process.env.RESUME_ORIGIN)
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(header.host) && !process.env.VERCEL && !login
  if (header.origin && (!URL.canParse(header.origin) || new URL(header.origin).host !== header.host))
    return send(403, { error: '请从当前站点使用工作台' })
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: '不支持此操作' })
  if (req.method === 'POST' && !header['content-type']?.startsWith('application/json'))
    return send(415, { error: '仅支持 JSON' })
  const callback = url.pathname === '/api/callback'
  if (login && req.method === 'GET' && (action === 'login' || callback)) {
    return authorize(req, res, url, callback).catch(() =>
      send(503, { error: '统一登录暂不可用，请稍后再试' }),
    )
  }
  if (login && req.method === 'POST' && action === 'logout') {
    logout(req, res)
    return send(200, { ok: true })
  }
  const identity = login ? await identify(req).catch(() => false) : null
  if (identity === false) return send(503, { error: '登录状态暂时无法核验，请稍后重试' })
  const current = identity ? account(identity) : null
  const directory = login
    ? null
    : await Promise.resolve()
        .then(seats)
        .catch(() => false)
  if (typeof directory === 'boolean') return send(503, { error: '请联系服务管理员' })
  const key = header.authorization?.replace(/^Bearer /, '')
  const entry = key && directory && Object.hasOwn(directory, key) ? directory[key] : null
  const seat =
    current?.seat || (entry && entry.expires >= new Date().toISOString().slice(0, 10) ? entry : null)
  const allowed = current ? current.active : !!seat || (local && !directory)
  const group = allowed && !!seat && seat.role !== 'personal' && !process.env.VERCEL
  if (req.method === 'GET' && action === 'status') {
    const state = {
      ...engine(),
      login,
      plans: login ? plans : null,
      plan: current?.plan,
      owner: current?.owner,
      requested: current?.requested,
      expired: !!current && !current.active,
    }
    if (process.env.VERCEL) state.configured = false
    if (!state.remote && allowed && !process.env.VERCEL) {
      const tags = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(2400) })
        .then((r) => r.json())
        .catch(() => null)
      state.configured = !!tags?.models?.some((m) => m.name === state.model)
    }
    if (seat && !process.env.VERCEL) {
      const { quota } = await import('./team.mjs')
      return send(200, { ...state, allowed, seat, team: group, used: quota(seat).used() })
    }
    return send(200, { ...state, allowed, seat, team: group, used: null })
  }
  if (!allowed && !(current && action === 'plan'))
    return send(401, { error: current ? '套餐已到期，请选择套餐' : '请使用清扬账号登录' })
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
    if (action === 'plan' && current) {
      const result = changePlan(current, body)
      return send('error' in result ? 403 : 200, result)
    }
    if (action === 'team') {
      if (!group) return send(403, { error: '此操作需要有效的团队版套餐' })
      const { team } = await import('./team.mjs')
      const result = team(seat, req.method, body)
      return send(result.error ? 403 : 200, result)
    }
    if (req.method !== 'POST' || action !== 'assist') return send(404, { error: '无此操作' })
    if (seat) {
      if (process.env.VERCEL) return send(403, { error: '请连接独立的席位与模型服务' })
      const { quota } = await import('./team.mjs')
      usage = quota(seat)
      if (!usage.take()) return send(429, { error: '本月 AI 额度已用完，可在账号与套餐中查看可选方案' })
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
