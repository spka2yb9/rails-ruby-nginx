// 第82章の「CDN」の節の記録。node cdn_assets/record.mjs で直接実行する（examples/ で実行。Dockerとchromeが必要）。
// 予約アプリの代わりのサーバーと、静的ファイルを返す別のホストのNginxを起動し、CORSとCSPの設定ごとに、CSS、写真、フォント、type="module" のJavaScript、nonceのないJavaScriptのどれが読み込まれるかをChromeで調べる。
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const app = 'https://events.example.com'
const cdn = 'https://cdn.example.net'
const work = mkdtempSync(join(tmpdir(), 'cdn-'))
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=example', '-keyout', join(work, 'key.pem'), '-out', join(work, 'cert.pem')], { stdio: 'ignore' })

// フォントは、このマシンに入っているものを1つ使う
const font = execFileSync('fc-match', ['-f', '%{file}', ':fontformat=TrueType'], { encoding: 'utf8' })
const files = {
  'app.css': "@font-face{font-family:Lab;src:url('/assets/title.ttf')} body{color:rgb(1,2,3)}",
  'title.ttf': readFileSync(font),
  'stars.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
  'entry.js': 'window.entry=true',
  'count.js': 'window.count=true',
}
/** 静的ファイルを返すNginxを起動する。allow なら、本文に載せた1行も書く。 */
function nginx(allow) {
  const dir = mkdtempSync(join(work, 'nginx-'))
  mkdirSync(join(dir, 'assets'))
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, 'assets', name), body)
  const line = allow ? readFileSync(new URL('header.conf', import.meta.url), 'utf8').replace(/^#.*\n/gm, '') : ''
  writeFileSync(join(dir, 'default.conf'), `server { listen 443 ssl; ssl_certificate /etc/lab/cert.pem; ssl_certificate_key /etc/lab/key.pem; root /srv; location /assets/ { ${line} } }`)
  const id = docker('run', '-d', '--rm', '-p', '127.0.0.1::443', '-v', `${work}/cert.pem:/etc/lab/cert.pem:ro`, '-v', `${work}/key.pem:/etc/lab/key.pem:ro`, '-v', `${dir}/default.conf:/etc/nginx/conf.d/default.conf:ro`, '-v', `${dir}/assets:/srv/assets:ro`, 'nginx:1.30.6')
  return { id, port: docker('port', id, '443/tcp').split(':').pop() }
}

// 第53章のCSPと、CDNを許可したCSP。csp の none は、CSPを設定していないアプリ
const [self, allowed] = execFileSync('ruby', ['cdn_assets/csp.rb'], { encoding: 'utf8' }).trim().split('\n')
const headers = { none: '', self, cdn: allowed }
const cases = Object.entries(headers).flatMap(([name, header]) => [false, true].map((allow) => ({ name: `${name}_${allow ? 'allowed' : 'denied'}`, allow, header })))
let csp = ''
const server = https.createServer({ key: readFileSync(join(work, 'key.pem')), cert: readFileSync(join(work, 'cert.pem')) }, (_, response) => {
  response.writeHead(200, { 'content-type': 'text/html', ...(csp && { 'content-security-policy': csp }) })
  response.end(`<!doctype html><link rel="stylesheet" href="${cdn}/assets/app.css"><img src="${cdn}/assets/stars.svg">
    <script nonce="n1" type="module" src="${cdn}/assets/entry.js"></script><script src="${cdn}/assets/count.js"></script>`)
}).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))

const hosts = { false: nginx(false), true: nginx(true) }
const results = {}
let version
try {
  for (const { name, allow, header } of cases) {
    csp = header
    // 2つの名前を、記録の中で起動したサーバーだけに対応させる。ほかの名前には接続しない
    const map = `MAP events.example.com:443 127.0.0.1:${server.address().port}, MAP cdn.example.net:443 127.0.0.1:${hosts[allow].port}, MAP * ~NOTFOUND`
    const browser = await chromium.launch({ channel: 'chrome', args: [`--host-resolver-rules=${map}`] })
    version = browser.version()
    const page = await browser.newPage({ ignoreHTTPSErrors: true })
    const errors = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    await page.goto(`${app}/events/12`, { waitUntil: 'load' })
    await page.waitForTimeout(300)
    results[name] = {
      ...(await page.evaluate(async () => ({
        css: getComputedStyle(document.body).color === 'rgb(1, 2, 3)',
        image: document.querySelector('img').naturalWidth > 0,
        font: await document.fonts.load('16px Lab').then((list) => list.length > 0, () => false),
        module: !!window.entry,
        plain: !!window.count,
      }))),
      errors: errors.filter((text) => !text.startsWith('Failed to load resource')),
    }
    await browser.close()
  }
} finally {
  for (const { id } of Object.values(hosts)) docker('rm', '-f', id)
  server.close()
  rmSync(work, { recursive: true, force: true })
}
writeFileSync(new URL('records.json', import.meta.url), JSON.stringify({ chrome: version, nginx: '1.30.6', results }, null, 2) + '\n')
