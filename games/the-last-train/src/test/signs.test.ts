// 每一块带贴图的平面（站牌、展签、画、告示、亮着的窗）正面都应该看得见：
// 在它正前方 0.4 米处朝它发射一组射线，大部分射线最先打到的必须是它自己。
// 曾经出过的问题：博物馆长廊八幅画被画框盒子整个挡住；倒悬都市档案馆的招牌埋在门楣里。
import { describe, it, expect, beforeEach } from 'vitest'
import { Mesh, PlaneGeometry, Quaternion, Raycaster, Vector3, type Material, type Object3D } from 'three'
import { mockGame, buildWorld, resetState } from './sim'
import { Station } from '../world/station/Station'
import { InvertedCity } from '../world/city/InvertedCity'
import { AbyssStation } from '../world/abyss/AbyssStation'
import { FrozenHour } from '../world/desert/FrozenHour'
import { Museum } from '../world/museum/Museum'
import { Terminus } from '../world/terminus/Terminus'
import type { World } from '../world/World'

type Tex = Material & { map?: unknown; emissiveMap?: unknown; transparent?: boolean; opacity?: number }

function shown(o: Object3D) {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/** 空中随机漂浮的装饰（沙漠里的罗马数字与齿轮）互相遮挡不算问题，整组跳过 */
function floating(o: Object3D) {
  for (let p: Object3D | null = o; p; p = p.parent) if (p.userData.floatingDecor) return true
  return false
}

function texturedPlanes(root: Object3D) {
  const out: Mesh[] = []
  root.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh || !(m.geometry instanceof PlaneGeometry) || !shown(m) || floating(m)) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as Tex
    if (mat && (mat.map || mat.emissiveMap)) out.push(m)
  })
  return out
}

/** 返回被挡住的平面（用尺寸和位置标记），每块平面取 3×3 个采样点，超过一半被挡就算挡住 */
function occluded(root: Object3D) {
  root.updateMatrixWorld(true)
  const ray = new Raycaster()
  ray.far = 0.45
  const bad: string[] = []
  const q = new Quaternion()
  for (const plane of texturedPlanes(root)) {
    const p = (plane.geometry as PlaneGeometry).parameters
    plane.getWorldQuaternion(q)
    const n = new Vector3(0, 0, 1).applyQuaternion(q)
    let blocked = 0
    // 采样点避开正中线：窗户正中的十字窗棂本来就挡在玻璃前面
    for (const sx of [-0.3, 0.08, 0.32]) for (const sy of [-0.3, 0.08, 0.32]) {
      const target = plane.localToWorld(new Vector3(sx * p.width, sy * p.height, 0))
      ray.set(target.clone().addScaledVector(n, 0.4), n.clone().negate())
      const hits = ray.intersectObject(root, true).filter((h) => {
        const hm = h.object as Mesh
        const mat = (Array.isArray(hm.material) ? hm.material[0] : hm.material) as Tex
        // 只算实体网格：粒子（Points）的射线检测带 1 米的容差，随机分布的尘埃会造成误报
        return hm.isMesh && shown(hm) && !floating(hm) && !(mat && mat.transparent && (mat.opacity ?? 1) < 0.9)
      })
      if (hits.length && hits[0].object !== plane && hits[0].distance < 0.4 - 1e-3) blocked++
    }
    if (blocked > 4) {
      const w = plane.getWorldPosition(new Vector3())
      bad.push(`${plane.name || 'plane'} ${+p.width.toFixed(2)}x${+p.height.toFixed(2)} @ (${w.x.toFixed(2)}, ${w.y.toFixed(2)}, ${w.z.toFixed(2)})`)
    }
  }
  return bad
}

const WORLDS: [string, new () => World][] = [
  ['station', Station], ['city', InvertedCity], ['abyss', AbyssStation], ['desert', FrozenHour], ['museum', Museum], ['terminus', Terminus],
]

describe('textured planes are not buried in other geometry', () => {
  beforeEach(() => resetState())
  it('train', () => {
    const g = mockGame()
    expect(occluded(g.train.group)).toEqual([])
  })
  for (const [name, W] of WORLDS) {
    it(name, async () => {
      const g = mockGame()
      const w = await buildWorld(W, g)
      expect(occluded(w.root)).toEqual([])
    })
  }
})
