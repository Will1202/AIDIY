# 素材来源与许可

THE LAST TRAIN 的贴图、道具模型和环境光分两类：

- **程序化生成**：大部分几何、所有文字贴图（站牌、告示、展签、画）、天空、雨、沙粒、水面与全部声音，都在运行时由代码生成。
- **CC0 开放素材**：下面列出的贴图、模型和 HDR 全景来自 [Poly Haven](https://polyhaven.com)，许可证为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（公共领域，可商用，不要求署名；这里仍然注明来源）。

这些素材**不存放在仓库里**，也不需要留在本机：`scripts/fetch_assets.py` 按 `assets.json` 从 Poly Haven 下载 1K 版本，逐个核对官方公布的 MD5，在内存里压缩后直接写进 `public/tex`、`public/models`、`public/hdri`。GitHub Actions 在每次部署前运行它（结果缓存在 Actions 缓存里），线上网站从自己的地址提供这些文件，运行时不引用任何第三方链接。

压缩方式（2026-12-12 起，总量从约 42 MB 降到约 33 MB，画面不变）：

- 材质贴图：颜色 1024 和粗糙度 512 存成 WebP（比同等质量的 JPEG 小约三分之一）；法线 1024 仍存成不降色度采样的 JPEG——WebP 总是把色度降到一半分辨率，测试里把法线图重新编码一遍，WebP（质量 80）让法线方向平均偏 3.5～6°，不降色度的 JPEG（质量 80）只偏 2～2.8°。
- 道具模型：贴图 512（博物馆展品 1024），颜色和金属度/粗糙度贴图用 WebP（`EXT_texture_webp`），法线贴图用 JPEG；几何数据做 16 位量化（`KHR_mesh_quantization`：位置和 UV 16 位、法线 8 位），27 个模型的顶点数据从 12.9 MB 降到 7.6 MB，最大位置误差 0.05 毫米、法线误差 0.4°。horse_statue_01 自带一个权重为 1 的形变目标（马蹄），按默认权重烘焙进顶点后去掉，游戏从不驱动形变。
- HDR 环境图原样保存（1K）。

本地想看到真实材质：`npm run assets`（需要 Python 3 和 Pillow），约 33 MB，删掉 `public/tex`、`public/models`、`public/hdri` 即可还原。没有这些文件时（或下载失败时），游戏自动退回程序化材质和程序化环境光，不会报错。`src/test/assets.test.ts` 检查清单与代码一致。

## 贴图（PBR：颜色 / 法线 / 粗糙度）

| 素材 | 用在哪里 |
|:--|:--|
| [anti_slip_concrete](https://polyhaven.com/a/anti_slip_concrete) | 午夜车站：站台边的黄色防滑带 |
| [beige_wall_001](https://polyhaven.com/a/beige_wall_001) | 车厢内壁与顶棚、车站候车室和售票处的灰泥墙、博物馆墙面 |
| [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate) | 列车车身、倒悬都市的电车与方位仪 |
| [cliff_side](https://polyhaven.com/a/cliff_side) | 深海站的礁石、时间沙漠的裂谷岩壁与地上的碎石 |
| [coast_sand_01](https://polyhaven.com/a/coast_sand_01) | 深海站的海底沙 |
| [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) | 午夜车站站台与地面、终点站站台与石柱 |
| [concrete_pavement](https://polyhaven.com/a/concrete_pavement) | 终点站站台铺地、闸机外街道的人行道 |
| [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) | 倒悬都市的楼体、塔楼石材勒脚与广场构件、深海站配电室墙面 |
| [corrugated_iron_02](https://polyhaven.com/a/corrugated_iron_02) | 午夜车站雨棚 |
| [dark_paneled_wood](https://polyhaven.com/a/dark_paneled_wood) | 记忆博物馆馆长之门 |
| [fine_grained_wood](https://polyhaven.com/a/fine_grained_wood) | 车厢木饰（窗下护板、扶手） |
| [granite_tile](https://polyhaven.com/a/granite_tile) | 深海站穹顶与站台地砖 |
| [grey_tiles](https://polyhaven.com/a/grey_tiles) | 倒悬都市广场与桥面铺地 |
| [hessian_230](https://polyhaven.com/a/hessian_230) | 时间沙漠大帐篷的粗麻布 |
| [interior_tiles](https://polyhaven.com/a/interior_tiles) | 午夜车站候车室地砖、深海站更衣室墙砖 |
| [leather_red_02](https://polyhaven.com/a/leather_red_02) | 记忆博物馆长凳皮面 |
| [marble_01](https://polyhaven.com/a/marble_01) | 记忆博物馆的大理石地面与底座 |
| [medieval_blocks_02](https://polyhaven.com/a/medieval_blocks_02) | 深海遗迹的石墙与石柱、时间沙漠的钟塔与石柱 |
| [metal_plate](https://polyhaven.com/a/metal_plate) | 深海站走廊踏板 |
| [metal_plate_02](https://polyhaven.com/a/metal_plate_02) | 列车底架与车顶、车站铁件与储物柜、倒悬都市铁件、深海站钢结构与配电柜、终点站铁件与街边小楼的锌皮屋顶 |
| [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone) | 车厢座椅与过道地毯、列车长的呢子大衣和裤子 |
| [red_brick](https://polyhaven.com/a/red_brick) | 午夜车站与终点站的站房砖墙、终点站街边小楼的砖立面与烟囱 |
| [red_sand](https://polyhaven.com/a/red_sand) | 时间沙漠的沙丘（颜色与粗糙度） |
| [red_sandstone_pavement](https://polyhaven.com/a/red_sandstone_pavement) | 时间沙漠站台与广场石板 |
| [rock_face](https://polyhaven.com/a/rock_face) | 倒悬都市的浮空岛岩体 |
| [rusty_metal_02](https://polyhaven.com/a/rusty_metal_02) | 车站与深海站的锈蚀铁件 |
| [walnut_veneer](https://polyhaven.com/a/walnut_veneer) | 车厢木地板、记忆博物馆护墙板与木作 |
| [weathered_planks](https://polyhaven.com/a/weathered_planks) | 车站长椅、倒悬都市长椅、沙漠木箱与帐篷支柱、终点站长椅 |

## 道具模型（glTF）

| 素材 | 用在哪里 |
|:--|:--|
| [antique_ceramic_vase_01](https://polyhaven.com/a/antique_ceramic_vase_01) | 记忆博物馆西端的青花瓷瓶 |
| [bronze_whale_statue](https://polyhaven.com/a/bronze_whale_statue) | 记忆博物馆长廊的青铜鲸 |
| [cardboard_box_01](https://polyhaven.com/a/cardboard_box_01) | 午夜车站垃圾桶旁压扁的纸箱 |
| [Chandelier_02](https://polyhaven.com/a/Chandelier_02) | 记忆博物馆长廊吊灯 |
| [fancy_picture_frame_01](https://polyhaven.com/a/fancy_picture_frame_01) | 记忆博物馆东侧墙上的油画（画框与画） |
| [gothic_statue](https://polyhaven.com/a/gothic_statue) | 记忆博物馆西端的青铜像 |
| [horse_statue_01](https://polyhaven.com/a/horse_statue_01) | 记忆博物馆东侧的白瓷马 |
| [korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01) | 午夜车站与深海站配电室的灭火器 |
| [marble_bust_01](https://polyhaven.com/a/marble_bust_01) | 记忆博物馆圆厅门口的大理石胸像 |
| [metal_trash_can](https://polyhaven.com/a/metal_trash_can) | 午夜车站、倒悬都市的垃圾桶 |
| [modular_fire_escape](https://polyhaven.com/a/modular_fire_escape) | 倒悬都市广场两侧高楼外墙的消防梯 |
| [namaqualand_boulder_04](https://polyhaven.com/a/namaqualand_boulder_04) | 时间沙漠营地边缘的巨石 |
| [outdoor_table_chair_set_01](https://polyhaven.com/a/outdoor_table_chair_set_01) | 倒悬都市档案馆前的露天咖啡桌椅 |
| [painted_wooden_bench](https://polyhaven.com/a/painted_wooden_bench) | 终点站站房前的木长椅 |
| [quiver_tree_02](https://polyhaven.com/a/quiver_tree_02) | 时间沙漠营地边缘的箭袋树 |
| [security_camera_01](https://polyhaven.com/a/security_camera_01) | 午夜车站雨棚下的监控摄像头 |
| [shrub_04](https://polyhaven.com/a/shrub_04) | 倒悬都市花坛树的树冠（每棵树由几株拼成） |
| [street_lamp_01](https://polyhaven.com/a/street_lamp_01) | 终点站闸机外街道的路灯 |
| [street_lamp_02](https://polyhaven.com/a/street_lamp_02) | 午夜车站候车室门口、倒悬都市档案馆门口、终点站三扇站房门两侧的壁灯 |
| [trashbag](https://polyhaven.com/a/trashbag) | 午夜车站垃圾桶旁的垃圾袋 |
| [utility_box_01](https://polyhaven.com/a/utility_box_01) | 倒悬都市电车站旁的配电箱 |
| [vintage_grandfather_clock_01](https://polyhaven.com/a/vintage_grandfather_clock_01) | 记忆博物馆“等待”厅的落地钟 |
| [vintage_suitcase](https://polyhaven.com/a/vintage_suitcase) | 午夜车站候车室、终点站长椅旁的旧皮箱 |
| [WetFloorSign_01](https://polyhaven.com/a/WetFloorSign_01) | 午夜车站的“小心地滑”警示牌 |
| [wine_barrel_01](https://polyhaven.com/a/wine_barrel_01) | 时间沙漠营地的木桶 |
| [wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | 时间沙漠营地的小木箱 |
| [wooden_lantern_01](https://polyhaven.com/a/wooden_lantern_01) | 时间沙漠大帐篷里的提灯 |

## HDR 环境光（1K 全景）

只用来生成反射和环境光（预滤波后照亮材质），看得见的天空仍是程序化的。深海站在水下，沿用程序化环境。

| 素材 | 用在哪里 |
|:--|:--|
| [belfast_sunset_puresky](https://polyhaven.com/a/belfast_sunset_puresky) | 倒悬都市 |
| [dresden_station_night](https://polyhaven.com/a/dresden_station_night) | 午夜车站 |
| [kiara_1_dawn](https://polyhaven.com/a/kiara_1_dawn) | 终点站 |
| [kiara_9_dusk](https://polyhaven.com/a/kiara_9_dusk) | 时间沙漠 |
| [museum_of_ethnography](https://polyhaven.com/a/museum_of_ethnography) | 记忆博物馆 |

## 其他

- 字体：Cormorant Garamond、Geist Mono（SIL OFL 1.1，由 @fontsource 打包）；中文使用系统字体。
- 剧情、对白、档案、关卡与谜题均为原创。
