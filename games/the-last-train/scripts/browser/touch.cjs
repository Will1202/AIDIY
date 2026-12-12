// 触屏操作的行为检查（Chrome 设备模拟 + CDP 触摸事件）：左半屏摇杆能走、右半屏拖动能转视角、“交互”按钮能拾取。
// 需要本机安装 Chrome（或用 CHROME_PATH 指定）。用法：node touch.cjs <distDir>，任何一项不通过时退出码为 1。
const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer-core')
const dist = process.argv[2]
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gltf': 'model/gltf+json' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage()
  await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true })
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
  await page.goto('http://lt.local/index.html?debug&test', { waitUntil: 'load' })
  await page.waitForFunction(() => window.__LT && window.__LT.game.booted, { timeout: 120000 })
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    void g.newGame()
    for (let i = 0; i < 300 && !g.director.active; i++) await new Promise((r) => setTimeout(r, 20))
    L.skip()
  })
  await sleep(2500)
  const state = () => page.evaluate(() => {
    const g = window.__LT.game
    return { x: +g.player.body.x.toFixed(2), z: +g.player.body.z.toFixed(2), yaw: +g.player.yaw.toFixed(3), touch: window.__LT.ui().touch, paused: g.paused }
  })
  await page.evaluate(() => { const L = window.__LT; L.play(); L.tp(-6, 1, 5.9, Math.PI / 2, 0) })
  await sleep(400)
  const s0 = await state()
  // 左半屏摇杆：按下后向上推（前进），保持 1.2 秒
  const cdp = await page.target().createCDPSession()
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) })
  await touch('touchStart', [[150, 260]])
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[150, 260 - i * 10]]); await sleep(30) }
  for (let i = 0; i < 12; i++) { await touch('touchMove', [[150 + (i % 2), 200]]); await sleep(100) }
  await touch('touchEnd', [])
  await sleep(300)
  const s1 = await state()
  console.log('joystick move:', JSON.stringify(s0), '->', JSON.stringify(s1), 'dist', Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(2))
  // 右半屏拖动：转视角
  await touch('touchStart', [[600, 200]])
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[600 + i * 12, 200]]); await sleep(30) }
  await touch('touchEnd', [])
  await sleep(300)
  const s2 = await state()
  console.log('look drag: yaw', s1.yaw, '->', s2.yaw)
  // “交互”按钮：对准长椅上的车票后点按钮
  await page.evaluate(() => {
    const L = window.__LT
    const it = L.items().find((i) => i.id === 'ticket')
    L.tp(it.pos[0] + 1.2, 1, it.pos[2] + 0.4, 0, 0)
    L.look(it.pos[0], it.pos[1], it.pos[2])
  })
  await sleep(600)
  const prompt = await page.evaluate(() => window.__LT.ui().prompt && window.__LT.ui().prompt.label)
  const btn = await page.evaluate(() => { const b = document.querySelector('.touchUI .tb.e'); if (!b) return null; const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2] })
  if (btn) {
    await touch('touchStart', [btn])
    await sleep(120)
    await touch('touchEnd', [])
  }
  await sleep(600)
  const got = await page.evaluate(() => window.__LT.S.has('ticket'))
  console.log('interact button:', JSON.stringify({ prompt, btn, gotTicket: got }))
  console.log('errors', errors)
  const moved = Math.hypot(s1.x - s0.x, s1.z - s0.z) > 1
  const turned = Math.abs(s2.yaw - s1.yaw) > 0.1
  console.log(moved && turned && got && !errors.length ? '触屏操作：通过' : '触屏操作：未通过')
  if (!(moved && turned && got) || errors.length) process.exitCode = 1
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
