import { randomBytes } from 'node:crypto'
import {
  allowInsecureRequests,
  authorizationCodeGrant,
  buildAuthorizationUrl,
  calculatePKCECodeChallenge,
  discovery,
  enableNonRepudiationChecks,
  randomNonce,
  randomPKCECodeVerifier,
  randomState,
  refreshTokenGrant,
} from 'openid-client'
import { open } from './team.mjs'

const origin = process.env.RESUME_ORIGIN
const issuer = process.env.RESUME_ISSUER
const local = origin?.startsWith('http://127.0.0.1:')
const prefix = local ? 'er-' : '__Host-er-'
const lifetime = 28800
const active = new Map()
let config
function identityDb() {
  const db = open()
  db.exec(`CREATE TABLE IF NOT EXISTS logins (browser TEXT PRIMARY KEY,state TEXT NOT NULL,nonce TEXT NOT NULL,verifier TEXT NOT NULL,expires INTEGER NOT NULL,destination TEXT NOT NULL,silent INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY,subject TEXT NOT NULL,name TEXT NOT NULL,refresh TEXT NOT NULL,checked INTEGER NOT NULL,expires INTEGER NOT NULL)`)
  return db
}
async function client() {
  if (config) return config
  const execute =
    local && issuer.startsWith('http://127.0.0.1:')
      ? [allowInsecureRequests, enableNonRepudiationChecks]
      : [enableNonRepudiationChecks]
  config = await discovery(
    new URL(issuer),
    process.env.RESUME_CLIENT_ID,
    process.env.RESUME_CLIENT_SECRET,
    undefined,
    { execute, timeout: 12 },
  )
  return config
}
function read(req, name) {
  const start = prefix + name + '='
  return (
    req.headers.cookie
      ?.split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith(start))
      ?.slice(start.length) || ''
  )
}
function cookie(name, value = '', age = 0) {
  return (
    prefix +
    name +
    '=' +
    value +
    '; Path=/; HttpOnly; ' +
    (local ? '' : 'Secure; ') +
    'SameSite=Lax; Max-Age=' +
    age
  )
}
export function logout(req, res) {
  identityDb().prepare('DELETE FROM sessions WHERE id=?').run(read(req, 'session'))
  res.setHeader('Set-Cookie', [cookie('session'), cookie('flow')])
}
export async function authorize(req, res, url, callback) {
  const db = identityDb()
  const now = Date.now()
  const redirect = (dest, cookies) => {
    res.writeHead(303, {
      'Set-Cookie': cookies,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      Location: dest,
    })
    res.end()
  }
  if (!callback) {
    const silent = url.searchParams.get('silent') === '1'
    const next = url.searchParams.get('next') || ''
    const destination = /^\/editor\/[a-zA-Z0-9_-]{1,100}$/.test(next) ? next : '/'
    const browser = randomBytes(32).toString('base64url')
    const verifier = randomPKCECodeVerifier()
    const state = randomState()
    const nonce = randomNonce()
    const authorization = buildAuthorizationUrl(await client(), {
      redirect_uri: origin + '/api/callback',
      scope: 'openid profile',
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: await calculatePKCECodeChallenge(verifier),
      ...(silent ? { prompt: 'none' } : {}),
    })
    db.prepare('DELETE FROM logins WHERE expires<=?').run(now)
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
    db.prepare('INSERT INTO logins VALUES(?,?,?,?,?,?,?)').run(
      browser,
      state,
      nonce,
      verifier,
      now + 300000,
      destination,
      Number(silent),
    )
    return redirect(authorization.href, [cookie('flow', browser, 300)])
  }
  const flow = db
    .prepare('DELETE FROM logins WHERE browser=? AND state=? AND expires>? RETURNING *')
    .get(read(req, 'flow'), url.searchParams.get('state') || '', now)
  const failure = () =>
    redirect(origin + (flow?.silent ? '/sso-return.html' : '/?login=failed'), [cookie('flow')])
  if (!flow || url.searchParams.has('error')) return failure()
  const tokens = await authorizationCodeGrant(
    await client(),
    new URL(origin + '/api/callback' + url.search),
    {
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      pkceCodeVerifier: flow.verifier,
      idTokenExpected: true,
    },
  ).catch(() => null)
  const claims = tokens?.claims()
  if (!claims?.sub || !tokens.refresh_token) return failure()
  const name = String(claims.name || claims.preferred_username || '清扬用户').slice(0, 60)
  const id = randomBytes(32).toString('base64url')
  db.prepare('DELETE FROM sessions WHERE id=?').run(read(req, 'session'))
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?)').run(
    id,
    claims.sub,
    name,
    tokens.refresh_token,
    now,
    now + lifetime * 1000,
  )
  return redirect(origin + (flow.silent ? '/sso-return.html' : flow.destination), [
    cookie('session', id, lifetime),
    cookie('flow'),
  ])
}

export async function identify(req) {
  const id = read(req, 'session')
  if (!id) return null
  const db = identityDb()
  const row = db.prepare('SELECT * FROM sessions WHERE id=? AND expires>?').get(id, Date.now())
  if (!row) return null
  if (Date.now() - row.checked >= 60000) {
    if (!active.has(id))
      active.set(
        id,
        renew(row).finally(() => active.delete(id)),
      )
    if (!(await active.get(id))) return null
  }
  return { issuer, sub: row.subject, name: row.name, owner: row.subject === process.env.RESUME_OWNER }
}
async function renew(row) {
  const db = identityDb()
  try {
    const tokens = await refreshTokenGrant(await client(), row.refresh)
    return !!db
      .prepare('UPDATE sessions SET refresh=?,checked=? WHERE id=?')
      .run(tokens.refresh_token || row.refresh, Date.now(), row.id).changes
  } catch (error) {
    if (error.error !== 'invalid_grant') throw error
    db.prepare('DELETE FROM sessions WHERE id=?').run(row.id)
    return false
  }
}
