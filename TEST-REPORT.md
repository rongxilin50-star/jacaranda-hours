# 花影时分 · 光照更新复验

在 Linux x64 的 Chromium 156（WebGL 2，ANGLE SwiftShader）上，通过本地 HTTP 检查 Vite 生产构建。

| 检查项 | 结果 |
| --- | --- |
| 白天、傍晚和夜晚 | 三个时段均实际渲染。白天到傍晚的光向差约 17.5°，确认过渡中太阳高度位于两端之间 |
| 花叶及斑驳光 | 查看白天和傍晚截图。花心、花瓣薄边、叶脉与叶缘采用独立的受光响应，地面光斑和水面高光随光向改变 |
| 阳光开关 | 白天关闭时体积光通道停用，画布截图发生变化，重新开启后恢复。进入夜晚后穿树光关闭且园灯亮起 |
| 独立 HTML | 经 HTTP 加载时只请求自身页面，随后断网并成功关闭阳光 |
| 资源与浏览器 | 无浏览器错误、警告或失败请求 |
| 离线重建 | 从空目录使用随包缓存安装并重建，生成的 dist 与交付 dist 一致 |

[白天](artifacts/sunlight-day.png) · [关闭日光](artifacts/sunlight-off.png) · [傍晚](artifacts/sunlight-dusk.png) · [夜晚](artifacts/sunlight-night.png) · [结构化结果](artifacts/sunlight-results.json)

花叶透射与表面反光为实时着色近似。本轮集中复验光照链路，轮播、全屏等外围功能沿用上一轮验证记录。浏览器直接打开 `file://` 的路径未重新实测。
