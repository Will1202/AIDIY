// 通关模拟里的 use() 直接触发交互，绕过了“准星瞄准 + 视线遮挡”这一步。
// 这里补上：每个交互物体，都应该至少能从某个站得住的位置、在交互距离内瞄到（视线不被碰撞体挡住）。
// 站位取自所有可行走碰撞体的表面（正常重力取顶面，倒悬取底面），判定方式与 Game.updateInteraction 一致：
// 从眼睛朝物体中心发射线，碰撞体的最近交点必须不早于射线到达物体球面。
import { describe, it, expect, beforeEach } from 'vitest'
import { Vector3 } from 'three'
import { mockGame, buildWorld, resetState } from './sim'
import { raycast, type CollisionWorld } from '../physics/collision'
import { Station } from '../world/station/Station'
import { InvertedCity } from '../world/city/InvertedCity'
import { AbyssStation } from '../world/abyss/AbyssStation'
import { FrozenHour } from '../world/desert/FrozenHour'
import { Museum } from '../world/museum/Museum'
import { Terminus } from '../world/terminus/Terminus'
import type { World } from '../world/World'

const EYE = 1.62

const inside = (worlds: CollisionWorld[], x: number, y: number, z: number) => raycast(worlds, x, y, z, 0, 1, 0, 0.001) === 0

/** 所有可行走表面上的站位（眼睛位置） */
function eyeSpots(worlds: CollisionWorld[], g: 1 | -1) {
  const out: Vector3[] = []
  for (const w of worlds) for (const c of w.list) {
    if (!c.enabled || !c.solid || !c.walkable) continue
    if (c.kind === 'cyl') {
      // 圆形地面（博物馆圆厅等）：按同心圆取点
      const top = g > 0 ? c.maxY : c.minY
      for (let rr = 0.4; rr < c.r; rr += 1.0) {
        const n = Math.max(6, Math.round((2 * Math.PI * rr) / 1.2))
        for (let k = 0; k < n; k++) {
          const x = c.cx + Math.cos((k / n) * Math.PI * 2) * rr, z = c.cz + Math.sin((k / n) * Math.PI * 2) * rr
          const ey = top + g * EYE
          if (inside(worlds, x, ey, z) || inside(worlds, x, top + g * 0.6, z)) continue
          out.push(new Vector3(x, ey, z))
        }
      }
      continue
    }
    if (c.kind !== 'box') continue
    const area = c.hx * c.hz * 4
    const step = Math.max(1.2, Math.sqrt(area / 500))
    const nx = Math.max(1, Math.round((c.hx * 2) / step)), nz = Math.max(1, Math.round((c.hz * 2) / step))
    const top = g > 0 ? c.maxY : c.minY
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const lx = -c.hx + ((i + 0.5) * 2 * c.hx) / nx, lz = -c.hz + ((j + 0.5) * 2 * c.hz) / nz
      const x = c.cx + lx * c.c + lz * c.s, z = c.cz - lx * c.s + lz * c.c
      const ey = top + g * EYE
      if (inside(worlds, x, ey, z) || inside(worlds, x, top + g * 0.6, z)) continue
      out.push(new Vector3(x, ey, z))
    }
  }
  return out
}

function canAim(worlds: CollisionWorld[], spots: Vector3[], id: string, pos: Vector3, radius: number, range: number) {
  const dir = new Vector3()
  for (const eye of spots) {
    dir.copy(pos).sub(eye)
    const dist = dir.length()
    if (dist - radius > range || dist < 1e-3) continue
    dir.divideScalar(dist)
    const tSurf = Math.max(0, dist - radius)
    const block = raycast(worlds, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, Math.max(0, tSurf - 0.05), id)
    if (!(block < tSurf - 0.05)) return true
  }
  return false
}

function unreachable(worlds: CollisionWorld[], w: World, only?: (id: string) => boolean) {
  const spots = { 1: eyeSpots(worlds, 1), [-1]: eyeSpots(worlds, -1) } as Record<1 | -1, Vector3[]>
  const bad: string[] = []
  for (const it of w.items) {
    if (only && !only(it.id)) continue
    if (!canAim(worlds, spots[it.gravity ?? 1], it.id, it.pos, it.radius, it.range ?? 2.6)) {
      bad.push(`${it.id} @ (${it.pos.x.toFixed(2)}, ${it.pos.y.toFixed(2)}, ${it.pos.z.toFixed(2)})`)
    }
  }
  return bad
}

const WORLDS: [string, new () => World][] = [
  ['station', Station], ['city', InvertedCity], ['abyss', AbyssStation], ['museum', Museum], ['terminus', Terminus],
]

describe('every interactable can be aimed at from somewhere', () => {
  beforeEach(() => resetState())
  for (const [name, W] of WORLDS) {
    it(name, async () => {
      const g = mockGame()
      const w = await buildWorld(W, g)
      expect(unreachable([g.train.col, w.col], w)).toEqual([])
    })
  }

  it('desert (spire fallen, then upright with the lift at the top)', async () => {
    const g = mockGame()
    const w = await buildWorld(FrozenHour, g)
    const worlds = [g.train.col, w.col]
    const TOP = ['fragment', 'hands', 'clockFace']
    expect(unreachable(worlds, w, (id) => !TOP.includes(id))).toEqual([])
    // 钟塔立起、升降台停在塔顶：塔顶房间里的东西
    const T = (w as unknown as { _time(): Record<string, { t: number; mode: string }> })._time()
    T.spire.t = 0
    T.spire.mode = 'pause'
    T.lift.t = 1
    T.lift.mode = 'pause'
    ;(w as unknown as { applySpire(force?: boolean): void }).applySpire(true)
    expect(unreachable(worlds, w, (id) => TOP.includes(id))).toEqual([])
  })
})
