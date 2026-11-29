// 手机模拟（Chrome 设备模拟：触屏 + 移动端视口）：横屏下的主菜单、游戏中的触屏按钮、背包、阅读界面，
// 以及竖屏时的“请把手机横过来”提示，逐张截图。不能代替真机的手感测试。
// 需要本机安装 Chrome（或用 CHROME_PATH 指定）。用法：node mobile.cjs <distDir> <outDir>
const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer-core')
const dist = process.argv[2]
const out = process.argv[3]
fs.mkdirSync(out, { recursive: true })
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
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
  await sleep(4000)
  const info = await page.evaluate(() => ({ touch: window.__LT.ui().touch, coarse: matchMedia('(pointer: coarse)').matches, w: innerWidth, h: innerHeight }))
  console.log('env', JSON.stringify(info))
  await page.screenshot({ path: path.join(out, 'm1-menu.jpg'), type: 'jpeg', quality: 80 })
  await page.evaluate(async () => {
    const L = window.__LT
    const g = L.game
    void g.newGame()
    for (let i = 0; i < 300 && !g.director.active; i++) await new Promise((r) => setTimeout(r, 20))
    L.skip()
  })
  await sleep(2500)
  await page.screenshot({ path: path.join(out, 'm2-play.jpg'), type: 'jpeg', quality: 80 })
  await page.evaluate(() => {
    const L = window.__LT
    L.play()
    L.tp(-5.6, 1, 5.9, 0, -0.3)
  })
  await sleep(800)
  await page.screenshot({ path: path.join(out, 'm3-prompt.jpg'), type: 'jpeg', quality: 80 })
  await page.evaluate(() => {
    const L = window.__LT
    L.use('ticket')
    L.game.pause(true, 'inventory')
  })
  await sleep(1200)
  await page.screenshot({ path: path.join(out, 'm4-inventory.jpg'), type: 'jpeg', quality: 80 })
  await page.evaluate(() => {
    const L = window.__LT
    L.game.pause(false)
    L.play()
    L.tp(8, 1, 8.2, 0, 0)
    L.use('notice')
  })
  await sleep(1000)
  await page.screenshot({ path: path.join(out, 'm5-reading.jpg'), type: 'jpeg', quality: 80 })
  // 竖屏：应当只看到“请把手机横过来”
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: false })
  await sleep(800)
  const rot = await page.evaluate(() => getComputedStyle(document.querySelector('.rotateHint')).display)
  console.log('portrait rotate hint:', rot)
  await page.screenshot({ path: path.join(out, 'm6-portrait.jpg'), type: 'jpeg', quality: 80 })
  console.log('errors', errors)
  if (errors.length || rot !== 'flex') process.exitCode = 1
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
