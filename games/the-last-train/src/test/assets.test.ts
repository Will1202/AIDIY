// CC0 素材清单（assets.json）与代码一致：
// - 代码里用到的每张贴图、每个模型都在清单里（部署时才会被下载），清单里也没有用不到的素材；
// - 每个文件里 surface() / placeModel() 用到的素材，都在这个文件的预加载列表（*_PBR / *_MODELS）里，
//   否则它会悄悄退回程序化材质或空模型。
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(join(src, '..', 'assets.json'), 'utf8')) as { textures: { ids: string[] }; models: { ids: string[] }; hdris: { ids: string[] } }

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : []
  })
}

const all = (re: RegExp, text: string) => [...text.matchAll(re)].map((m) => m[1])
const listed = (re: RegExp, text: string) => all(re, text).flatMap((body) => all(/'([A-Za-z0-9_]+)'/g, body))

const sources = [...files(join(src, 'world')), ...files(join(src, 'game'))].map((p) => ({ p, text: readFileSync(p, 'utf8') }))
const usedHdri = new Set<string>()
const usedTex = new Set<string>()
const usedModels = new Set<string>()
const problems: string[] = []
for (const { p, text } of sources) {
  const tex = [...all(/surface\(\s*'([a-z0-9_]+)'/g, text), ...all(/hasPbr\(\s*'([a-z0-9_]+)'/g, text)]
  const models = all(/placeModel\([^,]+,\s*'([A-Za-z0-9_]+)'/g, text)
  tex.forEach((t) => usedTex.add(t))
  models.forEach((m) => usedModels.add(m))
  const pre = new Set(listed(/const [A-Z_]+_PBR = \[([^\]]*)\]/g, text))
  const preM = new Set(listed(/const [A-Z_]+_MODELS = \[([^\]]*)\]/g, text))
  const hd = all(/env\.hdri = '([a-z0-9_]+)'/g, text)
  hd.forEach((h) => usedHdri.add(h))
  if (hd.length && !text.includes('preloadHdri(this.env.hdri)')) problems.push(`${p}: HDR ${hd[0]} 没有预加载`)
  for (const t of tex) if (!pre.has(t)) problems.push(`${p}: 贴图 ${t} 没有预加载`)
  for (const m of models) if (!preM.has(m)) problems.push(`${p}: 模型 ${m} 没有预加载`)
}

describe('CC0 asset manifest', () => {
  it('every texture and model used in code is listed, and nothing listed is unused', () => {
    expect([...usedTex].filter((t) => !manifest.textures.ids.includes(t))).toEqual([])
    expect([...usedModels].filter((m) => !manifest.models.ids.includes(m))).toEqual([])
    expect(manifest.textures.ids.filter((t) => !usedTex.has(t))).toEqual([])
    expect(manifest.models.ids.filter((m) => !usedModels.has(m))).toEqual([])
    expect([...usedHdri].filter((h) => !manifest.hdris.ids.includes(h))).toEqual([])
    expect(manifest.hdris.ids.filter((h) => !usedHdri.has(h))).toEqual([])
  })
  it('each file preloads what it uses', () => {
    expect(problems).toEqual([])
  })
  it('pbr.ts asks for the file names fetch_assets.py writes', () => {
    // 颜色和粗糙度是 WebP、法线是 JPEG：两边的文件名不一致时，线上会悄悄退回程序化材质
    const py = readFileSync(join(src, '..', 'scripts', 'fetch_assets.py'), 'utf8')
    const ts = readFileSync(join(src, 'world', 'shared', 'pbr.ts'), 'utf8')
    for (const f of ['d.webp', 'n.jpg', 'r.webp']) {
      expect(py).toContain(`'${f}'`)
      expect(ts).toContain(`'${f}'`)
    }
  })
})
