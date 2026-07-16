# SlashZ Spin Player

一个带有 LPL 玩梗气质的互动 3D 陀螺。按住鼠标左键或手指快速划过陀螺，它会被“抽”起来旋转，随后逐渐失速、摇摆并重新贴地倾倒。

## 功能

- Three.js 渲染本地 STL 模型与白色影棚光效
- Cannon ES 辅助物理状态与地面接触模拟
- 鼠标、触摸 Pointer Events 统一交互
- 可实时调整质量、阻力、摩擦、稳定转速等参数
- Bilibili 链接、完整 URL、带参数 URL 与 BV/av 号解析
- 陀螺旋转时驱动视频播放，停止时记录播放进度
- SlashZ 项目轮播卡片
- 小红书离线 H5 小工具构建脚本

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

访问 [http://localhost:3000](http://localhost:3000)。

## 检查与构建

```bash
npm run lint
npm run typecheck
npm run build
```

## 小红书小工具

小红书容器不允许网络请求、外部链接或 iframe，因此离线包只保留核心 3D 陀螺玩法。模型会在构建时嵌入 JavaScript，ZIP 中不会出现平台不支持的 STL 文件类型。

```bash
npm run build:mini-tool
```

可上传 ZIP 会生成到 `outputs/slashz-spin-player-xhs.zip`。对应源代码位于 `mini-tool/`；构建脚本会检查离线资源、禁用 API、文件类型、入口位置和包体积。

## 许可

源代码采用 [MIT License](./LICENSE)。这是非官方粉丝作品，与滔搏电子竞技俱乐部、英雄联盟职业联赛或 Bilibili 无隶属关系；相关名称、标识与商标归其权利人所有。提交或替换模型与品牌素材前，请自行确认素材授权。
