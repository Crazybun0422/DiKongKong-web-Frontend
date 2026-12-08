# 合成大疆

官网首页的「开始合成」进入 `/games/drone-merge/`。这是与 `/games/drone-race/` 并列的 Vite 多页入口，沿用 Web 项目的开发和部署流程。

- 页面：`games/drone-merge/index.html`
- 物理与合成：`src/games/drone-merge/core.mjs`
- 画面和输入：`src/games/drone-merge/main.mjs`
- 样式及图片：`src/games/drone-merge/style.css`、`src/games/drone-merge/assets/`
- 专项检查：`npm run check:drone-merge`
- 开发：`npm run dev` 后访问 `/games/drone-merge/`
- 构建：`npm run build`，页面输出到 `dist/games/drone-merge/index.html`，资源由 Vite 打包到 `dist/assets/`。

每 300 毫秒自动发射一枚最低级博坦 ATOM SE。鼠标、触摸拖动和左右方向键只调整发射横坐标，点击、松手、空格均不发射。暂停、切换到后台或结束本局时停止发射，恢复后不会补发暂停期间的球。

发射初速度按球直径和发射间隔设置，确保前一枚离开发射口后再生成下一枚。正在自由下落、或弹起后离开堆积区的球不会在空中合成；只有当前接触容器，或通过接触的球连到容器时，才允许同级合成。持续接触也会重新检查，避免落地后贴在一起却不合成。碰撞回弹系数为 0.52，合成时增加向上的弹跳。

合成链共 7 级（包含两个结局）：博坦 ATOM SE → DJI Neo → DJI Mini 4 Pro → DJI Air 3S → DJI 大疆 Mavic 3 Pro → UOM → 不予批准。机型顺序仅用于游戏等级。合成按级别判断，同品牌的不同机型不会合成；第 7 级是终点，没有第 8 级。

前五级图片直接复用 `artifacts/aircraft-thumbnails-20261018/1024/` 中对应 slug 的透明 PNG，原样复制到 `src/games/drone-merge/assets/` 并由 Vite 打包，无需依赖本地 artifacts 或后端图片接口。保留原始比例和透明通道，以机型图片为主体，下方显示简短型号。UOM 沿用原 SVG，最终「不予批准」沿用用户提供的原图。图片和标签始终正向显示。

游戏页面只保留分数、自动发射预览、容器和操作按钮；没有右侧介绍、图鉴或终局体验模式。历史最佳保存在当前浏览器，当前局面不跨刷新保存。无需后端接口。
