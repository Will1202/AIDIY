import {
  BufferGeometry, Color, DepthTexture, Float32BufferAttribute, FloatType, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoToneMapping, OrthographicCamera, PCFShadowMap,
  ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type Camera, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer,
} from 'three'
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js'
import type { QualityPreset } from './quality'

/** 屏幕空间的“调色台”：每帧由游戏总控 / 导演 / 世界写入，最终在合成 Shader 里一次完成 */
export interface FxState {
  exposure: number
  bloom: number
  bloomThreshold: number
  vignette: number
  grain: number
  chroma: number
  /** 0 = 画面，1 = 全黑 */
  fade: number
  flash: Color
  saturation: number
  contrast: number
  /** 乘法色调（统一调色） */
  tint: Color
  /** 暗部抬升色 */
  lift: Color
  /** 时间冻结：去饱和 + 金色高光 + 轻微径向拉丝 */
  freeze: number
  /** 水下：色散波动 */
  underwater: number
  /** 电影黑边 0..1 */
  letterbox: number
  /** 睁眼：0 = 闭眼，1 = 完全睁开 */
  eyes: number
  /** 异常故障闪烁 */
  glitch: number
  /** 环境光遮蔽强度（0 = 关），每个世界可以单独调 */
  ao: number
}

export const defaultFx = (): FxState => ({
  exposure: 1, bloom: 0.5, bloomThreshold: 1.15, vignette: 0.32, grain: 0.025, chroma: 0.0004, fade: 0, flash: new Color(0, 0, 0),
  saturation: 1, contrast: 1.03, tint: new Color(1, 1, 1), lift: new Color(0, 0, 0), freeze: 0, underwater: 0, letterbox: 0, eyes: 1, glitch: 0, ao: 0.85,
})

export function copyFx(dst: FxState, src: FxState) {
  dst.exposure = src.exposure; dst.bloom = src.bloom; dst.bloomThreshold = src.bloomThreshold; dst.vignette = src.vignette
  dst.grain = src.grain; dst.chroma = src.chroma; dst.fade = src.fade; dst.flash.copy(src.flash); dst.saturation = src.saturation
  dst.contrast = src.contrast; dst.tint.copy(src.tint); dst.lift.copy(src.lift); dst.freeze = src.freeze; dst.underwater = src.underwater
  dst.letterbox = src.letterbox; dst.eyes = src.eyes; dst.glitch = src.glitch; dst.ao = src.ao
}

/** 线性插值两个调色状态（世界切换时平滑过渡） */
export function lerpFx(dst: FxState, a: FxState, b: FxState, t: number) {
  const l = (x: number, y: number) => x + (y - x) * t
  dst.exposure = l(a.exposure, b.exposure); dst.bloom = l(a.bloom, b.bloom); dst.bloomThreshold = l(a.bloomThreshold, b.bloomThreshold)
  dst.vignette = l(a.vignette, b.vignette); dst.grain = l(a.grain, b.grain); dst.chroma = l(a.chroma, b.chroma)
  dst.saturation = l(a.saturation, b.saturation); dst.contrast = l(a.contrast, b.contrast)
  dst.tint.copy(a.tint).lerp(b.tint, t); dst.lift.copy(a.lift).lerp(b.lift, t)
  dst.underwater = l(a.underwater, b.underwater)
  dst.ao = l(a.ao, b.ao)
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// 双重滤波 Bloom：13 tap 降采样（首级带 Karis 平均和软阈值，防止高光闪烁）
const DOWN = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uPrefilter;
uniform float uThreshold;
varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 karis(vec3 c) { return c / (1.0 + luma(c) * 0.25); }
void main() {
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
  vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
  vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 col;
  if (uPrefilter > 0.5) {
    vec3 g0 = karis((a + b + d + e) * 0.25), g1 = karis((b + c + e + f) * 0.25);
    vec3 g2 = karis((d + e + g + h) * 0.25), g3 = karis((e + f + h + i) * 0.25);
    vec3 g4 = karis((j + k + l + m) * 0.25);
    col = g4 * 0.5 + (g0 + g1 + g2 + g3) * 0.125;
    float br = max(col.r, max(col.g, col.b));
    float knee = uThreshold * 0.6;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-5);
    col = min(col * max(soft, br - uThreshold) / max(br, 1e-5), vec3(30.0));
  } else {
    col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  gl_FragColor = vec4(col, 1.0);
}
`

const UP = /* glsl */ `
uniform sampler2D tLow;
uniform sampler2D tHigh;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 t = uTexel;
  vec3 c = texture2D(tLow, vUv).rgb * 4.0;
  c += (texture2D(tLow, vUv + vec2(-t.x, 0)).rgb + texture2D(tLow, vUv + vec2(t.x, 0)).rgb + texture2D(tLow, vUv + vec2(0, -t.y)).rgb + texture2D(tLow, vUv + vec2(0, t.y)).rgb) * 2.0;
  c += texture2D(tLow, vUv + vec2(-t.x, -t.y)).rgb + texture2D(tLow, vUv + vec2(t.x, -t.y)).rgb + texture2D(tLow, vUv + vec2(-t.x, t.y)).rgb + texture2D(tLow, vUv + vec2(t.x, t.y)).rgb;
  gl_FragColor = vec4(texture2D(tHigh, vUv).rgb + c / 16.0 * 0.8, 1.0);
}
`

// 环境光遮蔽（半分辨率）：从深度重建观察空间位置，法线取自屏幕导数（场景大多是平面，正合适），
// 在法线半球里取样，被遮挡的比例越高越暗；远处淡出，避免大建筑边缘出现光晕
const AO = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProj, uInvProj;
uniform float uRadius, uSamples;
uniform vec3 uKernel[16];
varying vec2 vUv;
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  float d = texture2D(tDepth, vUv).r;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  if (dot(N, P) > 0.0) N = -N;
  float a = hash(gl_FragCoord.xy) * 6.2831853;
  vec3 rnd = vec3(cos(a), sin(a), 0.0);
  vec3 T = normalize(rnd - N * dot(rnd, N));
  mat3 TBN = mat3(T, cross(N, T), N);
  float r = uRadius * clamp(-P.z * 0.1, 0.55, 1.4);
  float occ = 0.0;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uSamples) break;
    vec3 Q = P + TBN * uKernel[i] * r;
    vec4 c = uProj * vec4(Q, 1.0);
    vec2 suv = c.xy / c.w * 0.5 + 0.5;
    float sz = viewPos(clamp(suv, vec2(0.001), vec2(0.999))).z;
    float range = smoothstep(0.0, 1.0, r / max(abs(P.z - sz), 1e-4));
    occ += step(Q.z + 0.025, sz) * range;
  }
  float ao = pow(1.0 - occ / uSamples, 1.7);
  ao = mix(1.0, ao, smoothstep(90.0, 35.0, -P.z));
  gl_FragColor = vec4(vec3(ao), 1.0);
}
`

// 遮蔽模糊：按深度加权的 3×3（间隔 2 像素），保留物体边缘
const AO_BLUR = /* glsl */ `
uniform sampler2D tAo, tDepth;
uniform mat4 uInvProj;
uniform vec2 uTexel;
varying vec2 vUv;
float vz(vec2 uv) { vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); return v.z / v.w; }
void main() {
  float cz = vz(vUv);
  float sum = 0.0, wsum = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)) * uTexel * 2.0;
    float w = exp(-abs(vz(vUv + o) - cz) * 4.0 / max(-cz * 0.05, 0.05));
    sum += texture2D(tAo, vUv + o).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(vec3(sum / max(wsum, 1e-4)), 1.0);
}
`

// 最终合成：色散 → Bloom → 曝光 → 色调映射（AgX，可切回 ACES 对比）→ 调色 → 时间冻结 / 水下 → 暗角 → 黑边 / 睁眼 → 颗粒
const COMPOSITE = /* glsl */ `
uniform sampler2D tHdr;
uniform sampler2D tBloom;
uniform sampler2D tAo;
uniform float uAo;
uniform float uAoView;
uniform float uHasBloom;
uniform vec2 uRes;
uniform float uTime;
uniform float uExposure, uBloom, uVignette, uGrain, uChroma, uFade, uSaturation, uContrast;
uniform float uFreeze, uUnderwater, uLetterbox, uEyes, uGlitch, uTone;
uniform sampler2D tDepth;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uSunDir, uAirWarm, uAirCool;
uniform float uAir, uAirDensity;
uniform vec3 uFlash, uTint, uLift;
varying vec2 vUv;
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 rrtOdt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  return clamp(outM * rrtOdt(inM * c), 0.0, 1.0);
}
// AgX（Blender / Filament 的胶片式映射，three.js 同款近似）：高光自然褪色而不是偏黄、偏橙，
// 饱和的灯光颜色不会把整面墙染成一种颜色，暗部层次也比 ACES 拟合多——画面更像照片
vec3 agxContrast(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c) {
  const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 fromRec2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  c = inset * (toRec2020 * c);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = outset * agxContrast(c);
  c = pow(max(c, vec3(0.0)), vec3(2.2));
  return clamp(fromRec2020 * c, 0.0, 1.0);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 uv = vUv;
  // 水下：缓慢的折射波动
  if (uUnderwater > 0.0) {
    uv += vec2(sin(uv.y * 18.0 + uTime * 1.3), cos(uv.x * 14.0 + uTime * 1.1)) * 0.0016 * uUnderwater;
  }
  // 异常故障：水平错位条带
  if (uGlitch > 0.0) {
    float row = floor(uv.y * 48.0);
    float g = step(1.0 - uGlitch * 0.35, hash(vec2(row, floor(uTime * 24.0))));
    uv.x += (hash(vec2(row * 1.7, floor(uTime * 31.0))) - 0.5) * 0.06 * g * uGlitch;
  }
  vec2 cc = uv - 0.5;
  float ca = uChroma + uGlitch * 0.006 + uUnderwater * 0.0015;
  vec3 col;
  col.r = texture2D(tHdr, uv - cc * ca).r;
  col.g = texture2D(tHdr, uv).g;
  col.b = texture2D(tHdr, uv + cc * ca).b;
  // 时间冻结：向画面中心的径向拉丝（像被定格的长曝光）
  if (uFreeze > 0.0) {
    vec3 acc = vec3(0.0);
    for (int i = 1; i <= 6; i++) acc += texture2D(tHdr, uv - cc * float(i) * 0.006 * uFreeze).rgb;
    col = mix(col, acc / 6.0, 0.45 * uFreeze);
  }
  if (uAo > 0.0) col *= mix(1.0, texture2D(tAo, uv).r, uAo);
  // 大气透视：按深度把远处的东西融进空气里——朝太阳的方向是暖色的亮霾，背对太阳是冷蓝。
  // 以前只有一种颜色的雾，远处的楼不管朝哪边都一样灰，层次感很弱
  if (uAir > 0.0) {
    float dz = texture2D(tDepth, uv).r;
    if (dz < 0.99999) {
      vec4 vp = uInvProj * vec4(uv * 2.0 - 1.0, dz * 2.0 - 1.0, 1.0);
      vec3 v = vp.xyz / vp.w;
      float dist = length(v);
      vec3 dirW = normalize(mat3(uCamWorld) * (v / max(dist, 1e-4)));
      float mu = dot(dirW, uSunDir);
      vec3 air = mix(uAirCool, uAirWarm, smoothstep(-0.35, 1.0, mu)) + uAirWarm * pow(max(mu, 0.0), 12.0) * 0.7;
      col = mix(col, air, (1.0 - exp(-dist * uAirDensity)) * uAir);
    }
  }
  if (uAoView > 0.5) { gl_FragColor = vec4(vec3(texture2D(tAo, uv).r), 1.0); return; }
  if (uHasBloom > 0.5) col += texture2D(tBloom, uv).rgb * uBloom;
  col *= uExposure;
  col = uTone > 0.5 ? agx(col) : aces(col);
  col = col * uTint + uLift * (1.0 - col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSaturation);
  col = (col - 0.5) * uContrast + 0.5;
  // 时间冻结：冷暗部 + 金色高光
  col = mix(col, mix(vec3(0.16, 0.17, 0.2) * l * 2.0, vec3(1.05, 0.86, 0.55) * l * 1.25, smoothstep(0.15, 0.85, l)), uFreeze * 0.55);
  // 水下：远端吸收红光
  col = mix(col, col * vec3(0.55, 0.92, 1.08), uUnderwater * 0.5);
  vec2 vv = cc * vec2(uRes.x / uRes.y, 1.0);
  col *= mix(1.0, smoothstep(1.25, 0.18, length(vv)), uVignette);
  col = clamp(col, 0.0, 1.0) + uFlash;
  col = mix(col, vec3(0.0), uFade);
  // 睁眼：上下眼睑，边缘柔和并带一点弧度
  if (uEyes < 1.0) {
    float open = uEyes * 0.62;
    float lid = abs(vUv.y - 0.5) + pow(abs(vUv.x - 0.5), 2.0) * 0.35;
    col *= smoothstep(open + 0.04, open - 0.06, lid) * smoothstep(0.0, 0.25, uEyes);
  }
  // 电影黑边（2.39:1 左右）
  if (uLetterbox > 0.0) {
    float bar = uLetterbox * 0.12;
    col *= step(bar, vUv.y) * step(vUv.y, 1.0 - bar);
  }
  vec3 o = toSrgb(clamp(col, 0.0, 1.0));
  float g = hash(gl_FragCoord.xy + fract(uTime * 13.7) * 311.0) - 0.5;
  o += g * uGrain + (hash(gl_FragCoord.xy * 1.3 + 7.1) - 0.5) / 255.0;
  gl_FragColor = vec4(o, 1.0);
}
`

const tri = new BufferGeometry()
tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
tri.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))

class Pass {
  readonly mesh: Mesh
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor(public material: ShaderMaterial) {
    this.mesh = new Mesh(tri, material)
    this.mesh.frustumCulled = false
  }
  render(r: WebGLRenderer, t: WebGLRenderTarget | null) {
    r.setRenderTarget(t)
    r.render(this.mesh, this.cam)
  }
}

/** HDR 场景渲染 → 双重滤波 Bloom → ACES 合成 */
export class Pipeline {
  private hdr: WebGLRenderTarget
  private down: WebGLRenderTarget[] = []
  private up: WebGLRenderTarget[] = []
  private aoRt: WebGLRenderTarget | null = null
  private aoBlurRt: WebGLRenderTarget | null = null
  /** 没有多重采样的档位（低 / 中）：合成先画到这张 8 位贴图，再用 FXAA 抗锯齿画到屏幕上 */
  private ldr: WebGLRenderTarget | null = null
  private readonly fxaa: Pass
  private readonly dp: Pass
  private readonly upp: Pass
  private readonly cp: Pass
  private readonly aop: Pass
  private readonly aobp: Pass
  private w = 2
  private h = 2
  readonly size = new Vector2(2, 2)
  /** 调试：直接显示环境光遮蔽缓冲 */
  aoView = false
  /** 色调映射：1 = AgX（默认），0 = 旧的 ACES 拟合（对比用） */
  tone = 1
  /** 大气透视（室外世界每帧由 Game 写入；amount = 0 关闭）。sunDir 是场景坐标里指向太阳的方向 */
  readonly air = { amount: 0, density: 0.004, sunDir: new Vector3(0, 1, 0), warm: new Color(), cool: new Color() }

  constructor(readonly renderer: WebGLRenderer, private q: QualityPreset) {
    renderer.autoClear = false
    renderer.toneMapping = NoToneMapping
    renderer.outputColorSpace = SRGBColorSpace
    renderer.shadowMap.enabled = true
    // 注：r187 已移除 PCFSoftShadowMap：一开始就用 PCF + shadow.radius，否则先编译的材质会全黑
    renderer.shadowMap.type = PCFShadowMap
    this.hdr = this.makeHdr()
    const mk = (frag: string, uniforms: Record<string, { value: unknown }>) =>
      new Pass(new ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }))
    this.dp = mk(DOWN, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uPrefilter: { value: 0 }, uThreshold: { value: 1.1 } })
    this.upp = mk(UP, { tLow: { value: null }, tHigh: { value: null }, uTexel: { value: new Vector2() } })
    // 半球取样核：越往后越长，靠近中心的样本更密
    const kernel: Vector3[] = []
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 16; i++) {
      const v = new Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 0.9 + 0.1).normalize()
      const k = i / 16
      v.multiplyScalar(0.12 + 0.88 * k * k)
      kernel.push(v)
    }
    this.aop = mk(AO, { tDepth: { value: null }, uProj: { value: new Matrix4() }, uInvProj: { value: new Matrix4() }, uRadius: { value: 1.0 }, uSamples: { value: 10 }, uKernel: { value: kernel } })
    // 以前“中”档完全没有抗锯齿：楼的轮廓、栏杆、电线全是锯齿，是“游戏感”的一大来源
    this.fxaa = mk(FXAAShader.fragmentShader, { tDiffuse: { value: null }, resolution: { value: new Vector2() } })
    this.aobp = mk(AO_BLUR, { tAo: { value: null }, tDepth: { value: null }, uInvProj: { value: new Matrix4() }, uTexel: { value: new Vector2() } })
    this.cp = mk(COMPOSITE, {
      tHdr: { value: null }, tBloom: { value: null }, tAo: { value: null }, uAo: { value: 0 }, uAoView: { value: 0 }, uHasBloom: { value: 1 }, uRes: { value: new Vector2() }, uTime: { value: 0 },
      uExposure: { value: 1 }, uBloom: { value: 0.5 }, uVignette: { value: 0.5 }, uGrain: { value: 0.04 }, uChroma: { value: 0.001 },
      uFade: { value: 0 }, uSaturation: { value: 1 }, uContrast: { value: 1 }, uFlash: { value: new Color() }, uTint: { value: new Color(1, 1, 1) },
      uLift: { value: new Color() }, uFreeze: { value: 0 }, uUnderwater: { value: 0 }, uLetterbox: { value: 0 }, uEyes: { value: 1 }, uGlitch: { value: 0 }, uTone: { value: 1 },
      tDepth: { value: null }, uInvProj: { value: new Matrix4() }, uCamWorld: { value: new Matrix4() }, uSunDir: { value: new Vector3(0, 1, 0) },
      uAirWarm: { value: new Color() }, uAirCool: { value: new Color() }, uAir: { value: 0 }, uAirDensity: { value: 0.004 },
    })
  }

  private makeHdr() {
    const t = new WebGLRenderTarget(this.w, this.h, { type: HalfFloatType, samples: this.q.msaa, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter })
    t.texture.generateMipmaps = false
    // 深度贴图给环境光遮蔽用（多重采样时 three 会把深度一并解析到这张贴图）
    const dt = new DepthTexture(this.w, this.h)
    dt.type = FloatType
    dt.minFilter = dt.magFilter = NearestFilter
    t.depthTexture = dt
    return t
  }

  setQuality(q: QualityPreset) {
    const remake = q.msaa !== this.q.msaa
    this.q = q
    if (remake) {
      this.hdr.dispose()
      this.hdr = this.makeHdr()
    }
    this.resize()
  }

  setSize(w: number, h: number) {
    this.size.set(w, h)
    this.resize()
  }

  get renderSize() {
    return { w: this.w, h: this.h }
  }

  private resize() {
    this.w = Math.max(2, Math.round(this.size.x * this.q.renderScale))
    this.h = Math.max(2, Math.round(this.size.y * this.q.renderScale))
    this.hdr.setSize(this.w, this.h)
    for (const t of [...this.down, ...this.up]) t.dispose()
    this.down = []
    this.up = []
    this.aoRt?.dispose()
    this.aoBlurRt?.dispose()
    this.aoRt = this.aoBlurRt = null
    this.ldr?.dispose()
    this.ldr = null
    if (this.q.msaa === 0) {
      this.ldr = new WebGLRenderTarget(Math.max(2, this.size.x), Math.max(2, this.size.y), { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter })
      this.ldr.texture.generateMipmaps = false
    }
    if (this.q.ao > 0) {
      const o = { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }
      const aw = Math.max(2, this.w >> 1), ah = Math.max(2, this.h >> 1)
      this.aoRt = new WebGLRenderTarget(aw, ah, o)
      this.aoBlurRt = new WebGLRenderTarget(aw, ah, o)
      this.aoRt.texture.generateMipmaps = this.aoBlurRt.texture.generateMipmaps = false
    }
    let bw = this.w, bh = this.h
    for (let i = 0; i < this.q.bloomLevels; i++) {
      bw = Math.max(1, bw >> 1)
      bh = Math.max(1, bh >> 1)
      const o = { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }
      const d = new WebGLRenderTarget(bw, bh, o)
      d.texture.generateMipmaps = false
      const u = new WebGLRenderTarget(bw, bh, o)
      u.texture.generateMipmaps = false
      this.down.push(d)
      this.up.push(u)
    }
  }

  render(scene: Scene, camera: Camera, fx: FxState, time: number) {
    const r = this.renderer
    r.setRenderTarget(this.hdr)
    r.clear(true, true, false)
    r.render(scene, camera)
    let bloom: Texture | null = null
    if (this.q.bloom && fx.bloom > 0 && this.down.length > 1) {
      let src: Texture = this.hdr.texture
      let sw = this.w, sh = this.h
      const dm = this.dp.material.uniforms
      dm.uThreshold.value = fx.bloomThreshold
      for (let i = 0; i < this.down.length; i++) {
        dm.tSrc.value = src
        dm.uTexel.value.set(1 / sw, 1 / sh)
        dm.uPrefilter.value = i === 0 ? 1 : 0
        this.dp.render(r, this.down[i])
        src = this.down[i].texture
        sw = this.down[i].width
        sh = this.down[i].height
      }
      const um = this.upp.material.uniforms
      let low: Texture = this.down[this.down.length - 1].texture
      for (let i = this.down.length - 2; i >= 0; i--) {
        um.tLow.value = low
        um.tHigh.value = this.down[i].texture
        um.uTexel.value.set(1 / this.down[i + 1].width, 1 / this.down[i + 1].height)
        this.upp.render(r, this.up[i])
        low = this.up[i].texture
      }
      bloom = low
    }
    // 环境光遮蔽
    const persp = (camera as PerspectiveCamera).isPerspectiveCamera
    let aoOn = false
    if (this.aoRt && this.aoBlurRt && persp && fx.ao > 0.01 && this.hdr.depthTexture) {
      const am = this.aop.material.uniforms
      am.tDepth.value = this.hdr.depthTexture
      ;(am.uProj.value as Matrix4).copy(camera.projectionMatrix)
      ;(am.uInvProj.value as Matrix4).copy(camera.projectionMatrixInverse)
      am.uSamples.value = this.q.ao
      this.aop.render(r, this.aoRt)
      const bm = this.aobp.material.uniforms
      bm.tAo.value = this.aoRt.texture
      bm.tDepth.value = this.hdr.depthTexture
      ;(bm.uInvProj.value as Matrix4).copy(camera.projectionMatrixInverse)
      bm.uTexel.value.set(1 / this.aoRt.width, 1 / this.aoRt.height)
      this.aobp.render(r, this.aoBlurRt)
      aoOn = true
    }
    const u = this.cp.material.uniforms
    u.tHdr.value = this.hdr.texture
    u.tAo.value = aoOn ? this.aoBlurRt!.texture : null
    u.uAo.value = aoOn ? fx.ao : 0
    u.uAoView.value = this.aoView && aoOn ? 1 : 0
    u.tBloom.value = bloom
    u.uHasBloom.value = bloom ? 1 : 0
    u.uRes.value.copy(this.size)
    u.uTime.value = time
    u.uExposure.value = fx.exposure
    u.uBloom.value = fx.bloom
    u.uVignette.value = fx.vignette
    u.uGrain.value = fx.grain
    u.uChroma.value = fx.chroma
    u.uFade.value = fx.fade
    u.uSaturation.value = fx.saturation
    u.uContrast.value = fx.contrast
    u.uFreeze.value = fx.freeze
    u.uUnderwater.value = fx.underwater
    u.uLetterbox.value = fx.letterbox
    u.uEyes.value = fx.eyes
    u.uGlitch.value = fx.glitch
    u.uTone.value = this.tone
    const air = persp && this.hdr.depthTexture ? this.air.amount : 0
    u.uAir.value = air
    if (air > 0) {
      u.tDepth.value = this.hdr.depthTexture
      ;(u.uInvProj.value as Matrix4).copy(camera.projectionMatrixInverse)
      ;(u.uCamWorld.value as Matrix4).copy(camera.matrixWorld)
      ;(u.uSunDir.value as Vector3).copy(this.air.sunDir)
      ;(u.uAirWarm.value as Color).copy(this.air.warm)
      ;(u.uAirCool.value as Color).copy(this.air.cool)
      u.uAirDensity.value = this.air.density
    }
    ;(u.uFlash.value as Color).copy(fx.flash)
    ;(u.uTint.value as Color).copy(fx.tint)
    ;(u.uLift.value as Color).copy(fx.lift)
    if (this.ldr) {
      this.cp.render(r, this.ldr)
      const fm = this.fxaa.material.uniforms
      fm.tDiffuse.value = this.ldr.texture
      ;(fm.resolution.value as Vector2).set(1 / this.ldr.width, 1 / this.ldr.height)
      this.fxaa.render(r, null)
    } else {
      r.setRenderTarget(null)
      this.cp.render(r, null)
    }
  }

  dispose() {
    this.hdr.dispose()
    this.aoRt?.dispose()
    this.aoBlurRt?.dispose()
    this.ldr?.dispose()
    this.fxaa.material.dispose()
    this.aop.material.dispose()
    this.aobp.material.dispose()
    for (const t of [...this.down, ...this.up]) t.dispose()
    this.dp.material.dispose()
    this.upp.material.dispose()
    this.cp.material.dispose()
  }
}
