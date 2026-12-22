import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { loadLibrary } from './storage.js'
import './index.css'
const root = createRoot(document.getElementById('root'))
root.render(<div className="opening">正在打开简历…</div>)
loadLibrary()
  .then((library) => root.render(<App library={library} />))
  .catch(() =>
    root.render(
      <div className="opening">
        无法打开本地简历库。请允许此网站使用浏览器存储，然后重新加载。原有数据未清除。
      </div>,
    ),
  )
