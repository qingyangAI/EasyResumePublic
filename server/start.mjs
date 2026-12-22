import { createServer } from 'node:http'
import sirv from 'sirv'
import handle from './studio.mjs'
const assets = sirv('dist', { single: true })
const port = Number(process.env.PORT || 4618)
createServer((req, res) => {
  if (req.url.startsWith('/api/studio') || req.url.startsWith('/api/callback')) return handle(req, res)
  assets(req, res)
}).listen(port, '127.0.0.1', () => console.log('EasyResume · http://127.0.0.1:' + port))
