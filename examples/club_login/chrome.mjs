// Chromeで、予約サービスとツドイの画面を操作する。名前は、記録のために起動したPumaだけに対応させる。ほかの名前は解決できない。
import { chromium } from 'playwright-core'

const { PUMA_PORT, TLS_SPKI, LAB_LOGIN, CHALLENGE } = process.env
const events = 'https://events.example.com'
const fake = 'https://events.example.net'
const rules = ['events.example.com', 'id.tsudoi.example', 'events.example.net'].map((name) => `MAP ${name}:443 127.0.0.1:${PUMA_PORT}`)
const browser = await chromium.launch({
  channel: 'chrome',
  args: [`--host-resolver-rules=${rules.join(', ')}, MAP * ~NOTFOUND`, `--ignore-certificate-errors-spki-list=${TLS_SPKI}`],
})
const seen = { chrome: browser.version() }

/** 条件を準備してから操作し、最後に開いているページを残す。 */
async function run(name, operate, context) {
  const own = context ?? (await browser.newContext())
  const [control, page] = [await own.newPage(), await own.newPage()]
  page.setDefaultTimeout(5000)
  await control.goto(`${events}/_test/begin?name=${name}`)
  await operate(page)
  await page.waitForLoadState()
  await control.goto(`${events}/_test/end?name=${name}`)
  const text = async (selector) => ((await page.locator(selector).count()) ? (await page.locator(selector).first().textContent()).trim() : '')
  seen[name] = { url: page.url().replace(/\?.*/, ''), heading: await text('h1'), alert: await text('[role=status]') }
  await control.close()
  await page.close()
  return own
}
const email = 'photo@example.test'
const start = async (page) => {
  await page.goto(`${events}/login`)
  await page.getByRole('button', { name: 'クラブのアカウントでログイン' }).click()
}
const atTsudoi = async (page) => {
  await page.getByLabel('クラブのメールアドレス').fill(email)
  await page.getByLabel('クラブのパスワード').fill(LAB_LOGIN)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
}

await run('password', async (page) => {
  await page.goto(`${events}/club_password/new`)
  await page.getByLabel('クラブのメールアドレス').fill(email)
  await page.getByLabel('クラブのパスワード').fill(LAB_LOGIN)
  await page.getByRole('button', { name: 'ログインする' }).click()
})
const signedIn = await run('club', async (page) => {
  await start(page)
  await atTsudoi(page)
})
await run('sso', start, signedIn)
await run('cancel', async (page) => {
  await start(page)
  await page.getByRole('button', { name: 'キャンセル' }).click()
})
await run('unregistered', start)
await run('strict', async (page) => {
  await start(page)
  await atTsudoi(page)
})
await run('link', async (page) => {
  await page.goto(`${events}/login`)
  await page.getByLabel('メールアドレス').fill(email)
  await page.getByLabel('パスワード').fill(LAB_LOGIN)
  await page.getByRole('button', { name: 'ログインする' }).click()
  await page.waitForURL(`${events}/events`)
  await page.goto(`${events}/club_link`)
  await page.getByLabel('予約サービスのパスワード').fill(LAB_LOGIN)
  await page.getByRole('button', { name: '連携する' }).click()
  await atTsudoi(page)
})

// パスキー。指紋などの確認を済ませた端末の代わりに、Chromeの仮想の認証器を使う。
const page = await (await browser.newContext()).newPage()
const cdp = await page.context().newCDPSession(page)
await cdp.send('WebAuthn.enable')
await cdp.send('WebAuthn.addVirtualAuthenticator', {
  options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
})
const bytes = `const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const text = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)))`
await page.goto(`${events}/login`)
const created = await page.evaluate(`(async () => { ${bytes}
  const { response } = await navigator.credentials.create({ publicKey: {
    challenge: bytes('${CHALLENGE}'), rp: { id: 'events.example.com', name: '予約サービス' },
    user: { id: new Uint8Array([4]), name: 'host@example.test', displayName: '主催者' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } })
  return { publicKey: text(response.getPublicKey()) } })()`)
const ask = `(async () => { ${bytes}
  try {
    const { response } = await navigator.credentials.get({ publicKey: {
      challenge: bytes('${CHALLENGE}'), rpId: 'events.example.com', userVerification: 'required' } })
    return { client: text(response.clientDataJSON), authenticator: text(response.authenticatorData), signature: text(response.signature) }
  } catch ({ name, message }) { return { name, message } } })()`
seen.passkey = { ...created, real: await page.evaluate(ask) }
await page.goto(`${fake}/login`)
seen.passkey.fake = await page.evaluate(ask)
await browser.close()
console.log(JSON.stringify(seen))
