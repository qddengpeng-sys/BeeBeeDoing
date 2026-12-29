<p align="center"><img src="src/media/bee-mark-256.png" width="72" height="72" alt="BeeBeeDoing"></p>

# BeeBeeDoing · An AI workspace for designers

[简体中文](README.md) · English　｜　[Download source](https://github.com/qddengpeng-sys/BeeBeeDoing/archive/refs/heads/main.zip) · [Share feedback](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=feedback.yml) · [Company website](https://www.do-designer.cn/)

**Which chat has the latest version of that page?** BeeBeeDoing keeps your brief, reference images and deliverables in one design project. Open the conversation that produced a file to find it again before the next revision.

> **0.5.3 source preview** · For designers and developers comfortable running a desktop app from source. No public installer yet. Try the document demo without installing the app or signing in to an AI service.

## Try a small project

A bookstore wants to promote its reading group on a new homepage. Use one brief to prepare three editable files for the client, project lead and review meeting.

Extract the source archive. From the project root, use Node.js 22.12 or newer to run the following command.

```sh
node examples/brief.cjs
```

Open the `demo-output-…` folder printed in the terminal. Each run creates a new directory and works offline.

| File | What to do with it |
| --- | --- |
| `brief.docx` | Get client approval on the page goal and button copy |
| `checklist.xlsx` | Assign owners for cover rights, copy and testing |
| `review.pptx` | Walk the team through two editable slides |

Copy the [demo](examples/brief.cjs) to try your own fictional brief. Keep real client data out of public commits.

## Run the desktop app

Install Node.js and npm. From the project root, run the commands below. The first step downloads Electron.

```sh
npm install
npm start
```

1. Open the local workspace. Create a project called Tidal Books and attach a reference image you can share.
2. Configure a provider in the connection settings. Review what will be sent and check your quota.
3. Start a chat and ask for “a one-page HTML sign-up form for a bookstore reading group with a date, group size and reservation button.” Check the file card under the reply. Return to the project and try finding it again.

![Channel selector in the 0.5.3 private beta with Codex, WorkBuddy and Doubao](assets/channels.png)

*Private beta screenshot. Model availability and usage limits depend on your provider.*

| Feature | Included in this source edition |
| --- | --- |
| Projects, calendar, assets and lightweight board | Local workspace without a BeeBeeDoing account |
| Codex, WorkBuddy and custom API | Adapters included. Bring your own client or service and account |
| Doubao | Sign in, send and read replies on the official webpage. No automatic forwarding or reply import |
| HTML, documents and slides | File delivery and local exports depend on the task and provider |
| Infinite canvas and standalone design tools | Integration code only. External components are not bundled |

The default provider adapters work without the private beta runtime archive. The experimental [DeepSeek Harness adapter](src/engine.cjs) uses `BEEBEEDOING_ENGINE=dsh` and requires separate compatible dependencies. Those dependencies are not bundled or tested here.

## Where did you get stuck?

[Share feedback](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=feedback.yml) · [Report a bug](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=bug.yml) · [Suggest a feature](https://github.com/qddengpeng-sys/BeeBeeDoing/issues/new?template=idea.yml)

One sentence is enough. For example, “I found the page but couldn’t tell which version the client approved.” Leave client files, account details and full transcripts out of public reports.

Run `node --test --test-concurrency=1` offline to check simulated provider interactions, file delivery and web entry points. Live accounts and native desktop behavior on each platform still need testing.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Data and connections](PRIVACY.md) · [Private security reports](SECURITY.md)

---

## The design company behind BeeBeeDoing

We’re **青岛得悟品牌设计有限公司**, a design company based in Qingdao, China. We build brand identities, custom websites and AI tools for businesses.

When a client asks for a website revision, three questions come up again and again. Which copy did they approve? Which reference image did we use? And which conversation has the latest HTML file?

We built BeeBeeDoing to keep the brief, reference images and deliverables together in one project. When it’s time to revise a page, you can find the file in the conversation where it was delivered.

### Work with us

**AIFDE services · AI implementation for businesses**  
Does your team collect the same details, check specifications and prepare a quote for every new request? We can help you decide where AI can save time, where your team needs to make the call and how to turn that process into a tool you can use every day.

We also offer **brand identity design, custom websites, AI development, logo design and brochure design**.

[Visit our website](https://www.do-designer.cn/) · [Discuss a project](mailto:dp-zero@qq.com?subject=BeeBeeDoing%20%7C%20GitHub%20%7C%20Project%20inquiry)

WeChat `do-designer` · Email [dp-zero@qq.com](mailto:dp-zero@qq.com) · Xiaohongshu **得悟设计**

**Contact us on WeChat**

<img src="assets/wechat.png" alt="Business WeChat QR code for do-designer" width="188" height="188">

Scan the code to add us on WeChat. Mention GitHub and tell us a little about your project.

---

© 2026 青岛得悟品牌设计有限公司 · [MIT](LICENSE) · [版权与品牌 / Brand](COPYRIGHT.md) · [第三方声明 / Notices](THIRD_PARTY_NOTICES.md)
