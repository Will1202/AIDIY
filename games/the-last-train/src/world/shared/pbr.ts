// 真实 PBR 贴图与道具模型（Poly Haven，CC0 公共领域）。文件在 public/tex 与 public/models，来源与许可见 ASSETS.md。
// 用法：世界的 build() 开头先 await preloadPbr([...]) / preloadModels([...])，之后同步调用 surface() / placeModel()。
// Node 测试环境没有图片解码，这里返回程序化的后备材质和空的占位组，场景结构与碰撞保持一致。
import { EquirectangularReflectionMapping, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, NoColorSpace, Texture, TextureLoader, type Material, type Object3D, type Side } from 'three'
import { std, type StdOpts } from './kit'

const hasDom = typeof document !== 'undefined' && typeof Image !== 'undefined'
const base = (): string => {
  try {
    return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './'
  } catch {
    return './'
  }
}

interface PbrSet { d: Texture; n: Texture; r: Texture }
const sets = new Map<string, Promise<PbrSet | null>>()
const ready = new Map<string, PbrSet>()

function loadTex(url: string, srgb: boolean): Promise<Texture | null> {
  return new Promise((res) => {
    new TextureLoader().load(url, (t) => {
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
      t.wrapS = t.wrapT = RepeatWrapping
      t.anisotropy = 8
      t.userData.shared = true
      res(t)
    }, undefined, () => res(null))
  })
}

/** 预加载一组贴图（颜色 d、法线 n、粗糙度 r）。颜色和粗糙度是 WebP；法线是不降色度采样的 JPEG（WebP 会把法线方向压歪） */
export async function preloadPbr(ids: string[]): Promise<void> {
  if (!hasDom) return
  await Promise.all(ids.map((id) => {
    let p = sets.get(id)
    if (!p) {
      const root = `${base()}tex/${id}/`
      p = Promise.all([loadTex(root + 'd.webp', true), loadTex(root + 'n.jpg', false), loadTex(root + 'r.webp', false)]).then(([d, n, r]) => {
        if (!d || !n || !r) return null
        const s = { d, n, r }
        ready.set(id, s)
        return s
      })
      sets.set(id, p)
    }
    return p
  }))
}

export interface SurfaceOpts {
  /** 颜色倾向（乘在贴图上） */
  color?: number
  /** 每个世界单位（UV）重复几次贴图；Batcher 的盒子 UV 是“米 / tile”，所以这里通常是 tile / 贴图代表的米数 */
  repeat?: number | [number, number]
  rough?: number
  metal?: number
  normalScale?: number
  env?: number
  side?: Side
  emissive?: number
  emissiveIntensity?: number
  transparent?: boolean
  opacity?: number
  /** 实拍贴图的饱和度倍率（1 = 原样） */
  sat?: number
  /** Node 测试或加载失败时用的程序化材质 */
  fallback?: StdOpts
}

// 每个材质用原图的一个克隆（各自的 repeat）。克隆和原图共用同一份图像，three.js 按图像给显存里的贴图计数，
// 所以克隆不标记 shared：离开世界时随材质一起释放，最后一个用到它的材质释放后这张贴图就离开显存；
// 原图留在内存里，再回到这个世界时重新上传即可，不用重新下载。
function clone(t: Texture, rx: number, ry: number) {
  const c = t.clone()
  c.repeat.set(rx, ry)
  delete c.userData.shared
  return c
}

/** 用一组真实贴图做材质；没加载到时退回程序化材质 */
export function surface(id: string, o: SurfaceOpts = {}): MeshStandardMaterial {
  const s = ready.get(id)
  if (!s) return std({ ...(o.fallback ?? {}), color: o.fallback?.color ?? o.color, side: o.side })
  const [rx, ry] = Array.isArray(o.repeat) ? o.repeat : [o.repeat ?? 1, o.repeat ?? 1]
  const m = new MeshStandardMaterial({
    color: o.color ?? 0xffffff,
    map: clone(s.d, rx, ry),
    normalMap: clone(s.n, rx, ry),
    roughnessMap: clone(s.r, rx, ry),
    roughness: o.rough ?? 1,
    metalness: o.metal ?? 0,
    envMapIntensity: o.env ?? 1,
    emissive: o.emissive ?? 0x000000,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
  })
  const ns = o.normalScale ?? 1
  m.normalScale.set(ns, ns)
  if (o.side !== undefined) m.side = o.side
  breakTiling(m, 0.32, o.sat ?? 1)
  return m
}

/**
 * 打破贴图的重复：一张 1～2 米见方的贴图铺满整面墙、整片地，远看是一格一格一模一样的网格，这是“假”的主要来源之一。
 * 这里按贴图坐标叠两层很平滑的程序噪声（几格贴图大小、十来格贴图大小），乘到颜色上：一片片没有规律的深浅和冷暖起伏，
 * 粗糙度也跟着轻微起伏（脏的地方更哑）。不用贴图本身放大取样——木纹、砖缝那种结构很强的贴图放大后会变成大波浪。
 * sat：实拍贴图的饱和度倍率（有些照片本身很黄，比如米色墙和大理石，整座博物馆会被它们染成一片褐色）。
 * windowize 等后续的着色器修改会先调用这里的钩子。
 */
export function breakTiling(m: MeshStandardMaterial, amount = 0.32, sat = 1) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        float tileH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tileN(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tileH(i), tileH(i + vec2(1.0, 0.0)), f.x), mix(tileH(i + vec2(0.0, 1.0)), tileH(i + vec2(1.0, 1.0)), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `
        float macroK = 1.0;
        #ifdef USE_MAP
        {
          vec4 texel = texture2D(map, vMapUv);
          texel.rgb = mix(vec3(dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722))), texel.rgb, ${sat.toFixed(2)});
          diffuseColor *= texel;
          float n1 = tileN(vMapUv * 0.37 + 3.7), n2 = tileN(vMapUv * 0.093 + 11.1);
          macroK = mix(0.8, 1.2, n1 * 0.6 + n2 * 0.4);
          vec3 tint = vec3(1.0 + (n2 - 0.5) * 0.08, 1.0, 1.0 - (n2 - 0.5) * 0.08);
          diffuseColor.rgb *= mix(vec3(1.0), macroK * tint, ${amount.toFixed(2)} * 2.0);
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * mix(1.0, 2.0 - macroK, 0.35), 0.04, 1.0);`)
  }
  m.customProgramCacheKey = () => `tile2-${amount}-${sat}`
}

/**
 * 下半截的污垢：车轮扬起的灰和刹车粉尘糊在车身下部，越往下越重，被雨水冲成一道道竖痕；脏的地方更哑、更不像金属。
 * 按世界坐标的高度算（列车固定在场景原点），接在材质原有的着色器钩子后面。
 */
export function addGrime(m: MeshStandardMaterial, o: { y0: number; y1: number; amount: number }) {
  const prev = m.onBeforeCompile.bind(m)
  const prevKey = m.customProgramCacheKey.bind(m)
  const f = (v: number) => v.toFixed(3)
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrimeP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGrimeP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrimeP;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        {
          float g = (1.0 - smoothstep(${f(o.y0)}, ${f(o.y1)}, vGrimeP.y)) * ${f(o.amount)};
          g *= 0.7 + 0.3 * sin(vGrimeP.x * 9.0 + sin(vGrimeP.x * 2.3) * 3.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.39, 0.33), g);
          roughnessFactor = mix(roughnessFactor, 0.88, g);
          metalnessFactor = mix(metalnessFactor, 0.15, g);
        }`)
  }
  m.customProgramCacheKey = () => `${prevKey()}-grime-${o.y0}-${o.y1}-${o.amount}`
}

/** 真实贴图是否已加载（给需要额外调整的地方用） */
export const hasPbr = (id: string) => ready.has(id)

// ---------------- 道具模型（glTF） ----------------
const models = new Map<string, Promise<Object3D | null>>()
const modelReady = new Map<string, Object3D>()

export async function preloadModels(ids: string[]): Promise<void> {
  if (!hasDom) return
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  await Promise.all(ids.map((id) => {
    let p = models.get(id)
    if (!p) {
      p = new Promise<Object3D | null>((res) => {
        new GLTFLoader().load(`${base()}models/${id}/model.gltf`, (g) => {
          g.scene.traverse((o) => {
            const m = o as Mesh
            if (!m.isMesh) return
            m.castShadow = true
            m.receiveShadow = true
            const mats = Array.isArray(m.material) ? m.material : [m.material]
            for (const mat of mats as (Material & { map?: Texture | null; normalMap?: Texture | null; roughnessMap?: Texture | null; metalnessMap?: Texture | null })[]) {
              mat.userData.shared = true
              for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) if (t) { t.userData.shared = true; t.anisotropy = 8 }
            }
            m.geometry.userData.shared = true
          })
          modelReady.set(id, g.scene)
          res(g.scene)
        }, undefined, () => res(null))
      })
      models.set(id, p)
    }
    return p
  }))
}

export interface PlaceOpts {
  x: number
  y: number
  z: number
  rotY?: number
  rotX?: number
  rotZ?: number
  scale?: number | [number, number, number]
  /** 关掉投影（室内小物件，或者为了省绘制） */
  cast?: boolean
  /** 让名字里含 match 的材质发光（灯罩、灯泡）；同一种发光材质在所有实例间共享 */
  glow?: { match: string; color: number; intensity: number }
}

const glowCache = new Map<string, Material>()
function glowing(src: Material, key: string, color: number, intensity: number): Material {
  let m = glowCache.get(key)
  if (!m) {
    const c = (src as MeshStandardMaterial).clone()
    if ((c as MeshStandardMaterial).isMeshStandardMaterial) {
      c.emissive.setHex(color)
      c.emissiveIntensity = intensity
      c.opacity = Math.max(c.opacity, 0.85)
    }
    c.userData.shared = true
    glowCache.set(key, c)
    m = c
  }
  return m
}

/** 放一个道具：返回一个组（模型没加载到时是空组，位置照样设好） */
export function placeModel(parent: Object3D, id: string, o: PlaceOpts): Group {
  const g = new Group()
  g.name = `prop:${id}`
  g.position.set(o.x, o.y, o.z)
  g.rotation.set(o.rotX ?? 0, o.rotY ?? 0, o.rotZ ?? 0)
  if (o.scale !== undefined) {
    if (Array.isArray(o.scale)) g.scale.set(...o.scale)
    else g.scale.setScalar(o.scale)
  }
  const src = modelReady.get(id)
  if (src) {
    const c = src.clone(true)
    c.traverse((n) => {
      const m = n as Mesh
      if (!m.isMesh) return
      if (o.cast === false) m.castShadow = false
      const gl = o.glow
      if (gl) {
        const swap = (mat: Material) => (mat.name.toLowerCase().includes(gl.match) ? glowing(mat, `${id}:${mat.name}`, gl.color, gl.intensity) : mat)
        m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material)
      }
    })
    g.add(c)
  }
  parent.add(g)
  return g
}

// ---------------- HDR 环境图（真实拍摄的全景光照，用来生成反射与环境光） ----------------
const hdris = new Map<string, Promise<Texture | null>>()
const hdriReady = new Map<string, Texture>()

export async function preloadHdri(id?: string): Promise<void> {
  if (!hasDom || !id) return
  let p = hdris.get(id)
  if (!p) {
    p = import('three/examples/jsm/loaders/HDRLoader.js').then(({ HDRLoader }) => new Promise<Texture | null>((res) => {
      new HDRLoader().load(`${base()}hdri/${id}.hdr`, (t) => {
        t.mapping = EquirectangularReflectionMapping
        t.userData.shared = true
        hdriReady.set(id, t)
        res(t)
      }, undefined, () => res(null))
    }))
    hdris.set(id, p)
  }
  await p
}

/** 已加载的 HDR（没有或加载失败时为 null，调用方退回程序化环境） */
export const getHdri = (id?: string): Texture | null => (id ? hdriReady.get(id) ?? null : null)
