// 同じ募集ページを3つの作り方で開き、仕様変更の前からある動作と、変更した後の画面を記録する。
// 使い方 node compare.mjs <変更の名前>
import { events, launch, setNames, settled, watch } from './chrome.mjs'

const change = process.argv[2]
const url = `${events}/events/7`
const browser = await launch()
const result = {}

if (change === 'place') {
  // 見出しが出るまでに受け取ったもの
  const page = await browser.open()
  const seen = await watch(page)
  await page.goto(url)
  await page.getByRole('heading', { name: '夜の天体観測会' }).waitFor()
  result.received = seen.network.map(({ url, type }) => ({ path: url.replace(events, '').replace(/-[0-9a-f]{8}\./, '.'), type }))
  result.text = await page.locator('body').innerText()

  // 一覧に移り、ブラウザの「戻る」で募集ページに戻る。
  await page.getByRole('link', { name: 'イベントの一覧' }).click()
  await page.getByRole('heading', { name: 'イベントの一覧' }).waitFor()
  await page.goBack()
  await page.getByRole('heading', { name: '夜の天体観測会' }).waitFor()
  result.back = new URL(page.url()).pathname

  // JavaScriptが動かないときの画面
  const plain = await browser.open({ javaScriptEnabled: false })
  const html = await (await plain.goto(url)).text()
  result.html = html.includes('<h1>夜の天体観測会</h1>')
  result.plain = { text: (await plain.locator('body').innerText()).trim() }
  if (await plain.getByLabel('名前').count()) {
    await plain.getByLabel('名前').fill('森')
    await plain.getByRole('button', { name: '申し込む' }).click()
    result.plain.message = await plain.getByRole('status').textContent()
  }
  await plain.close()

  // JavaScriptのファイルを1つだけ取得できないときの画面
  const broken = await browser.open()
  await broken.route(/\/assets\/(seats|helpers)-/, (route) => route.abort())
  const requests = await watch(broken)
  await broken.goto(url)
  await settled(requests)
  result.missing = { text: (await broken.locator('body').innerText()).trim(), failed: requests.network.filter((r) => !r.status).length }
  await broken.close()
} else {
  const page = await browser.open()
  await page.clock.install()
  const seen = await watch(page)
  await page.goto(url)
  await page.getByRole('heading', { name: '夜の天体観測会' }).waitFor()
  await setNames(page, ['伊藤', '森', '山田'])
  await page.clock.runFor(30_000)
  await settled(seen)
  const form = page.getByRole('button', { name: '申し込む' })
  result.opened = { form: await form.isVisible(), notice: await page.getByText('満席のため').isVisible() }
  // フォームが残っていれば、そのまま申し込みを送る。
  if (result.opened.form) {
    await page.getByLabel('名前').fill('青木 葵')
    await form.click()
    await page.getByText('満席です').waitFor()
    result.opened.message = await page.getByRole('status').textContent()
  }
  await page.goto(url)
  await page.getByRole('heading', { name: '夜の天体観測会' }).waitFor()
  result.reloaded = { form: await form.isVisible(), notice: await page.getByText('満席のため').isVisible() }
  await setNames(page, ['伊藤'])
}
await browser.close()
console.log(JSON.stringify(result))
