# PIXEL ARCADE | 坦克大战

使用 React、TypeScript、Canvas 2D 和 Tailwind CSS 制作的 FC 风格网页游戏。战场、坦克、树冠、鹰徽和爆炸均由像素绘图生成，音效由 Web Audio 合成，不依赖 ROM、游戏服务或外部素材请求。

## 运行

```sh
npm install
npm run dev
```

生产构建使用 `npm run build`，本地预览使用 `npm run preview`。

## 玩法

驾驶金色坦克守护基地。每关最多同时出现四辆敌方坦克，清除所有增援即可进入下一关。砖墙可以逐块击碎，钢板无法击穿；水面阻挡坦克但不阻挡炮弹，树林可以提供隐蔽。

| 操作 | 按键 |
| --- | --- |
| 开始、继续或进入下一关 | Enter |
| 移动 | WASD 或方向键 |
| 射击、持续射击 | 空格或 J，支持长按 |
| 暂停、继续 | P 或 Esc |
| 重新开始 | R，确认后执行 |

触屏设备提供方向键、开火键和开始键。离开页面会自动暂停。最高纪录、音效和 CRT 滤镜设置保存在当前浏览器中。

## 主要文件

- `src/App.tsx`: 街机界面、输入、状态面板与设置。
- `src/game/engine.ts`: 战斗循环、敌军行为、碰撞检测与关卡流程。
- `src/game/art.ts`: 地图、像素精灵与分层渲染。
- `src/game/sound.ts`: 本地合成的复古音效。
- `src/index.css`: 响应式布局、机框材质与交互动效。
- `public/fonts/`: 本地字体子集与开源许可。