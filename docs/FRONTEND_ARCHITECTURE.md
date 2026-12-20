# 前端架构与数据流（2026-12-19 重构）

面向后续迭代的架构约定：**页面按职责拆分、数据来自统一 API 层、管理工作台使用独立布局壳与 schema 驱动**。目标是在不引入新依赖的前提下，让项目更可靠、更易读、更容易扩展。

## 1. 目录结构

```text
src/
├─ App.jsx                       应用根：ErrorBoundary → QueryProvider → AuthProvider → AppShell + 全局浮层
├─ main.jsx
├─ router.jsx                    路由表（matchRoute / useLocation / navigate / ROUTE_META / adminSectionPath）
├─ config.js                     运行时配置：API 域名、前缀、跨源判断、apiPath / appPath
├─ data.js                       静态 UI 数据：占位头像生成器、发现页分类、前台导航、空态文案
├─ content/
│  └─ uiDefaults.js              界面默认项：快捷提示词、里程碑星期、设置页表单结构
├─ app/
│  ├─ AppShell.jsx               登录态校验、游客守卫、登录回跳、按路由选择布局壳
│  ├─ ClientShell.jsx            前台布局壳：Sidebar / TopBar / MobileTabBar / Explore / ChatView
│  ├─ QueryProvider.jsx          TanStack QueryClient 与全局重试 / 刷新策略
│  └─ ErrorBoundary.jsx          渲染错误边界（路由 / 管理板块切换自动复位）
├─ api/
│  ├─ client.js                  fetch 核心：统一错误、超时、401 清 token、CSRF、解包、SSE
│  ├─ endpoints.js               前台业务端点（auth / characters / chats / tasks / media ...）
│  ├─ admin.js                   管理工作台端点与资源动作（/admin/*、世界书条目、钱包流水）
│  ├─ queryKeys.js               Query Key 工厂 + invalidateAdmin
│  ├─ hooks.js                   前台查询 / 变更 Hooks（统一 enabled、映射、失效）
│  ├─ mappers.js                 后端 Resource → 前端视图模型
│  └─ AuthProvider.jsx           登录态 Context（token 失效自动退出）
├─ pages/
│  ├─ account/                   ProfilePage / MembershipPage / TasksPage / AmbassadorPage / SettingsPage / LeaderboardPage
│  ├─ creator/                   StudioPage / GeneratePage
│  ├─ search/                    SearchPage / ChatHistoryPage
│  └─ StudioEditorPage.jsx       角色卡编辑器（独立大页面）
├─ components/                   通用 UI（kit、Sidebar、TopBar、ExploreGrid、ChatView、LoginSheet ...）
├─ hooks/usePersistentState.js   localStorage 持久化 state
├─ modules/SillyTavernTool/      管理员工作台（见第 5 节与 docs/SILLYTAVERN_TOOL.md）
├─ styles/                       前台页面样式（pages.css、studio-editor.css、vaul.css）
└─ index.css                     设计令牌 + 全局样式 + 错误边界样式
```

已移除不再被引用的历史 mock 模块：`src/sync/*`、`src/agent/client.js`、`src/platform.js`。业务数据全部来自 Laravel 后端 `/api/v1`，本地只保留与业务无关的 UI 配置。

## 2. 启动链路与布局壳

```text
main.jsx
└─ App.jsx
   ├─ ErrorBoundary（根级兜底：可重试 / 刷新）
   ├─ QueryProvider（QueryClient）
   └─ AuthProvider
      ├─ AppShell
      │  ├─ 管理路由 /admin/sillytavern-tool[/:section] → SillyTavernToolGate → SillyTavernToolPage → AdminShell
      │  └─ 其余路由 → ClientShell（前台侧栏 / 顶栏 / 移动端底部导航）
      ├─ LoginSheet
      └─ ToastHost
```

- **路由元数据单一来源**：`router.jsx` 的 `ROUTE_META` 统一声明页面标题、侧栏高亮 key 与游客权限；`matchRoute(pathname)` 把路径解析为 `{ page, param? }`。
- **游客守卫**在 `AppShell`：受限页面未登录时弹登录框并退回首页，同时记录 `pendingTarget`，登录成功后自动回跳。`authLoading` 期间显示门禁；已持有 token 但 user 尚未就绪时不会被误判为游客。
- **双布局壳**：`ClientShell` 与管理工作台的 `AdminShell` 完全隔离。进入管理员工作台后不会渲染前台 `Sidebar`、`TopBar`、`MobileTabBar`，左侧只展示工作台菜单。
- `useLocation` / `navigate` 仍基于 `pushState + popstate`，不引入第三方路由依赖。

### 新增一个前台页面

1. 在 `pages/<域>/` 下新增组件文件，并在该目录 `index.js`（Barrel）导出；
2. 在 `router.jsx` 的 `ROUTE_META` 登记标题 / `navKey` / `guest`，`matchRoute` 增加路径匹配；
3. 在 `app/ClientShell.jsx` 的 `PAGE_COMPONENTS` 挂载组件。

## 3. API 层与数据约定

### 3.1 `api/client.js`

- `request(path, { method, body, query, signal, auth, headers, timeout })`：统一解包 `{ success, message, data }`；非 2xx 或 `success=false` 抛出 `ApiError`（含 `status/data/errors/code`）。
- **超时**：默认 25 秒，超时抛出 `code: 'TIMEOUT'` 的 `ApiError`；外部 `signal` 主动取消仍原样抛出 `AbortError`（React Query 取消不视为失败）。
- **401 处理**：带鉴权的请求返回 401 时清除本地 token（`xc:auth` 事件通知 `AuthProvider` 回到未登录态）；登录 / 注册等接口以 `auth:false` 调用不受影响。
- **重试策略**：`shouldRetry` 只对网络异常、超时、408、429、5xx 最多重试一次；4xx（401/403/404/422）立即失败，避免无意义请求。
- **CSRF / Bearer**：跨源后端只走 Bearer Token（`credentials:'omit'`，不请求 Sanctum cookie）；同源 / 本地代理保持 Cookie + CSRF。
- `streamRequest` 负责 SSE（`meta → delta → done|error`）的增量解析。

### 3.2 Query Key 与缓存

所有 key 由 `api/queryKeys.js` 生成，管理台数据统一挂在 `['admin', ...]` 前缀，与前台缓存隔离：

```js
queryKeys.character(id)                 // ['character', '26']
queryKeys.admin.resource('characters')  // ['admin', 'characters']
invalidateAdmin(queryClient)            // 失效全部管理台缓存
invalidateAdmin(queryClient, 'users')   // 只失效某个资源
```

- 写操作成功后通过 `queryClient.invalidateQueries` 失效对应前缀；管理台写操作统一 `invalidateAdmin`（简单可靠）。
- `QueryProvider` 默认 `staleTime 30s / gcTime 5min / refetchOnWindowFocus`，重试使用 `shouldRetry`。
- 前台 `hooks.js` 按业务域导出查询与变更 Hooks（`useCharacters`、`useChatMessages`、`useWallet`、`usePreferences` 等），页面不直接调用 `fetch`。

### 3.3 视图模型

`api/mappers.js` 把后端 Resource 转成组件需要的视图字段（如 `mapCharacter`、`mapMessage`、`mapTask`、`mapPlan`），避免页面散落字段兼容逻辑。

## 4. 页面层拆分

原先 800+ 行的单文件页面集合拆成**一个页面一个文件**，公共工具栏放同目录 `shared.js`：

| 目录 | 页面 | 说明 |
| --- | --- | --- |
| `pages/account/` | ProfilePage、MembershipPage、TasksPage、AmbassadorPage、SettingsPage、LeaderboardPage | 我的 / 权益 / 任务 / 大使 / 设置 / 排行榜；`shared.js` 提供 `fmt` |
| `pages/creator/` | StudioPage、GeneratePage | 角色卡工作室、AI 绘图 / 语音合成 |
| `pages/search/` | SearchPage、ChatHistoryPage | 搜索、最近对话 |
| `pages/StudioEditorPage.jsx` | 角色卡编辑器 | 保持独立 |

## 5. 管理工作台（SillyTavernTool）

```text
modules/SillyTavernTool/
├─ index.jsx                     Gate：管理员校验 / 板块解析 / 旧 ?tab= 链接规范化 / 404
├─ access.js                     ADMIN_ROLES / isAdminUser
├─ SillyTavernToolPage.jsx       板块控制器：按板块加载资源、二级页面与导入弹窗状态
├─ api.js                        兼容旧路径，重新导出 src/api/admin.js
├─ schema/
│  ├─ index.js                   Barrel：统一导出
│  ├─ options.js                 选项字典（service / status / role / wallet ...）
│  ├─ fields.js                  字段构造器 + 独立表单字段 + 下拉辅助
│  ├─ resources.js               RESOURCES：每个管理域的列 / 字段 / 文案 / 图标
│  ├─ navigation.js              工作台菜单分组、板块 key、路由、数据依赖、旧 tab 映射
│  ├─ format.js                  徽章色调 / 时间金额 / 审计动作文案
│  └─ form.js                    纯函数：emptyForm / formFromItem / buildPayload
├─ hooks/
│  └─ useAdminResources.js       按资源 key 并行独立查询（共享缓存 / 单独错误）
├─ io/                           文件导入 / 导出引擎（纯解析 + 浏览器文件读写，无第三方依赖）
│  ├─ png.js                     PNG tEXt / iTXt 角色卡元数据读取；写入 chara / ccv3 块（CRC32）
│  ├─ characterCard.js           角色卡 PNG / JSON 解析预览、构建 Chara Card V3、导出 PNG
│  ├─ worldBook.js               SillyTavern World Info / character_book / Risu / Novel / Agnai 解析与导出
│  ├─ preset.js                  Chat Completion / Prompt Manager 预设解析、敏感字段剔除、还原导出
│  └─ download.js                下载、文件名安全化、图片字节获取、SVG 占位图转 PNG
├─ presets/
│  └─ presetModel.js             预设编辑器纯数据模型：参数描述表、SillyTavern 默认提示词 / 顺序、归一化、校验与载荷组装
├─ layout/
│  ├─ AdminShell.jsx             独立管理工作台布局壳（桌面侧栏 + 移动端抽屉）
│  ├─ AdminSidebar.jsx           仅工作台菜单：核心配置置顶，当前项高亮，计数
│  └─ AdminTopbar.jsx            面包屑 + 仅管理员标识 + 刷新 / 返回前台
├─ components/
│  ├─ FormModal.jsx              通用弹窗表单（JSON 校验/格式化、服务端字段错误、焦点管理）
│  ├─ FileImportModal.jsx        文件导入弹窗：拖拽/选择 → 本地解析预览 → 确认导入
│  ├─ PresetEditorModal.jsx      SillyTavern 风格预设编辑器：采样参数控件 / 请求行为开关 / 提示词管理 / 系统与扩展
│  └─ ResourcePanel.jsx          通用资源列表（搜索、CRUD、测试连接、插件开关、导入/导出、子页面入口）
├─ panels/
│  ├─ Dashboard.jsx              项目总览（核心配置卡片 / 配置检查 / 更多配置 / 最近操作）
│  ├─ WorldBookEntriesPanel.jsx  世界书条目
│  ├─ UserWalletPanel.jsx        用户钱包与流水
│  ├─ NotificationPanel.jsx      发送通知
│  └─ AuditPanel.jsx             审计日志
├─ sillytavern-tool.css          通用面板 / 表单 / 表格 / 弹窗 / 子面板（.stt-*）
└─ admin-workbench.css           独立布局壳与总览（.adm-*），含响应式
```

### 5.1 菜单模型（`schema/navigation.js`）

- `WORKBENCH_GROUPS`：`项目总览` → **核心配置（角色卡管理 / 世界书管理 / 预设管理 / 模型管理）** → 内容与运营（提示词模板 / 插件 / 标签 / 成长任务 / 支付渠道）→ 用户与系统（用户与钱包 / 发送通知 / 审计日志）。
- 路由：`/admin/sillytavern-tool`（总览）与 `/admin/sillytavern-tool/:section`，每个板块可直接收藏、刷新、分享；旧链接 `?tab=tags` 自动 `replace` 到新路径（`dashboard` → 总览）。
- 侧栏、移动端抽屉、顶栏面包屑、总览卡片 / 配置检查都从同一份菜单 / 资源 schema 派生。

### 5.2 按板块取数（`resourcesForSection`）

| 板块 | 加载的资源 | 额外子查询 |
| --- | --- | --- |
| 总览 | 全部列表 + `tenants` + `audits` | — |
| 角色卡 | `characters` + `presets` + `worldbooks`（表单关联） | 导入弹窗 |
| 世界书 | `worldbooks` | 进入条目后 `['admin','worldbook-entries',bookId]` |
| 预设 | `presets` + `connections` | — |
| 模型管理 | `connections` | 测试连接 / 开关动作 |
| 用户与钱包 | `users` + `tenants` | 进入钱包后 `['admin','wallet-transactions',userId]` |
| 发送通知 | `users` | — |
| 审计日志 | `audits` | — |
| 其余资源板块 | 自身资源 | — |

`useAdminResources` 对每个资源建一条独立 `useQuery`：某个接口失败不会阻塞其他板块；同一资源在总览、侧栏计数、表单关联间共享缓存。侧栏计数同时读取 TanStack Query 缓存，已加载过的数量在板块切换后不会消失。

### 5.3 总览页（`panels/Dashboard.jsx`）

数据全部从列表派生，集中放在 `CORE_CARDS`、`buildConfigChecks`、`SECONDARY_MODULES` 三处数据模型中：

- **核心配置卡片**：角色卡（已发布 / 草稿）、世界书（条目 / 公开）、预设（默认 / 公开 / 默认预设名）、模型管理（启用 / 异常 / 主连接与默认模型），点击直达对应管理板块。
- **配置检查**：模型连接、默认预设、角色卡、世界书、提示词模板、支付渠道 —— 展示 `已就绪 / 待配置` 与缺失原因，一键前往处理。
- **更多配置与运营**：8 个次级模块的状态摘要入口。
- **最近操作**：审计日志最近 7 条 + 访问控制说明。

### 5.4 新增一个管理域（Checklist）

1. `api/admin.js` 的 `ADMIN_ENDPOINTS` 增加列表 / CRUD 路径；
2. `schema/resources.js` 增加 `RESOURCES.<key>`（label/singular/icon/description/fields/columns）；
3. `schema/navigation.js` 把 key 加入 `WORKBENCH_GROUPS` 合适分组；如需要关联下拉，补 `RESOURCE_DEPENDENCIES`；总览补充 `CORE_CARDS` 或 `SECONDARY_MODULES`；
4. 若为特殊板块（非通用 ResourcePanel），在 `SillyTavernToolPage.jsx` 增加分支与对应面板；
5. 如有专属动作，加入 `adminApi` 并在 `ResourcePanel` 或专属面板中调用；写操作后 `invalidateAdmin`；新审计动作在 `schema/format.js` 增加 `STT_META_LABELS` 映射。

### 5.5 文件导入 / 导出（对齐 SillyTavern）

核心配置三块（角色卡 / 世界书 / 预设）支持文件形式导入与导出，解析全部在前端 `io/` 完成用于预览与导出，落库由后端保证一致性：

| 资源 | 导入格式 | 导入链路 | 导出 |
| --- | --- | --- | --- |
| 角色卡 | `.png`（`tEXt` / `iTXt` 中的 `ccv3` 优先、其次 `chara` / `character`）或 `.json`（Chara Card V1 / V2 / V3） | 前端 `parseCharacterFile` 读取并预览 → 原始文件以 `multipart/form-data` 上传 `POST /api/v1/characters/import` → 后端 `CharacterCardImportService` 解析（PNG 再解析一次）、保存原 PNG 为头像 / 封面、导入 `character_book` 并绑定默认世界书 | 角色卡行「导出」→ 取头像 / 封面 PNG（失败或缺失时用 `avatarSvg` 占位图转 PNG）→ 写入 `chara` + `ccv3` 两个文本块下载 `.png`；若绑定了默认世界书会内嵌 `character_book` |
| 世界书 | SillyTavern World Info 导出 `.json`、角色卡内嵌 `character_book`，兼容 Risu / NovelAI / Agnai | 前端 `parseWorldBookFile` 预览（条目统计、停用提示、前 6 条样本）→ `POST /api/v1/world-books/import` 提交原始 JSON 文本 → 后端 `WorldBookImportService` 解析、事务写入世界书与全部条目 | 世界书行「导出」与条目子页面「导出」→ 拉取完整条目 → 还原为 `{ ...settings, name, description, entries: { uid: {...} } }` 下载 `.json` |
| 预设 | SillyTavern Chat Completion 预设 `.json`、Prompt Manager `type:'full'` 导出、文本补全预设（参数） | 前端 `parsePresetFile` 归一为 `model_presets` 字段（`parameters` / `prompts` / `prompt_order` / `system_prompt` ...），剔除代理与私有端点字段 → `POST /api/v1/admin/presets` | 预设行「导出」→ `{ ...parameters, prompts, prompt_order, system_prompt, ... }` 下载 `.json` |

后端配套（`tutubang_backend`）：

- `app/Services/CharacterCardImportService.php`：角色卡 PNG / JSON 解析、图片落 `storage/app/characters`、角色创建、内嵌世界书绑定。
- `app/Services/WorldBookImportService.php`：五种世界书格式解析、字段映射（含 `disable` / `position` / `group` / `sticky` / `cooldown` / `delay` / `role` / `automation_id` 等）、事务批量写入、UID 去重、上限 2000 条。
- `GET /api/v1/media/characters/{uuid}.png` 公开只读头像；`POST /api/v1/characters/import` 兼容旧 `content` JSON 文本并新增 `file` 上传；`POST /api/v1/world-books/import` 新增；`WorldBookController::validateEntry` 补齐高级条目字段；`CharacterResource` 返回 `tags_raw` 供导出与列表展示。
- 头像地址保存为相对路径 `/api/v1/media/characters/...`，前端 `config.resolveApiAsset` 按当前 `API_BASE_URL` 补全域名（`api/mappers.js` 的 `mapCharacter` 已接入），跨源部署与同源代理都可用。

### 5.6 预设编辑器（SillyTavern Prompt Manager 风格）

模型预设的编辑/新建不再使用通用 JSON 表单，而是由 `components/PresetEditorModal.jsx` + `presets/presetModel.js` 渲染专用大尺寸编辑器；`ResourcePanel` 通过 `customEditor` prop 挂载，列表/删除/导入/导出继续复用原有通用流程。

**编辑器结构**

1. **顶部基础信息（紧凑三列）**：预设名称、绑定的对话模型连接、描述；下方两个开关「设为默认预设 / 对租户公开」。同租户只保留一个默认预设：后端 `ModelPresetController::afterWrite()` 在保存 `is_default=true` 时自动取消同租户其他预设的默认标记；列表行另有星标快捷按钮「设为默认 / 取消默认」。
2. **生成参数页签**：
   - 采样参数 8 项：`temperature` / `top_p` / `top_k` / `top_a` / `min_p` / `frequency_penalty` / `presence_penalty` / `repetition_penalty`，每项为滑块 + 数字输入，带范围 / 步进 / 说明 / 「恢复默认」（恢复默认 = 从 `parameters` 移除该键，不写入）。
   - 长度与上下文 2 项：`openai_max_tokens`、`openai_max_context`。
   - 请求行为 4 个开关：`stream_openai`、`continue_prefill`、`squash_system_messages`、`show_thoughts`。
   - 未归类的高级参数收在可折叠的「高级参数（可选）」中（仅模型 / 服务商专有字段，如 `chat_completion_source`、`wi_format`…），默认折叠；若与结构化字段重名会明确报错，避免同一参数两个值。旧键名（如 `max_tokens`）加载时归一为规范键并保留值。
3. **提示词管理页签**：
   - 数据模型 = `prompts`（定义）+ `prompt_order`（分组顺序与启用状态）。正常化函数 `normalizePromptState()` 保证每个顺序组恰好列出每个提示词一次：保留原顺序，`prompt_order` 缺失但存在 `prompts` 时按 ST 默认顺序补全；只在 `prompt_order` 出现、未在 `prompts` 定义的槽位会反推定义；未出现在当前组的提示词追加到末尾并默认**停用**，避免打开旧预设保存时意外改变发送内容。
   - 列表每行：顺序号、独立启用 Switch、名称 / 自定义或系统 / 占位标签、角色徽标、内容摘要、上移 / 下移、展开编辑。展开后可改名称、角色（system / user / assistant）、内容；marker / 运行时槽位不显示可编辑文本，而是说明由角色卡 / 世界书 / 会话记录填充；可停用但不可删除。
   - 顶部工具栏：全部启用 / 全部停用、添加提示词；自定义提示词可复制、删除（内置系统提示词与 marker 受保护），新增后自动展开并加入当前组启用、其他组默认停用。
   - 多顺序组（`prompt_order` 多个 `{character_id, order}`）可切换；默认选中 `character_id=100000` 的全局组（与后端 `PromptAssemblyService::resolveOrder()` 的「角色 id 优先 → #100000 → 第一组」一致）。默认新建预设使用 SillyTavern 默认 12 个提示词与默认顺序（`enhanceDefinitions` 默认停用）。
   - 搜索（名称 / identifier / 内容 / 槽位说明）与状态筛选（全部 / 已启用 / 已停用）及数量统计，兼容导入的大型预设（实测 144 个自定义提示词）。
4. **系统与扩展页签**：主系统提示词与历史后指令不重复提供输入框，而是实时预览 `Main Prompt` / `Post-History Instructions` 内容并提供「编辑 →」跳转；`impersonate` 如存在也走同步卡片，否则提供 `impersonation_prompt` 文本域；另有 `continue_postfix` 续写后缀。底部再次强调默认唯一与审计。
5. **保存与运行时同步**：`buildPresetPayload()` 输出 `{ name, description, api_connection_id, parameters, prompts, prompt_order, system_prompt, post_history_instructions, impersonation_prompt, continue_postfix, is_default, is_public }`。其中 `system_prompt` ← `prompts.main.content`、`post_history_instructions` ← `prompts.jailbreak.content`、`impersonation_prompt` ← `prompts.impersonate.content`（存在时）自动回写，与 `PromptAssemblyService` 对 `main` / `jailbreak` / `impersonate` 槽位优先读取顶层字段的行为对齐；打开编辑器时若顶层字段非空，则以顶层字段回填对应提示词，避免「界面改了主提示词、运行时仍用旧值」。
6. **可访问性 / 可靠性**：`role=tablist/tab/tabpanel`、展开按钮 `aria-expanded`、开关 `role=switch`、上下移与删除 `aria-label`；打开聚焦预设名称、Esc / 遮罩关闭、保存中禁用关闭与重复提交；服务端校验错误映射到表单；前端校验覆盖空名称、高级 JSON 非法 / 非对象 / 与结构化字段冲突，失败不发起请求。

**列表与响应式**

- 预设列表在原名称 / 连接 / 默认列之外新增「提示词」列，显示当前生效顺序组（#100000 优先）的「已启用 / 总数」；在中等宽度（≤1180px）行操作按钮收起文字只保留图标（title / aria-label 保留说明），预设表格 `min-width: 640px` 且 `>=960px` 操作列 sticky，1044px 视口下表格无需横向滚动即可看到提示词、默认与全部操作。
- 移动端（≤720px）：编辑器占满可视高度、基础信息单列、参数与系统卡片单列、页签横向可滑动、提示词工具栏换行、隐藏页签徽标；390×844 下无横向溢出，底部保存始终可见。

## 6. 可靠性与可访问性约定

- 根级 `ErrorBoundary`：任何渲染异常显示可恢复界面，不让整页白屏；管理台在板块内容外包一层 `ErrorBoundary`，切换板块自动复位；开发模式展示错误信息。
- 请求超时、401 自动清凭据、只重试临时性错误（详见 3.1）。
- 管理台每个资源独立查询 + 独立错误提示 / 重试；`ResourcePanel` 在加载失败时保留重试入口。
- 弹窗：`role=dialog` / `aria-modal` / 标题关联、Esc 关闭、点击遮罩关闭、打开聚焦首个可编辑控件、关闭后归还焦点；保存中禁用关闭与重复提交；服务端字段错误映射到具体输入框。
- 移动端管理台抽屉：`aria-current` 高亮当前板块，遮罩 / Esc 关闭，切换板块自动收起；桌面端保留真实 `<a href>` 支持新标签打开。
- 动效尊重 `prefers-reduced-motion`。

## 7. 样式组织

- 设计令牌：`index.css` 的 `:root`（前台）与 `.adm-shell`（管理台专属 `--adm-*` / 语义色 `--tone-*`）。
- 管理台样式两文件：`sillytavern-tool.css`（`.stt-*`：面板、表格、弹窗、子面板，沿用并扩展）、`admin-workbench.css`（`.adm-*`：工作台布局壳、总览、响应式）。两文件都在模块入口 `index.jsx` 引入。
- 样式作用域隔离：管理台根类 `.adm-shell`，通用面板 `.stt-*`，不与前台 `.page` / `.app-*` 混用。

## 8. 本地运行与验证

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物 dist/
```

管理台入口：`/admin/sillytavern-tool`。普通用户访问会看到 404，后端 `/api/v1/admin/*` 返回 403。
