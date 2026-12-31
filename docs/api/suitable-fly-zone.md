# 适飞区图层 API 接入文档

**[低空星球空域查询 MCP](https://skylane.cn/docs/api/mcp.html)**　给 AI 助手读取的 [airspace-mcp.md](https://skylane.cn/docs/api/airspace-mcp.md) · [纯文本](https://skylane.cn/docs/api/mcp.txt)

连接 `https://skylane.cn/mcp` 时选择 Streamable HTTP 和 OAuth，由本人在微信小程序确认。无需填写下方商业 API 的 AuthToken，也无需允许模型访问敏感凭证。

通过接入适飞区 API，平台可在自己的地图中展示 UOM 适飞区和临时禁飞区，并查询禁飞公告，使用现有订阅服务的 AuthToken。大疆图层沿用星球小程序的前端直连方式，与订阅 API 独立。

文档版本：V2.2 · 更新时间：2026-11-15

适合需要自主开发地图和交互的 App、Web 或小程序。已有微信小程序、希望直接嵌入完整查询界面的平台，可使用[插件接入](./plugin.html)。

| 数据 | 接口 | 坐标系 |
| --- | --- | --- |
| UOM 适飞区 | `catalog`、`tiles/**`、`kml/**` | WGS84，绘制到腾讯地图前转换为 GCJ-02 |
| 大疆飞行区域 | 前端直连 `flysafe-api.dji.com`，见第 11 节 | WGS84，绘制前转换为 GCJ-02 |
| 临时禁飞及公告 | `temporary-zones`、`temporary-zones/nearby`、`temporary-zones/{id}/announcement` | GCJ-02，直接绘制 |

新增临时禁飞接口需要服务端部署 V2.1 对应代码。原 PNG / KML 接口路径及鉴权保持兼容。大疆无需业务后端转发，数据区分不同机型；地图结果不构成飞行许可。

## 1. 服务地址与鉴权

服务地址：

```text
https://skylane.cn/api/open/v1/suitable-fly-zone
```

本节适用于商业 API。请求由业务后端直接处理，需携带在「API 接入管理」生成的 AuthToken。下方 curl 示例从本机环境变量 `SKYLANE_API_TOKEN` 读取该凭证。请勿把令牌粘贴到 AI 对话中。

```http
Authorization: Bearer <AuthToken>
```

“API 接入管理”支持为 Token 配置可选的“绑定小程序 AppID”。绑定后，所有订阅路径还必须携带以下请求头，值必须与绑定一致；未绑定的旧订阅保持兼容。

```http
X-Mini-Program-AppId: wx0123456789abcdef
```

缺少或不匹配 AppID 返回 403，`data.code` 为 `MINI_PROGRAM_APP_ID_MISMATCH`；服务到期返回 403、`data.code=EXPIRED`。PNG、KML、目录、临时禁飞和公告全部执行绑定校验。AppID 为公开标识，不能替代 Token 或宿主身份认证；网关应从已验证会话及服务端配置确定 AppID，不能把客户端任意声明当作已验证身份。微信插件的宿主/网关示例见[插件接入](./plugin.html)。

示例：

```bash
curl \
  -H "Authorization: Bearer ${SKYLANE_API_TOKEN:?missing SKYLANE_API_TOKEN}" \
  'https://skylane.cn/api/open/v1/suitable-fly-zone/catalog'
```

AuthToken 不得放在 URL 或日志中。受控联调页面可以使用 `fetch + Authorization` 获取 PNG Blob 后交给地图组件渲染；这会让 AuthToken 进入浏览器运行时，仅适用于测试。正式公开页面建议使用短期凭证或由调用方自己的后端/API 网关转发。

## 2. 图层切换规则

| 地图缩放级别 | 数据形式 | 处理方式 |
| --- | --- | --- |
| `zoom < 4` | 不加载 | 清除适飞区图层 |
| `4 ≤ zoom ≤ 13` | PNG XYZ 瓦片 | 使用目录接口返回的 `urlTemplate` |
| `zoom > 13` | KML 矢量瓦片 | 查询当前可视区域并绘制 Polygon/LineString |

`zoom = 13` 使用 PNG，`zoom = 14` 开始使用 KML。PNG 与 KML 坐标均为 WGS84；目标地图使用 GCJ-02 时，应在计算或绘制前完成坐标转换。

## 3. 获取 PNG 图层目录

### 请求

```http
GET /api/open/v1/suitable-fly-zone/catalog
Authorization: Bearer <AuthToken>
```

### 响应示例

```json
{
  "success": true,
  "message": {
    "en": "okay",
    "zh": "操作成功"
  },
  "data": {
    "version": "20260517",
    "tileCoordSystem": "WGS84",
    "routePrefix": "https://skylane.cn/api/open/v1/suitable-fly-zone/tiles",
    "layers": [
      {
        "layerKey": "collected_exact_geojson_merged_geojson_tiles",
        "minZoom": 4,
        "maxZoom": 13,
        "tileSize": 256,
        "variants": [
          {
            "color": "current",
            "directoryName": "collected_exact_geojson_merged_geojson_tiles_current",
            "urlTemplate": "https://skylane.cn/api/open/v1/suitable-fly-zone/tiles/collected_exact_geojson_merged_geojson_tiles/current/{z}/{x}/{y}.png"
          }
        ]
      }
    ]
  }
}
```

客户端不得硬编码 `version`、图层目录或颜色列表，应以目录响应为准。默认颜色可选择 `color=current`；找不到时选择 `variants[0]`。

## 4. 获取 PNG 瓦片

使用目录返回的 `urlTemplate` 替换 `{z}`、`{x}`、`{y}`，并继续携带 AuthToken：

```http
GET /api/open/v1/suitable-fly-zone/tiles/{layerKey}/{variant}/{z}/{x}/{y}.png
Authorization: Bearer <AuthToken>
```

示例：

```bash
curl \
  -H "Authorization: Bearer ${SKYLANE_API_TOKEN:?missing SKYLANE_API_TOKEN}" \
  'https://skylane.cn/api/open/v1/suitable-fly-zone/tiles/collected_exact_geojson_merged_geojson_tiles/current/13/6665/3425.png' \
  --output tile.png
```

成功响应：

```http
HTTP/1.1 200 OK
Content-Type: image/png
Cache-Control: private, max-age=3600
```

瓦片使用标准 Web Mercator XYZ 编号，`y` 从北向南递增，不是 TMS。

经纬度转 XYZ：

```javascript
function lonLatToTile(lng, lat, zoom) {
  const n = 2 ** zoom;
  const safeLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const latRad = safeLat * Math.PI / 180;
  return {
    x: Math.floor((lng + 180) / 360 * n),
    y: Math.floor(
      (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n
    )
  };
}
```

## 5. 按可视区域查询 KML

### 请求

```http
GET /api/open/v1/suitable-fly-zone/kml/tiles
Authorization: Bearer <AuthToken>
```

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `minLng` | number | 是 | WGS84 西南角经度 |
| `minLat` | number | 是 | WGS84 西南角纬度 |
| `maxLng` | number | 是 | WGS84 东北角经度 |
| `maxLat` | number | 是 | WGS84 东北角纬度 |
| `layerKey` | string | 否 | 不传时使用当前默认 KML 图层 |
| `limit` | integer | 否 | 返回上限，建议 `48` |

示例：

```bash
curl \
  -H "Authorization: Bearer ${SKYLANE_API_TOKEN:?missing SKYLANE_API_TOKEN}" \
  'https://skylane.cn/api/open/v1/suitable-fly-zone/kml/tiles?minLng=112.90&minLat=28.20&maxLng=112.96&maxLat=28.26&limit=48'
```

建议将当前视口四周额外扩展约 60%，并在视口稳定约 180ms 后查询，减少拖动过程中的重复请求。

### 响应示例

```json
{
  "success": true,
  "message": {
    "en": "okay",
    "zh": "操作成功"
  },
  "data": {
    "version": "20260517",
    "layerKey": "geojson_kml_tiles/tile13",
    "tileZoom": 13,
    "matchedTileCount": 1,
    "returnedTileCount": 1,
    "tiles": [
      {
        "z": 13,
        "x": 6665,
        "y": 3425,
        "relativePath": "13/6665/3425.kml",
        "url": "https://skylane.cn/api/open/v1/suitable-fly-zone/kml/13/6665/3425.kml?layerKey=geojson_kml_tiles%2Ftile13",
        "downloadUrl": "https://skylane.cn/api/open/v1/suitable-fly-zone/kml/13/6665/3425.kml?layerKey=geojson_kml_tiles%2Ftile13",
        "fileSize": 2507,
        "featureCount": 2,
        "bbox": {
          "minLng": 112.8955078125,
          "minLat": 28.22697003891833,
          "maxLng": 112.939453125,
          "maxLat": 28.265682390146473
        }
      }
    ]
  }
}
```

`tileZoom=13` 是 KML 文件的存储网格级别，不是当前地图必须使用的缩放级别。当 `matchedTileCount > returnedTileCount` 时，应缩小查询范围。

## 6. 按中心点附近查询 KML

```http
GET /api/open/v1/suitable-fly-zone/kml/tiles/nearby
Authorization: Bearer <AuthToken>
```

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `longitude` | number | 是 | WGS84 中心经度 |
| `latitude` | number | 是 | WGS84 中心纬度 |
| `radiusMeters` | number | 是 | 查询半径，建议 `5000` |
| `layerKey` | string | 否 | 不传时使用默认图层 |
| `limit` | integer | 否 | 返回上限，建议 `48` |

```bash
curl \
  -H "Authorization: Bearer ${SKYLANE_API_TOKEN:?missing SKYLANE_API_TOKEN}" \
  'https://skylane.cn/api/open/v1/suitable-fly-zone/kml/tiles/nearby?longitude=112.928&latitude=28.228&radiusMeters=5000&limit=48'
```

## 7. 下载 KML 文件

直接请求查询响应中的 `tiles[].url`，每个文件请求都必须携带 AuthToken：

```bash
curl \
  -H "Authorization: Bearer ${SKYLANE_API_TOKEN:?missing SKYLANE_API_TOKEN}" \
  'https://skylane.cn/api/open/v1/suitable-fly-zone/kml/13/6665/3425.kml?layerKey=geojson_kml_tiles%2Ftile13' \
  --output 3425.kml
```

成功响应：

```http
HTTP/1.1 200 OK
Content-Type: application/vnd.google-earth.kml+xml
Cache-Control: private, max-age=3600
```

KML 处理建议：

1. 按 UTF-8 XML 解析。
2. 读取 `Polygon`、内环和 `LineString`。
3. 坐标为 WGS84；目标地图使用 GCJ-02 时先转换。
4. 使用 `z/x/y` 作为缓存键，建议最多缓存 96 个已解析文件。
5. 单个 KML 加载失败时不要阻塞其他文件。

## 8. 完整调用逻辑

```javascript
const API_BASE = 'https://skylane.cn/api/open/v1/suitable-fly-zone';
const AUTH_TOKEN = process.env.AUTH_TOKEN;

async function apiFetch(url) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${AUTH_TOKEN}` }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

async function refreshSuitableFlyZone({ zoom, bounds }) {
  if (zoom < 4) {
    clearSuitableFlyZoneLayers();
    return;
  }

  if (zoom <= 13) {
    const catalogBody = await (await apiFetch(`${API_BASE}/catalog`)).json();
    const layer = catalogBody.data.layers[0];
    const variant = layer.variants.find(item => item.color === 'current') || layer.variants[0];
    renderAuthenticatedPngTiles(variant.urlTemplate, AUTH_TOKEN);
    clearKmlGraphics();
    return;
  }

  const params = new URLSearchParams({ ...bounds, limit: '48' });
  const result = await (await apiFetch(`${API_BASE}/kml/tiles?${params}`)).json();
  const resources = await Promise.all(
    result.data.tiles.map(async tile => parseKml(await (await apiFetch(tile.url)).text()))
  );
  renderKmlGraphics(resources);
  clearPngTiles();
}
```

示例代码默认运行在服务端。受控联调页面也可以直接执行 `apiFetch`；PNG 需要先通过带 Authorization 的 `fetch` 获取 Blob URL，不能直接把受保护 URL交给不支持自定义 Header 的图片组件。

## 9. 状态码

| HTTP 状态码 | 场景 | 处理建议 |
| --- | --- | --- |
| `200` | 请求成功 | 继续处理目录、PNG 或 KML |
| `400` | 参数缺失或格式错误 | 检查经纬度、范围和 `limit` |
| `401` | AuthToken 缺失或无效 | 检查 Authorization 请求头 |
| `403` | AuthToken 对应服务已到期 | 联系服务方续期 |
| `404` | 图层或瓦片不存在 | 视为空瓦片，不要无限重试 |
| `500` | 服务内部异常 | 记录请求时间和坐标后联系服务方 |

## 10. 接入检查清单

- [ ] 所有请求均访问 `https://skylane.cn/api/open/v1/suitable-fly-zone/**`。
- [ ] 所有请求均携带 `Authorization: Bearer <AuthToken>`。
- [ ] AuthToken 没有出现在 URL 和日志中；正式公开页面没有暴露长期 Token。
- [ ] 启动时读取目录，未硬编码版本和图层目录。
- [ ] `zoom=13` 使用 PNG，`zoom=14` 开始使用 KML。
- [ ] PNG 使用 XYZ 编号，未将 `y` 当成 TMS。
- [ ] WGS84 与目标地图坐标系之间已正确转换。
- [ ] KML 查询设置了合理缓冲区、请求防抖和 `limit`。
- [ ] 已处理 `401`、`403`、`404` 和单瓦片加载失败。

## 11. 大疆飞行区域（前端直连）

沿用现有星球小程序的大疆接口，由插件内 `wx.request` 直接访问，不经过业务后端或订阅网关，不发送 AuthToken，也不受 API 订阅有效期控制。

```http
GET https://flysafe-api.dji.com/api/qep/geo/feedback/areas/in_rectangle?ltlng=112.90&ltlat=28.26&rblng=112.96&rblat=28.20&drone=spark&level=2,6,1,4,3,7,8,10&zones_mode=flysafe_website&country=CN
```

查询矩形使用 **WGS84**，`ltlng/ltlat` 为左上角，`rblng/rblat` 为右下角。插件限制经度 -180～180、纬度 -85～85，每个方向跨度不超过 20 度；更大视野请放大后查询。`drone` 是大疆机型标识，默认 `spark`，应按平台服务的实际机型配置，不能把一个机型的结果视为全部机型结果。

大疆返回原始结构，不是订阅 API 的 `ApiResponse`。插件读取 `data.areas`，兼容原小程序处理的其他区域数组位置。`areas` 保留区域名称、等级、圆心半径、多边形、子区域及生效时间等字段；存在子区域时按子区域实际边界绘制，不把父级搜索半径当作禁飞边界。

```json
{"code":0,"data":{"areas":[]}}
```

插件提供方需配置 `https://flysafe-api.dji.com` 的 request 合法域名并在真机验证。HTTP 失败、业务错误和区域数组缺失均显示“大疆数据不可用”，不会伪装为空区域。该直连实现针对微信小程序；Web 接入需另行确认上游跨域策略。

以上为空结果的结构示例。客户端需要处理 `polygon_points` 的 Ring / Polygon / MultiPolygon 和 `sub_areas`，以及 `lng`、`lat`、`radius` 圆形。坐标转为 GCJ-02 后绘制，半径单位米。

## 12. 临时禁飞与公告

| 接口（以下路径均接在服务地址之后） | 参数 | 用途 |
| --- | --- | --- |
| `GET /temporary-zones` | `page` 从 0 开始，默认 0；`size` 为 1～100，默认 20 | 全国生效中及待生效临时禁飞公告，按创建时间倒序 |
| `GET /temporary-zones/nearby` | `longitude`、`latitude`、`radiusInKilometers` | GCJ-02 中心点附近与搜索范围相交的区域；半径为 (0,300] km，默认 50 |
| `GET /temporary-zones/{id}/announcement` | 已保存禁飞区的 `id` | 公告标题、发布单位、正文、原文地址和附件；不存在返回 404 |

这三类接口都需要同一个订阅 AuthToken。它们读取与星球小程序一致的已保存禁飞区；未发布素材不在结果中。分页返回 `data.content/page/size/totalElements/totalPages`，附近查询返回 `data` 数组。

区域字段：`id/name/type/coordinates/circle/pathDistanceMeters/extra/effectiveFrom/effectiveTo/effectivePeriods/wechatLink/coordinateSystem/announcement`。

- `coordinateSystem` 为 **GCJ-02**，不要再次偏移坐标。
- `POLYGON` / `RECTANGLE` 使用 `coordinates: [{longitude,latitude}, ...]`。
- `CIRCLE` 使用 `circle: {longitude,latitude,radiusMeters}`。
- `PATH` 使用折线 `coordinates` 与向两侧各扩展的 `pathDistanceMeters`；不能直接把米数当作屏幕线宽。
- `extra` 是同一公告下的其他区域，必须完整绘制。
- `effectivePeriods` 为完整时段数组，时间是 Unix **秒**；任意一个时段命中即处于生效中，时段间隙仍可能有下一段待生效，不能把首尾时间合并成连续管制。
- `announcement` 包含 `title/publisher/publishedAt/content/sourceUrl/attachments`。正文已由后端清洗；图片、附件的 `/api/...` 相对地址需加服务站点域名。旧数据无正文时保留 `wechatLink`。

```http
GET /api/open/v1/suitable-fly-zone/temporary-zones/nearby?longitude=112.9388&latitude=28.2282&radiusInKilometers=30
Authorization: Bearer <AuthToken>
```

## 13. 三类图层与订阅规则

标准 / 卫星是底图切换；UOM / 大疆 / 临时禁飞是三个独立覆盖层开关，可以组合开启。插件中没有 VIP、会员图层或签到入口。UOM 与临时禁飞使用现有 API 订阅期限判断访问权限，续期仍在“API 接入管理”完成；大疆由前端直接查询，独立处理请求结果。

所有错误都应可见：接口未部署、鉴权失败、上游不可用、查询截断时提示用户重试或放大；不要将失败展示为“安全可飞”。天气由接入方配置的天气服务提供，不属于订阅空域数据。
