# 第三方声明 · Third-party notices

本仓库公开 BeeBeeDoing 应用层源码，保留下列上游声明。源码包不含桌面运行时、上游整套软件或账号资料。

This repository distributes BeeBeeDoing application source. It preserves these upstream notices without bundling desktop runtimes, third-party applications or account data.

| 组件 / Component | 用途 / Role | 许可原文 / Notice |
| --- | --- | --- |
| Electron | 运行桌面应用，由 npm 单独安装 / Desktop runtime installed separately | [Electron contributors and GitHub](third-party/Electron-LICENSE) |
| DeepSeek Harness | 项目沿用其设计，可选适配器 / Project heritage and optional adapter | [DeepSeek](third-party/DeepSeek-MIT.txt) |
| infinite-canvas | 外部画布接口 / Optional canvas integration | [basketikun](third-party/infinite-canvas-MIT.txt) |

若另行打包 Electron，请同时保留所用版本自带的 Chromium 和其他组件声明。外接画布、工具、模型客户端与服务均需另行取得并遵循其提供方条款。

When shipping an Electron binary, retain its bundled Chromium and other component notices. External canvas builds, tools, model clients and services are provided separately under their own terms.
