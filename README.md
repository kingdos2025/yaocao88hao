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

发送消息后（`src/components/ChatView.jsx`）会立即在用户气泡下方显示“AI 正在思考中”占位，包含旋转圆环与三点动画；后端 `ChatController::relayUpstream` 通过 SSE `thinking`（`phase=waiting` / `reasoning`）通知等待与深度思考阶段，但不转发推理正文。超过 3 秒会显示已用时并提示可点击右下角停止；首个正文 token 到达后占位自动切换为流式回复。详见 [`docs/USER_FLOW.md`](docs/USER_FLOW.md) 第 4.2 节，截图 [`docs/screenshots/user-flow/11-thinking-indicator.png`](docs/screenshots/user-flow/11-thinking-indicator.png)。

架构说明见 [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md)，用户链路见 [`docs/USER_FLOW.md`](docs/USER_FLOW.md)，管理工作台见 [`docs/SILLYTAVERN_TOOL.md`](docs/SILLYTAVERN_TOOL.md)。
