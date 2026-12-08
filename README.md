# Jacaranda Hours · 花影时分

从一株蓝花楹下望向悉尼港。固定视点依次经过草坪、紫色长椅、港湾、歌剧院和海港大桥。场景采用原创程序化几何和材质，地标与街区按构图需要重新布置。

## 打开作品

- **直接打开** `dist/standalone.html`。这个单文件包含 JavaScript、CSS、界面图标和 Three.js，可离线运行。使用支持 WebGL 2 的桌面或移动浏览器。
- **通过本地 HTTP 打开**。在项目根目录运行 `python3 -m http.server 3000 --directory dist`，访问 `http://localhost:3000/`。静态部署时将 `dist/` 内的文件一起上传。

通过本地 HTTP 打开时，可在地址后加 `?view=dusk`，直接从暮色开始。

### 操作

| 操作 | 效果 |
| --- | --- |
| 白天、傍晚、夜晚 | 平滑改变天空、水色、环境光和局部灯光 |
| 自动轮播 | 每 16 秒场景时间切到下一时段 |
| 暂停 / 继续 | 冻结或恢复风、水波、船只、粒子和自动轮播 |
| 阳光 | 开关穿冠光以及受阳光驱动的草地、花簇、长椅斑驳光。白天与傍晚的光向随时段过渡而变化 |
| 精细 | 在两种彩色字符尺度之间切换 |
| 纯享 / Esc | 隐藏界面并放大场景，再用 Esc 或退出按钮返回 |
| 全屏 | 进入或退出浏览器全屏 |
| 点击水面或草地 | 产生局部涟漪或短暂阵风 |

如果系统首选减少动态效果，场景启动时暂停。各时段及阳光仍可手动切换。页面无小时钟。

## 修改与构建

使用 Node.js 22.12+ 或 24。项目采用 Vite、原生 JavaScript、Three.js、WebGL 2 和 GLSL。

```sh
# 在 Linux x64（glibc）使用随包提供的 npm 缓存安装，网络可断开
npm ci --offline --cache ./vendor/npm-cache

npm run dev
npm run build
npm run preview -- --port 3000
```

`npm run build` 会生成多文件生产入口和可直接打开的单文件入口。Linux x64（glibc）已从空依赖目录完成离线安装并重新构建。其他宿主可直接打开已构建的 HTML。如需重新构建，按 `package-lock.json` 用 `npm ci` 安装对应平台依赖。

## 源码与复验

| 路径 | 内容 |
| --- | --- |
| `src/harbour.js` | 歌剧院曲面壳体、街区窗灯和行人、桥梁、船只与尾波 |
| `src/garden.js` | 连续变径枝干、花叶、草叶、斑驳光、长椅、园灯和飘落花瓣 |
| `src/atmosphere.js` | 三时段调色、天空、反射缓冲、水浪、涟漪与海鸥 |
| `src/volume.js`、`src/light-field.js` | 读取场景深度与太阳阴影的半分辨率体积光，和植被共用风场及光照空间范围 |
| `src/print.js` | 本地生成的字符图集、多尺度 GLSL 字符化 |
| `src/main.js` | 固定相机、UI、时间推进、阴影及反射更新、分辨率调节 |
| `checks/`、`artifacts/` | Chromium 自动化、时段截图和实测记录 |

启动本地预览后运行 `npm test`。单独复验光照调整可运行 `node checks/sunlight.mjs`。脚本默认使用 `/usr/bin/chromium` 测试 `http://127.0.0.1:3000`。可通过 `CHROMIUM` 和 `TEST_URL` 环境变量替换。阶段截图用 `node checks/stages.mjs` 生成。细节与覆盖范围见 [测试报告](TEST-REPORT.md)。

## GitHub Pages

`main` 存放源码。`gh-pages` 存放由 `npm run build` 生成的站点文件。源码仓库可用 `npm ci` 安装依赖。离线 npm 缓存随独立下载包提供。
