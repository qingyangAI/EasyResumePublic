export async function api(action, body, signal) {
  const key = sessionStorage.getItem('studio-seat')
  const res = await fetch('/api/studio?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: body && JSON.stringify(body),
    signal,
  })
  const data = await res.json().catch(() => ({ error: '请连接 EasyResume 服务' }))
  if (!res.ok || data.error) throw Error(data.error || '服务暂时不可用')
  return data
}
