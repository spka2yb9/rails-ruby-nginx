// 起動中のサーバーに対し、指定した章の選択ボタン、チェックボックス、スライダー、実習の中のボタンを動かし、はみ出しと例外を調べる。
// LAB_URL=http://127.0.0.1:5187/ node tests/browser/sweep.mjs 36 37
import { launch } from './helpers.mjs'

const base = process.env.LAB_URL ?? 'http://127.0.0.1:5187/'
const widths = (process.env.WIDTHS ?? '1440,1280,1100,1024').split(',').map(Number)
const started = Date.now()
const browser = await launch()
let scenes = 0
const problems = new Set()

/** 部品ごとに、中身が枠からはみ出していないかを調べる。横に動かして読むコードの枠は除く。 */
const inspect = (view) =>
  view.evaluate(() => {
    const scrolls = (el) => /auto|scroll/.test(getComputedStyle(el).overflowX)
    const bad = [...document.querySelectorAll('.server-panel, .server-panel *, article:not([hidden]) *')]
      .filter((el) => {
        if (!el.clientWidth || ['INPUT', 'SELECT', 'TEXTAREA', 'CODE', 'PRE', 'svg'].includes(el.tagName)) return false
        if (scrolls(el) || el.closest('pre, .scroll, svg, .visually-hidden, .lane-name')) return false
        // 行の終わりに来た全角の閉じ括弧や句読点は、右半分の空白だけが枠の外に出る
        const blank = [...el.childNodes].some((n) => n.nodeType === 3 && /[）」』、。]/.test(n.data)) ? parseFloat(getComputedStyle(el).fontSize) / 2 : 0
        return el.scrollWidth > el.clientWidth + 1 + blank
      })
      .map((el) => (el.className || el.tagName) + ' ' + el.scrollWidth + '>' + el.clientWidth)
    // 幅が3文字分もなく、縦に長く折り返した文
    const thin = [...document.querySelectorAll('.server-panel *, article:not([hidden]) *')]
      .filter((el) => {
        const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join('')
        if (text.length < 6 || el.closest('svg, .visually-hidden')) return false
        const size = parseFloat(getComputedStyle(el).fontSize)
        const box = el.getBoundingClientRect()
        return box.width > 0 && getComputedStyle(el).display !== 'inline' && box.width < size * 3 && box.height > size * 5
      })
      .map((el) => '潰れ ' + (el.className || el.tagName) + ' ' + el.textContent.slice(0, 12))
    // 横に動かさないと右端の列や行の終わりが見えない、表と差分
    const cut = [...document.querySelectorAll(':is(.server-panel, article:not([hidden])) :is(.scroll, .diff)')]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map((el) => '切れる ' + (el.querySelector('table')?.getAttribute('aria-label') ?? el.className) + ' ' + el.scrollWidth + '>' + el.clientWidth)
    // 続いた空白が1つに縮み、見えるとおりに打つと結果が変わるコマンドやコード
    const shrunk = [...document.querySelectorAll(':is(.server-panel, article:not([hidden])) :is(code, pre, .screen, .screen *)')]
      .filter((el) => el.offsetWidth && getComputedStyle(el).whiteSpaceCollapse === 'collapse')
      .flatMap((el) => [...el.childNodes].filter((n) => n.nodeType === 3 && / {2,}/.test(n.data.trim())))
      .map((n) => '空白が縮む ' + n.data.trim().slice(0, 40))
    const page = document.documentElement.scrollWidth - document.documentElement.clientWidth
    return [...(page > 0 ? ['page +' + page] : []), ...bad.slice(0, 4), ...thin.slice(0, 2), ...cut.slice(0, 2), ...shrunk.slice(0, 4)]
  })

async function sweep(chapter, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => problems.add(`${chapter} 例外 ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.add(`${chapter} ${m.text().slice(0, 200)}`))
  const look = async (tag) => {
    scenes++
    for (const p of await inspect(page)) problems.add(`${chapter} ${tag} 幅${width} ${p}`)
  }
  await page.goto(base + '#/' + chapter)
  await page.locator('#reading nav a').first().waitFor()
  const tabs = await page.locator('#reading nav a').count()
  for (let tab = 0; tab < tabs; tab++) {
    await page.goto(base + '#/' + chapter + '/' + tab)
    await page.locator(`#reading [aria-current][href="#/${chapter}/${tab}"]`).waitFor()
    await page.locator('.articles > article:not([hidden])').waitFor()
    await look(tab)
    const groups = page.locator('.server-panel fieldset, article:visible fieldset')
    // 選択肢の組み合わせ。多すぎるときは一つずつ切り替える。
    const boxes = page.locator('.server-panel input[type=checkbox]')
    const sizes = () => groups.evaluateAll((els) => els.map((el) => el.querySelectorAll('input[type=radio]').length))
    const radios = await sizes()
    const counts = [...radios, ...Array(await boxes.count()).fill(2)]
    const total = counts.reduce((n, c) => n * Math.max(1, c), 1)
    let combos = [[]]
    if (total <= 48) for (const c of counts) combos = combos.flatMap((x) => Array.from({ length: Math.max(1, c) }, (_, i) => [...x, i]))
    else combos = counts.flatMap((c, g) => Array.from({ length: c }, (_, i) => counts.map((_, k) => (k === g ? i : 0))))
    for (const combo of combos) {
      for (const [g, i] of combo.entries()) {
        const box = g >= radios.length
        const input = box ? boxes.nth(g - radios.length) : groups.nth(g).locator('input[type=radio]').nth(i)
        if ((await input.count()) && (await input.isEnabled())) await input.setChecked(!box || i === 1)
      }
      await look(tab + ' ' + combo.join('-'))
      // ほかの選択をした後にだけ出る選択肢
      for (const [g, n] of (await sizes()).entries())
        for (let i = 0; n !== radios[g] && i < n; i++) {
          const input = groups.nth(g).locator('input[type=radio]').nth(i)
          if (!(await input.count()) || !(await input.isEnabled())) continue
          await input.check()
          await look(`${tab} ${combo.join('-')} 後から出る${g}-${i}`)
        }
      if (width !== widths[1]) continue
      for (const nav of await page.locator('.journey-nav:visible').all()) {
        const b = (name) => nav.getByRole('button', { name, exact: true })
        if (await b('最初から').isEnabled()) await b('最初から').click()
        while (await b('次へ').isEnabled()) {
          await look(tab + ' ' + combo.join('-') + ' 途中')
          await b('次へ').click()
        }
      }
    }
    for (const range of await page.locator('.server-panel input[type=range]:visible').all())
      for (const end of ['max', 'min']) {
        await range.fill(await range.getAttribute(end))
        await look(`${tab} ${await range.evaluate((el) => el.labels[0]?.textContent)} ${end}`)
      }
    // 図や表の中のボタンと、申し込みフォームなどのボタン。「次へ」と実行のボタンは、ここでは押さない
    const inner = page.locator('.server-panel button:visible')
    for (let i = 0; i < Math.min(await inner.count(), 40); i++) {
      const button = inner.nth(i)
      const name = await button.evaluate((el) =>
        el.disabled || el.closest('.journey-nav, .replay-console, .panel-head, .editor-bar') ? '' : (el.ariaLabel ?? el.innerText).trim().slice(0, 14),
      )
      if (!name || /実行|最初|広げ|拡大/.test(name)) continue
      await button.click()
      await look(tab + ' ' + name)
    }
    for (const button of await page.locator('article:visible > button, article:visible > .row > button, .decision:visible button').all()) {
      await button.click()
      await look(tab + ' ' + (await button.innerText()).slice(0, 14))
    }
    for (const button of await page.locator('.replay-console:visible .primary').all())
      while (await button.isEnabled()) {
        await button.click()
        await look(tab + ' 端末')
      }
  }
  await page.close()
}
for (const chapter of process.argv.slice(2)) await Promise.all(widths.map((w) => sweep(chapter, w)))
await browser.close()
for (const p of problems) console.log(p)
console.log(`${process.argv.slice(2).join(',')}章　${scenes}場面　問題${problems.size}件　${Math.round((Date.now() - started) / 1000)}秒`)
process.exitCode = problems.size ? 1 : 0
