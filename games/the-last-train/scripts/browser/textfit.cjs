// 招牌文字是否超出画布：依次加载六个世界，读取 textTexture 记录的 globalThis.__textOverflow。
// 需要本机安装 Chrome（或用 CHROME_PATH 指定）。用法：node textfit.cjs <distDir>，有超出时退出码为 1。
const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer-core')
const dist = process.argv[2]
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gltf': 'model/gltf+json' }

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,720'],
    defaultViewport: { width: 1280, height: 720 },
  })
  const page = await browser.newPage()
  await page.setRequestInterception(true)
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (u.hostname !== 'lt.local') return req.abort()
    let p = decodeURIComponent(u.pathname)
    if (p.endsWith('/')) p += 'index.html'
    const f = path.join(dist, p)
    if (!fs.existsSync(f)) return req.respond({ status: 404, body: 'nf' })
    req.respond({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) })
  })
  await page.goto('http://lt.local/index.html?debug&test', { waitUntil: 'load' })
  await page.waitForFunction(() => window.__LT && window.__LT.game.booted, { timeout: 120000 })
  // 字体加载完再建世界，测量才准
  await page.evaluate(() => document.fonts.ready)
  const res = await page.evaluate(async () => {
    const g = window.__LT.game
    const out = {}
    for (const w of ['station', 'city', 'abyss', 'desert', 'museum', 'terminus']) {
      globalThis.__textOverflow = []
      await g.loadWorld(w)
      out[w] = globalThis.__textOverflow.slice()
    }
    return out
  })
  let n = 0
  for (const [w, list] of Object.entries(res)) {
    for (const o of list) console.log(`${w.padEnd(9)} 超出：「${o.text}」 需要 ${o.need}px，画布 ${o.canvas}px`)
    n += list.length
  }
  console.log(n ? `${n} 处文字超出画布` : '所有招牌文字都在画布内')
  await browser.close()
  if (n) process.exit(1)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
