// 世界 5：不存在的终点 / The Station That Never Was
// 铁轨是一个环。列车沿着环驶入时，之前见过的世界——倒悬的城、鲸、凝固的沙、博物馆的画框——环绕着站台出现。
// 而终点站本身，就是零号站台：没有雨，天将亮未亮，钟停在 00:00，钟面上没有指针。
// 三个结局，三种不同的实际操作（由游戏状态决定能否完成）：
//   离开列车 —— 列车长在车票上写下目的地后，持票走出出站闸机
//   成为新的列车长 —— 进入驾驶室，戴上帽子，拉下发车杆
//   打破时间循环 —— 给大钟装上指针、放入第一张车票（并且读过足够的档案、告诉列车长你的决定），把钟拨到 00:01
import {
  AdditiveBlending, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PointLight, Scene, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { World, v3 } from '../World'
import { Batcher, boxGeo, glowMat, std, yieldFrame, trs } from '../shared/kit'
import { placeModel, preloadHdri, preloadModels, preloadPbr, surface } from '../shared/pbr'
import { TEX, makeTex, fbm } from '../shared/textures'
import { textTexture, DISPLAY, MONO, signBoard } from '../shared/text'
import { makeSky, shopWindow, windowize } from '../shared/sky'
import { SunShadow, shadowReach } from '../shared/sun'
import { Whale, motes } from '../shared/Whale'
import { itemModel } from '../shared/itemModels'
import { FLOOR_Y } from '../shared/Train'
import { Conductor } from '../shared/Conductor'
import { S } from '../../state/store'
import { endingAvailable, loopRequirements } from '../../systems/endings'
import type { Collider } from '../../physics/collision'
import type { Shot } from '../../game/api'

const Y = 1.0
const RING = 320
const CLOCK = v3(0, Y, 6.6)
const GATE_X = 36

const TERMINUS_PBR = ['concrete_floor_worn_001', 'concrete_pavement', 'metal_plate_02', 'red_brick', 'weathered_planks']
const TERMINUS_MODELS = ['street_lamp_01', 'painted_wooden_bench', 'vintage_suitcase', 'street_lamp_02']

export class Terminus extends World {
  readonly id = 'terminus' as const
  private sky!: ReturnType<typeof makeSky>
  private orbit = new Group()
  /** 场景坐标 → 天上那片倒挂楼群的坐标：楼群在慢慢转，窗格要跟着它转 */
  private orbitSpace = new Matrix4()
  private whale!: Whale
  private clockHands = new Group()
  private minute!: Mesh
  private hour!: Mesh
  private ticketSlot!: Mesh
  private gateCol!: Collider
  private gateArms: Mesh[] = []
  private cap!: Group
  private dust!: ReturnType<typeof motes>
  private sunrise = 0
  private sunTarget = 0
  private ringBreak = 0
  private ringSegs: Mesh[] = []
  private umbrellaFigure!: Group
  private sun!: DirectionalLight
  private ending: 'none' | 'running' = 'none'

  constructor() {
    super()
    this.env.background = new Color(0x1a2034)
    this.env.fogColor = new Color(0x5c6068)
    this.env.fogDensity = 0.0035
    this.env.score = 'terminus'
    this.env.hdri = 'kiara_1_dawn'
    this.env.envIntensity = 0.45
    this.env.air = { amount: 0.5, density: 0.006, warm: new Color(1.0, 0.6, 0.42), cool: new Color(0.42, 0.45, 0.54) }
    this.env.interior = 0.5
    this.env.fx = { exposure: 0.95, bloom: 0.5, bloomThreshold: 1.25, vignette: 0.3, grain: 0.022, saturation: 1.05, contrast: 1.08, tint: new Color(1.0, 0.99, 0.97), lift: new Color(0.01, 0.01, 0.016) }
    this.spawn = { x: 0, y: Y, z: 4, yaw: 0 }
    this.approachLength = 900
    this.approachTime = 34
    this.departLength = 600
    this.departTime = 13
  }

  conductorSpot() {
    if (!S.is('terminus.arrived')) return null
    if (this.ending === 'running') return null
    return { x: 3.2, y: Y, z: 4.4, yaw: -Math.PI / 2 - 0.4 }
  }

  envScene() {
    const s = new Scene()
    const sky = makeSky({ top: new Color(0.1, 0.14, 0.3), mid: new Color(1.4, 0.95, 0.8), bottom: new Color(0.4, 0.42, 0.5), sun: new Vector3(1, 0.03, -0.12), sunColor: new Color(3, 2, 1.4), sunSize: 0.06, radius: 50, disk: 'wide' })
    s.add(sky.mesh)
    return s
  }

  /** 环形轨道：车站在环上 (0,0,0)，切线沿 +x，环心在 -z 方向 */
  trackPose(s: number, out: Matrix4) {
    const a = s / RING
    out.makeRotationY(a)
    out.setPosition(RING * Math.sin(a), 0, -RING + RING * Math.cos(a))
    return out
  }

  async build() {
    const R = this.root
    const q = this.q
    const B = new Batcher()
    // 真实贴图与道具（Poly Haven，CC0）；Node 测试里退回程序化材质
    await Promise.all([preloadPbr(TERMINUS_PBR), preloadModels(TERMINUS_MODELS), preloadHdri(this.env.hdri)])
    const stone = surface('concrete_floor_worn_001', { color: 0xf0e8dc, rough: 1, repeat: 0.5, fallback: { color: 0xd8d0c4, map: TEX.concrete(), roughMap: TEX.concreteRough(), rough: 0.8 } })
    const tiles = surface('concrete_pavement', { color: 0xe8e2da, rough: 0.9, env: 0.7, repeat: 1, fallback: { color: 0xe0dad0, map: TEX.tiles(), rough: 0.35, env: 1.4 } })
    const iron = surface('metal_plate_02', { color: 0x5a6070, rough: 0.9, metal: 0.7, repeat: 0.6, fallback: { color: 0x2a2e36, rough: 0.5, metal: 0.8 } })
    const brass = std({ color: 0xd2a860, rough: 0.28, metal: 1, map: TEX.brushed() })
    const brick = surface('red_brick', { color: 0xe8c8b8, rough: 1, repeat: 1.2, fallback: { color: 0xc8a898, map: TEX.brick(), normalMap: TEX.brickNormal(), rough: 0.85 } })
    const wood = surface('weathered_planks', { color: 0xd0a080, rough: 0.9, repeat: 0.8, fallback: { color: 0x7a5236, map: TEX.wood(), rough: 0.55 } })
    const enamel = std({ color: 0x2a4a3a, rough: 0.35, metal: 0.2 })

    this.sky = makeSky({ top: new Color(0.03, 0.05, 0.15), mid: new Color(0.85, 0.55, 0.45), bottom: new Color(0.12, 0.13, 0.18), sun: new Vector3(1, 0.03, -0.12), sunColor: new Color(1.4, 0.8, 0.5), sunSize: 0.025, stars: 1 })
    R.add(this.sky.mesh)
    // 云海
    const cloudTex = TEX.cloud()
    const cm = new MeshBasicMaterial({ map: cloudTex, color: 0x9a8aa8, transparent: true, opacity: 0.55, depthWrite: false })
    for (let i = 0; i < 26; i++) {
      const c = new Mesh(new PlaneGeometry(260, 260), cm)
      c.rotation.x = -Math.PI / 2
      c.position.set((Math.random() - 0.5) * 1600, -40 - Math.random() * 30, (Math.random() - 0.5) * 1600 - RING)
      R.add(c)
    }

    // ---------- 环形轨道（高架，横跨天空） ----------
    const segN = 160
    for (let i = 0; i < segN; i++) {
      const a0 = (i / segN) * Math.PI * 2, a1 = ((i + 1) / segN) * Math.PI * 2
      const p0 = v3(RING * Math.sin(a0), 0, -RING + RING * Math.cos(a0)), p1 = v3(RING * Math.sin(a1), 0, -RING + RING * Math.cos(a1))
      const mid = p0.clone().add(p1).multiplyScalar(0.5)
      const len = p0.distanceTo(p1) + 0.1
      const seg = new Mesh(boxGeo(len, 0.6, 4.2), iron)
      seg.position.copy(mid).add(v3(0, -0.35, 0))
      seg.rotation.y = Math.atan2(-(p1.z - p0.z), p1.x - p0.x)
      R.add(seg)
      this.ringSegs.push(seg)
      if (i % 4 === 0) {
        const pil = new Mesh(new CylinderGeometry(0.8, 1.2, 60, 8), stone)
        pil.position.copy(mid).add(v3(0, -30.6, 0))
        R.add(pil)
        this.ringSegs.push(pil)
      }
      for (const z of [-0.72, 0.72]) {
        const rail = new Mesh(boxGeo(len, 0.12, 0.08), brass)
        rail.position.copy(mid).add(v3(-Math.sin(seg.rotation.y) * z * 0, 0.06, 0))
        rail.rotation.y = seg.rotation.y
        rail.translateZ(z)
        R.add(rail)
        this.ringSegs.push(rail)
      }
    }
    this.col.slab(0, -2.5, 200, 3, -1, 0, { surface: 'stone', tag: 'bed', safe: false })
    await yieldFrame()

    // ---------- 站台：零号站台，但完好、干燥、天将亮 ----------
    B.box(stone, 0, Y - 0.5, 5.3, 84, 1, 7.4, 0, 2)
    B.box(tiles, 0, Y + 0.005, 5.6, 84, 0.01, 6.6, 0, 2)
    B.box(std({ color: 0xc89a2a, rough: 0.5 }), 0, Y + 0.012, 2.15, 84, 0.012, 0.3)
    this.col.slab(0, 5.3, 84, 7.4, -2, Y, { surface: 'marble', tag: 'platform' })
    this.col.slab(-42.2, 5.3, 0.4, 7.4, Y, Y + 3, { walkable: false })
    this.col.slab(-25, 1.65, 12, 0.12, Y, Y + 3, { walkable: false, tag: 'edge' })
    this.col.slab(34, 1.65, 12, 0.12, Y, Y + 3, { walkable: false, tag: 'edge' })
    this.col.slab(19, 1.55, 17.2, 0.1, Y, Y + 3, { walkable: false, tag: 'hull' })
    this.col.slab(-21, 1.55, 20.6, 0.1, Y, Y + 3, { walkable: false, tag: 'hull' })
    // 站房立面（干净、窗里有晨光）
    B.box(brick, 0, 4.2, 9.2, 84, 8.4, 0.4, 0, 2.4)
    this.col.slab(0, 9.2, 84, 0.4, Y, 9, { walkable: false })
    const winM = windowize(std({ color: 0xc8b8a8, rough: 0.6 }), new Color(1.6, 1.2, 0.8), { density: 0.6, floor: 3.2, bay: 3, space: this.rootInverse })
    B.box(winM, 0, 9, 9.45, 84, 3.6, 0.1, 0, 3)
    // 雨棚
    B.box(iron, 0, 5.5, 6.2, 76, 0.12, 6.6)
    for (let x = -36; x <= 36; x += 8) {
      B.cyl(iron, x, 3.25, 4.4, 0.13, 4.5, 14)
      this.col.cyl(x, 4.4, 0.24, Y, 5.5)
      const lamp = new Mesh(new SphereGeometry(0.11, 12, 8), glowMat(0xffe2b0, 7))
      lamp.position.set(x + 4, 4.6, 5.2)
      R.add(lamp)
      // 吊杆与搪瓷灯罩
      B.cyl(iron, x + 4, 5.1, 5.2, 0.015, 0.8, 6)
      B.cyl(enamel, x + 4, 4.74, 5.2, 0.36, 0.2, 20, 0.09)
    }
    const nameTex = textTexture({ w: 1024, h: 256, bg: '#14202c', border: '#d2a860', lines: [{ text: '终 点 站', size: 0.36, color: '#f3ecd8', y: 0.4 }, { text: 'TERMINUS · THE STATION THAT NEVER WAS', size: 0.11, color: '#d2a860', font: MONO, y: 0.76, spacing: 0.2 }] })
    for (const x of [-20, 20]) {
      const n = signBoard(new MeshStandardMaterial({ map: nameTex }), 3.4, 0.85)
      n.position.set(x, 4.5, 5.6)
      R.add(n)
    }
    // 长椅（新的车票放在这里）
    for (const x of [-12, 12]) {
      B.box(wood, x, Y + 0.45, 7.6, 1.9, 0.06, 0.5)
      B.box(wood, x, Y + 0.8, 7.85, 1.9, 0.5, 0.05)
      this.col.slab(x, 7.6, 1.9, 0.55, Y, Y + 0.5, { surface: 'wood' })
    }
    const newTicket = new Mesh(boxGeo(0.16, 0.004, 0.08), std({ color: 0xf2ead8, rough: 0.8 }))
    newTicket.position.set(12.4, Y + 0.49, 7.55)
    R.add(newTicket)
    this.newTicket = newTicket

    // ---------- 站房立面：门、亮着晨光的窗、时刻表、线路图、行李 ----------
    // 窗里的晨光：上亮下暗，两侧有窗帘的褶皱，看起来屋里有纵深
    const morningTex = makeTex('morningWin', 64, (u, v) => {
      const curtain = Math.max(0, 1 - Math.min(u, 1 - u) / 0.16)
      const fold = 0.85 + 0.15 * Math.sin(u * 60)
      const k = (0.35 + v * 0.65) * (1 - curtain * 0.55 * fold)
      return [k, k * 0.86, k * 0.7]
    })
    const morning = glowMat(0xffd8a8, 1.4, morningTex)
    const frameM = std({ color: 0x3a2a20, map: TEX.wood(), rough: 0.5 })
    const face = 8.98
    for (const x of [-26, 0, 26]) {
      // 双开木门：上半是透光的玻璃，上方一扇扇形气窗
      B.box(frameM, x, Y + 1.6, face - 0.04, 2.4, 3.2, 0.1)
      for (const dx of [-0.55, 0.55]) {
        B.add(new PlaneGeometry(0.8, 1.3), morning, trs(x + dx, Y + 2.25, face - 0.095, 0, Math.PI, 0), false)
        B.box(frameM, x + dx, Y + 0.85, face - 0.11, 0.8, 1.1, 0.03)
        B.box(brass, x + dx * 0.25, Y + 1.5, face - 0.14, 0.04, 0.32, 0.04)
      }
      B.box(frameM, x, Y + 1.6, face - 0.12, 0.08, 3.1, 0.04)
      B.add(new PlaneGeometry(2.0, 0.6), morning, trs(x, Y + 3.6, face - 0.05, 0, Math.PI, 0), false)
      B.box(stone, x, Y + 4.0, face - 0.1, 2.9, 0.22, 0.2)
      B.box(stone, x, Y + 0.03, face - 0.35, 2.8, 0.06, 0.7)
    }
    for (const x of [-34, -18, 18, 34]) {
      B.add(new PlaneGeometry(2.6, 2.0), morning, trs(x, Y + 2.2, face - 0.02, 0, Math.PI, 0), false)
      B.box(iron, x, Y + 2.2, face - 0.06, 2.8, 0.1, 0.06)
      B.box(iron, x, Y + 3.24, face - 0.06, 2.8, 0.08, 0.06)
      B.box(iron, x, Y + 1.16, face - 0.06, 2.8, 0.08, 0.06)
      for (const dx of [-1.36, -0.45, 0.45, 1.36]) B.box(iron, x + dx, Y + 2.2, face - 0.06, 0.06, 2.1, 0.06)
      B.box(stone, x, Y + 1.08, face - 0.15, 3.0, 0.1, 0.3)
    }
    // 时刻表：零号线每一站的发车时间，最后一行没有时间
    const ttTex = textTexture({ w: 768, h: 512, bg: '#1a2430', border: '#d2a860', lines: [
      { text: '零号线 · 末班车时刻表', size: 0.075, color: '#f3ecd8', y: 0.1 },
      { text: 'LINE 0 · LAST SERVICE', size: 0.04, color: '#d2a860', font: MONO, y: 0.18, spacing: 0.2 },
      { text: '午夜车站', size: 0.055, color: '#e8e0d0', y: 0.31, align: 'left', x: 0.1 }, { text: '00:00', size: 0.055, color: '#ffc870', font: MONO, y: 0.31, align: 'right', x: 0.9 },
      { text: '倒悬都市', size: 0.055, color: '#e8e0d0', y: 0.42, align: 'left', x: 0.1 }, { text: '00:00', size: 0.055, color: '#ffc870', font: MONO, y: 0.42, align: 'right', x: 0.9 },
      { text: '深海终点站', size: 0.055, color: '#e8e0d0', y: 0.53, align: 'left', x: 0.1 }, { text: '00:00', size: 0.055, color: '#ffc870', font: MONO, y: 0.53, align: 'right', x: 0.9 },
      { text: '时间沙漠', size: 0.055, color: '#e8e0d0', y: 0.64, align: 'left', x: 0.1 }, { text: '23:59', size: 0.055, color: '#ffc870', font: MONO, y: 0.64, align: 'right', x: 0.9 },
      { text: '记忆博物馆', size: 0.055, color: '#e8e0d0', y: 0.75, align: 'left', x: 0.1 }, { text: '00:00', size: 0.055, color: '#ffc870', font: MONO, y: 0.75, align: 'right', x: 0.9 },
      { text: '不存在的终点', size: 0.055, color: '#e8e0d0', y: 0.86, align: 'left', x: 0.1 }, { text: '--:--', size: 0.055, color: '#8a8478', font: MONO, y: 0.86, align: 'right', x: 0.9 },
    ] })
    const tt = new Mesh(new PlaneGeometry(2.4, 1.6), new MeshStandardMaterial({ map: ttTex, emissive: 0xffffff, emissiveMap: ttTex, emissiveIntensity: 0.25, roughness: 0.5 }))
    tt.position.set(-9, Y + 2.1, face - 0.03)
    tt.rotation.y = Math.PI
    R.add(tt)
    B.box(brass, -9, Y + 2.1, face - 0.01, 2.56, 1.76, 0.03)
    // 线路图：一条环线，六个站点
    const mapTex = textTexture({ w: 768, h: 384, bg: '#efe6d2', border: '#2a3a4a', lines: [
      { text: '零号线 线路图 · LINE 0', size: 0.07, color: '#2a3a4a', y: 0.12 },
      { text: '○ 午夜车站 ─ ○ 倒悬都市 ─ ○ 深海终点站', size: 0.07, color: '#3a4a5a', y: 0.45 },
      { text: '○ 时间沙漠 ─ ○ 记忆博物馆 ─ ● 不存在的终点', size: 0.07, color: '#3a4a5a', y: 0.64 },
      { text: '本线为环线 · THIS LINE HAS NO END', size: 0.05, color: '#a0402a', font: MONO, y: 0.86, spacing: 0.1 },
    ] })
    const lineMap = new Mesh(new PlaneGeometry(2.4, 1.2), new MeshStandardMaterial({ map: mapTex, roughness: 0.6 }))
    lineMap.position.set(9, Y + 2.1, face - 0.03)
    lineMap.rotation.y = Math.PI
    R.add(lineMap)
    B.box(iron, 9, Y + 2.1, face - 0.01, 2.52, 1.32, 0.03)
    // 长椅旁有人留下的行李
    placeModel(R, 'vintage_suitcase', { x: -14.6, y: Y, z: 7.95, rotY: Math.PI + 0.15 })
    // 三扇门两侧的壁灯（CC0，灯泡发光）
    for (const d of [-26, 0, 26]) for (const sx of [-1, 1]) placeModel(R, 'street_lamp_02', { x: d + sx * 1.75, y: Y + 2.4, z: face, rotY: Math.PI, glow: { match: 'bulb', color: 0xffd8a0, intensity: 6 } })
    // 站房两端靠墙的木长椅（CC0 模型）
    for (const x of [-30, 30]) {
      placeModel(R, 'painted_wooden_bench', { x, y: Y, z: 8.55, rotY: Math.PI })
      this.col.slab(x, 8.55, 1.16, 0.5, Y, Y + 0.5, { surface: 'wood', tag: 'bench' })
    }
    this.col.slab(-14.6, 7.8, 1.5, 0.7, Y, Y + 0.85, { walkable: false, tag: 'luggage' })

    // ---------- 站台大钟（没有指针） ----------
    B.cyl(iron, CLOCK.x, Y + 2.2, CLOCK.z, 0.18, 4.4, 12)
    this.col.cyl(CLOCK.x, CLOCK.z, 0.3, Y, Y + 4.4)
    const faceTex = textTexture({ w: 512, h: 512, bg: '#f2ead8', lines: [
      { text: 'XII', size: 0.1, color: '#2a2018', font: DISPLAY, y: 0.11, weight: '600' }, { text: 'VI', size: 0.1, color: '#2a2018', font: DISPLAY, y: 0.89, weight: '600' },
      { text: 'III', size: 0.1, color: '#2a2018', font: DISPLAY, y: 0.5, x: 0.89, weight: '600' }, { text: 'IX', size: 0.1, color: '#2a2018', font: DISPLAY, y: 0.5, x: 0.11, weight: '600' },
      { text: '零号线 · LINE 0', size: 0.035, color: '#6a5a48', font: MONO, y: 0.66 },
    ] })
    for (const s of [-1, 1]) {
      const face = new Mesh(new CylinderGeometry(0.9, 0.9, 0.06, 48), new MeshStandardMaterial({ map: faceTex, roughness: 0.5, emissive: 0xfff0d0, emissiveMap: faceTex, emissiveIntensity: 0.35 }))
      face.rotation.set(Math.PI / 2, s > 0 ? 0 : Math.PI, 0)
      face.position.set(CLOCK.x, Y + 4.9, CLOCK.z + s * 0.12)
      R.add(face)
      const rim = new Mesh(new TorusGeometry(0.92, 0.06, 10, 48), brass)
      rim.position.set(CLOCK.x, Y + 4.9, CLOCK.z + s * 0.12)
      R.add(rim)
    }
    B.box(brass, CLOCK.x, Y + 4.9, CLOCK.z, 0.5, 0.5, 0.25)
    // 指针（装上之后才出现，朝站台一侧）
    this.minute = new Mesh(boxGeo(0.05, 0.75, 0.02), std({ color: 0x1a1410, metal: 0.8, rough: 0.4 }))
    this.minute.geometry.translate(0, 0.32, 0)
    this.hour = new Mesh(boxGeo(0.08, 0.5, 0.02), std({ color: 0x1a1410, metal: 0.8, rough: 0.4 }))
    this.hour.geometry.translate(0, 0.2, 0)
    this.hour.position.z = 0.02
    this.clockHands.add(this.minute, this.hour)
    this.clockHands.position.set(CLOCK.x, Y + 4.9, CLOCK.z - 0.17)
    R.add(this.clockHands)
    // 钟柱上的票口
    const slotPlate = new Mesh(boxGeo(0.4, 0.3, 0.12), brass)
    slotPlate.position.set(CLOCK.x, Y + 1.3, CLOCK.z - 0.22)
    R.add(slotPlate)
    this.ticketSlot = new Mesh(boxGeo(0.18, 0.01, 0.1), glowMat(0x2a1a0a, 1))
    this.ticketSlot.position.set(CLOCK.x, Y + 1.32, CLOCK.z - 0.29)
    R.add(this.ticketSlot)

    // ---------- 出站闸机 ----------
    for (const z of [3.2, 5.6, 8.0]) {
      B.box(iron, GATE_X, Y + 0.5, z, 1.2, 1.0, 0.25)
      this.col.slab(GATE_X, z, 1.2, 0.25, Y, Y + 1.0, { walkable: false })
      const arm = new Mesh(boxGeo(0.06, 0.06, 1.0), brass)
      arm.position.set(GATE_X, Y + 0.85, z + 0.65)
      R.add(arm)
      this.gateArms.push(arm)
    }
    this.gateCol = this.col.slab(GATE_X, 5.6, 0.3, 7.0, Y, Y + 3, { tag: 'gate', walkable: false })
    const exitTex = textTexture({ w: 512, h: 160, bg: '#1a3a24', lines: [{ text: '出 站', size: 0.42, color: '#e8f2e0', y: 0.42 }, { text: 'EXIT →', size: 0.18, color: '#9ad8a0', font: MONO, y: 0.8 }] })
    // 两块单面的牌子背靠背：从站台和从街上看都是正字（双面材质从背面看是反字）
    const exitMat = new MeshStandardMaterial({ map: exitTex, emissive: 0xffffff, emissiveMap: exitTex, emissiveIntensity: 0.6 })
    for (const sd of [-1, 1]) {
      const exitSign = new Mesh(new PlaneGeometry(1.6, 0.5), exitMat)
      exitSign.position.set(GATE_X + sd * 0.03, 3.6, 5.6)
      exitSign.rotation.y = (sd * Math.PI) / 2
      R.add(exitSign)
    }
    B.box(iron, GATE_X, 3.6, 5.6, 0.04, 0.56, 1.66)
    // 闸机外：通往晨光里的街道
    B.box(stone, GATE_X + 14, Y - 0.5, 5.6, 28, 1, 7)
    this.col.slab(GATE_X + 14, 5.6, 28, 7, -2, Y, { surface: 'stone', tag: 'street' })
    this.col.slab(GATE_X + 14, 1.9, 28, 0.3, Y, Y + 3, { walkable: false })
    this.col.slab(GATE_X + 14, 9.3, 28, 0.3, Y, Y + 3, { walkable: false })
    this.col.slab(GATE_X + 28.2, 5.6, 0.4, 7, Y, Y + 3, { walkable: false })
    // 闸机外：晨光里的街。远处一片渐亮的天，街两侧是剪影般的楼
    // 街尽头的晨光：贴着地平线最亮，往上、往两边慢慢淡进天空（之前是一块硬边的平板，抬头就看得到边）
    const dawnTex = makeTex('dawnGlow', 128, (u, v) => {
      const e = Math.min(1, Math.min(u, 1 - u) / 0.32)
      const a = Math.pow(Math.max(0, 1 - v), 1.6) * e * e * (3 - 2 * e)
      return [1.0, 0.78 + 0.14 * (1 - v), 0.62 + 0.1 * (1 - v), a]
    })
    const dawn = new Mesh(new PlaneGeometry(110, 56), new MeshBasicMaterial({ map: dawnTex, color: new Color(2.0, 1.75, 1.6), fog: false, transparent: true, depthWrite: false }))
    dawn.position.set(GATE_X + 64, 14, 5.6)
    dawn.rotation.y = -Math.PI / 2
    R.add(dawn)
    this.streetHouses(B, stone, tiles, iron)
    // 街灯：灯柱 + 弯臂 + 灯罩（之前只有悬空的发光球）
    for (let i = 0; i < 6; i++) {
      const lx = GATE_X + 6 + i * 4, lz = i % 2 ? 2.4 : 8.8
      const inward = i % 2 ? 1 : -1
      // 真实的路灯模型（CC0），灯泡发光
      placeModel(R, 'street_lamp_01', { x: lx, y: Y, z: lz, rotY: inward > 0 ? 0 : Math.PI, glow: { match: 'bulb', color: 0xffd8a0, intensity: 8 } })
      this.col.cyl(lx, lz, 0.1, Y, Y + 3.4)
    }

    // ---------- 驾驶室里的帽子 ----------
    this.cap = itemModel('cap', '#1c2638') as Group
    this.cap.scale.setScalar(0.32)
    this.cap.position.set(15.6, FLOOR_Y + 0.65, 0)
    R.add(this.cap)

    // ---------- 撑红伞的人（只在打破循环的结局里出现） ----------
    this.umbrellaFigure = new Group()
    // 等你的人：同一套人物模型，深红色大衣，不戴帽子，撑着那把红伞
    const waiting = new Conductor({ coat: 0x4a2a2a, hat: false, hair: 0x2a2220, lantern: false, uniform: false, beard: false, gloves: 0x2a1c16, pose: 'umbrella' })
    waiting.group.rotation.y = 0
    this.umbrellaFigure.add(waiting.group)
    // 伞握在右手里：伞柄在拳心，伞面罩在头顶上
    const umb = itemModel('umbrella', '#b33a32')
    umb.rotation.z = 0.05
    umb.position.set(0, 0.275, 0)
    umb.scale.setScalar(1.1)
    waiting.handR.add(umb)
    this.umbrellaFigure.position.set(-8, Y, 5)
    this.umbrellaFigure.rotation.y = Math.PI / 2
    this.umbrellaFigure.visible = false
    R.add(this.umbrellaFigure)

    // ---------- 环绕的世界（终点反转） ----------
    this.buildOrbit()
    R.add(this.orbit)
    this.whale = new Whale(60)
    R.add(this.whale.group)
    this.dust = motes(Math.round(3000 * q.particles + 500), 80, new Color(1.0, 0.82, 0.6), 0.04, new Vector2(0.1, 0.02))
    R.add(this.dust.points)

    // ---------- 灯光 ----------
    // 清晨：低低的太阳从街的尽头照过来，楼把长长的影子投在路上；天光只补一点冷色
    // （以前太阳 1.2、偏紫的半球光 0.9 加紫灰色的雾，整条街是一片平平的淡紫色）
    R.add(new HemisphereLight(0x8ea6cc, 0x5e5246, 0.3))
    this.sun = new DirectionalLight(0xffcfa6, 3.0)
    // 太阳在街的尽头（+X，和那片晨光同一个方向），离地平线只有十来度：光顺着街照进来，路灯、长椅、行人拖出长影子
    this.sun.position.set(100, 18, -7)
    this.sun.target.position.set(0, 0, 5)
    this.sun.castShadow = q.shadows
    this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize)
    this.sunShadow = new SunShadow(this.sun, shadowReach(q.shadowMapSize))
    this.sunShadow.update(new Vector3(0, Y + 1.6, 4))
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.radius = 2
    R.add(this.sun, this.sun.target)
    const warm = new PointLight(0xffd8a8, 30, 18, 1.6)
    warm.position.set(0, 5, 6)
    R.add(warm)

    B.build(R, 'terminus')
    this.buildInteractions()
    this.syncState()
  }

  private newTicket!: Mesh

  /** 闸机外那条街两侧的连排小楼：底层是店面（木框玻璃、招牌、条纹雨篷）或住户的门，上面是带窗的立面、
   *  腰线、檐口、锌皮坡屋顶和烟囱。左边一排很浅（后面就是环形铁轨，列车开出站时从楼后经过），右边一排有完整进深。
   *  街一直铺到远处的晨光里。全部是确定的（不用随机数），每次进来街景都一样。 */
  private streetHouses(B: Batcher, stone: MeshStandardMaterial, tiles: MeshStandardMaterial, iron: MeshStandardMaterial) {
    const warm = new Color(1.5, 1.05, 0.62)
    // 窗格：开间 1.9 米、层高 3.2 米，楼层线从路面上 0.6 米起算——房子的宽度和起点都落在开间上，窗户不会被房子的边切掉
    const FL = 3.2, BAY = 1.9, Y0 = Y + 0.6
    const plaster = (c: number) => windowize(std({ color: c, rough: 0.88, map: TEX.concrete() }), warm, { density: 0.3, floor: FL, bay: BAY, yOff: Y0, day: 0.08, ground: Y, space: this.rootInverse })
    const facades = [
      windowize(surface('red_brick', { color: 0xd8b8a8, rough: 1, repeat: 1.1, fallback: { color: 0xb89080, map: TEX.brick(), normalMap: TEX.brickNormal(), rough: 0.85 } }), warm, { density: 0.3, floor: FL, bay: BAY, yOff: Y0, day: 0.08, ground: Y, space: this.rootInverse }),
      plaster(0xdccdb6), plaster(0xaab9bc), plaster(0xcfa07e),
    ]
    const trim = std({ color: 0xeae2d4, rough: 0.8, map: TEX.concrete() })
    const roof = surface('metal_plate_02', { color: 0x7c848e, rough: 0.55, metal: 0.65, repeat: 0.7, fallback: { color: 0x4a5058, rough: 0.5, metal: 0.6 } })
    const chimney = surface('red_brick', { color: 0xb89488, rough: 1, repeat: 1.4, fallback: { color: 0x9a7466, map: TEX.brick(), rough: 0.9 } })
    const frame = std({ color: 0x1d2b28, rough: 0.55 })
    const gold = std({ color: 0xc8a060, rough: 0.3, metal: 1 })
    const doorPanel = std({ color: 0x2a3d36, rough: 0.5 })
    // 橱窗后面是一间 3.2 米深的店（室内映射：柜台、货架、筒灯），没开门的店只亮一点点
    const shopRoom = { floor: Y + 0.12, ceil: Y + 2.9, depth: 3.2, space: this.rootInverse }
    const shopLit = shopWindow(new Color(0xffd0a0).multiplyScalar(1.15), shopRoom)
    const shopDark = shopWindow(new Color(0xffd0a0), { ...shopRoom, light: 0.05 })
    const awning = (key: string, a: [number, number, number]) =>
      std({ map: makeTex(key, 32, (u) => (Math.floor(u * 8) % 2 ? [0.92, 0.88, 0.8] : a)), rough: 0.9, side: DoubleSide })
    const awnings = [awning('awnRed', [0.62, 0.16, 0.14]), awning('awnGreen', [0.16, 0.36, 0.26])]
    // 路面一直铺到晨光里；两侧人行道（比路面高一道路缘）
    B.box(stone, GATE_X + 44, Y - 0.5, 5.6, 32, 1, 7)
    for (const [z0, z1] of [[0.9, 2.1], [9.1, 10.3]]) B.box(tiles, 69, Y - 0.44, (z0 + z1) / 2, 54, 1.12, z1 - z0)

    const row = (side: 1 | -1, bay0: number, bays: number[], floors: number[]) => {
      const x0 = bay0 * BAY, widths = bays.map((b) => b * BAY)
      const front = side > 0 ? 9.9 : 1.3
      const out = -side
      const d = side > 0 ? 6 : 2.4
      let x = x0
      widths.forEach((w, i) => {
        const xc = x + w / 2, zc = front + side * (d / 2), n = floors[i]
        const h = 0.6 + n * FL + 0.35
        const shop = (i + (side > 0 ? 0 : 1)) % 3 !== 2
        B.box(facades[(i * 3 + (side > 0 ? 1 : 0)) % facades.length], xc, Y + h / 2, zc, w, h, d)
        // 底层：店面或住户的门
        if (shop) {
          B.box(frame, xc, Y + 1.7, front + out * 0.06, w - 0.5, 3.0, 0.12)
          B.box((i + n) % 2 ? shopLit : shopDark, xc, Y + 1.45, front + out * 0.125, w - 1.4, 2.1, 0.02, 0, 2.1)
          for (const k of [-1, 1]) B.box(frame, xc + k * (w - 1.4) / 6, Y + 1.45, front + out * 0.14, 0.06, 2.1, 0.02)
          B.box(frame, xc, Y + 3.32, front + out * 0.12, w - 0.3, 0.52, 0.24)
          B.box(gold, xc, Y + 3.1, front + out * 0.245, w - 0.3, 0.03, 0.01)
          if (i % 2 === 0) B.boxR(awnings[(i + (side > 0 ? 0 : 1)) % 2], xc, Y + 2.88, front + out * 0.72, w - 0.9, 0.04, 1.45, out * 0.38, 0, 0)
        } else {
          const dx = xc - w * 0.22
          B.box(frame, dx, Y + 1.22, front + out * 0.04, 1.1, 2.45, 0.08)
          B.box(trim, dx, Y + 2.55, front + out * 0.08, 1.5, 0.22, 0.16)
          B.box(trim, dx, Y + 0.08, front + out * 0.3, 1.5, 0.16, 0.6)
          // 住户的门：上下两排凸起的镶板、黄铜门把手和投信口
          for (const px of [-0.25, 0.25]) for (const [py, ph] of [[0.62, 0.86], [1.66, 1.02]]) B.box(doorPanel, dx + px, Y + py, front + out * 0.09, 0.38, ph, 0.03)
          B.add(new SphereGeometry(0.035, 10, 8), gold, new Matrix4().makeTranslation(dx + 0.42, Y + 1.12, front + out * 0.13))
          B.box(gold, dx, Y + 1.2, front + out * 0.1, 0.26, 0.05, 0.02)
        }
        // 腰线、二楼的小阳台（铁栏杆）、檐口
        B.box(trim, xc, Y0 + FL, front + out * 0.09, w, 0.2, 0.18)
        if (i % 3 === 1 && n >= 3) {
          // 二楼正中一个小阳台：石板 + 铁栏杆，石板顶面刚好在窗台下
          const bw = BAY * 2 - 0.4, by = Y0 + FL + 0.27 * FL - 0.04
          B.box(trim, xc, by - 0.06, front + out * 0.42, bw, 0.12, 0.84)
          for (let k = 0; k <= 10; k++) B.box(iron, xc - bw / 2 + (k / 10) * bw, by + 0.46, front + out * 0.8, 0.025, 0.92, 0.025)
          B.box(iron, xc, by + 0.92, front + out * 0.8, bw, 0.04, 0.05)
        }
        B.box(trim, xc, Y + h - 0.16, zc, w + 0.02, 0.32, d + 0.56)
        B.box(trim, xc, Y + h - 0.42, front + out * 0.12, w, 0.14, 0.24)
        // 锌皮坡屋顶：转 45° 的方柱，上半截露在外面就是带山墙的坡顶，再把高度压到合适的坡度
        const half = d / 2 + 0.3, s = half * Math.SQRT2, k = side > 0 ? 0.72 : 0.9
        B.add(boxGeo(w - 0.02, s, s, 1.6), roof, new Matrix4().makeRotationX(Math.PI / 4).premultiply(new Matrix4().makeScale(1, k, 1)).setPosition(xc, Y + h - 0.02, zc))
        // 烟囱（带帽和两只陶烟囱管）
        const cx = xc + (i % 2 ? 1 : -1) * w * 0.3, top = Y + h + half * k * 0.55 + 1.0
        B.box(chimney, cx, top - 0.9, zc + side * 0.25, 0.6, 1.8, 0.85)
        B.box(trim, cx, top + 0.05, zc + side * 0.25, 0.74, 0.1, 0.99)
        for (const dz of [-0.18, 0.18]) B.cyl(chimney, cx, top + 0.25, zc + side * 0.25 + dz, 0.08, 0.32, 8)
        // 两户之间的落水管
        B.cyl(iron, x + 0.14, Y + h / 2, front + out * 0.1, 0.045, h, 8)
        x += w
      })
    }
    row(1, 22, [3, 4, 3, 3, 4, 3], [4, 5, 3, 4, 5, 4])
    row(-1, 24, [3, 4, 3, 4, 3], [3, 4, 5, 3, 4])
  }

  private buildOrbit() {
    const O = this.orbit
    // 倒悬的城：头顶天空里一整片倒挂的楼
    const tower = windowize(std({ color: 0xd8d0c0, rough: 0.6 }), new Color(1.0, 0.7, 0.4), { density: 0.3, space: this.orbitSpace })
    const OB = new Batcher()
    OB.box(std({ color: 0x8a7a6a, rough: 0.9 }), -160, 150, 120, 140, 6, 90)
    for (let i = 0; i < 26; i++) {
      const x = -220 + Math.random() * 120, z = 80 + Math.random() * 80, h = 20 + Math.random() * 60, w = 8 + Math.random() * 10
      OB.box(tower, x, 147 - h / 2, z, w, h, w, 0, 4)
    }
    // 凝固的沙岛与倒下的钟塔
    OB.add(new SphereGeometry(40, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xe0b888, map: TEX.sand(), rough: 1 }), new Matrix4().makeScale(1.4, 0.35, 1).setPosition(180, 40, -60))
    OB.boxR(std({ color: 0xd8b48a, map: TEX.stone(), rough: 0.85 }), 180, 52, -60, 6, 6, 36, 0.4, 0.6, 0)
    // 沉没的车厢，悬在半空
    OB.boxR(std({ color: 0x5a6a6a, map: TEX.rust(), rough: 0.8, metal: 0.4 }), 60, 70, 220, 22, 3.4, 3.2, 0.2, 0.5, 1.3)
    OB.build(O, 'orbit')
    // 博物馆的画框
    const gold = std({ color: 0xd2a860, rough: 0.3, metal: 1 })
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      const r = 140 + (i % 3) * 30
      const g = new Group()
      const tex = makeTex(`orbitPaint${i}`, 64, (u, v) => { const n = fbm(u, v, 3, 3, 500 + i); return [0.3 + n * 0.6, 0.2 + n * 0.4 + v * 0.2, 0.3 + (1 - n) * 0.4] })
      const pic = new Mesh(new PlaneGeometry(14, 10), new MeshStandardMaterial({ map: tex, side: DoubleSide, roughness: 0.7 }))
      g.add(pic)
      const fr = new Mesh(boxGeo(15.4, 11.4, 0.6), gold)
      fr.position.z = -0.4
      g.add(fr)
      g.position.set(Math.cos(a) * r, 30 + Math.sin(i * 2.3) * 18, -40 + Math.sin(a) * r)
      g.lookAt(0, 10, 0)
      g.userData.spin = 0.02 + (i % 4) * 0.01
      O.add(g)
    }
    // 漂浮的钟表碎片与齿轮
    for (let i = 0; i < 18; i++) {
      const gear = new Mesh(new TorusGeometry(2 + Math.random() * 5, 0.5, 6, 18), gold)
      gear.position.set((Math.random() - 0.5) * 400, 20 + Math.random() * 80, (Math.random() - 0.5) * 400 - 40)
      gear.rotation.set(Math.random() * 3, Math.random() * 3, 0)
      gear.userData.spin = (Math.random() - 0.5) * 0.1
      O.add(gear)
    }
    // 远方的光：其他世界的灯
    for (let i = 0; i < 40; i++) {
      const s = new Mesh(new SphereGeometry(0.6 + Math.random(), 8, 6), new MeshBasicMaterial({ color: new Color().setHSL(0.08 + Math.random() * 0.5, 0.7, 0.7), transparent: true, opacity: 0.8, blending: AdditiveBlending }))
      s.position.set((Math.random() - 0.5) * 900, 10 + Math.random() * 120, (Math.random() - 0.5) * 900 - 300)
      O.add(s)
    }
  }

  // ---------------- 交互 ----------------
  private buildInteractions() {
    const g = this.game
    this.trigger({ id: 'out', min: v3(-40, 0.5, 1.7), max: v3(GATE_X - 1, 4, 9), enter: () => { if (!S.is('terminus.out')) { S.set('terminus.out'); g.refresh() } } })
    // 大钟
    this.item({
      id: 'clockHands', pos: v3(CLOCK.x, Y + 4.9, CLOCK.z - 0.2), radius: 1.0, range: 4.8, label: '没有指针的大钟',
      verb: () => (S.is('terminus.handsIn') ? (S.is('terminus.firstIn') ? '把钟拨到 00:01' : '钟面在等什么') : S.has('hands') ? '装上指针' : '检查'),
      use: () => {
        if (!S.is('terminus.handsIn')) {
          if (S.has('hands')) {
            S.take('hands')
            S.set('terminus.handsIn')
            g.sfx('insert', CLOCK)
            g.sfx('clockStrike', v3(0, 6, 6), 0.6)
            g.say('', '指针装上去了，严丝合缝。它们原本就属于这座钟。两根指针都指着 12。', 4)
            this.syncState()
            return
          }
          g.say('', '钟面上没有指针。钟停在 00:00——或者说，它根本没有办法走。', 4)
          return
        }
        if (!S.is('terminus.firstIn')) {
          g.say('', '钟柱上有一个票口，比普通的票口窄一些。', 3)
          return
        }
        this.tryLoop()
      },
    })
    this.item({
      id: 'ticketSlot', pos: v3(CLOCK.x, Y + 1.32, CLOCK.z - 0.3), radius: 0.3, label: '钟柱上的票口',
      verb: () => (S.has('first_ticket') ? '放入第一张车票' : S.has('ticket') ? '放入车票' : '检查'),
      enabled: () => !S.is('terminus.firstIn'),
      use: () => {
        if (S.has('first_ticket')) {
          S.take('first_ticket')
          S.set('terminus.firstIn')
          g.sfx('punch')
          g.sfx('chime', CLOCK, 0.5)
          g.say('', '票口吞下了那张从未被检过的票。钟里传来一声很轻的“咔”。', 4)
          this.syncState()
          return
        }
        g.sfx('deny')
        g.say('', S.has('ticket') ? '票口吐出了你的车票。不是这一张。' : '票口在等一张票。', 3)
      },
    })
    // 出站闸机
    this.item({
      id: 'gate', pos: v3(GATE_X, Y + 1.0, 5.6), radius: 1.2, label: '出站闸机', verb: () => (endingAvailable('leave') ? '刷票出站' : '检查'),
      use: () => {
        if (!endingAvailable('leave')) {
          g.sfx('deny', v3(GATE_X, 1.5, 5.6))
          g.say('', S.has('ticket') ? '闸机读不出你车票的目的地。目的地一栏还是空的。' : '闸机在等一张车票。', 3.5)
          return
        }
        this.endLeave()
      },
    })
    // 驾驶室：帽子与发车杆
    this.item({
      id: 'cap', pos: v3(15.6, FLOOR_Y + 0.7, 0), radius: 0.35, label: '列车长的帽子', verb: '戴上',
      enabled: () => S.is('terminus.capOffered') && !S.has('cap'),
      use: () => {
        g.pickup('cap')
        g.say('', '帽子比想象中轻。内衬里缝着一个名字——和你的一模一样。', 4)
        this.syncState()
      },
    })
    this.item({
      id: 'cabLever', pos: v3(16.6, FLOOR_Y + 1.15, 0.6), radius: 0.3, label: '驾驶室发车杆', verb: () => (S.has('cap') ? '拉下' : '检查'),
      enabled: () => this.game.train.cabOpen > 0,
      use: () => {
        if (!S.has('cap')) {
          g.say('', '发车杆很沉。只有列车长才能拉动它。', 3)
          return
        }
        this.endConductor()
      },
    })
    this.item({
      id: 'lost6', pos: v3(12.4, Y + 0.5, 7.55), radius: 0.3, label: '长椅上的新车票', verb: '拾取',
      enabled: () => !S.get().collectibles.includes('t6'),
      use: () => { g.collect('t6'); this.syncState() },
    })
    this.item({
      id: 'umbrellaFigure', pos: v3(-8, Y + 1.5, 5), radius: 0.6, label: '撑着红伞的人', verb: '走过去',
      enabled: () => this.umbrellaFigure.visible,
      use: () => {},
    })
  }

  private tryLoop() {
    const g = this.game
    const req = loopRequirements()
    const miss = req.filter((r) => !r.ok)
    if (miss.length) {
      g.sfx('deny', CLOCK)
      const m = miss[0]
      const text = m.id === 'archives' ? '指针在 12 点微微颤抖，却拨不动。像是在等你知道得更多一点。（读过的异常档案不足 4 份）'
        : m.id === 'consent' ? '指针拨不动。也许该先告诉列车长你的决定。'
        : `还缺：${m.label}`
      g.say('', text, 4.5)
      return
    }
    this.endLoop()
  }

  private syncState() {
    this.clockHands.visible = S.is('terminus.handsIn')
    ;(this.ticketSlot.material as MeshStandardMaterial).emissive.setHex(S.is('terminus.firstIn') ? 0xffc870 : 0x2a1a0a)
    ;(this.ticketSlot.material as MeshStandardMaterial).emissiveIntensity = S.is('terminus.firstIn') ? 4 : 1
    this.cap.visible = S.is('terminus.capOffered') && !S.has('cap')
    this.newTicket.visible = !S.get().collectibles.includes('t6')
    this.game.train.setCab(S.is('terminus.capOffered'))
    this.gateCol.enabled = true
  }

  preRender() {
    this.orbit.updateWorldMatrix(true, false)
    this.orbitSpace.copy(this.orbit.matrixWorld).invert()
  }

  update(dt: number, t: number) {
    const g = this.game
    // 剧情状态变化（对话里设置的 flag）需要反映到场景
    if (this.cap.visible !== (S.is('terminus.capOffered') && !S.has('cap'))) this.syncState()
    if ((g.train.cabOpen > 0) !== S.is('terminus.capOffered')) this.syncState()
    for (const c of this.orbit.children) {
      const sp = c.userData.spin as number | undefined
      if (sp) c.rotation.y += dt * sp
    }
    this.orbit.rotation.y += dt * 0.004
    // 鲸在云里绕着车站游
    const a = t * 0.03
    const wp = v3(Math.cos(a) * 220, 60 + Math.sin(a * 2) * 12, -60 + Math.sin(a) * 160)
    const wn = v3(Math.cos(a + 0.01) * 220, 60 + Math.sin((a + 0.01) * 2) * 12, -60 + Math.sin(a + 0.01) * 160)
    this.whale.group.position.copy(wp)
    this.whale.group.lookAt(wn)
    this.whale.group.rotateY(-Math.PI / 2)
    this.whale.glow = 0.6
    this.whale.update(dt)
    // 日出（打破循环的结局）
    this.sunrise += (this.sunTarget - this.sunrise) * (1 - Math.exp(-dt * 0.35))
    const su = this.sky.mat.uniforms
    ;(su.uSun.value as Vector3).set(1, 0.03 + this.sunrise * 0.3, -0.12).normalize()
    ;(su.uTop.value as Color).setRGB(0.05 + this.sunrise * 0.25, 0.08 + this.sunrise * 0.35, 0.2 + this.sunrise * 0.45)
    su.uStars.value = 1 - this.sunrise
    ;(su.uSunCol.value as Color).setRGB(1.4 + this.sunrise * 1.8, 0.8 + this.sunrise * 1.3, 0.5 + this.sunrise * 0.8)
    su.uTime.value = t
    this.sun.intensity = 3.0 + this.sunrise * 2.4
    // 环轨断开
    if (this.ringBreak > 0 && this.ringBreak < 1) {
      this.ringBreak = Math.min(1, this.ringBreak + dt * 0.12)
      this.ringSegs.forEach((s, i) => {
        if (Math.abs(s.position.x) < 40 && s.position.z > -60) return
        s.position.y -= dt * (2 + (i % 7)) * this.ringBreak * 3
        s.rotation.x += dt * 0.2 * ((i % 3) - 1)
      })
    }
    // 闸机臂
    const open = endingAvailable('leave')
    this.gateArms.forEach((arm) => { arm.rotation.x += ((open ? 1.5 : 0) - arm.rotation.x) * (1 - Math.exp(-dt * 4)) })
    this.dust.mat.uniforms.uTime.value = t
    const cl = g.camera.position.clone()
    this.root.worldToLocal(cl)
    ;(this.dust.mat.uniforms.uC.value as Vector3).copy(cl)
    g.audio.setRain(0)
    g.audio.setWind(0.2, 0.6)
    g.audio.setSea(0)
    g.audio.setOpenness(1)
  }

  onDocked() {
    if (!S.is('terminus.arrived')) {
      S.set('terminus.arrived')
      this.game.say('列车长', '到了。', 2.5)
    }
    this.syncState()
  }

  /** Moment 5 · 终点反转：沿着环形轨道驶入，之前的世界以新的方式环绕出现 */
  onApproach(p: number) {
    const g = this.game
    if (p > 0.15 && p < 0.17 && !this.saidRing) {
      this.saidRing = true
      g.say('', '铁轨在弯。一直在弯。', 3)
    }
    if (p > 0.45 && !this.saidWorlds) {
      this.saidWorlds = true
      g.say('', '窗外，你见过的那些世界都在：倒挂的城、云里的鲸、凝固的沙、悬空的画框。它们围着同一个地方。', 5.5)
    }
    if (p > 0.82 && !this.saidStation) {
      this.saidStation = true
      g.say('', '终点站——是零号站台。', 4)
      g.moment('reversal')
    }
  }

  private saidRing = false
  private saidWorlds = false
  private saidStation = false

  // ---------------- 结局过场 ----------------
  private endLeave() {
    const g = this.game
    this.ending = 'running'
    S.take('ticket')
    g.sfx('punch')
    g.sfx('lever', v3(GATE_X, 1.5, 5.6))
    this.gateCol.enabled = false
    const e = g.player.eye.clone()
    void g.cinematic([
      { dur: 6, from: [e.clone(), v3(GATE_X + 6, 2.4, 5.6), v3(GATE_X + 18, 2.6, 5.6)], look: [v3(GATE_X + 10, 2.5, 5.6), v3(GATE_X + 30, 3, 5.6)], ease: 'inOut', fov: [70, 60] },
      { dur: 5, from: [v3(GATE_X + 20, 2.8, 5.6), v3(GATE_X + 8, 5, 3)], look: [v3(0, 3, 5), v3(0, 3.5, 4)], ease: 'inOut', fov: [55, 45], start: () => g.setFade(0) },
      { dur: 3, from: [v3(GATE_X + 8, 5, 3)], look: [v3(0, 3.5, 4)], start: () => g.setFade(1) },
    ], { skippable: true }).then(() => {
      g.setFade(0)
      g.ending('leave')
    })
  }

  private endConductor() {
    const g = this.game
    this.ending = 'running'
    S.take('cap')
    g.sfx('lever')
    g.sfx('horn', v3(26, 3, 0), 0.9)
    const cond = g.conductor
    cond.place(this.root, 2, Y, 4.6, -Math.PI / 2)
    cond.hat.visible = false
    const train = g.train
    let tt = 0
    void g.cinematic([
      { dur: 4, from: [v3(15.2, 2.7, 0.2)], look: [v3(30, 2.6, 0)], fov: [62, 60], start: () => train.setDoors(false) },
      {
        dur: 9, from: [v3(-6, 2.2, 6.5), v3(-14, 2.6, 7.5)], look: [v3(2, 2, 4.6), v3(12, 2.4, 2)], ease: 'inOut', fov: [50, 44],
        tick: (_p, dt) => {
          // 匀加速出站：9 秒后约 120 米、速度约 27 m/s
          tt += dt
          train.group.position.x = 1.5 * tt * tt
          train.externalSpeed = 3 * tt
        },
      },
      { dur: 3, from: [v3(-14, 2.6, 7.5)], look: [v3(30, 2.4, 2)], start: () => g.setFade(1) },
    ], { skippable: true }).then(() => {
      train.group.position.x = 0
      train.externalSpeed = 0
      cond.hat.visible = true
      g.setFade(0)
      g.ending('conductor')
    })
  }

  private endLoop() {
    const g = this.game
    this.ending = 'running'
    const minute = this.minute
    let k = 0
    void g.cinematic([
      {
        dur: 5, from: [v3(0, Y + 3.6, 3.4)], look: [v3(0, Y + 4.9, 6.4)], fov: [40, 32], ease: 'out',
        tick: (p) => {
          const m = Math.min(1, p * 1.4)
          minute.rotation.z = -m * (Math.PI * 2 / 60)
          if (p > 0.7 && k === 0) {
            k = 1
            g.sfx('clockStrike', CLOCK)
            g.fx.flash.setRGB(0.9, 0.8, 0.6)
            this.sunTarget = 1
            this.ringBreak = 0.01
          }
        },
      },
      { dur: 9, from: [v3(0, 3, 4), v3(-20, 10, 18), v3(-30, 18, 30)], look: [v3(0, 3, 0), v3(-10, 4, -40), v3(0, 10, -200)], ease: 'inOut', fov: [50, 60], start: () => g.say('', '00:01。环形的铁轨在远处断开，变成一条笔直的线。', 5) },
      {
        dur: 7, from: [v3(-2, 2.4, 3), v3(-4, 2.3, 4)], look: [v3(-8, 2.2, 5), v3(-8, 2.4, 5)], ease: 'inOut', fov: [48, 40],
        start: () => {
          this.umbrellaFigure.visible = true
          g.conductor.hat.visible = false
          g.conductor.place(this.root, -6.5, Y, 4.2, -Math.PI / 2)
        },
      },
      { dur: 3, from: [v3(-4, 2.3, 4)], look: [v3(-8, 2.4, 5)], start: () => g.setFade(1) },
    ], { skippable: true }).then(() => {
      g.setFade(0)
      g.conductor.hat.visible = true
      g.ending('loop')
    })
  }

  momentShots(): Shot[] {
    // 先朝环心一侧的车窗看出去（之前的世界都围在环里），到站时转回站台：终点就是零号站台
    return [
      { dur: 22, from: [v3(0.0, 2.2, -0.4), v3(0.0, 2.15, -0.5)], look: [v3(-60, 18, -150), v3(0, 30, -160), v3(60, 22, -150)], fov: [74, 80], ease: 'inOut' },
      { dur: 9, from: [v3(0.0, 2.15, -0.5), v3(0.2, 2.3, 0.3)], look: [v3(30, 10, -100), v3(0, 3, 20)], fov: [80, 62], ease: 'inOut' },
    ]
  }
}

