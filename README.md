# ❄︎ SnowPals（雪地萌友）

跨平台、轻量级的冬日圣诞桌面覆盖层：三层飘雪、窗口与 Dock/任务栏积雪、手滚雪球堆雪人，还有 6 位原创小动物伙伴在你的程序坞与窗口上打雪仗、堆雪人。

*A lightweight, cross-platform cozy winter desktop overlay built with Tauri 2 + TypeScript Canvas: layered snowfall, snow piles on windows & Dock/taskbar, interactive snowballs & snowmen, and 6 redesigned winter critters having snowball fights.*

<!-- ![demo](docs/demo.gif) -->

---

## ✨ 特性 / Features

- **三层景深飘雪 & 物理积雪**：雪花在窗口顶部、macOS Dock、Windows 任务栏和屏幕底部自然堆积；被前方窗口遮挡的部分不会积雪；快速拖动窗口会把顶部积雪震落。
- **手玩雪球 & 堆雪人**：鼠标横向划过积雪就能滚出雪球，按住可拖拽抛掷；**3 颗雪球叠放**自动合成戴红围巾、插胡萝卜鼻子的小雪人；平时完全点击穿透，不干扰正常工作。
- **6 位冬日小动物伙伴**（零图片资源，Canvas 程序化绘制）：

| 伙伴 | 性格与专属动作 |
|---|---|
| 🐧 **小企鹅 Pip** | 戴红毛线帽，喜欢趴下**滑肚皮**沿积雪溜一段 |
| 🐰 **雪兔 Mochi** | 一蹦一跳，会**钻进雪堆**只露粉色长耳朵，过一会儿从别处冒出来 |
| 🦊 **小狐狸 Kit** | 戴绿围巾，会**头朝下扎雪捕猎**，拔出来时满脸是雪 |
| 🐻‍❄️ **北极熊崽 Bao** | 戴蓝围巾，力气最大，喜欢**滚雪球**并主导合作堆雪人 |
| 🦉 **雪鸮 Hoot** | 在窗口顶部之间**飞来飞去停靠**，落地时把积雪扇起一阵雪沫 |
| 🦌 **小驯鹿 Rudy** | 鼻头微微发红光，踩进深雪时会**打喷嚏**闪亮鼻头 |

- **热闹互动**：小动物之间会自发**打雪仗**、**合作堆雪人**、相遇打招呼冒爱心；你可以把它们抓起来甩着玩，或者用雪球砸它们——它们会朝你的鼠标扔雪球**回击**！
- **极简轻量**：没有彩灯、没有复杂设置面板，全部功能收敛在系统托盘菜单（暂停、小/中/大雪、小动物开关、清除积雪、开机自启、退出）；完全离线，零联网请求。

---

## 📦 下载安装 / Download

前往 [Releases](https://github.com/xpfyg/snowpals/releases) 下载对应平台安装包：

| 平台 | 安装包 | 说明 |
|---|---|---|
| **macOS** (10.15+, Apple Silicon & Intel) | `SnowPals-macos-universal.dmg` | 拖入 Applications 打开 |
| **Windows** (x64) | `SnowPals-x64-setup.exe` / `SnowPals-x64.msi` | 双击安装 |
| **Linux** (amd64 / arm64) | `SnowPals-linux-amd64.deb` / `.AppImage` | X11 支持窗口积雪；Wayland 仅支持飘雪、底部积雪与小动物 |

### 首次打开安全提示 / First-Open Notes

- **macOS**（若未签名公证）：右键打开，或在终端执行：
  ```sh
  xattr -cr /Applications/SnowPals.app && open /Applications/SnowPals.app
  ```
- **Windows**：SmartScreen 提示时点击「更多信息 → 仍要运行（More info → Run anyway）」。
- **测试说明**：本应用主要在 macOS（Apple Silicon）上完成了实机测试；Windows 与 Linux 安装包由 GitHub Actions 自动构建并通过编译校验，欢迎反馈实机体验。

---

## 🛠️ 从源码构建 / Build from Source

需要 Node.js 22+ 与 Rust stable 工具链（Linux 还需安装 `libwebkit2gtk-4.1-dev`、`libayatana-appindicator3-dev` 等 Tauri 2 依赖）：

```sh
npm ci
npm run build
npm test
npm run tauri dev          # 开发运行
npm run tauri build        # 本地打包
```

---

## 📜 协议与鸣谢 / License & Credits

- 基于 [MIT License](LICENSE) 开源。
- 创意与平台检测思路参考了 [SnowTale](https://github.com/zeyu-snowtale/SnowTale) 与 [WINTER_IS_COMING](https://github.com/yike-shi/WINTER_IS_COMING)。
