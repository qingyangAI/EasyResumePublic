export async function api(action, body, signal) {
  const res = await fetch('/api/studio?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal,
  })
  const data = await res.json().catch(() => ({ error: '请连接 EasyResume 服务' }))
  if (action === 'assist') window.dispatchEvent(new Event('resume-usage'))
  if (!res.ok || data.error) throw Error(data.error || '服务暂时不可用')
  return data
}
export function login() {
  sessionStorage.removeItem('signed-out')
  location.assign('/api/studio?action=login&next=' + encodeURIComponent(location.pathname))
}

export function silentLogin(reload) {
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.title = '清扬账号登录状态'
  frame.src = '/api/studio?action=login&silent=1'
  const timer = setTimeout(stop, 20000)
  function stop() {
    window.removeEventListener('message', complete)
    clearTimeout(timer)
    frame.remove()
  }
  function complete(event) {
    if (
      event.origin !== location.origin ||
      event.source !== frame.contentWindow ||
      event.data !== 'resume-session'
    )
      return
    stop()
    reload()
  }
  window.addEventListener('message', complete)
  document.body.appendChild(frame)
  return stop
}
