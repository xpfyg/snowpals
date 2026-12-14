# ❄︎ SnowPals（雪地萌友）

跨平台、轻量级的冬日圣诞桌面覆盖层：三层飘雪、窗口与 Dock/任务栏积雪、圣诞树、圣诞老人驯鹿雪橇空投礼盒、4 款涂装铲雪车、手滚雪球堆雪人，还有 **14 位原创小动物/圣诞伙伴**在你的程序坞与窗口上**堆雪球打雪仗**、拆盲盒礼盒、撑降落伞飘落。

*A lightweight, cross-platform cozy winter desktop overlay built with Tauri 2 + TypeScript Canvas (~3.5 MiB app): layered snowfall, snow piles on windows & Dock/taskbar, interactive Christmas trees, gift-box critter unboxing, Santa sleigh flybys, 4-livery snowplows, snowballs/snowmen, and 14 winter critters.*

---

## ✨ 特性 / Features

- **三层景深飘雪 & 物理积雪**：雪花在窗口顶部、macOS Dock、Windows 任务栏和屏幕底部自然堆积；自动过滤隐藏后台进程与全屏窗口，拖动窗口会震落顶部积雪。
- **圣诞树 & 互动盲盒礼盒**：
  - 两棵带闪烁彩球与金色五角星的**圣诞树**默认立在 Dock 两端，支持**自由拖拽**放到任意窗口顶；单击摇雪掉礼盒，三连击释放极光星愿光环 + 礼盒雨；挂满 6 个礼盒后长大爆发抖落一地礼盒！
  - **圣诞老人驯鹿雪橇**定期飞过夜空（也可托盘一键召唤）撒下带降落伞的礼盒；默认模式下小动物拆开礼盒会**直接触发趣味互动**（端起热可可、踩小雪橇滑行、挥舞仙女棒、吃姜饼干、放雪球炮/烟花等）；也可在托盘开启「🃏 礼物互动道具卡」，收集道具卡手动单击或拖拽投放！
- **4 款涂装圣诞铲雪车**：经典工程黄、圣诞红礼盒快车、姜饼糖果车、冰晶雪橇铲；积雪较满自动出车或托盘一键召唤，经过小动物时它们会蹦起来躲避，驶出 Dock/窗口边缘伴随瀑布散雪俯冲坠落。
- **14 位冬日小动物与圣诞伙伴**（零图片资源，Canvas 绘本风程序化绘制）：

| 伙伴 | 专属动作 | 伙伴 | 专属动作 |
|---|---|---|---|
| 🐧 **小企鹅 Pip** | 戴红毛线帽，趴下高速**滑肚皮** | 🐶 **圣诞柴犬** | 戴圣诞帽，刨雪踢出雪球 |
| 🐰 **雪兔 Mochi** | 垂耳蹦跳，**钻进雪堆**只露粉耳朵 | 🍪 **姜饼人** | 360° 后空翻跳跃撒金星 |
| 🦊 **小狐狸 Kit** | **头朝下扎雪捕猎**，满脸是雪 | 🧝 **圣诞小精灵** | 挥舞金色星杖施法堆雪 |
| 🐻‍❄️ **北极熊崽 Bao** | 滚大雪球、主导合作堆雪人 | 🐱 **围巾三花猫** | 腾空扑抓飘落的雪花 |
| 🦉 **雪鸮 Hoot** | 在窗口顶部和 Dock 间**振翅飞跃** | 🐈‍⬛ **燕尾奶牛猫** | 扭屁股蓄力飞扑撒星光 |
| 🦌 **小驯鹿 Rudy** | 发光红鼻子，踩深雪会打喷嚏 | 🐕 **垂耳小奶狗** | 戴红白耳罩欢快奔跳抖雪 |
| 🦭 **白海豹宝宝** | 拍着鳍在雪地上弹跳滑行 | ⛄ **礼帽小雪宝** | 吸雪变大一圈再爆出雪沫 |

- **丰富互动玩法**：
  - **自主滚雪球、堆雪人与循环互动**：小动物会偶尔滚雪球、独自或合作堆雪人，并设有总数量上限（雪人达上限后会由小动物调皮推倒，雪球达上限后会慢慢融化，依次循环不拥挤），也会伸懒腰、仰头接雪花、抛接小雪团或随音乐轻摇摆。
  - **堆雪球打雪仗**：小动物会偶尔在脚边堆出雪球弹药堆 + 迷你雪墙掩体打一场雪仗，或变出**红金雪球大炮**轰击！
  - **高抛降落伞 & 蝴蝶结云梯**：把小动物拖到高空松手会自动撑开红白圣诞降落伞飘落；走到 Dock 边缘还会搭起圣诞蝴蝶结小梯子上下爬行。
  - **点击 & 三连击彩蛋**：单击小动物翻跟头/弹跳/抛雪球，三连击触发圣诞礼花 + 全员起跳欢呼；用雪球砸它们会被扔雪球**回击**！
- **内置圣诞背景音乐 & 极简托盘控制**：内置 4 首来自 SnowTale 的 CC-BY 4.0 圣诞原声曲目（支持托盘一键关闭/切歌）；全部功能收敛在系统托盘菜单（隐藏/展示、小/中/大雪、小动物开关、圣诞装饰开关、背景音乐开关与切歌、一键召唤圣诞老人/铲雪车、重置小动物、清除积雪、开机自启、退出）；完全离线，零联网请求。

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
- 内置 4 首圣诞背景音乐（*We Wish You a Merry Christmas*、*Jingle Bells*、*Silent Night*、*Dance of the Sugar Plum Fairies*）源自 [SnowTale](https://github.com/zeyu-snowtale/SnowTale)，由 **Kevin MacLeod** ([incompetech.com](https://incompetech.com/)) 创作，基于 **Creative Commons: By Attribution 4.0 (CC BY 4.0)** 许可免费使用。

---

## ☕ 打赏支持 / Support

如果 SnowPals 为你的桌面带来了一点冬日温暖，欢迎请作者喝杯热可可（完全自愿，不影响任何功能）：

<img src="docs/reward-qr.jpg" width="280" alt="支付宝收款码">
