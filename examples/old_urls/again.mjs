// 同じブラウザで前のURLを2回開く。間に、募集ページごとに転送する正しい設定へ直す。2回目のリクエストがサーバーに届いたかを、Nginxのログで調べる。
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const { WORK, WAYS, KEY_HASH } = process.env
const url = 'https://yoyaku.satoyama.example/walk.php?no=E73'
const apply = (way) => {
  copyFileSync(`${WAYS}/${way}.conf`, `${WORK}/old.conf`)
  execFileSync('bash', ['-c', `source ${WAYS}/../../waiting_tools/tools.sh; work=${WORK}; nginx -s reload`], { stdio: 'ignore' })
  return new Promise((done) => setTimeout(done, 500))
}
const reached = () => readFileSync(`${WORK}/logs/access.log`, 'utf8').split('\n').filter((l) => l.startsWith('yoyaku') && l.includes('E73')).length

const result = {}
for (const way of ['top', 'checked', 'temporary']) {
  // 自己署名の証明書のエラーがあるとキャッシュされないので、記録用の鍵だけを信頼する。
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--host-resolver-rules=MAP *:443 127.0.0.1:8443', `--ignore-certificate-errors-spki-list=${KEY_HASH}`],
  })
  const page = await browser.newPage()
  await apply(way)
  const before = reached()
  const first = await page.goto(url)
  const redirect = await first.request().redirectedFrom().response()
  const middle = reached()
  const opened = page.url()
  await apply('page')
  await page.goto('about:blank')
  await page.goto(url)
  result[way] = {
    status: redirect.status(),
    cache: (await redirect.allHeaders())['cache-control'] ?? null,
    first: { opened, reached: middle - before },
    second: { opened: page.url(), title: await page.title(), reached: reached() - middle },
  }
  result.chrome = browser.version()
  await browser.close()
}
console.log(JSON.stringify(result))
