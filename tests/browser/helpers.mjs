import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

export const launch = () =>
  chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' },
  )

/** 実習を操作するための短い関数。page は一つだけ使い回す。 */
export function tools(page, base, errors) {
  const watch = (page) => {
    page.setDefaultTimeout(8000)
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.status() + ' ' + res.url())
    })
  }
  watch(page)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const choose = (name) => page.locator('.server-panel').getByRole('radio', { name, exact: true }).check()
  const goto = async (path, view = page) => {
    await view.goto(base + '#/' + path)
    const chapter = path.split('/')[0]
    await view
      .locator('aside .contents [aria-current][href="#/' + chapter + '"]')
      .waitFor({ state: 'attached' })
    if (chapter === '68') await view.locator('.job button').waitFor()
    const section = path.includes('/') ? path : path + '/0'
    await view.locator('#reading [aria-current][href="#/' + section + '"]').waitFor()
    await view.locator('.articles > article:not([hidden])').waitFor()
  }
  const text = async (sel, expected) => {
    await page.locator(sel).filter({ hasText: expected }).first().waitFor()
  }
  const step = async (count) => {
    for (let i = 0; i < count; i++) await page.locator('.job button').click()
  }
  const run = async (cmd) => {
    await page.getByLabel('コマンド', { exact: true }).fill(cmd)
    await page.getByLabel('コマンド', { exact: true }).press('Enter')
    await page.waitForFunction(() => !document.querySelector('#cmd')?.readOnly)
  }
  return { page, watch, btn, click, choose, goto, text, step, run, assert }
}

/** 横にはみ出した部品があれば true */
export const overflows = (view) =>
  view.evaluate(
    () =>
      document.documentElement.scrollWidth > innerWidth ||
      Array.from(document.querySelectorAll('.surface, .poster')).some(
        (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
      ) ||
      Array.from(document.querySelectorAll('#reading nav, .panel-head .badge')).some(
        (el) => el.scrollWidth > el.clientWidth + 1,
      ),
  )
