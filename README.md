<p align="center"><img src="src/media/bee-mark-256.png" width="72" height="72" alt="BeeBeeDoing"></p>

# BeeBeeDoing · 得悟 AI 工作台

简体中文 · [English](README.en.md)　｜　[下载源码](https://github.com/qddengpeng-sys/BeeBeeDoing/archive/refs/heads/main.zip) · [体验反馈](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=feedback.yml) · [得悟官网](https://www.do-designer.cn/)

**上次改的那版网页，在哪次对话里？** BeeBeeDoing 把客户需求、参考图和交付文件放进同一个设计项目。回到当时的对话，就能查看那一轮生成的文件，再接着修改。

> **0.5.3 源码体验版** · 适合愿意从源码运行桌面应用的设计师与开发者。下载的是源码，尚未提供公开安装包。只体验文档交付时，无需安装桌面应用或登录 AI 账号。

## 先试一个小项目

假设一家书店要在新首页推广读书会。从同一份需求出发，分别为客户、项目负责人和评审会准备材料。

下载并解压源码。在项目根目录打开终端，使用 Node.js 22.12 或更高版本运行以下命令。

```sh
node examples/brief.cjs
```

打开终端提示的 `demo-output-…` 文件夹。每次运行都会创建新目录，三份示例可离线生成。

| 文件 | 拿来做什么 |
| --- | --- |
| `brief.docx` | 把首页目标和按钮文案发给客户确认 |
| `checklist.xlsx` | 给图片授权、文案和报名测试分配负责人 |
| `review.pptx` | 用两页可编辑的演示稿和团队过一遍方案 |

想试自己的需求？可以复制并修改[示例](examples/brief.cjs)中的虚构文案。请勿把客户资料提交到公开仓库。

## 启动桌面工作台

先准备 Node.js 与 npm。在项目根目录执行，第一步需要联网下载 Electron。

```sh
npm install
npm start
```

1. 进入独立的本机空间。新建「潮汐书店」项目，加入一张可公开的参考图。
2. 在「连接与用量」中配置自己已有的渠道。核对发送范围与可能使用的额度。
3. 新建对话，试试「给潮汐书店做一页读书会报名 HTML，包括日期、人数和预约按钮」。生成文件后，在这条回复下检查交付卡片，试着回到项目里再次找到它。

![0.5.3 内测界面的渠道选择示例，显示 Codex、WorkBuddy 和豆包工作](assets/channels.png)

*内测界面示例。可用模型和额度取决于你连接的服务。*

| 功能 | 本次公开范围 |
| --- | --- |
| 项目、日程、资源、轻量画板 | 使用本机空间，无需注册得悟账号 |
| Codex、WorkBuddy、自定义 API | 提供连接代码，需自备对应客户端或服务及账号 |
| 豆包工作 | 在官方网页登录、发送和查看回复，不自动代发或回传结果 |
| HTML、文档与演示稿 | 支持交付文件与本地导出。结果取决于渠道和任务 |
| 无限画布、独立设计工具箱 | 仅含接口，未附外部组件 |

默认直接使用渠道适配器，不依赖内测版的引擎文件。开发者可阅读 [DeepSeek Harness 实验性适配器](src/engine.cjs)，仅在具备兼容依赖时使用 `BEEBEEDOING_ENGINE=dsh`。本仓库未捆绑或验证这组外部依赖。

## 哪一步最想改？

[写一条体验反馈](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=feedback.yml) · [报告故障](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=bug.yml) · [提出功能建议](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=idea.yml)

只写一句也可以。比如「我找到了上次做的网页，但看不出哪份是客户确认的版本」。请勿在公开反馈中附上客户原稿、账号或完整聊天记录。

运行 `node --test --test-concurrency=1` 可离线测试。覆盖模拟渠道、文件交付与网页入口，真实账号服务及各平台桌面体验仍需实测。

[参与开发](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [资料与外部连接](PRIVACY.md) · [私下报告安全问题](SECURITY.md)

---

## BeeBeeDoing 背后的设计公司

我们是**青岛得悟品牌设计有限公司**。我们做品牌设计，也为企业定制网站、开发 AI 工具。

每次客户提出网站改稿，我们都会遇到几个熟悉的问题。客户确认的是哪版文案？页面用的是哪张参考图？最新的 HTML 文件又在哪次对话里？

BeeBeeDoing 就从这样的日常工作中诞生。我们把需求、参考图和交付文件放在同一个项目里。下次改稿时，从对应的对话就能找到上次交付的文件。

### 与得悟合作

**AIFDE 服务 · 企业 AI 落地**  
如果团队每次收到新需求，都要重新整理资料、核对规格、制作报价单，可以从这一段流程开始。我们和你一起梳理哪些步骤适合交给 AI，哪些判断需要团队把关，再把它做成可重复使用的工具。

我们也承接**品牌设计、网站定制、AI 开发、Logo 设计和画册设计**。

[访问得悟官网](https://www.do-designer.cn/) · [邮件咨询合作](mailto:dp-zero@qq.com?subject=BeeBeeDoing%20%7C%20GitHub%20%7C%20%E5%90%88%E4%BD%9C%E5%92%A8%E8%AF%A2)

商务微信 `do-designer`　·　商务邮箱 [dp-zero@qq.com](mailto:dp-zero@qq.com)　·　小红书搜索「得悟设计」

**微信扫码联系得悟**

<img src="assets/wechat.png" alt="青岛得悟品牌设计有限公司商务微信 do-designer" width="188" height="188">

添加时可备注「GitHub + 想咨询的项目」，方便我们了解你的需求。

---

© 2026 青岛得悟品牌设计有限公司 · [MIT](LICENSE) · [版权与品牌 / Brand](COPYRIGHT.md) · [第三方声明 / Notices](THIRD_PARTY_NOTICES.md)
