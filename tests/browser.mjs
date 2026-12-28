// ブラウザでの検査。引数なしですべて、名前を渡すとその検査だけを実行する。
//   node tests/browser.mjs
//   LAB_URL=http://127.0.0.1:5173/ node tests/browser.mjs capacity layout-1
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { preview } from 'vite'
import { launch, overflows, tools } from './browser/helpers.mjs'

const service = process.env.LAB_URL
  ? null
  : await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
const base = process.env.LAB_URL || service.resolvedUrls.local[0]
const includeMobile = process.env.LAB_MOBILE === '1'
const browser = await launch()
const errors = []

/** 検査ごとに別のページを使う。 */
async function open(width = 1280, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } })
  return { page, ...tools(page, base, errors) }
}
const chaptersOf = (page) =>
  page.locator('aside .contents a').evaluateAll((links) => links.map((a) => a.hash.slice(2)))

const widths = [1920, 1440, 1280, 1100, 1024, ...(includeMobile ? [820, 390, 360, 320] : [])]
/** 全部の節を4つに分けて開き、幅を変えながら横のはみ出しを調べる。 */
const layout = (part) => async () => {
  const { page, goto } = await open()
  await goto('1')
  const wide = []
  let count = 0
  for (const chapter of (await chaptersOf(page)).filter((_, i) => i % 4 === part)) {
    await goto(chapter)
    const tabs = await page.locator('#reading nav a').count()
    for (let i = 0; i < tabs; i++, count++) {
      await goto(chapter + '/' + i)
      for (const width of widths) {
        await page.setViewportSize({ width, height: 850 })
        if (await overflows(page)) wide.push(chapter + '/' + i + ' 幅' + width)
      }
    }
  }
  await page.close()
  assert.deepEqual(wide, [], '横にはみ出した節')
  return count + '節'
}
/** 「次へ」だけで、全部の節を順に開けるか。 */
async function walk() {
  const { page, goto } = await open()
  await goto('1')
  const chapters = await chaptersOf(page)
  let count = 0
  for (const [n, chapter] of chapters.entries()) {
    const tabs = await page.locator('#reading nav a').count()
    for (let i = 0; i < tabs; i++, count++) {
      await page.locator('#reading [aria-current][href="#/' + chapter + '/' + i + '"]').waitFor()
      const target = i + 1 < tabs ? chapter + '/' + (i + 1) : (chapters[n + 1] ?? '1')
      const link = page.locator('footer .forward')
      assert.equal(await link.getAttribute('href'), '#/' + target)
      await link.click()
      await page
        .locator('#reading [aria-current][href="#/' + (target.includes('/') ? target : target + '/0') + '"]')
        .waitFor()
    }
  }
  await page.close()
  return chapters.length + '章' + count + '節'
}
/** 検索、読んだ位置、読了、用語集、スキル一覧、目次、前提の節 */
async function navigate() {
  const { page, goto, text, click } = await open()
  const top = () => page.evaluate(() => document.querySelector('article:not([hidden])').getBoundingClientRect().top)
  const stored = (key) => page.evaluate((k) => localStorage.getItem('rails-lab:v2:' + k), key)
  await page.goto(base)
  await text('h1', '誰のために何を作るか')
  await page.locator('h1').click()
  await page.keyboard.press('/')
  await page.getByRole('searchbox').fill('メモリの中')
  await text('dialog mark', 'メモリの中')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await text('article:visible', 'メモリの中')
  await page.evaluate(() => window.scrollBy(0, 1200))
  await page.waitForFunction(() => Number(localStorage.getItem('rails-lab:v2:at:9/0')) > 160)
  const before = await top()
  await page.reload()
  await page.waitForFunction((y) => Math.abs(document.querySelector('article:not([hidden])')?.getBoundingClientRect().top - y) < 3, before)
  assert.equal(await stored('progress').then((s) => s?.includes('read:') ?? false), false)
  await page.evaluate(() => document.querySelector('footer').scrollIntoView())
  await page.locator('#reading nav a[aria-current] .read').waitFor()
  assert.equal(JSON.parse(await stored('progress')).records['read:9/0'].value, true)
  await goto('1')
  const resume = page.locator('.resume')
  assert.equal(await resume.getAttribute('href'), '#/9/0')
  await resume.click()
  await page.waitForFunction(() => document.querySelector('article:not([hidden])')?.getBoundingClientRect().top < -150)
  await click('進捗')
  page.once('dialog', (d) => d.accept())
  await click('すべての読了の記録を消す')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog:visible').count(), 0)
  assert.equal(await page.locator('#reading nav .read').count(), 0)
  await click('用語集')
  await page.getByRole('searchbox').fill('主キー')
  await page.locator('dialog .word a').first().click()
  await text('article:visible', '1つのイベントを1行に保存する')
  // Rubyの join や head を、SQLの JOIN やGitの HEAD の説明と結び付けない。文字の正規化と、入力欄のコードにも印を付けない。
  for (const [path, included, excluded] of [
    ['26/0', 'デプロイ', 'JOIN'],
    ['14/1', 'JSON', 'HEAD'],
    ['78/2', 'ワーカー', '正規化'],
    ['e7/2', 'トランザクション', 'self'],
  ]) {
    await goto(path)
    const terms = await page.locator('.section-terms b').allTextContents()
    assert(terms.includes(included) && !terms.includes(excluded), path + 'の用語: ' + terms)
  }
  await click('スキル一覧')
  await page.getByRole('checkbox').first().check()
  await page.locator('dialog .skills a[href="#/98/0"]').click()
  await text('h1', '依頼')
  await goto('9')
  if (includeMobile) {
    await page.setViewportSize({ width: 390, height: 850 })
    await click('目次')
  }
  const contents = page.locator(includeMobile ? 'dialog .contents' : 'aside .contents')
  await contents.locator('summary').first().click()
  await contents.locator('a[href="#/5"]').click()
  await text('h1', 'RSpec')
  await page.locator('.review-links a[href="#/1/1"]').click()
  await text('article:visible', '受け入れ条件')
  await page.close()
}
/** 本文のボタンを押すと実習が固定され、読んでいる場所は動かない。Escで閉じても、同じ段落を読める。 */
async function dock() {
  const { page, goto } = await open()
  await goto('38/1')
  const button = page.locator('article:visible > button').nth(1)
  await button.scrollIntoViewIfNeeded()
  await button.click()
  const box = async (sel) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().toJSON())
  const panel = await box('.dock.pinned .server-panel')
  const pressed = await button.boundingBox()
  assert(Math.abs(pressed.y - panel.bottom - 16) < 3, 'ボタンが実習のすぐ下にない')
  await page.keyboard.press('Escape')
  await page.locator('.dock:not(.pinned)').waitFor({ state: 'attached' })
  const after = await button.boundingBox()
  assert(after.y > 0 && after.y < 900, '閉じた後に、読んでいた段落が画面にない')
  // 開け閉めのボタンは、画面の上の帯に隠れず、続けて押せる。
  for (const state of ['.dock.pinned', '.dock:not(.pinned)']) {
    await page.locator('.dock-handle').click()
    await page.locator(state).waitFor({ state: 'attached' })
  }
  await page.setViewportSize({ width: 1920, height: 1000 })
  await button.click()
  assert.equal(await page.locator('.dock.pinned').count(), 0)
  const beside = await box('.server-panel')
  assert(beside.left > (await button.boundingBox()).x + 300 && beside.top >= 0, '実習が本文の右に並んでいない')
  // 本文のボタンで変わった所が枠の下に隠れていれば、枠の中をスクロールして見せる。
  await page.setViewportSize({ width: 1280, height: 800 })
  await goto('41/0')
  await page.locator('article:visible > button').nth(1).click()
  const changed = await box('.dock.pinned .race-steps li:nth-child(4)')
  assert(changed.bottom < (await box('.dock.pinned .server-panel')).bottom, 'ボタンで変わった所が見えない')
  // コードが枠より長くても、実行ボタンは枠の中に残る。
  await goto('37/2')
  await page.locator('article:visible > button').first().click()
  const run = await box('.dock.pinned .run-action button')
  assert(run.bottom <= (await box('.dock.pinned .server-panel')).bottom, '実行ボタンが見えない')
  // 固定した実習で長い図を進めると、今のステップが操作と列の名前の下に見え、本文は動かない。
  await goto('47/1')
  const reading = page.locator('article:visible > button').first()
  await reading.click()
  const nav = page.locator('.dock.pinned .journey-nav button')
  await nav.first().click()
  const y = (await reading.boundingBox()).y
  while (await nav.nth(2).isEnabled()) {
    await nav.nth(2).click()
    const step = await box('.dock.pinned [aria-current="step"]')
    const names = await box('.dock.pinned .race-names')
    const frame = await box('.dock.pinned .server-panel')
    assert(step.top >= names.bottom && step.bottom <= frame.bottom && names.top > frame.top, '今のステップが隠れている')
  }
  await page.keyboard.press('Shift+Tab')
  assert(Math.abs((await reading.boundingBox()).y - y) < 2, '実習を進めると本文が動く')
  await page.close()
}
/** ブラウザが保存を許可しなくても使える。 */
async function noStorage() {
  const { page } = await open(includeMobile ? 360 : 1280, 850)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('保存は無効です')
      },
    })
  })
  await page.goto(base)
  await page.locator('footer .forward').click()
  await page.locator('article:visible textarea').fill('保存しないメモ')
  await page.locator('footer .forward').click()
  await page.locator('.command-steps').waitFor()
  await page.close()
}
/** 部や章ごとの操作。tests/browser に置いた check を実行する。 */
const checkPart = (name) => async () => {
  const kit = await open()
  const { check } = await import('./browser/' + name + '.mjs')
  await check(kit)
  await kit.page.close()
}
const partNames = readdirSync(new URL('./browser', import.meta.url))
  .map((file) => file.replace('.mjs', ''))
  .filter((name) => !['helpers', 'sweep'].includes(name))
const jobs = {
  walk,
  ...Object.fromEntries([0, 1, 2, 3].map((n) => ['layout-' + (n + 1), layout(n)])),
  navigate,
  dock,
  noStorage,
  ...Object.fromEntries(partNames.map((name) => [name, checkPart(name)])),
}
const wanted = process.argv.slice(2)
const queue = (wanted.length ? wanted : Object.keys(jobs)).values()
let failed = 0
const work = async () => {
  for (const name of queue) {
    const from = Date.now()
    const took = () => ((Date.now() - from) / 1000).toFixed(1) + '秒'
    try {
      const note = await jobs[name]()
      console.log(name + '　' + (note ? note + '　' : '') + took())
    } catch (e) {
      failed++
      console.log(name + '　失敗　' + took() + '\n' + e.stack)
    }
  }
}
try {
  await Promise.all([work(), work(), work(), work()])
  assert.deepEqual(errors, [])
  process.exitCode = failed ? 1 : 0
} finally {
  await browser.close()
  await service?.close()
}
