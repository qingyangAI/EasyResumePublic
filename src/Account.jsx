import { useEffect, useState } from 'react'
import { Check, LogIn, LogOut, RefreshCw } from 'lucide-react'
import { api, login } from './api.js'

const descriptions = {
  personal: '模拟面试、简历优化、JD 分析和导出',
  pro: '适合多岗位投递，包含个人版全部功能',
  team: '机构审阅、团队批注和个人写作工具',
}
export function Account({ status, reload, run, busy, close, notify }) {
  const [queue, setQueue] = useState({ requests: [], teams: [] })
  const [groups, setGroups] = useState({})
  const requests = queue.requests
  const seat = status?.seat
  const plans = status?.plans
  const owner = status?.owner
  async function refresh() {
    const next = await reload()
    if (next?.owner) setQueue(await api('plan'))
  }
  useEffect(() => {
    if (owner) run(async () => setQueue(await api('plan')))
  }, [owner])
  function change(body) {
    run(async () => {
      await api('plan', body)
      await refresh()
    })
  }
  if (!status?.login)
    return (
      <div className="form">
        <b>{status?.configured && status.allowed ? '已连接 · ' + status.model : 'AI 服务暂不可用'}</b>
        <p>{status?.remote ? '写作请求由云端模型处理。' : '本地模式使用本机 Ollama，请先启动模型。'}</p>
        <button className="primary" onClick={() => run(refresh)}>
          刷新连接
        </button>
      </div>
    )
  return (
    <div className="form account">
      <div className="wrap">
        <div className="flex">
          <h3>{seat ? seat.name : '登录清扬账号'}</h3>
          <p>
            {!seat
              ? '登录即开通个人版，已有套餐自动同步。'
              : status.expired
                ? '套餐已到期，可开通个人版或申请续期。'
                : plans[status.plan].name + ' · ' + (seat.expires ? '有效期至 ' + seat.expires : '长期有效')}
          </p>
        </div>
        {seat ? (
          <button
            className="soft"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api('logout', {})
                sessionStorage.setItem('signed-out', '1')
                await reload()
                close()
                notify('已退出简历站，浏览器内的草稿已保留')
              })
            }
          >
            <LogOut />
            退出本站
          </button>
        ) : (
          <button className="primary" onClick={login}>
            <LogIn />
            统一登录
          </button>
        )}
      </div>
      {seat && !status.expired && (
        <div className="usage-line">
          <div className="row">
            <b>本月 AI 用量</b>
            <div className="flex" />
            {status.used} / {seat.monthly} 次
          </div>
          <progress value={status.used} max={seat.monthly} aria-label="本月 AI 用量" />
          <small>每月 1 日按 UTC 重置。每次成功的 AI 请求计一次。</small>
        </div>
      )}
      <div className="plan-grid">
        {Object.keys(plans).map((key) => {
          const current = seat && !status.expired && status.plan === key
          const canAsk = seat && (status.expired || seat.monthly < plans[key].monthly)
          return (
            <section key={key} className={current ? 'current' : ''}>
              <b>{plans[key].name}</b>
              <div>
                <strong>{plans[key].monthly}</strong> 次 / 月
              </div>
              <p>{descriptions[key]}</p>
              {current ? (
                <span className="row">
                  <Check size={15} />
                  当前套餐
                </span>
              ) : canAsk ? (
                <button
                  className="tint wide"
                  disabled={busy || (!!status.requested && status.requested === key)}
                  onClick={() => change({ action: 'request', plan: key })}
                >
                  {status.requested === key
                    ? '已提交申请'
                    : key === 'personal' || owner
                      ? '立即开通'
                      : '申请开通'}
                </button>
              ) : (
                <small>{seat ? '已包含' : key === 'personal' ? '登录即用' : '申请开通'}</small>
              )}
            </section>
          )
        })}
      </div>
      <small>专业版和团队版由管理员审批开通，有效期一年，不自动扣费。更换申请会替换未处理的申请。</small>
      {owner && (
        <div className="form">
          <h4>套餐申请 · {requests.length}</h4>
          {requests.map((item) => (
            <div className="wrap" key={item.id}>
              <span className="flex">
                {item.name} · {plans[item.requested].name} <small>{item.id.slice(0, 8)}</small>
              </span>
              {item.requested === 'team' && (
                <select
                  aria-label="批准加入的团队"
                  value={groups[item.id] || ''}
                  onChange={(e) => setGroups({ ...groups, [item.id]: e.target.value })}
                >
                  <option value="">独立团队或原团队</option>
                  {queue.teams.map((org) => (
                    <option value={org} key={org}>
                      加入 {org}
                    </option>
                  ))}
                </select>
              )}
              <button
                disabled={busy}
                className="soft"
                onClick={() => change({ action: 'reject', id: item.id, plan: item.requested })}
              >
                拒绝
              </button>
              <button
                disabled={busy}
                className="tint"
                onClick={() => {
                  const organization = item.requested === 'team' ? groups[item.id] || undefined : undefined
                  if (
                    organization &&
                    !window.confirm(
                      '确认将 ' + item.name + ' 加入 ' + organization + '？成员可查看该团队已有的审阅快照。',
                    )
                  )
                    return
                  change({ action: 'approve', id: item.id, plan: item.requested, organization })
                }}
              >
                批准开通
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="account-note">
        草稿保存在本机。使用 AI
        时会向云端模型发送当前任务所需的简历材料、岗位描述、面试回答或指令，请先移除敏感信息。
      </p>
      <button className="soft" disabled={busy} onClick={() => run(refresh)}>
        <RefreshCw />
        刷新套餐状态
      </button>
    </div>
  )
}
