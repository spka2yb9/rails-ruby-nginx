// 名簿のページを開き、予約アプリのJavaScriptと、名前に書かれたJavaScriptが動いたかを記録する。
import { readFileSync } from 'node:fs'
import { events, launch, settled, watch } from '../page_script/chrome.mjs'
import { login } from './visit.mjs'

/** nonceの値は残さない。 */
const hide = (text) => text.replace(/nonce-[A-Za-z0-9+/=]{16,}/g, 'nonce-（毎回変わる値）')
const browser = await launch()
const page = await browser.open()
await login(page, 'host')
const seen = await watch(page)
const response = await page.goto(`${events}/host/events/7/reservations`)
await settled(seen)
const headers = await response.allHeaders()
const policy = ['content-security-policy', 'content-security-policy-report-only'].find((name) => headers[name])
const reports = readFileSync(process.env.CSP_REPORTS, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)['csp-report'])
console.log(
  JSON.stringify({
    header: policy ? { name: policy, value: hide(headers[policy]) } : null,
    head: (await response.text()).split('<head>')[1].split('</head>')[0].replace(/nonce="[^"]+"/g, 'nonce="（毎回変わる値）"').split('\n').filter((l) => l.includes('<script')).map((l) => l.trim()),
    names: (await page.locator('#names').innerText()).split('\n').filter((l) => l.trim()),
    items: await page.locator('#names li').count(),
    title: await page.title(),
    console: [...new Set(seen.console)].filter((text) => text.includes('Content Security Policy')).map(hide),
    reports: reports
      .filter((r) => r['document-uri'].includes('/host/'))
      .map((r) => ({ directive: r['effective-directive'], blocked: r['blocked-uri'], line: r['line-number'], disposition: r.disposition }))
      .sort((a, b) => a.directive.localeCompare(b.directive) || a.line - b.line),
  }),
)
await browser.close()
