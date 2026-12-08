# 适飞区小程序插件接入文档

适用于已有微信小程序，想通过接入适飞区插件，快速在自有小程序为用户提供适飞区查询服务的平台。

文档版本：V0.4 · 更新时间：2026-11-15

插件以低空星球小程序地图首页为基础，提供 UOM 适飞区、大疆区域、临时禁飞与公告，以及地图中心点天气。需要自己实现地图界面时，请使用 [API 接入](./)。

## 1. 接入前需要准备什么

| 准备项 | 接入平台需要完成的事项 |
| --- | --- |
| 微信小程序账号 | 已有可发布的小程序 AppID，具备与实际功能相符的服务类目；使用已有账号即可 |
| 插件使用资格 | 获取提供方正式发布的插件 AppID 和版本，在公众平台“设置 → 第三方服务/第三方设置 → 插件管理”中添加；如需申请，等待提供方通过 |
| API 订阅 | 在“API 接入管理”生成 AuthToken，并填写“绑定小程序 AppID”为接入方 AppID；不同小程序分别配置订阅。微信插件使用资格与数据订阅分别开通 |
| 自动接入校验 | 插件自动读取宿主 AppID，通过 wx.login 临时凭证在现有后端匹配订阅。本平台小程序复用后台已有微信配置；其他接入方在订阅记录中配置其 AppSecret，仅保存在服务端 |
| 定位与隐私 | 宿主申请并配置 `wx.getLocation` 对应接口权限、位置用途和隐私保护指引；用户点击定位后才请求授权 |
| 网络域名 | 宿主配置所选业务服务器的 request 合法域名；宿主沿用原小程序的大疆直连域名 `https://flysafe-api.dji.com`；使用附件下载时配置文件服务 downloadFile 合法域名，公告图片按实际域名完成配置与真机校验 |
| 腾讯地图 | 原生 `map` 用于标准与卫星底图；`mapSubKey` 可传自有腾讯地图 Key。地址搜索需配置此 Key 和 `https://apis.map.qq.com` request 合法域名，或提供自己的 `searchPlaces` 回调；经纬度搜索不需要 Key |
| 天地图 | 保留原版天地图底图，可用 `tiandituKey` 设置自有 Key；通过宿主 `downloadMapTile` 下载原 WMTS 瓦片，按实际请求的天地图域名配置 downloadFile 合法域名 |
| 天气服务 | 按下方示例由宿主 `requestWeather` 执行原小程序 Open-Meteo 直连，与空域订阅独立；在宿主配置 `https://api.open-meteo.com`、`https://historical-forecast-api.open-meteo.com` request 合法域名。商业上线需具备相应授权 |

当前交付为源码开发版，插件 AppID 的开通状态、正式发布版本和真实订阅凭证需由提供方在上线时确认。下文 `YOUR_PLUGIN_APPID` 和 `RELEASED_VERSION` 是需要替换的占位值，不是可用的线上插件。

微信添加与申请流程见[腾讯云官方插件使用指引](https://cloud.tencent.com/document/product/1301/104693)。账号类目和定位接口资格以各小程序微信公众平台当前可申请能力为准。

## 2. 插件提供的界面

- 左上角：复用原小程序的半透明深色空域看板、地址/经纬度搜索和禁飞区公告条。
- 地图操作：定位；图层面板包含“标准地图 / 卫星地图 / 天地图”及 UOM、大疆、临时禁飞三个开关。
- 天气：复用原版天气条、天气场景、分高度风、逐日/逐时表格和风速详情；保留朝霞/晚霞、火烧云指数与分布图、位置和海拔。
- 公告：全国分页列表、全部生效时段、正文、附件、原文链接和地图定位。

没有 VIP 概念，不包含菜单、签到、个人中心、社交、广告和会员购买。订阅过期时展示 API 服务到期，不出现会员购买引导。

## 3. 声明插件

在宿主 `app.json` 中合并以下配置，保留原项目其他配置：

```json
{
  "plugins": {
    "skylane": {
      "version": "RELEASED_VERSION",
      "provider": "YOUR_PLUGIN_APPID"
    }
  },
  "permission": {
    "scope.userLocation": {
      "desc": "用于将适飞区地图定位到您所在的位置，仅在点击定位按钮时获取"
    }
  },
  "requiredPrivateInfos": ["getLocation"]
}
```

`skylane` 是宿主自定义别名，后续 `requirePlugin` 和 `plugin://` 路径需与它一致。正式上线填写已发布的固定版本；`dev` 仅用于插件提供方本地调试。

## 4. 初始化与订阅鉴权

在宿主 `App.onLaunch` 或展示组件之前调用 `init`。无需部署独立网关、填写 gatewayBase 或宿主会话。插件按当前小程序 AppID 自动匹配后台订阅，长期 AuthToken 保留在现有后端，不下发客户端。

```javascript
const plugin = requirePlugin('skylane');

function wxRequest(options) {
  return new Promise((resolve, reject) => {
    wx.request({ ...options, success: resolve, fail: reject });
  });
}

const { apiOrigin: API_ORIGIN } = require('./server-config');
const subscription = plugin.createSubscriptionClient({
  apiOrigin: API_ORIGIN,
  getAppId: () => wx.getAccountInfoSync().miniProgram.appId,
  login: () => new Promise((resolve, reject) => wx.login({timeout:12000,success:resolve,fail:reject})),
  requestHttp: wxRequest
});
const TENCENT_MAP_KEY = 'YOUR_TENCENT_MAP_KEY';

plugin.init({
  center: { longitude: 112.9388, latitude: 28.2282 }, // GCJ-02
  scale: 12,
  drone: 'spark', // 按服务的实际机型配置大疆标识
  mapSubKey: TENCENT_MAP_KEY,
  publicBaseUrl: API_ORIGIN,
  // 此方法在宿主上下文执行；skylane 须与 app.json 中的插件别名一致。
  navigateToPluginPage: ({ page, query }) => {
    if (!['map', 'weather', 'wind', 'glow', 'notices', 'notice-detail'].includes(page)) return Promise.reject(new Error('无效的插件页面'));
    return new Promise((resolve, reject) => wx.navigateTo({
      url: 'plugin://skylane/' + page + query, success: resolve, fail: reject
    }));
  },
  downloadMapTile: options => wx.downloadFile(options),
  request: subscription.request,
  requestDji: url => {
    if (!url.startsWith('https://flysafe-api.dji.com/api/qep/geo/feedback/areas/in_rectangle?')) return Promise.reject(new Error('不支持的大疆接口'));
    return wxRequest({url,method:'GET',timeout:15000});
  },
  // 此回调定义在宿主中，让请求在宿主上下文执行，与原小程序一致。
  requestWeather: url => {
    if (!/^https:\/\/(?:api\.open-meteo\.com\/v1\/(?:forecast|dwd-icon|elevation)|historical-forecast-api\.open-meteo\.com\/v1\/forecast)\?/.test(url)) return Promise.reject(new Error('不支持的天气接口'));
    return wxRequest({ url, method: 'GET', timeout: 12000 });
  },
  requestGlow: subscription.requestGlow,
  downloadGlowFile: options => wx.downloadFile(options),
  reverseGeocode: center => wxRequest({
    url:'https://apis.map.qq.com/ws/geocoder/v1/', method:'GET', timeout:12000,
    data:{key:TENCENT_MAP_KEY,location:center.latitude+','+center.longitude,get_poi:0}
  }).then(response => {
    if(response.statusCode!==200 || response.data.status!==0) throw new Error('位置名称获取失败');
    return response.data.result;
  }),
  getLocation: () => new Promise((resolve, reject) => {
    wx.requirePrivacyAuthorize({
      success: () => wx.getLocation({ type: 'gcj02', success: resolve, fail: reject }),
      fail: reject
    });
  })
});
```

`request` 只负责 UOM、临时禁飞与公告的订阅 API，返回与 `wx.request` 成功回调相同的 `{statusCode, data}`，不要提前拆掉 `ApiResponse` 外层。JSON 保留对象、KML 保留字符串、PNG 保留 ArrayBuffer；图片数据不能 JSON 序列化。网络失败应 reject；401 / 403 应保留状态码。

大疆通过宿主 `requestDji` 回调中的 `wx.request` 直接访问 `https://flysafe-api.dji.com/api/qep/geo/feedback/areas/in_rectangle`，沿用原小程序参数，不调用上述 `request`，不经过业务后端/订阅网关，不携带 AuthToken 或宿主会话。

自动接入先调用现有后端的 `POST /api/open/v1/plugin/session`，用当前 AppID 和宿主 wx.login code 校验身份，匹配唯一有效订阅，返回最长 10 分钟的短时凭证。之后直接读取原 `/api/open/v1/suitable-fly-zone/**`，保留原长期 Token API 的兼容性。短时凭证仅在内存缓存，401 时自动更新一次；未绑定、到期或绑定冲突会明确报错。不会创建原小程序个人账号或要求个人 VIP。

### 开发与生产服务器切换

源码工程统一配置在 `miniprogram/server-config.js`，默认 `SERVER_ENV = 'development'`，使用与原小程序相同的开发服务器 `https://kylee-suborbital-herta.ngrok-free.dev`。上线时将 `SERVER_ENV` 改成 `'production'`，重新编译宿主后直接使用 `https://skylane.cn`。开发和生产服务器都需包含插件自动接入的后端代码。

宿主传入的 `publicBaseUrl`、位置查询需要的腾讯 Key 配置接口、公告相对资源地址、朝晚霞图片和订阅接口共用该环境。自有宿主请复制该配置文件或从自己的配置系统传入同一业务服务器，不能混用开发与生产数据库。大疆、Open-Meteo 和天地图仍走原各自服务。

后台保存 AppID 绑定后，插件自动读取对应订阅。AppID 本身不是密钥，因此先以宿主 wx.login code 完成微信校验，不公开按 AppID 查询长期 Token 的接口。本平台宿主沿用后台已有 WEAPP_APPID / WEAPP_SECRET 配置，无需重复填写；其他宿主的 AppSecret 在接入记录中维护，管理接口仅返回是否已配置，不回传明文，变更绑定时自动清除旧密钥。

### Token 与接入方 AppID 绑定

同一个插件可被多个小程序安装。每个客户订阅可绑定一个接入方 AppID（不是插件提供方 AppID），绑定操作不重新生成 Token。已绑定的订阅请求必须同时带 `Authorization` 与 `X-Mini-Program-AppId`；缺少或不匹配返回 403，`data.code` 为 `MINI_PROGRAM_APP_ID_MISMATCH`，区别于订阅到期。目录、PNG、KML、临时禁飞及公告均执行相同校验。

未绑定的旧订阅保持原 API 兼容。后台编辑传空字符串可解除绑定；旧管理客户端未传该字段时保留原绑定。单实例编辑立即清除鉴权缓存；多实例服务各自缓存最长 30 秒，变更时应同步刷新其他实例缓存。

短时凭证每次请求都读取当前订阅并校验签名、有效期和 AppID；解除绑定、变更服务 Key、到期会阻止后续读取。普通长期 Token 的缓存策略保持原样。

天气仍由宿主 requestWeather 直连原 Open-Meteo 服务，与订阅会话独立。已有商业天气服务可覆盖该回调，服务端商业 Key 不进入小程序。

### 朝晚霞与完整天气页

天气、风速详情、火烧云分布图均为独立页面，采用原版微信原生导航栏；天气页标题为“星球气象”。状态栏、返回键及胶囊由微信处理，不再在全屏地图组件内绘制天气导航。保留原导航主题颜色、模板、样式及图标，去掉个人 VIP 日期限制与购买入口。

普通天气和海拔由宿主 `requestWeather` 访问原 Open-Meteo 接口；`reverseGeocode` 接收 GCJ-02 中心点，返回腾讯逆地理编码结果。调试宿主未填写 Key 时沿用原小程序公开地图配置；其他接入方应配置自己的 Key。

`requestGlow({endpoint,data})` 使用相同短时订阅会话直接读取既有 `/api/weather/glow/grid`、`/api/weather/glow/point`。有效绑定订阅可查看明后天，无个人 VIP 要求；原小程序个人会员规则不变，没有另建预测接口。

火烧云图片沿用原短时签名 URL，最长一小时且不超过订阅到期边界，不包含长期 Token。宿主配置所选业务服务器的 downloadFile 合法域名，自有站点同步修改 `publicBaseUrl`。`downloadGlowFile` 透传 wx.downloadFile 参数并返回可取消任务。修改 AppID 绑定不会即时撤销已签发的图片链接，链接在签名到期前仍有效。分享路由由宿主配置 `weatherSharePath`。

## 5. 嵌入地图或打开插件页

宿主页面 JSON：

```json
{
  "usingComponents": { "airspace-map": "plugin://skylane/airspace-map" },
  "navigationStyle": "custom",
  "disableScroll": true
}
```

宿主 WXML：

```xml
<airspace-map height="100vh" bind:ready="onMapReady" bind:error="onMapError" />
```

或在初始化后直接打开插件提供的页面：

```javascript
wx.navigateTo({ url: 'plugin://skylane/map' });
```

组件 `height` 默认 `100vh`，最小高度 480px，适合全屏或高度足够的容器。所有布局使用 px、百分比和视口单位，支持手机及宽窗口。定位失败时用户仍可拖动地图查询。

## 6. 参数与事件

| 配置 | 类型 | 说明 |
| --- | --- | --- |
| `request` | 函数，必填 | 仅 UOM、临时禁飞及公告；接收 `{path,data,responseType}`，返回 Promise `<{statusCode,data}>` |
| `getLocation` | 函数 | 用户点击定位时调用，返回 GCJ-02 `{longitude,latitude}`；由宿主处理隐私授权 |
| `requestWeather` | 函数 | 按示例在宿主定义，接收 Open-Meteo 格式 URL，返回 Promise `<{statusCode,data}>`；保持宿主直连的执行上下文，不依赖空域订阅。省略时为插件内部直连 |
| `requestGlow` | 函数 | 接收 `{endpoint,data}`，返回原火烧云 HTTP `{statusCode,data}`；自动使用短时订阅凭证直读 grid/point，保留状态码与 reason |
| `reverseGeocode` | 函数 | 接收 GCJ-02 `{latitude,longitude}`，返回含 `formatted_addresses.recommend` 或 `address` 的位置结果 |
| `downloadGlowFile` | 函数 | 在宿主上下文下载火烧云签名图片，透传 wx.downloadFile 参数并返回任务 |
| `weatherSharePath` | 字符串，可选 | 宿主天气分享承接页路径 |
| `openDocument` | 函数，可选 | 接收 `{url,name}`，宿主下载并打开附件；未配置则复制附件链接 |
| `center` | 对象 | 初始 GCJ-02 中心点，默认长沙；不会自动读取用户位置 |
| `scale` | 数字 | 初始缩放 3～18，默认 12 |
| `requestDji` | 函数 | 宿主直接请求原大疆 URL，返回 wx.request 响应；不携带订阅凭证 |
| `drone` | 字符串 | 大疆机型标识，默认 spark |
| `droneLabel` | 字符串 | 看板显示的机型名称，默认 DJI Spark；其他机型需与 `drone` 一致 |
| `mapSubKey` | 字符串 | 可选的腾讯地图小程序 Key |
| `searchPlaces` | 函数，可选 | 接收 `(keyword, centerGCJ02)`，返回地点数组 `{id,title,address,location:{lat,lng}}`；配置后使用该宿主搜索服务 |
| `publicBaseUrl` | 字符串 | 公告资源与火烧云签名图片的站点，默认 `https://skylane.cn` |

组件 `ready` 事件携带 `{center,scale}`，表示本轮可视区域查询完成；各层结果以看板显示为准。`error` 事件携带 `{layer,message,statusCode}`，`layer` 为 `uom/dji/temporary`。

## 7. 图层数据与错误处理

UOM、临时禁飞与公告共用订阅 AuthToken 和原有订阅到期规则，无额外 VIP 判断。大疆前端直连，订阅到期不影响其独立查询。UOM 小于 4 级不加载，4～13 级使用 PNG，14 级起使用 KML。KML 多边形内孔保持透明；大疆数据从 WGS84 转换，临时禁飞数据已为 GCJ-02。

大疆查询单方向范围超过 20 度时提示放大。临时禁飞沿用原组件的视野计算与缓存缓冲，订阅附近查询支持最大 300 km 半径。请求失败、数据缺失或图层关闭均不会显示成“安全可飞”。临时禁飞保留分段生效时段和全部附加区域。

| 状态 | 排查方式 |
| --- | --- |
| 插件未找到 / 无权限 | 核对 provider、已发布版本、宿主是否已添加并获准 |
| 未初始化 | 在地图组件挂载前调用 `init` |
| 401 | 短时会话失效会自动更新一次；仍失败时核对当前环境的微信身份校验配置 |
| 403 | 检查订阅有效期，通过原“API 接入管理”续期 |
| 临时禁飞接口 404 | 部署包含临时禁飞订阅路径的后端代码；不能当作空区域 |
| 大疆数据不可用 | 保留示例中的宿主 requestDji 回调，沿用原小程序域名与请求上下文；检查网络和大疆响应；不走订阅网关 |
| PNG 瓦片 404 | 当前瓦片无数据，插件跳过；其他错误会提示 |
| 当前小程序尚未绑定 API 订阅 | 核对所选开发/生产环境中的绑定记录和当前宿主 AppID |
| 后台缺少当前小程序的微信校验配置 | 本平台宿主复用已有微信配置；其他宿主在订阅记录中配置自己的 AppSecret |
| 当前服务器尚未更新插件自动接入接口 | 重新编译、启动现有开发后端，使 POST /api/open/v1/plugin/session 生效 |
| 403 / AppID 与订阅绑定不一致 | 核对接入方 AppID、后台订阅绑定和宿主请求头；不要填写插件提供方 AppID |
| 天气请求域名未配置 | 先确认已传入示例中的宿主 `requestWeather`，再核对宿主的两个 Open-Meteo 域名；不要把宿主与插件请求上下文混为一谈 |
| 天气请求超时 / 502 | 检查设备到天气上游的网络；自有适配器另查天气服务和网关状态；与空域订阅凭证无关 |
| 模拟器可用、真机失败 | 检查 HTTPS 合法域名、定位权限、隐私指引及微信基础库 |

## 8. 联调与上线

1. 提供方确认现有 UOM 及临时禁飞订阅路径可用、宿主沿用原小程序的大疆直连请求，再发布微信插件版本，并确认消费者可以添加。
2. 接入方开通现有 API 订阅并绑定 AppID；本平台小程序复用已有微信配置，其他小程序的校验密钥仅配在后台订阅记录。
3. 配置合法域名、宿主登录、定位隐私及天气适配器，再填写正式 provider/version。
4. 在开发者工具与真机分别验证标准/卫星/天地图切换、三个独立开关、定位同意与拒绝、天气详情、公告分页和附件。
5. 验证 401、403、弱网、快速拖图、后台切换及 13/14 级边界，确保没有旧区域残留。
6. 接入方提交自己的小程序审核并发布；插件更新由接入方显式升级版本后验证。

代码交付包含 plugin/ 和宿主 miniprogram/。examples/server/proxy.mjs 仅保留为已有服务端转发客户的兼容示例，默认接入不依赖、不启动该服务。
