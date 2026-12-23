import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launch, overflows, tools } from './browser/helpers.mjs'

const service = process.env.LAB_URL
  ? null
  : await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
const base = process.env.LAB_URL || service.resolvedUrls.local[0]
const includeMobile = process.env.LAB_MOBILE === '1'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  const kit = tools(page, base, errors)
  const { watch, click, goto, text } = kit
  await page.goto(base)
  await text('h1', '誰のために何を作るか')
  const chapters = await page
    .locator('aside .contents a')
    .evaluateAll((links) => links.map((a) => a.hash.slice(2)))
  const widths = [1440, 1280, 1100, 1024]
  if (includeMobile) widths.push(820, 390, 360, 320)
  // 操作の検査とは別のページで、すべての幅を同時に調べる。
  const checkWidth = async (width) => {
    const view = await browser.newPage({ viewport: { width, height: 850 } })
    watch(view)
    for (const chapter of chapters) {
      await goto(chapter, view)
      const tabs = await view.locator('#reading nav a').count()
      for (let i = 0; i < tabs; i++) {
        await goto(chapter + '/' + i, view)
        assert(!(await overflows(view)), '横にはみ出し ' + chapter + '/' + i + ' at ' + width)
      }
    }
    await view.close()
  }
  // 「次へ」だけで全部の節を順に開けることも、別のページで確認する。
  let sectionCount = 0
  const walkSections = async () => {
    const view = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    watch(view)
    await goto('1', view)
    for (const chapter of chapters) {
      const tabs = await view.locator('#reading nav a').count()
      for (let i = 0; i < tabs; i++) {
        await view.locator('#reading [aria-current][href="#/' + chapter + '/' + i + '"]').waitFor()
        sectionCount++
        const target = i + 1 < tabs ? chapter + '/' + (i + 1) : (chapters[chapters.indexOf(chapter) + 1] ?? '1')
        const link = view.locator('footer .forward')
        assert.equal(await link.getAttribute('href'), '#/' + target)
        await link.click()
        await view
          .locator('#reading [aria-current][href="#/' + (target.includes('/') ? target : target + '/0') + '"]')
          .waitFor()
      }
    }
    await view.close()
  }
  const pageChecks = Promise.all([walkSections(), ...widths.map(checkWidth)])
  // 失敗は最後の await で受け取る。それまでに未処理の例外として止めない。
  pageChecks.catch(() => {})
  // 部ごとに別のページを使い、3つずつ同時に調べる。
  const names = ['start', 'servers', 'investigation', 'capacity', 'deadlock', 'windows', 'notices', 'waiting', 'puma', 'rollout', 'measure', 'incident', 'lead'].values()
  const checkParts = async () => {
    for (const name of names) {
      const view = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      const { check } = await import('./browser/' + name + '.mjs')
      await check(tools(view, base, errors))
      await view.close()
    }
  }
  await Promise.all([checkParts(), checkParts(), checkParts()])

  await page.locator('h1').click()
  await page.keyboard.press('/')
  await page.getByRole('searchbox').fill('メモリの中')
  await page.locator('.hits a').first().click()
  await text('article:visible', 'メモリの中')
  await page.evaluate(() => window.scrollBy(0, 250))
  await page.waitForFunction(() => Number(localStorage.getItem('rails-lab:reading:9/0')) > 160)
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#reading')?.getBoundingClientRect().top < -150)
  await goto('1')
  const resume = page.locator('.resume')
  assert.equal(await resume.getAttribute('href'), '#/9/0')
  await resume.click()
  await page.waitForFunction(() => document.querySelector('#reading')?.getBoundingClientRect().top < -150)
  await click('使い方')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog:visible').count(), 0)
  await click('用語集')
  await page.getByRole('searchbox').fill('主キー')
  await page.locator('dialog .word a').first().click()
  await text('article:visible', '1つのイベントを1行に保存する')
  if (includeMobile) {
    await page.setViewportSize({ width: 390, height: 850 })
    await click('目次')
    await page.locator('dialog .contents a[href="#/5"]').click()
  } else await page.locator('aside .contents a[href="#/5"]').click()
  await text('h1', 'RSpec')
  await page.locator('.review-links a[href="#/1/1"]').click()
  await text('article:visible', '受け入れ条件')
  console.log('検索、読書位置、用語集、目次、前提の節')
  await pageChecks
  const noStorage = await browser.newPage({ viewport: { width: includeMobile ? 360 : 1280, height: 850 } })
  noStorage.on('pageerror', (e) => errors.push(String(e)))
  await noStorage.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('保存は無効です')
      },
    })
  })
  await noStorage.goto(base)
  await noStorage.locator('footer .forward').click()
  await noStorage.locator('article:visible textarea').fill('保存しないメモ')
  await noStorage.locator('footer .forward').click()
  await noStorage.locator('.command-steps').waitFor()
  await noStorage.close()
  assert.deepEqual(errors, [])
  console.log(widths.length + '画面幅の全' + chapters.length + '章' + sectionCount + '節、「次へ」で開く順番')
} finally {
  await browser.close()
  await service?.close()
}
