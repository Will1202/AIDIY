// 显存检查：在同一个页面里把六个世界依次加载一遍（再回到车站和博物馆），每次记录显存里的贴图、几何、着色器数量。
// 离开一个世界时它的贴图应该被释放：贴图数量不能随走过的世界一路上涨（以前漏过 PMREM 渲染目标和每个世界的 CC0 贴图）。
// 需要本机安装 Chrome（或用 CHROME_PATH 指定）。用法：node memwalk.cjs <distDir>
const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer-core')

const dist = process.argv[2]
const ORDER = ['station', 'city', 'abyss', 'desert', 'museum', 'terminus', 'station', 'museum']
// 走完一圈之后，贴图数量最多比第一次进车站时多这么多（模型贴图跨世界缓存，会有少量增长）
const MAX_GROWTH = 30
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gltf': 'model/gltf+json' }

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    protocolTimeout: 150000,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1920,1080', '--enable-precise-memory-info'],
    defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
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
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://lt.local/index.html?debug&test', { waitUntil: 'load' })
  await page.waitForFunction(() => window.__LT && window.__LT.game.booted, { timeout: 120000 })
  const rows = []
  for (const w of ORDER) {
    const t0 = Date.now()
    await page.evaluate(async (w) => { const L = window.__LT, g = L.game; await g.loadWorld(w); g.mode = 'play'; L.play() }, w)
    await new Promise((r) => setTimeout(r, 2500))
    const r = await page.evaluate(() => {
      const g = window.__LT.game, m = g.renderer.info.memory
      return { tex: m.textures, geos: m.geometries, programs: g.renderer.info.programs.length, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6) }
    })
    rows.push({ world: w, load: +((Date.now() - t0) / 1000).toFixed(1), ...r })
    console.log(w.padEnd(9), `load ${rows.at(-1).load}s  tex ${r.tex}  geos ${r.geos}  programs ${r.programs}  heap ${r.heapMB} MB`)
  }
  await browser.close()
  const growth = Math.max(...rows.map((r) => r.tex)) - rows[0].tex
  console.log(`textures: first ${rows[0].tex}, max ${rows[0].tex + growth} (+${growth}, limit +${MAX_GROWTH})`)
  if (errors.length) console.log('ERRORS:', errors.slice(0, 10))
  if (growth > MAX_GROWTH || errors.length) process.exit(1)
})().catch((e) => { console.error(e); process.exit(1) })
