// 跟着玩家走的太阳阴影。
// 以前每个室外世界的阴影相机固定罩住车站附近：走到终点站的街上、城市广场的边上就没有影子了，
// 楼、路灯、长椅都像贴在地上。现在每帧把阴影相机挪到玩家周围 half 米，
// 并按阴影贴图的像素对齐——不对齐的话，人一走动，影子边缘就会闪。
import { DirectionalLight, Vector3 } from 'three'

export class SunShadow {
  /** 指向太阳的方向（世界局部坐标） */
  readonly dir: Vector3
  private readonly ax = new Vector3()
  private readonly ay = new Vector3()
  private readonly p = new Vector3()

  /** light 的 position / target 只用来给出太阳方向；half：阴影罩住玩家周围多少米 */
  constructor(readonly light: DirectionalLight, private readonly half: number, private readonly dist = 120) {
    this.dir = light.position.clone().sub(light.target.position).normalize()
    // 和阴影相机 lookAt 得到的坐标轴一致（up = +Y），像素对齐才对得上
    this.ax.crossVectors(new Vector3(0, 1, 0), this.dir).normalize()
    this.ay.crossVectors(this.dir, this.ax).normalize()
    const c = light.shadow.camera
    c.left = -half
    c.right = half
    c.top = half
    c.bottom = -half
    c.near = 1
    c.far = dist * 2
    c.updateProjectionMatrix()
  }

  /** center：玩家（相机）在世界局部坐标里的位置 */
  update(center: Vector3) {
    const texel = (2 * this.half) / this.light.shadow.mapSize.x
    const x = Math.round(center.dot(this.ax) / texel) * texel
    const y = Math.round(center.dot(this.ay) / texel) * texel
    const p = this.p.copy(this.ax).multiplyScalar(x).addScaledVector(this.ay, y).addScaledVector(this.dir, center.dot(this.dir))
    this.light.target.position.copy(p)
    this.light.position.copy(p).addScaledVector(this.dir, this.dist)
  }
}

/** 阴影罩住的范围：阴影贴图越大，罩得越远而影子不变糊 */
export const shadowReach = (mapSize: number) => (mapSize >= 4096 ? 60 : mapSize >= 2048 ? 45 : 36)
