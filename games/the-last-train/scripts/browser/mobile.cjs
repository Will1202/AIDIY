// 手机模拟（Chrome 设备模拟：触屏 + 移动端视口）：横屏下的主菜单、游戏中的触屏按钮、背包、阅读界面，
// 以及竖屏时的“请把手机横过来”提示，逐张截图。不能代替真机的手感测试。
// 需要本机安装 Chrome（或用 CHROME_PATH 指定）。用法：node mobile.cjs <distDir> <outDir>
const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer-core')
const dist = process.argv[2]
const out = process.argv[3]
fs.mkdirSync(out, { recursive: true })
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
  // 设备面板、对话、阅读：检查按钮有没有跑出屏幕（手机上没有 Esc，出屏的“离开”按钮会把人困住）
  let offscreen = 0
  const check = async (name) => {
    await sleep(900)
    const r = await page.evaluate(() => {
      // 找出超出视口的可点击元素
      const out = []
      for (const b of document.querySelectorAll('button, input')) {
        const q = b.getBoundingClientRect()
        if (q.width === 0 || q.height === 0) continue
        const st = getComputedStyle(b)
        if (st.visibility === 'hidden' || st.display === 'none') continue
        if (b.closest('.touchUI') || b.closest('.rotateHint')) continue
        if (q.bottom > innerHeight + 1 || q.right > innerWidth + 1 || q.top < -1 || q.left < -1) out.push((b.textContent || b.className).trim().slice(0, 14) + ` [${Math.round(q.left)},${Math.round(q.top)},${Math.round(q.right)},${Math.round(q.bottom)}]`)
      }
      return out
    })
    console.log(name.padEnd(10), r.length ? 'OFFSCREEN: ' + r.join(' | ') : 'ok')
    if (r.length) offscreen++
    await page.screenshot({ path: path.join(out, `m7-${name}.jpg`), type: 'jpeg', quality: 80 })
  }
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    await g.loadWorld('station'); g.mode = 'play'; L.play()
    g.openKeypad ? 0 : 0
    L.tp(-15.6, 1, 13.6, 0, 0)
    L.use('locker')
  })
  await check('keypad')
  await page.evaluate(() => { const L = window.__LT; L.game.closeModals ? L.game.closeModals() : 0; L.setUI ? 0 : 0 })
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    const { setUI } = { setUI: (o) => window.__LT.ui && 0 }
    // 关掉键盘，打开收音机
    document.querySelectorAll('.keypad button').forEach(() => 0)
    g.closeModals()
    g.openRadio()
  })
  await check('radio')
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    g.closeModals()
    await g.loadWorld('abyss'); g.mode = 'play'; L.play(); L.S.set('abyss.power'); g.world.power = 1
    g.openSonar()
  })
  await check('sonar')
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    g.closeModals()
    await g.loadWorld('station'); g.mode = 'play'; L.play()
    L.S.give('ticket'); L.S.set('ticket.punched')
    L.tp(5.4, 1, 3.4, -Math.PI / 2, 0); L.frames(2); L.use('conductor')
  })
  const dlg = await page.evaluate(() => !!window.__LT.ui().dialogue)
  console.log('dialogue open:', dlg)
  await check('dialogue')
  await page.evaluate(async () => {
    const L = window.__LT, g = L.game
    g.closeModals()
    g.read({ title: '第 10,957 个夜晚', sub: '异常档案 #003', kind: 'archive', body: ['水已经漫过了站台，售票厅和钟楼。我仍然每天准时打开信号灯。', '外面的那瓣沉船，船身上写着「零号」。它不是船，是一节车厢。我没有告诉任何人。', '三座声碑每晚都在唱同一句话。我把它的频率记在了碑上，好让以后的人能听懂：', '「末班车总会来的。它总会来。只是没有人上车。」', '——值班员 · 第 10,957 天'] })
  })
  await check('reading')
  // 竖屏：应当只看到“请把手机横过来”
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: false })
  await sleep(800)
  const rot = await page.evaluate(() => getComputedStyle(document.querySelector('.rotateHint')).display)
  console.log('portrait rotate hint:', rot)
  await page.screenshot({ path: path.join(out, 'm6-portrait.jpg'), type: 'jpeg', quality: 80 })
  console.log('errors', errors)
  if (errors.length || rot !== 'flex' || offscreen) process.exitCode = 1
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
