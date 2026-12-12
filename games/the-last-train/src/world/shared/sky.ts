// 渐变天空、太阳、云海 —— 多个世界共用的天空着色器
import { BackSide, Color, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three'

export interface SkyOpts {
  top: Color
  mid: Color
  bottom: Color
  sun?: Vector3
  sunColor?: Color
  sunSize?: number
  stars?: number
  radius?: number
  /** 'cinematic'（默认）：小而亮的日轮 + 光晕，地平线以下不画日轮；'wide'：旧的大日轮，只用于反射环境图（保持环境光强度不变） */
  disk?: 'cinematic' | 'wide'
}

export function makeSky(o: SkyOpts) {
  const mat = new ShaderMaterial({
    uniforms: {
      uTop: { value: o.top }, uMid: { value: o.mid }, uBot: { value: o.bottom }, uSun: { value: (o.sun ?? new Vector3(0, 1, 0)).clone().normalize() },
      uSunCol: { value: o.sunColor ?? new Color(1, 0.9, 0.7) }, uSunSize: { value: o.sunSize ?? 0.02 }, uStars: { value: o.stars ?? 0 }, uFlip: { value: 0 }, uTime: { value: 0 }, uDisk: { value: o.disk === 'wide' ? 0 : 1 },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uBot, uSun, uSunCol; uniform float uSunSize, uStars, uFlip, uTime, uDisk;
      varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vP);
        float y = mix(d.y, -d.y, uFlip);
        vec3 sd = normalize(mix(uSun, uSun * vec3(1.0, -1.0, 1.0), uFlip));
        // 地平线的颜色随方位变化：朝太阳的一侧暖而亮，背对太阳的一侧偏冷、偏暗（以前一圈地平线一个颜色，
        // 整片天像一张渐变贴纸）；地平线上再压一层薄薄的亮霾
        float az = dot(normalize(d.xz + vec2(1e-5)), normalize(sd.xz + vec2(1e-5))) * 0.5 + 0.5;
        vec3 mid = uMid * mix(vec3(0.6, 0.7, 0.93), vec3(1.14, 1.02, 0.88), smoothstep(0.0, 1.0, az));
        vec3 col = y > 0.0 ? mix(mid, uTop, pow(clamp(y, 0.0, 1.0), 0.5)) : mix(mid, uBot, pow(clamp(-y, 0.0, 1.0), 0.45));
        col += mid * 0.22 * exp(-abs(y) * 16.0);
        float s = max(dot(d, sd), 0.0);
        // 太阳周围的前向散射（Henyey-Greenstein，g = 0.76）：越靠近太阳越亮，比以前的一大片均匀暖色自然
        float hg = 0.4224 / pow(1.5776 - 1.52 * dot(d, sd), 1.5);
        col += uSunCol * hg * 0.012;
        col += uSunCol * pow(s, 1.0 / max(uSunSize, 1e-4) * 0.05) * 0.3;
        // 旧日轮角半径有 12°～18°，画面里像一块发光的大圆斑；电影感的日轮约 1.5°～3°，外加一圈光晕，落到地平线以下时只剩光晕
        float wide = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, s) * 6.0;
        float ang = acos(clamp(dot(d, sd), -1.0, 1.0));
        float R = uSunSize * 0.9;
        float above = smoothstep(-0.01, 0.02, y);
        float disk = smoothstep(R, R * 0.8, ang) * 8.0 * above + exp(-ang / (R * 2.5)) * 1.6 * mix(0.35, 1.0, above);
        col += uSunCol * mix(wide, disk, uDisk);
        if (uStars > 0.0) {
          vec3 q = floor(d * 380.0);
          float st = step(0.9975, h(q)) * smoothstep(-0.1, 0.4, y);
          col += vec3(st) * uStars * (0.6 + 0.4 * sin(uTime * 2.0 + h(q + 1.0) * 30.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: BackSide, depthWrite: false, fog: false,
  })
  const mesh = new Mesh(new SphereGeometry(o.radius ?? 1500, 48, 24), mat)
  mesh.renderOrder = -1
  mesh.frustumCulled = false
  return { mesh, mat }
}

/** 云海：一张大平面，fbm 云在着色器里流动，边缘融进雾里 */
export function makeCloudSea(y: number, color: Color, shade: Color, size = 4000) {
  const mat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCol: { value: color }, uShade: { value: shade }, uFogCol: { value: new Color() } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uCol, uShade, uFogCol; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p*=2.02; a*=0.5; } return s; }
      void main(){
        vec2 p = vW.xz * 0.004 + vec2(uTime * 0.004, uTime * 0.002);
        float c = fbm(p);
        float c2 = fbm(p * 2.3 + 4.0);
        float k = smoothstep(0.35, 0.75, c * 0.7 + c2 * 0.4);
        vec3 col = mix(uShade, uCol, k);
        float d = length(vW.xz - cameraPosition.xz);
        float a = smoothstep(2000.0, 600.0, d);
        gl_FragColor = vec4(mix(uFogCol, col, a), 1.0);
      }`,
    fog: false,
  })
  const g = new PlaneGeometry(size, size, 1, 1)
  g.rotateX(-Math.PI / 2)
  const mesh = new Mesh(g, mat)
  mesh.position.y = y
  mesh.frustumCulled = false
  return { mesh, mat }
}

export interface WindowOpts {
  /** 亮灯窗户的比例 0..1 */
  density?: number
  /** 层高（米） */
  floor?: number
  /** 开间宽（米） */
  bay?: number
  /** 楼层线的起点（世界 y）。默认楼层线落在 y = 0 的整数倍上；街边小楼用它让底层店面和腰线对齐窗户 */
  yOff?: number
  /** 不亮灯的房间被天光照到的亮度（白天的世界里大一些） */
  day?: number
  /** 地面高度（世界 y）：给墙根加一圈溅上去的泥水和潮气；不给就不加 */
  ground?: number
  /**
   * 场景坐标 → 楼所在坐标系的矩阵，通常是 World.rootInverse。列车进出站时动的是世界根节点，
   * 窗格要按楼自己的坐标算，否则楼往后退、窗格却停在原地（以前进站时窗户会在楼面上“滑”）。
   */
  space?: Matrix4
}

const IDENTITY = new Matrix4()

/**
 * 楼宇窗户：在标准材质的竖直面上按楼的坐标画出窗格，不需要 UV，也不加几何体。
 * 每扇窗是一个有进深的窗洞：视线先和窗洞的侧壁、过梁、窗台求交，再在玻璃平面上画窗框和十字窗棂；
 * 玻璃后面是一间和开间、层高一样大的“房间”（室内映射）：视线射进这个盒子，按打到的面画墙、木地板、
 * 天花板吊灯、靠墙的柜子、墙上的画、书架和窗帘。换个角度看会看到屋里不同的墙，不再是贴在墙上的亮块。
 */
export function windowize(m: MeshStandardMaterial, glow: Color, o: WindowOpts = {}) {
  const density = o.density ?? 0.45, floor = o.floor ?? 3.2, bay = o.bay ?? 2.2, yOff = o.yOff ?? 0, day = o.day ?? 0.06, ground = o.ground ?? -1e4
  const f = (v: number) => v.toFixed(3)
  // 实拍材质（surface()）自带打破重复的着色器钩子：先跑它，再加窗户
  const prev = m.onBeforeCompile.bind(m)
  const prevKey = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    sh.uniforms.uGlow = { value: glow }
    sh.uniforms.uSpace = { value: o.space ?? IDENTITY }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinP; varying vec3 vWinN; uniform mat4 uSpace;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWinP = (uSpace * (modelMatrix * vec4(transformed, 1.0))).xyz;
        vWinN = normalize(mat3(uSpace) * (mat3(modelMatrix) * objectNormal));`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWinP; varying vec3 vWinN; uniform vec3 uGlow; uniform mat4 uSpace;
        float winH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          const float BAY = ${f(bay)}, FLOOR = ${f(floor)}, YOFF = ${f(yOff)}, DENSITY = ${f(density)}, DAY = ${f(day)}, GROUND = ${f(ground)};
          const float REVEAL = 0.17, FRAME_W = 0.05, BAR_W = 0.018, ROOM_D = 4.2;
          vec3 an = abs(vWinN);
          if (an.y < 0.5) {
            bool alongZ = an.x > an.z;
            vec3 N = alongZ ? vec3(sign(vWinN.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vWinN.z));
            vec3 T = alongZ ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec2 cellM = vec2(BAY, FLOOR);
            vec2 q = vec2(dot(vWinP, T) / BAY, (vWinP.y - YOFF) / FLOOR);
            vec2 cell = floor(q);
            vec2 f = fract(q);
            // 每一面墙一组随机数：用这面墙法线方向上的坐标（整面墙不变）区分不同的楼和朝向。
            // 以前混进了沿墙方向每 20 米一跳的坐标，跳变点落在窗格中间时会出现半扇亮半扇暗的窗
            vec2 cid = cell + vec2(floor(dot(vWinP, N) * 0.05 + 0.013) * 17.0, alongZ ? 31.0 : 0.0);
            float aa = (fwidth(q.x) + fwidth(q.y)) * 0.75;
            #define BOX(x0, x1, y0, y1) (smoothstep(x0 - aa, x0 + aa, f.x) * (1.0 - smoothstep(x1 - aa, x1 + aa, f.x)) * smoothstep(y0 - aa, y0 + aa, f.y) * (1.0 - smoothstep(y1 - aa, y1 + aa, f.y)))
            float open = BOX(0.18, 0.82, 0.30, 0.84);
            float trim = max(BOX(0.15, 0.85, 0.27, 0.87) - open, 0.0);
            float sill = BOX(0.12, 0.88, 0.235, 0.27);
            float drip = BOX(0.12, 0.88, 0.205, 0.235);
            float band = 1.0 - smoothstep(0.045 - aa, 0.045 + aa, f.y);
            float lit = step(1.0 - DENSITY, winH(cid));
            vec3 wallCol = diffuseColor.rgb;
            // 窗洞四周：浅色石材窗套、凸出的窗台和它下面的一道阴影、每层一条腰线
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.74, 0.71, 0.65), 0.55), trim);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.77, 0.71), max(sill, band * 0.7) * (1.0 - open));
            diffuseColor.rgb *= 1.0 - 0.45 * drip * (1.0 - open);
            // 风化：雨水顺着窗台流下来，在墙上留下几道往下渐渐变淡的深色竖痕；墙根一圈溅上去的泥水和潮气
            float run = clamp((0.235 - f.y) / 0.19, 0.0, 1.0);
            float lane = winH(vec2(floor(f.x * 26.0), cid.x * 1.3 + cid.y * 7.7));
            float streak = smoothstep(0.55, 0.9, lane) * step(0.12, f.x) * step(f.x, 0.88) * pow(1.0 - run, 0.8) * step(0.0, 0.235 - f.y) * (0.55 + 0.45 * winH(cid * 9.1));
            diffuseColor.rgb *= 1.0 - 0.45 * streak * (1.0 - open);
            float hg = vWinP.y - GROUND;
            float grime = (1.0 - smoothstep(0.0, 1.5, hg)) * step(-0.3, hg) * (0.75 + 0.25 * sin(dot(vWinP.xz, vec2(1.7, 2.3))));
            diffuseColor.rgb *= 1.0 - 0.32 * grime;
            roughnessFactor = mix(roughnessFactor, 1.0, grime * 0.4);
            if (open > 0.0) {
              // 视线（楼的坐标）换到立面坐标系：x 沿墙、y 向上、z 往墙里
              vec3 V = normalize(vWinP - (uSpace * vec4(cameraPosition, 1.0)).xyz);
              vec3 d = vec3(dot(V, T), V.y, max(-dot(V, N), 0.02));
              vec2 s = f * cellM;
              vec2 o0 = vec2(0.18, 0.30) * cellM, o1 = vec2(0.82, 0.84) * cellM;
              // 1) 窗洞：视线在到达玻璃之前，先碰到侧壁、过梁或窗台内侧
              float tG = REVEAL / d.z;
              vec2 tE = vec2(d.x > 0.0 ? (o1.x - s.x) / max(d.x, 1e-4) : (o0.x - s.x) / min(d.x, -1e-4),
                             d.y > 0.0 ? (o1.y - s.y) / max(d.y, 1e-4) : (o0.y - s.y) / min(d.y, -1e-4));
              float tJ = min(tE.x, tE.y);
              float jw = fwidth(tG - tJ) + 1e-4;
              float jamb = smoothstep(-jw, jw, tG - tJ);
              bool side = tE.x < tE.y;
              vec3 nJ = side ? (d.x > 0.0 ? -T : T) : vec3(0.0, d.y > 0.0 ? -1.0 : 1.0, 0.0);
              float occ = mix(1.0, 0.45, clamp(d.z * tJ / REVEAL, 0.0, 1.0)) * (side ? 0.85 : (d.y > 0.0 ? 0.55 : 1.05));
              // 2) 玻璃平面上的窗框和十字窗棂
              vec2 g = s + d.xy * tG;
              float gw = fwidth(g.x) + fwidth(g.y) + 1e-4;
              vec2 e0 = g - o0 - FRAME_W, e1 = o1 - FRAME_W - g;
              float pane = smoothstep(-gw, gw, min(min(e0.x, e0.y), min(e1.x, e1.y)));
              float bars = max(1.0 - smoothstep(BAR_W - gw, BAR_W + gw, abs(g.x - 0.5 * cellM.x)),
                               1.0 - smoothstep(BAR_W - gw, BAR_W + gw, abs(g.y - 0.70 * cellM.y)));
              float glass = pane * (1.0 - bars);
              // 3) 玻璃后面的房间：和开间一样宽、和层高一样高、ROOM_D 深的盒子
              vec3 tR = vec3(d.x > 0.0 ? (cellM.x - g.x) / max(d.x, 1e-4) : -g.x / min(d.x, -1e-4),
                             d.y > 0.0 ? (cellM.y - g.y) / max(d.y, 1e-4) : -g.y / min(d.y, -1e-4),
                             ROOM_D / d.z);
              float tr = min(tR.x, min(tR.y, tR.z));
              vec3 h = vec3(g, 0.0) + d * tr;
              float r1 = winH(cid * 1.37 + 3.1), r2 = winH(cid * 2.71 + 7.7), r3 = winH(cid * 0.73 + 1.9);
              vec3 wallC = r1 < 0.4 ? vec3(0.80, 0.72, 0.60) : r1 < 0.7 ? vec3(0.62, 0.68, 0.62) : r1 < 0.88 ? vec3(0.58, 0.64, 0.74) : vec3(0.76, 0.60, 0.60);
              vec3 alb;
              if (tr == tR.z) {
                // 对面墙：靠墙的柜子或沙发、墙上的画
                alb = wallC;
                float fx0 = mix(0.05, 0.4, r2) * cellM.x;
                float furn = step(fx0, h.x) * step(h.x, fx0 + mix(0.3, 0.55, r3) * cellM.x) * step(h.y, mix(0.2, 0.3, r2) * cellM.y);
                alb = mix(alb, r3 < 0.5 ? vec3(0.22, 0.14, 0.10) : vec3(0.35, 0.18, 0.16), furn);
                float pic = step(abs(h.x - mix(0.3, 0.7, r3) * cellM.x), 0.14 * cellM.x) * step(abs(h.y - 0.55 * cellM.y), 0.09 * cellM.y) * step(0.3, r2);
                alb = mix(alb, mix(vec3(0.18, 0.24, 0.3), vec3(0.5, 0.36, 0.2), r1), pic);
              } else if (tr == tR.y) {
                if (d.y > 0.0) {
                  alb = vec3(0.88, 0.86, 0.82);
                } else {
                  // 木地板，有的屋里铺着地毯
                  alb = mix(vec3(0.30, 0.20, 0.13), vec3(0.40, 0.28, 0.18), step(0.5, fract(h.x * 4.0 + floor(h.z * 0.8) * 0.5)) * 0.7);
                  float rug = step(abs(h.x - 0.5 * cellM.x), 0.3 * cellM.x) * step(abs(h.z - ROOM_D * 0.5), ROOM_D * 0.25) * step(0.45, r3);
                  alb = mix(alb, vec3(0.45, 0.16, 0.14), rug);
                }
              } else {
                // 侧墙：有的靠着书架
                alb = wallC * 0.9;
                float shelf = step(abs(h.z - mix(0.35, 0.7, r2) * ROOM_D), 0.45) * step(h.y, 0.68 * cellM.y) * step(0.5, r1);
                alb = mix(alb, vec3(0.24, 0.16, 0.11) * (0.75 + 0.25 * step(0.5, fract(h.y * 3.2))), shelf);
              }
              vec3 lampP = vec3(0.5 * cellM.x, cellM.y * 0.95, ROOM_D * 0.42);
              vec3 dl = h - lampP;
              float lamp = 1.0 / (1.0 + dot(dl, dl) * 0.45);
              float ao = 1.0 - 0.4 * smoothstep(0.0, ROOM_D, h.z);
              vec3 room = alb * ao * mix(vec3(DAY, DAY * 1.08, DAY * 1.2), uGlow * (0.3 + 1.5 * lamp), lit);
              room += uGlow * lit * 3.0 * smoothstep(0.22, 0.08, length(h.xz - lampP.xz)) * step(cellM.y - 0.01, h.y);
              // 窗帘贴着玻璃，亮灯时透出暖光
              float ct = winH(cid * 2.3);
              vec2 cp = g + d.xy * (0.08 / d.z);
              float cw = mix(0.1, 0.26, winH(cid * 4.1)) * cellM.x;  // 每侧最多遮住窗宽的四成，两侧都拉上时中间仍留一道缝
              float curtain = max(step(cp.x, o0.x + cw) * step(0.5, ct), step(o1.x - cw, cp.x) * step(0.72, ct));
              vec3 cCol = mix(vec3(0.55, 0.2, 0.16), vec3(0.78, 0.7, 0.56), winH(cid * 5.3));
              room = mix(room, cCol * (0.8 + 0.2 * sin(cp.x * 70.0)) * mix(vec3(DAY), uGlow * 0.6, lit), curtain);
              // 远处一扇窗只有几个像素时，退回房间的平均亮度，避免闪烁
              room = mix(room, mix(vec3(DAY * 0.6), uGlow * (0.55 - 0.25 * curtain), lit), smoothstep(0.08, 0.3, aa));
              float k = open * (1.0 - jamb);
              totalEmissiveRadiance += room * glass * k;
              diffuseColor.rgb = mix(diffuseColor.rgb, wallCol * occ, open * jamb);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), k * (1.0 - glass));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.014, 0.016), k * glass);
              roughnessFactor = mix(roughnessFactor, mix(0.5, 0.06, glass), k);
              metalnessFactor = mix(metalnessFactor, 0.0, open);
              // 玻璃和窗框是平的（不再带着砖墙的法线贴图），侧壁朝向窗洞里面
              vec3 nR = jamb > 0.5 ? nJ : N;
              normal = normalize(mix(normal, normalize((viewMatrix * vec4(transpose(mat3(uSpace)) * nR, 0.0)).xyz), open));
            }
            #undef BOX
          }
        }`)
  }
  m.customProgramCacheKey = () => `${prevKey()}-win4-${density}-${floor}-${bay}-${yOff}-${day}-${ground}`
  return m
}

export interface ShopOpts {
  /** 店里地板、天花板的高度（世界 y） */
  floor: number
  ceil: number
  /** 店的进深（米） */
  depth?: number
  /** 店里灯光的倍率：1 = 营业，很小 = 打烊 */
  light?: number
  /** 同 WindowOpts.space */
  space?: Matrix4
}

/**
 * 橱窗玻璃：玻璃后面是一间有进深的店（室内映射）。视线和后墙、地板、天花板求交：后墙是柜台和一层层货架，
 * 天花板上一排筒灯，地板上一圈圈灯光。走过时货架相对窗框移动，不再是一块贴在墙上的亮板。
 */
export function shopWindow(glow: Color, o: ShopOpts) {
  const m = new MeshStandardMaterial({ color: 0x040506, roughness: 0.07, metalness: 0 })
  const depth = o.depth ?? 3.2, light = o.light ?? 1
  const f = (v: number) => v.toFixed(3)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = { value: glow }
    sh.uniforms.uSpace = { value: o.space ?? IDENTITY }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinP; varying vec3 vWinN; uniform mat4 uSpace;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWinP = (uSpace * (modelMatrix * vec4(transformed, 1.0))).xyz;
        vWinN = normalize(mat3(uSpace) * (mat3(modelMatrix) * objectNormal));`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWinP; varying vec3 vWinN; uniform vec3 uGlow; uniform mat4 uSpace;
        float shopH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          const float FLOOR_Y = ${f(o.floor)}, CEIL_Y = ${f(o.ceil)}, DEPTH = ${f(depth)}, LIGHT = ${f(light)};
          vec3 an = abs(vWinN);
          if (an.y < 0.5) {
            bool alongZ = an.x > an.z;
            vec3 N = alongZ ? vec3(sign(vWinN.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vWinN.z));
            vec3 T = alongZ ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 V = normalize(vWinP - (uSpace * vec4(cameraPosition, 1.0)).xyz);
            vec3 d = vec3(dot(V, T), V.y, max(-dot(V, N), 0.03));
            vec2 p = vec2(dot(vWinP, T), vWinP.y);
            float tB = DEPTH / d.z;
            float tY = d.y > 0.0 ? (CEIL_Y - p.y) / max(d.y, 1e-4) : (FLOOR_Y - p.y) / min(d.y, -1e-4);
            float t = min(tB, tY);
            vec3 h = vec3(p, 0.0) + d * t;
            vec3 col;
            if (t == tB) {
              // 后墙：柜台、一层层货架和架子上高矮不一的货（瓶子、盒子、书），每 1.05 米一根立柱
              float sy = h.y - FLOOR_Y;
              col = vec3(0.56, 0.49, 0.41);
              float zone = step(0.95, sy) * step(sy, 2.45);
              float row = floor((sy - 0.95) / 0.38), fy = fract((sy - 0.95) / 0.38);
              float cellI = floor(h.x / 0.12), fi = fract(h.x / 0.12);
              float hgt = mix(0.4, 0.88, shopH(vec2(cellI, row)));
              float item = step(0.08, fy) * step(fy, hgt) * step(0.1, fi) * step(fi, 0.9) * step(0.22, shopH(vec2(cellI * 1.7, row + 3.0)));
              float pick = shopH(vec2(cellI, row * 2.0 + 5.0));
              vec3 goods = pick < 0.25 ? vec3(0.62, 0.24, 0.18) : pick < 0.5 ? vec3(0.24, 0.34, 0.5) : pick < 0.75 ? vec3(0.74, 0.62, 0.36) : vec3(0.32, 0.46, 0.32);
              goods *= 0.7 + 0.5 * (fy / max(hgt, 0.01));
              col = mix(col, goods, item * zone);
              col = mix(col, vec3(0.30, 0.20, 0.13), step(fy, 0.08) * zone);
              col = mix(col, vec3(0.24, 0.16, 0.10), step(abs(fract(h.x / 1.05) - 0.5), 0.025) * zone);
              col = mix(col, vec3(0.22, 0.14, 0.09) * (0.8 + 0.2 * step(0.9, sy)), step(sy, 0.95));
            } else if (d.y > 0.0) {
              vec2 c = vec2((fract(h.x / 1.6) - 0.5) * 1.6, h.z - DEPTH * 0.45);
              col = vec3(0.42, 0.38, 0.33) + 2.5 * smoothstep(0.16, 0.05, length(c));
            } else {
              col = vec3(0.26, 0.18, 0.12) * (0.85 + 0.15 * step(0.5, fract(h.x * 3.3)));
              col *= 0.55 + 0.6 * smoothstep(0.8, 0.1, abs(fract(h.x / 1.6) - 0.5) * 1.6);
            }
            col *= 1.0 - 0.4 * smoothstep(0.0, DEPTH, h.z);
            totalEmissiveRadiance += col * uGlow * LIGHT;
            normal = normalize((viewMatrix * vec4(transpose(mat3(uSpace)) * N, 0.0)).xyz);
          }
        }`)
  }
  m.customProgramCacheKey = () => `shop2-${o.floor}-${o.ceil}-${depth}-${light}`
  return m
}
