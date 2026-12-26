// スマートフォンで撮った写真の代わりに、同じ画素数の画像をChromeで描く。node photo.mjs 保存先
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const data = await page.evaluate(() => {
  const [w, h] = [4032, 3024]
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const c = canvas.getContext('2d')
  // 乱数の種を決め、毎回同じ画像にする。
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const sky = c.createLinearGradient(0, 0, 0, h)
  for (const [at, color] of [[0, '#0b1738'], [0.55, '#2c4675'], [0.78, '#8d7d8e'], [0.8, '#d69a6a']]) sky.addColorStop(at, color)
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(255,255,${200 + random() * 55},${0.25 + random() * 0.75})`
    c.beginPath()
    c.arc(random() * w, random() * h * 0.7, 1 + random() * 5, 0, 7)
    c.fill()
  }
  for (const [base, height, color] of [[2380, 260, '#2a2f45'], [2620, 200, '#161b2c'], [2860, 90, '#0b0e18']]) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w; x += 24) c.lineTo(x, base - Math.sin(x / 510 + base) * height * 0.5 - random() * 34)
    c.lineTo(w, h)
    c.fill()
  }
  // カメラのノイズに似た、細かい明るさの違いを加える。
  const image = c.getImageData(0, 0, w, h)
  for (let i = 0; i < image.data.length; i += 4) {
    const noise = (random() + random() + random() - 1.5) * 11
    for (let k = 0; k < 3; k++) image.data[i + k] += noise
  }
  c.putImageData(image, 0, 0)
  return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
})
writeFileSync(process.argv[2], Buffer.from(data, 'base64'))
await browser.close()
