// ログインの画面を操作する。パスワードは record.sh が毎回作る値で、記録には残さない。
import { events } from '../page_script/chrome.mjs'

export async function login(page, name, returnTo) {
  await page.goto(`${events}/login${returnTo ? '?return_to=' + encodeURIComponent(returnTo) : ''}`)
  await page.getByLabel('メールアドレス').fill(`${name}@example.test`)
  await page.getByLabel('パスワード').fill(process.env.LAB_LOGIN)
  await page.getByRole('button', { name: 'ログインする' }).click()
  await page.waitForLoadState()
}
