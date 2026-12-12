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
  return m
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
