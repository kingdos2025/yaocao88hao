# 药草88号

药草88号前端：发现页、角色工作室、流式对话、会员与任务中心，以及管理员工作台 SillyTavernTool。业务数据来自 Laravel 后端 `/api/v1`。

## 技术栈

- React 19 + Vite 6
- Tailwind CSS v4
- TanStack Query
- lucide-react、vaul、markstream-react

## 本地运行

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物在 dist/
```

复制 `.env.example` 为 `.env`，按环境填写后端地址。

| 变量 | 说明 |
| --- | --- |
| `VITE_API_BASE_URL` | 后端根地址，或本地反代路径 `/api` |
| `VITE_API_PREFIX` | 接口前缀，线上一般为 `/api/v1` |
| `VITE_PROXY_TARGET` | 仅在 `VITE_API_BASE_URL=/api` 时使用 |

## 主要路由

| 路径 | 页面 |
| --- | --- |
| `/` | 发现页 |
| `/search` | 搜索 |
| `/chat`、`/chat/:id` | 最近对话 / 对话 |
| `/generate` | AI 绘图与语音 |
| `/studio/list`、`/studio/create` | 工作室 |
| `/profile` 及子路径 | 我的、会员、任务、大使、设置、排行榜 |
| `/admin/sillytavern-tool` | 管理员工作台 |

管理工作台的「对话管理」（`/admin/sillytavern-tool/chats`）可查看用户的角色对话与消息，并按「全部 / 正常 / 已删除」筛选；用户侧删除对话仅做软删除，管理员可在这里对单条会话执行彻底删除（物理清除会话及全部消息），详见 [`docs/SILLYTAVERN_TOOL.md`](docs/SILLYTAVERN_TOOL.md)。

角色卡的提示词字段（`description` / `personality` / `scenario` / `first_mes` / `mes_example` / `system_prompt` / `post_history_instructions` / `alternate_greetings` / `creator_notes`）仅管理员与作者本人可见；用户端与游客只读取独立的 `play_guide`（游玩攻略）和公开元数据。卡片评级 `grade` 为分类枚举：**无评级 / R / SR / SSR / UR**，由管理后台工作台下拉编辑，详见 [`docs/SILLYTAVERN_TOOL.md`](docs/SILLYTAVERN_TOOL.md)。

## 对话思考状态

发送消息后（`src/components/ChatView.jsx`）会立即在用户气泡下方显示“角色正在思考中”占位，包含旋转圆环与三点动画；后端 `ChatController::relayUpstream` 通过 SSE `thinking`（`phase=waiting` / `reasoning`）通知等待与深度思考阶段，但不转发推理正文。超过 3 秒会显示已用时并提示可点击右下角停止；首个正文 token 到达后占位自动切换为流式回复。详见 [`docs/USER_FLOW.md`](docs/USER_FLOW.md) 第 4.2 节，截图 [`docs/screenshots/user-flow/11-thinking-indicator.png`](docs/screenshots/user-flow/11-thinking-indicator.png)。

## MVU 正文与角色状态分离

对话中的 `<UpdateVariable>` 变量更新块由 `src/modules/mvu/mvu.js` 从故事正文中拆出，流式输出时也会在标签尚未闭合前就隐藏，避免整段 JSONPatch 闪现在气泡里。`src/modules/mvu/dossier.js` 把变量树整理为角色档案，`src/modules/mvu/CharacterStatusPanel.jsx` 按 SillyTavern 状态面板的阅读方式渲染为气泡外的可折叠档案：顶部标签页（档案 / 身体 / 状态 / 记录 / 羁绊 / 世界）、可折叠分区、成组指标、左右对齐的长文本行、进度条、关联卡片和空状态提示。内容区独立滚动，默认仅最新一条角色回复展开；同回合变化和更新分析收在“记录”页的“本回合记录”里。

- 新后端返回的 `mvu.state_after` 为权威快照；旧后端 / 历史消息没有该字段时，前端按顺序重放旧消息里的变量块，因此不需要重新生成历史记录即可看到分离效果。
- 一旦会话已有状态，后续回复即使模型漏输出 `<UpdateVariable>`，前端也会沿用上一轮 `state_after` 继续显示角色档案（`has_update=false`），不会从第二轮开始突然消失。
- 同时兼容战斗卡的 `主角.基本信息 / 核心状态 / 战斗临时 / 生理状态 / 世界` 与档案卡的 `核心人设 / 社会影响 / 魔法契约 / 相貌与身材 / 私密特征 / 生涯统计 / 世界情报档案` 等分组，未知字段会在可读性问题最小的分组中显示，不会丢失。
- 样式在 `src/styles/mvu-status.css`，已随 `src/main.jsx` 全局引入；变量路径变化时面板会自动归组，不需要改后端消息结构。
- 纯函数测试：`npm test`（`tests/mvu.test.mjs`）。
- 样式预览（使用同结构示例数据，不是会话 123 的真实快照）：[桌面](docs/screenshots/mvu-status-panel-desktop.png)、[窄屏](docs/screenshots/mvu-status-panel-compact.png)。

架构说明见 [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md)，用户链路见 [`docs/USER_FLOW.md`](docs/USER_FLOW.md)，管理工作台见 [`docs/SILLYTAVERN_TOOL.md`](docs/SILLYTAVERN_TOOL.md)。
