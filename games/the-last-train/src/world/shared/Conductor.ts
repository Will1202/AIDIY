// 列车长：程序化的人物——双排扣呢子大衣、腰带、肩章、白手套、大檐帽、白发白胡子、铁路提灯。
// 身体用“放样”（一串超椭圆截面连成的面）和“扫掠”（沿平滑曲线、半径渐变的管子）做出来，
// 每个活动部件（身体 / 头 / 帽子 / 提灯）按材质合批，整个人十几个绘制调用。
// 脸压在帽檐的阴影里：看得出眉骨、鼻梁和胡子，看不清眼神。
// 终点站“撑红伞的人”和博物馆镜子里的人用同一套模型（便装：不带肩章、铜扣、提灯，不留胡子）。
import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Matrix4,
  Color, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, ShaderChunk, SphereGeometry, TorusGeometry, Vector2, Vector3, type Material,
} from 'three'
import { Batcher, boxGeo, glowMat, std, trs } from './kit'
import { hasPbr, surface } from './pbr'

/** 呢料：顺着纤维的柔和反光（sheen）——边缘泛一层绒光，转过身时明暗过渡像布，而不像涂了哑光漆的塑料 */
function cloth(hex: number, sheenHex: number) {
  return new MeshPhysicalMaterial({ color: hex, roughness: 0.95, metalness: 0, envMapIntensity: 0.35, sheen: 1, sheenRoughness: 0.8, sheenColor: new Color(sheenHex) })
}

/**
 * 皮肤：光会在皮下散开，明暗交界线比石膏软、而且偏红。这里把漫反射的 N·L 往背光一侧“包”一点，
 * 交界处染成暖红色；再加一层很淡的 sheen（脸上的细绒毛）。找不到要替换的着色器片段时（three.js 改了写法）就保持普通材质。
 */
function skinMat(vertexColors = false) {
  const m = new MeshPhysicalMaterial({ color: 0x8f6a55, roughness: 0.58, metalness: 0, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new Color(0xd8a890), vertexColors })
  const src = ShaderChunk.lights_physical_pars_fragment
  const a = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );'
  const b = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );'
  if (src.split(a).length === 2 && src.split(b).length === 2) {
    const patched = src
      .replace(a, `float nlRaw = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( nlRaw );
	vec3 skinIrr = saturate( ( nlRaw + 0.45 ) / 1.45 ) * directLight.color * mix( vec3( 1.0, 0.42, 0.32 ), vec3( 1.0 ), smoothstep( 0.0, 0.55, nlRaw ) );`)
      .replace(b, 'reflectedLight.directDiffuse += skinIrr * diffuseBRDF * ( 1.0 - F );')
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', patched)
    }
    m.customProgramCacheKey = () => 'skin1'
  }
  return m
}

/** 大衣和裤子的呢料：Poly Haven 的人字纹呢（CC0），染成大衣的颜色 */
export const CONDUCTOR_PBR = ['poly_wool_herringbone']

export interface ConductorOpts {
  /** 大衣颜色 */
  coat?: number
  /** 是否戴帽 */
  hat?: boolean
  /** 头发颜色 */
  hair?: number
  /** 是否提灯 */
  lantern?: boolean
  /** 制服细节：肩章、领章、铜扣、袖口金线、帽徽（便装为 false） */
  uniform?: boolean
  /** 八字胡与眉毛的颜色跟头发一样；false 时不留胡子 */
  beard?: boolean
  /** 手套颜色（制服是白手套） */
  gloves?: number
  /** 右手的姿势：提灯，或握一把伞（伞挂在 handR 上） */
  pose?: 'lantern' | 'umbrella' | 'rest'
  /** 常驻的人物（游戏里的列车长）：几何与材质跨世界复用，世界卸载时不释放 */
  persistent?: boolean
}

const gauss = (t: number, s: number) => Math.exp(-(t * t) / (s * s))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

interface Ring { y: number; a: number; b: number; z?: number; n?: number }

/** 把位置相同的顶点（接缝、极点）的法线取平均，消掉接缝处的明暗断层 */
function smoothSeams(g: BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  const buckets = new Map<string, number[]>()
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`
    let l = buckets.get(k)
    if (!l) buckets.set(k, (l = []))
    l.push(i)
  }
  for (const l of buckets.values()) {
    if (l.length < 2) continue
    let x = 0, y = 0, z = 0
    for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i) }
    const len = Math.hypot(x, y, z) || 1
    for (const i of l) n.setXYZ(i, x / len, y / len, z / len)
  }
  return g
}

function finish(pos: number[], uv: number[], idx: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return smoothSeams(g)
}

/** 放样：一串水平的超椭圆截面（自下而上）连成一个面，缝在背后。UV 以米为单位，布纹在各处大小一致 */
function loft(rings: Ring[], seg = 40) {
  const P = rings.length
  const pts: number[][] = []
  for (let i = 0; i <= seg; i++) {
    const phi = Math.PI + (i / seg) * Math.PI * 2
    const s = Math.sin(phi), c = Math.cos(phi)
    const col: number[] = []
    for (let j = 0; j < P; j++) {
      const r = rings[j], e = 2 / (r.n ?? 2)
      col.push(r.a * Math.sign(s) * Math.abs(s) ** e, r.y, (r.z ?? 0) + r.b * Math.sign(c) * Math.abs(c) ** e)
    }
    pts.push(col)
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const arc = new Array(P).fill(0)
  for (let i = 0; i <= seg; i++) {
    for (let j = 0; j < P; j++) {
      const q = pts[i]
      if (i > 0) {
        const o = pts[i - 1]
        arc[j] += Math.hypot(q[j * 3] - o[j * 3], q[j * 3 + 2] - o[j * 3 + 2])
      }
      pos.push(q[j * 3], q[j * 3 + 1], q[j * 3 + 2])
      uv.push(arc[j], q[j * 3 + 1])
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < P - 1; j++) {
    const a = j + i * P, b = a + P
    idx.push(a, b, a + 1, b + 1, a + 1, b)
  }
  return finish(pos, uv, idx)
}

/** 扫掠：沿一条平滑曲线放一串圆截面（半径随 t 变化），两端用扇形封口 */
function sweep(pts: Vector3[], radius: (t: number) => number, seg = 14, steps = 22, flat = 1) {
  const curve = new CatmullRomCurve3(pts)
  const fr = curve.computeFrenetFrames(steps, false)
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const P = new Vector3()
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    curve.getPointAt(t, P)
    const N = fr.normals[i], B = fr.binormals[i]
    const r = radius(t)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const cx = Math.cos(a) * r, cy = Math.sin(a) * r * flat
      pos.push(P.x + N.x * cx + B.x * cy, P.y + N.y * cx + B.y * cy, P.z + N.z * cx + B.z * cy)
      uv.push((j / seg) * 0.3, t * curve.getLength())
    }
  }
  const W = seg + 1
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) {
    const a = i * W + j, b = a + W
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  // 两端封口
  for (const [ring, dir] of [[0, -1], [steps, 1]] as const) {
    curve.getPointAt(ring / steps, P)
    const c = pos.length / 3
    pos.push(P.x, P.y, P.z)
    uv.push(0, 0)
    for (let j = 0; j < seg; j++) {
      const a = ring * W + j
      if (dir > 0) idx.push(c, a, a + 1)
      else idx.push(c, a + 1, a)
    }
  }
  return { geo: finish(pos, uv, idx), curve }
}

/** 椭球（用矩阵定位）：手、耳朵、扣子、靴子 */
const ell = (ws = 14, hs = 10) => new SphereGeometry(1, ws, hs)

/** 按“沿 y 轴为 dir、z 轴尽量朝 face”的基底摆放的矩阵（用来把椭球顺着手臂摆） */
function along(at: Vector3, dir: Vector3, face: Vector3, sx: number, sy: number, sz: number) {
  const Y = dir.clone().normalize()
  const X = new Vector3().crossVectors(Y, face).normalize()
  const Z = new Vector3().crossVectors(X, Y).normalize()
  return new Matrix4().makeBasis(X, Y, Z).scale(new Vector3(sx, sy, sz)).setPosition(at)
}

/** 头：单位球按头骨、眉骨、眼窝、鼻子、颧骨、下颌一点点推出来。
 *  顶点色里烘了一层阴影：眼窝、帽檐下的上半张脸、下颌底下更暗（脸“压在帽檐的阴影里”，不靠场景灯也成立） */
function sculptHead() {
  const g = new SphereGeometry(1, 56, 40)
  const p = g.getAttribute('position')
  const col: number[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const f = Math.max(0, z)
    let sx = 0.079, sz = 0.093
    const sy = 0.108
    // 下半张脸收窄成下颌，后脑勺略鼓
    if (y < 0.1) sx *= 1 - 0.14 * Math.pow(Math.max(0, 0.1 - y) / 1.1, 1.3)
    if (z < 0) sz *= 1.08 - 0.08 * smooth(-0.2, -0.9, y)
    let X = x * sx, Y = y * sy, Z = z * sz
    // 下巴往前、往下一点；脖子后面收进去
    Z += 0.012 * gauss(x, 0.32) * gauss(y + 0.82, 0.16) * f
    Y -= 0.006 * gauss(x, 0.4) * smooth(-0.6, -1, y) * f
    // 眉骨
    Z += 0.011 * gauss(y - 0.3, 0.1) * Math.pow(f, 3) * (1 - 0.4 * x * x)
    // 眼窝
    for (const ex of [-0.36, 0.36]) Z -= 0.012 * gauss(x - ex, 0.15) * gauss(y - 0.13, 0.1) * f
    // 鼻梁到鼻尖：越往下越突出
    const nb = smooth(0.24, 0.05, y) * smooth(-0.42, -0.24, y)
    Z += 0.026 * gauss(x, 0.085 + 0.05 * smooth(0, -0.3, y)) * nb * Math.pow(f, 5) * (0.55 + 0.45 * smooth(0.2, -0.22, y))
    // 鼻翼
    for (const nx of [-0.12, 0.12]) Z += 0.006 * gauss(x - nx, 0.07) * gauss(y + 0.3, 0.07) * Math.pow(f, 4)
    // 颧骨
    X *= 1 + 0.07 * gauss(y + 0.02, 0.14) * x * x
    Z += 0.004 * gauss(Math.abs(x) - 0.48, 0.12) * gauss(y + 0.05, 0.12) * f
    // 嘴：一道浅沟，上唇略突
    Z -= 0.004 * gauss(x, 0.24) * gauss(y + 0.54, 0.035) * f
    Z += 0.003 * gauss(x, 0.2) * gauss(y + 0.47, 0.05) * f
    p.setXYZ(i, X, Y, Z)
    let socket = 0
    for (const ex of [-0.36, 0.36]) socket += gauss(x - ex, 0.17) * gauss(y - 0.13, 0.12) * f
    const c = Math.max(0.3, 1 - 0.6 * socket - 0.28 * smooth(-0.15, 0.45, y) * f - 0.35 * smooth(-0.55, -0.95, y) - 0.15 * gauss(y + 0.33, 0.06) * gauss(x, 0.25) * f)
    col.push(c, c * 0.96, c * 0.93)
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return smoothSeams(g)
}

/** 头发：比头骨大一圈的壳，前额发际线以下的部分缩进头里（看不见）；梳理的纹路用起伏表示 */
function hairShell() {
  const g = new SphereGeometry(1, 44, 28, 0, Math.PI * 2, 0, Math.PI * 0.72)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const th = Math.acos(Math.max(-1, Math.min(1, y)))
    const fr = z / (Math.hypot(x, z) || 1)
    // 允许头发长到的最低处：前额高、两鬓低、后颈最低
    const tmax = fr > 0 ? lerp(0.6, 0.27, Math.pow(fr, 1.4)) : lerp(0.6, 0.7, -fr)
    const hide = smooth(tmax * Math.PI - 0.05, tmax * Math.PI + 0.03, th)
    const comb = 1 + 0.012 * Math.sin(Math.atan2(x, z) * 26 + th * 3) * (1 - hide)
    const k = lerp(1.05, 0.9, hide) * comb
    let sx = 0.079, sz = 0.093
    if (z < 0) sz *= 1.08
    if (y < 0.1) sx *= 1 - 0.14 * Math.pow(Math.max(0, 0.1 - y) / 1.1, 1.3)
    p.setXYZ(i, x * sx * k, y * 0.108 * k + 0.004, z * sz * k - 0.003)
  }
  g.computeVertexNormals()
  return smoothSeams(g)
}

export class Conductor {
  readonly group = new Group()
  private head = new Group()
  private body = new Group()
  private lantern = new Group()
  private lanternGlow: MeshStandardMaterial
  private coatM: MeshStandardMaterial
  private trouserM: MeshStandardMaterial
  private fabric = false
  private persistent: boolean
  private t = Math.random() * 10
  /** 帽子是否戴着（终点世界里会摘下） */
  hat = new Group()
  /** 右手握持点（提灯的提梁、伞柄挂在这里） */
  readonly handR = new Object3D()
  visible = true

  constructor(opts: ConductorOpts = {}) {
    const uniform = opts.uniform ?? true
    const pose = opts.pose ?? (opts.lantern === false ? 'rest' : 'lantern')
    this.persistent = !!opts.persistent
    const coatHex = opts.coat ?? 0x1a2335
    // 呢料几乎不反光：环境反射压低，否则肩头会像塑料一样泛白
    this.coatM = cloth(coatHex, new Color(coatHex).getHex() === 0x1a2335 ? 0x4a5672 : 0x6a4a4a)
    this.trouserM = cloth(0x10141e, 0x363c4a)
    const edge = std({ color: 0x07090e, rough: 0.8 })
    const brass = std({ color: 0xc89a52, rough: 0.28, metal: 1 })
    const horn = std({ color: 0x1c1612, rough: 0.35 })
    const button = uniform ? brass : horn
    const leather = std({ color: 0x0b0908, rough: 0.42, metal: 0.1, env: 0.3 })
    // 帽檐是黑色漆皮。平视时帽檐处在掠射角，菲涅尔反射很强：粗糙度太低、环境反射太亮，整圈帽檐会映出明亮的车厢，
    // 像镀了铬；粗糙度太高，顶灯又会把上表面照成一片白（帽子往前压了一点，上表面不再正对顶灯）
    // specularIntensity 把掠射角的反射上限压到三成（漆皮比镜面暗得多），帽檐底面不再映出一道灰白的亮带
    const visorM = new MeshPhysicalMaterial({ color: 0x050505, roughness: 0.3, metalness: 0, specularIntensity: 0.3, envMapIntensity: 0.15, side: DoubleSide })
    const glove = std({ color: opts.gloves ?? 0xdcd6c8, rough: 0.75 })
    const skin = skinMat()
    const faceM = skinMat(true)
    const hairM = std({ color: opts.hair ?? 0xd4d0c8, rough: 0.85 })
    const eyeM = std({ color: 0x15100c, rough: 0.12 })
    this.lanternGlow = glowMat(0xffc070, 6)

    const B = new Batcher()
    // ---------------- 大衣 ----------------
    // 外侧截面（自下而上）。前两圈是下摆的内沿：从下面看得到衣料的厚度
    const outer: Ring[] = [
      { y: 0.585, a: 0.268, b: 0.214 },
      { y: 0.7, a: 0.255, b: 0.203 },
      { y: 0.84, a: 0.231, b: 0.179 },
      { y: 0.96, a: 0.205, b: 0.152 },
      { y: 1.05, a: 0.184, b: 0.135, z: 0.004 },
      { y: 1.12, a: 0.184, b: 0.136, z: 0.006 },
      { y: 1.22, a: 0.194, b: 0.142, z: 0.01, n: 2.3 },
      { y: 1.31, a: 0.204, b: 0.147, z: 0.014, n: 2.5 },
      { y: 1.385, a: 0.213, b: 0.139, z: 0.01, n: 2.8 },
      { y: 1.43, a: 0.216, b: 0.121, z: 0.002, n: 3 },
      { y: 1.462, a: 0.182, b: 0.101, z: -0.004, n: 2.6 },
      { y: 1.488, a: 0.122, b: 0.086, z: -0.006 },
      { y: 1.502, a: 0.074, b: 0.066, z: -0.006 },
    ]
    B.add(loft([{ y: 0.64, a: 0.25, b: 0.197 }, { y: 0.585, a: 0.252, b: 0.199 }, ...outer, { y: 1.503, a: 0.001, b: 0.001, z: -0.006 }], 44), this.coatM)
    /** 大衣前胸表面上某点（x 处）的 z，以及让贴片顺着表面的朝向 */
    const onFront = (y: number, x: number) => {
      let k = 0
      while (k < outer.length - 2 && outer[k + 1].y < y) k++
      const r0 = outer[k], r1 = outer[k + 1]
      const t = Math.min(1, Math.max(0, (y - r0.y) / (r1.y - r0.y)))
      const a = lerp(r0.a, r1.a, t), b = lerp(r0.b, r1.b, t), z0 = lerp(r0.z ?? 0, r1.z ?? 0, t), n = lerp(r0.n ?? 2, r1.n ?? 2, t)
      const u = Math.min(0.97, Math.abs(x) / a)
      const w = Math.pow(1 - Math.pow(u, n), 1 / n)
      const dz = (-b * Math.pow(u, n - 1) * Math.pow(w, 1 - n)) / a
      return { z: z0 + b * w, yaw: Math.atan(-dz) * Math.sign(x) }
    }
    // 腰带（后腰是半截的装饰腰带）与带扣
    B.add(loft([{ y: 1.038, a: 0.187, b: 0.138, z: 0.004 }, { y: 1.04, a: 0.191, b: 0.142, z: 0.004 }, { y: 1.094, a: 0.191, b: 0.143, z: 0.006 }, { y: 1.096, a: 0.187, b: 0.139, z: 0.006 }], 40), leather)
    const fb = onFront(1.067, 0)
    B.add(boxGeo(0.06, 0.05, 0.01), uniform ? brass : horn, trs(0, 1.067, fb.z + 0.008))
    B.add(boxGeo(0.034, 0.026, 0.012), leather, trs(0, 1.067, fb.z + 0.01))
    // 双排扣：三排、两列，往下略收
    for (const [i, y] of [1.36, 1.27, 1.18].entries()) {
      for (const s of [-1, 1]) {
        const x = s * (0.074 - i * 0.004)
        const f = onFront(y, x)
        B.add(ell(10, 8), button, trs(x, y, f.z + 0.002, 0, f.yaw, 0, 0.0115, 0.0115, 0.006))
      }
    }
    // 前襟搭边：一道深色的边线，从领口斜下到腰带，再从腰带下到下摆（开衩）
    const edgePts: Vector3[] = []
    for (const [y, x] of [[1.49, -0.05], [1.44, -0.1], [1.36, -0.112], [1.24, -0.108], [1.12, -0.1], [1.05, -0.06], [0.96, -0.02], [0.8, -0.006], [0.6, 0]] as [number, number][]) {
      edgePts.push(new Vector3(x, y, onFront(y, x).z + 0.0015))
    }
    B.add(sweep(edgePts, () => 0.0032, 6, 40).geo, edge)
    // 下摆的口袋盖
    for (const s of [-1, 1]) {
      const x = s * 0.13, f = onFront(0.935, x)
      B.add(boxGeo(0.14, 0.045, 0.012), this.coatM, trs(x, 0.935, f.z + 0.002, -0.08, f.yaw, 0))
      B.add(boxGeo(0.14, 0.003, 0.013), edge, trs(x, 0.913, f.z + 0.003, -0.08, f.yaw, 0))
    }
    // 后腰的半截腰带
    B.add(boxGeo(0.2, 0.042, 0.012), this.coatM, trs(0, 1.07, -0.137))
    for (const s of [-1, 1]) B.add(ell(8, 6), button, trs(s * 0.085, 1.07, -0.144, 0, 0, 0, 0.01, 0.01, 0.005))
    // 立领
    B.add(loft([{ y: 1.488, a: 0.093, b: 0.083, z: -0.004 }, { y: 1.526, a: 0.087, b: 0.079, z: -0.005 }, { y: 1.556, a: 0.081, b: 0.074, z: -0.009 }, { y: 1.559, a: 0.071, b: 0.064, z: -0.009 }], 32), this.coatM)
    if (uniform) {
      // 领章
      for (const s of [-1, 1]) B.add(boxGeo(0.028, 0.018, 0.004), brass, trs(s * 0.04, 1.522, 0.066, 0, s * 0.55, 0))
      // 肩章：一块呢料、外缘一道金线、靠领口一颗铜扣
      for (const s of [-1, 1]) {
        B.add(boxGeo(0.13, 0.012, 0.072), this.coatM, trs(s * 0.143, 1.468, -0.006, 0, 0, -s * 0.3))
        B.add(boxGeo(0.012, 0.014, 0.074), brass, trs(s * 0.205, 1.45, -0.006, 0, 0, -s * 0.3))
        B.add(ell(8, 6), brass, trs(s * 0.092, 1.488, -0.004, 0, 0, 0, 0.009, 0.006, 0.009))
      }
      // 怀表链：从左列中间那颗扣子垂到胸袋
      const c0 = new Vector3(-0.07, 1.262, onFront(1.262, -0.07).z + 0.004)
      const c2 = new Vector3(-0.158, 1.236, onFront(1.236, -0.158).z + 0.003)
      const c1 = new Vector3(-0.114, 1.214, onFront(1.214, -0.114).z + 0.006)
      B.add(sweep([c0, c1, c2], () => 0.0026, 5, 14).geo, brass)
    }
    // ---------------- 腿、靴子 ----------------
    for (const s of [-1, 1]) {
      const x = s * 0.097
      B.add(sweep([new Vector3(x, 0.68, 0), new Vector3(x, 0.5, 0.012), new Vector3(x * 0.99, 0.3, 0.002), new Vector3(x * 0.98, 0.1, -0.004)], (t) => lerp(0.07, 0.056, t) + 0.004 * gauss(t - 0.32, 0.1), 14, 16).geo, this.trouserM)
      B.add(ell(16, 12), leather, trs(x, 0.046, 0.048, 0, s * 0.06, 0, 0.051, 0.05, 0.124))
      B.add(new CylinderGeometry(0.053, 0.057, 0.1, 16), leather, trs(x * 0.98, 0.1, -0.004))
      B.add(boxGeo(0.108, 0.02, 0.27), leather, trs(x, 0.01, 0.046, 0, s * 0.06, 0))
      B.add(boxGeo(0.09, 0.032, 0.072), leather, trs(x, 0.016, -0.046, 0, s * 0.06, 0))
    }
    // ---------------- 手臂与手 ----------------
    // 垫肩：圆起来的肩头，接住袖子和大衣
    for (const s of [-1, 1]) B.add(ell(16, 12), this.coatM, trs(s * 0.19, 1.414, -0.004, 0, 0, s * -0.3, 0.062, 0.048, 0.07))
    const sleeveR = (t: number) => (t < 0.12 ? lerp(0.062, 0.057, t / 0.12) : t < 0.5 ? lerp(0.057, 0.05, (t - 0.12) / 0.38) : t < 0.84 ? lerp(0.05, 0.047, (t - 0.5) / 0.34) : lerp(0.047, 0.056, (t - 0.84) / 0.16))
    const arm = (pts: Vector3[], hand: 'open' | 'fist', side: number) => {
      const { geo, curve } = sweep(pts, sleeveR, 16, 26)
      B.add(geo, this.coatM)
      const end = curve.getPointAt(1)
      const dir = curve.getTangentAt(1)
      if (uniform) {
        // 袖口一道金线
        const at = curve.getPointAt(0.93)
        const tq = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), curve.getTangentAt(0.93))
        B.add(new TorusGeometry(0.0545, 0.0035, 6, 24), brass, new Matrix4().compose(at, tq, new Vector3(1, 1, 1)))
      }
      // 手套：手腕 + 手掌 + 并拢的四指 + 拇指
      const inward = new Vector3(-side, 0, 0)
      B.add(ell(12, 8), glove, along(end.clone().addScaledVector(dir, 0.004), dir, inward, 0.034, 0.026, 0.03))
      if (hand === 'open') {
        B.add(ell(14, 10), glove, along(end.clone().addScaledVector(dir, 0.048), dir, inward, 0.041, 0.05, 0.02))
        const tip = end.clone().addScaledVector(dir, 0.1).add(new Vector3(side * 0.006, 0, 0.004))
        B.add(ell(14, 10), glove, along(tip, dir.clone().add(new Vector3(side * 0.18, 0, 0.12)), inward, 0.036, 0.042, 0.017))
        B.add(ell(10, 8), glove, along(end.clone().addScaledVector(dir, 0.05).add(new Vector3(0, 0, 0.026)), dir.clone().add(new Vector3(0, 0, 0.35)), inward, 0.012, 0.03, 0.012))
      } else {
        B.add(ell(14, 10), glove, along(end.clone().addScaledVector(dir, 0.045), dir, inward, 0.042, 0.046, 0.04))
        B.add(ell(10, 8), glove, along(end.clone().addScaledVector(dir, 0.04).add(new Vector3(-side * 0.026, 0.006, 0.022)), new Vector3(side, -0.2, 0.3), new Vector3(0, 0, 1), 0.012, 0.028, 0.012))
      }
      return end.clone().addScaledVector(dir, 0.048)
    }
    arm([new Vector3(-0.2, 1.425, -0.005), new Vector3(-0.229, 1.3, 0), new Vector3(-0.238, 1.12, 0.02), new Vector3(-0.233, 0.97, 0.05), new Vector3(-0.226, 0.865, 0.07)], 'open', -1)
    const right =
      pose === 'umbrella'
        ? [new Vector3(0.2, 1.425, -0.005), new Vector3(0.236, 1.28, 0), new Vector3(0.247, 1.13, 0.04), new Vector3(0.205, 1.13, 0.165), new Vector3(0.158, 1.158, 0.24)]
        : pose === 'lantern'
          ? [new Vector3(0.2, 1.425, -0.005), new Vector3(0.229, 1.3, 0), new Vector3(0.242, 1.12, 0.03), new Vector3(0.24, 0.97, 0.075), new Vector3(0.235, 0.87, 0.1)]
          : [new Vector3(0.2, 1.425, -0.005), new Vector3(0.229, 1.3, 0), new Vector3(0.238, 1.12, 0.02), new Vector3(0.233, 0.97, 0.05), new Vector3(0.226, 0.865, 0.07)]
    const grip = arm(right, pose === 'rest' ? 'open' : 'fist', 1)
    this.handR.position.copy(grip)
    this.body.add(this.handR)
    // 脖子
    B.add(new CylinderGeometry(0.05, 0.055, 0.16, 16), skin, trs(0, 1.55, 0.004))
    B.build(this.body, 'conductor-body')

    // ---------------- 头 ----------------
    const H = new Batcher()
    const hc = new Vector3(0, 0.088, 0.012)
    const face = new Mesh(sculptHead(), faceM)
    face.position.copy(hc)
    face.castShadow = face.receiveShadow = true
    face.name = 'conductor-face'
    this.head.add(face)
    for (const s of [-1, 1]) {
      H.add(ell(12, 10), skin, trs(s * 0.079, hc.y - 0.004, hc.z - 0.008, 0, s * -0.35, s * 0.08, 0.012, 0.028, 0.019))
      // 眼睛压在眼窝里，眉毛压在眉骨上
      H.add(ell(10, 8), eyeM, trs(s * 0.029, hc.y + 0.015, hc.z + 0.0805, 0, 0, 0, 0.0088, 0.0064, 0.006))
      H.add(ell(10, 6), hairM, trs(s * 0.031, hc.y + 0.033, hc.z + 0.088, -0.25, s * 0.25, s * -0.14, 0.016, 0.0042, 0.0065))
    }
    // 头发总是做全：帽子可以摘下来（终点站里会摘）
    H.add(hairShell(), hairM, trs(hc.x, hc.y, hc.z))
    if (opts.beard ?? true) {
      // 八字胡：从鼻下往两边、往下收尖
      for (const s of [-1, 1]) {
        const m = sweep([new Vector3(s * 0.002, hc.y - 0.051, hc.z + 0.098), new Vector3(s * 0.02, hc.y - 0.053, hc.z + 0.095), new Vector3(s * 0.04, hc.y - 0.063, hc.z + 0.083), new Vector3(s * 0.049, hc.y - 0.077, hc.z + 0.072)], (t) => (t < 0.35 ? lerp(0.0075, 0.009, t / 0.35) : lerp(0.009, 0.0015, (t - 0.35) / 0.65)), 10, 14, 0.75)
        H.add(m.geo, hairM)
      }
    }
    H.build(this.head, 'conductor-head')

    // ---------------- 大檐帽 ----------------
    const C = new Batcher()
    const cap = loft([
      { y: 0, a: 0.091, b: 0.105 }, { y: 0.042, a: 0.093, b: 0.108 }, { y: 0.05, a: 0.096, b: 0.111 }, { y: 0.074, a: 0.117, b: 0.134, z: 0.005 },
      { y: 0.088, a: 0.127, b: 0.145, z: 0.009 }, { y: 0.096, a: 0.127, b: 0.145, z: 0.01 }, { y: 0.102, a: 0.112, b: 0.128, z: 0.01 },
      { y: 0.107, a: 0.06, b: 0.07, z: 0.01 }, { y: 0.108, a: 0.001, b: 0.001, z: 0.01 },
    ], 44)
    {
      // 帽墙前高后低（大檐帽的“马鞍”形）
      const p = cap.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i)
        if (y > 0.045) p.setY(i, y + 0.016 * Math.max(0, z / 0.145) ** 2 * smooth(0.045, 0.09, y))
      }
      cap.computeVertexNormals()
      smoothSeams(cap)
    }
    C.add(cap, this.coatM)
    // 帽墙上的金色饰带
    C.add(loft([{ y: 0.024, a: 0.0915, b: 0.1055 }, { y: 0.025, a: 0.094, b: 0.108 }, { y: 0.039, a: 0.0945, b: 0.1085 }, { y: 0.04, a: 0.092, b: 0.106 }], 40), uniform ? brass : edge)
    // 帽檐：亮面黑皮，往前伸、往下垂
    {
      const pos: number[] = [], uv: number[] = [], idx: number[] = []
      const U = 22, V = 6
      for (let i = 0; i <= U; i++) {
        const ph = lerp(-0.56, 0.56, i / U) * Math.PI
        const bx = Math.sin(ph) * 0.093, bz = Math.cos(ph) * 0.107
        const len = 0.064 * Math.pow(Math.cos(ph / 1.12), 0.8)
        for (let j = 0; j <= V; j++) {
          const v = j / V
          pos.push(bx + Math.sin(ph) * len * v * 0.75, 0.004 - 0.024 * Math.pow(v, 1.4) - 0.006 * (1 - Math.cos(ph)) * v, bz + Math.cos(ph) * len * v)
          uv.push(i / U, v)
        }
      }
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const a = i * (V + 1) + j, b = a + V + 1
        idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
      C.add(finish(pos, uv, idx), visorM)
    }
    if (uniform) {
      // 帽带上的金色帽绳与两侧小扣
      const cord: Vector3[] = []
      for (let i = 0; i <= 8; i++) {
        const ph = lerp(-0.5, 0.5, i / 8) * Math.PI
        cord.push(new Vector3(Math.sin(ph) * 0.096, 0.011, Math.cos(ph) * 0.11))
      }
      C.add(sweep(cord, () => 0.0028, 6, 24).geo, brass)
      for (const s of [-1, 1]) C.add(ell(8, 6), brass, trs(s * 0.096, 0.011, 0.0, 0, 0, 0, 0.006, 0.006, 0.006))
      // 帽徽：带翼的车轮
      const bz = 0.124
      C.add(new TorusGeometry(0.011, 0.0028, 6, 18), brass, trs(0, 0.066, bz, -0.12, 0, 0))
      C.add(ell(8, 6), brass, trs(0, 0.066, bz + 0.001, 0, 0, 0, 0.0045, 0.0045, 0.003))
      for (const s of [-1, 1]) C.add(boxGeo(0.026, 0.007, 0.003), brass, trs(s * 0.022, 0.07, bz - 0.004, -0.12, s * -0.28, s * 0.32))
    }
    C.build(this.hat, 'conductor-cap')
    this.hat.position.set(0, hc.y + 0.03, hc.z - 0.004)
    // 帽子再往前压一点：漆皮帽檐的上表面少对着顶灯，眼睛那一带不再横着一道白光（新换的车厢吊灯就在他头顶）
    this.hat.rotation.x = 0.17
    this.head.add(this.hat)
    if (opts.hat === false) this.hat.visible = false
    this.head.position.y = 1.588
    this.body.add(this.head)

    // ---------------- 铁路提灯（挂在右手上，绕握点摆动） ----------------
    if (pose === 'lantern') {
      const L = new Batcher()
      L.add(new TorusGeometry(0.048, 0.0032, 6, 20, Math.PI), brass, trs(0, -0.048, 0))
      L.add(new CylinderGeometry(0.016, 0.016, 0.026, 12), brass, trs(0, -0.06, 0))
      L.add(new CylinderGeometry(0.019, 0.054, 0.04, 20), brass, trs(0, -0.084, 0))
      const globe = new LatheGeometry([new Vector2(0.03, -0.104), new Vector2(0.044, -0.125), new Vector2(0.047, -0.148), new Vector2(0.043, -0.17), new Vector2(0.034, -0.188)].reverse(), 20)
      L.add(globe, this.lanternGlow)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        L.add(new CylinderGeometry(0.0028, 0.0028, 0.094, 5), brass, trs(Math.cos(a) * 0.05, -0.146, Math.sin(a) * 0.05))
      }
      L.add(new TorusGeometry(0.05, 0.003, 5, 24), brass, trs(0, -0.146, 0, Math.PI / 2, 0, 0))
      L.add(new CylinderGeometry(0.054, 0.056, 0.026, 20), brass, trs(0, -0.203, 0))
      L.build(this.lantern, 'conductor-lantern')
      this.handR.add(this.lantern)
    }

    const g = this.group
    g.name = 'conductor'
    g.add(this.body)
    if (this.persistent) {
      g.traverse((o) => {
        const m = o as Mesh
        if (!m.isMesh) return
        m.geometry.userData.shared = true
        ;(m.material as Material).userData.shared = true
      })
    }
    this.applyFabric()
  }

  /** 呢料贴图加载好以后再贴上（游戏开始时列车长先于贴图创建） */
  applyFabric() {
    if (this.fabric || !hasPbr('poly_wool_herringbone')) return
    this.fabric = true
    for (const m of [this.coatM, this.trouserM]) {
      const s = surface('poly_wool_herringbone', { repeat: 4 })
      m.map = s.map
      m.normalMap = s.normalMap
      s.roughnessMap?.dispose()
      m.normalScale.set(1.2, 1.2)
      // 呢料贴图本身偏灰，大衣的颜色提亮一些补回来
      m.color.multiplyScalar(1.7)
      m.roughness = 1
      m.needsUpdate = true
      s.dispose()
      if (this.persistent) for (const t of [m.map, m.normalMap]) if (t) t.userData.shared = true
    }
  }

  place(parent: Object3D, x: number, y: number, z: number, yaw: number) {
    parent.add(this.group)
    this.group.position.set(x, y, z)
    this.group.rotation.y = yaw
  }

  setLantern(on: number) {
    this.lanternGlow.emissiveIntensity = on * 6
  }

  /** 头部转向玩家（世界坐标），身体缓慢跟随 */
  update(dt: number, look: Vector3 | null) {
    this.t += dt
    const breathe = Math.sin(this.t * 1.3)
    this.body.scale.y = 1 + breathe * 0.005
    // 重心在两脚之间慢慢换
    this.body.rotation.z = Math.sin(this.t * 0.37) * 0.012
    this.lantern.rotation.z = Math.sin(this.t * 0.9) * 0.06
    this.lantern.rotation.x = Math.sin(this.t * 0.63 + 1) * 0.03
    if (look && this.group.parent) {
      const p = new Vector3()
      this.group.getWorldPosition(p)
      const dx = look.x - p.x, dz = look.z - p.z
      const want = Math.atan2(dx, dz)
      // 身体转向
      let d = want - this.group.rotation.y
      d = Math.atan2(Math.sin(d), Math.cos(d))
      if (Math.abs(d) > 0.9) this.group.rotation.y += d * (1 - Math.exp(-dt * 1.2))
      let hd = want - this.group.rotation.y
      hd = Math.atan2(Math.sin(hd), Math.cos(hd))
      this.head.rotation.y += (Math.max(-1, Math.min(1, hd)) - this.head.rotation.y) * (1 - Math.exp(-dt * 3))
      const dy = look.y - (p.y + 1.7)
      const dist = Math.hypot(dx, dz)
      this.head.rotation.x += (Math.max(-0.3, Math.min(0.4, -Math.atan2(dy, dist) * 0.6)) - this.head.rotation.x) * (1 - Math.exp(-dt * 3))
    }
  }
}
