# SillyTavernTool —— 管理员内部管理工作台

> 隐藏模块：不出现在普通用户的导航中，仅 `admin` / `super_admin` 可使用。
> 2026-12-19 重构：管理工作台拥有**独立布局壳与左侧工作台菜单**，不再复用前台客户端导航；总览围绕项目配置与核心内容资产管理重做。
> 角色卡 / 世界书 / 预设支持与 SillyTavern 对齐的**文件形式导入与导出**（PNG 角色卡 + JSON 世界书 / 预设）。

## 入口与权限

- 路由：`/admin/sillytavern-tool`（总览）与 `/admin/sillytavern-tool/:section`（各板块，可直接收藏 / 刷新 / 分享）
- 管理员入口：前台侧栏「管理 → SillyTavernTool」；移动端 `/profile` →「管理员 → SillyTavernTool」；未登录时从前台受限入口跳转会先弹登录框并回跳
- 非管理员：前端渲染 404（「页面不存在」），不渲染任何管理控件；后端 `/api/v1/admin/*` 由 `EnsureAdmin` 中间件返回 403
- 未知管理板块：在管理员工作台内显示「板块不存在」404，并可一键回到工作台总览
- 兼容旧链接：`/admin/sillytavern-tool?tab=xxx` 自动 `replace` 到 `/admin/sillytavern-tool/xxx`（`dashboard` → 总览；其余页签 key 保持不变）

## 工作台布局

- **登录到管理员工作台后，左侧只展示工作台菜单**：前台客户端的「游玩 / 社区 / 账户」侧栏、顶栏和移动端底部 TabBar 都不会渲染。
- 菜单分组（核心配置置顶，视觉上更显眼）：

| 分组 | 菜单项 | 板块 key | 说明 |
| --- | --- | --- | --- |
| — | 项目总览 | `overview` | 核心配置、配置检查、最近操作 |
| **核心配置** | **角色卡管理** | `characters` | Chara Card V3 全字段、发布状态、卡片评级（无评级 / R / SR / SSR / UR）、游玩攻略、PNG / JSON 文件导入导出、封面 / 头像图片上传；默认卡片视图，可切换表格视图，支持批量选择与批量删除 |
| **核心配置** | **世界书管理** | `worldbooks` | 世界书 CRUD + 条目（关键词、常驻、深度、概率）、封面图片上传、列表封面缩略图 |
| **核心配置** | **预设管理** | `presets` | 生成参数、提示词编排、默认预设、绑定 API 连接 |
| **核心配置** | **模型管理** | `connections` | 模型服务商、Base URL、加密 API Key、连通性测试 |
| 内容与运营 | 提示词模板 | `prompts` | system / user / impersonation / continue 等模板 |
| 内容与运营 | 插件 | `plugins` | 扩展目录、启用状态、config / permissions JSON |
| 内容与运营 | 标签 | `tags` | 角色 / 世界书 / 通用标签 |
| 内容与运营 | 成长任务 | `tasks` | 周期、触发方式、目标值、金币 / 钻石奖励 |
| 内容与运营 | 支付渠道 | `payments` | Stripe / 支付宝 / 微信 / PayPal 等加密配置 |
| 用户与系统 | 用户与钱包 | `users` | 角色 / 状态 / 租户 / 等级 + 钱包子页面（余额调整、流水、冲正） |
| 用户与系统 | 对话管理 | `chats` | 查看用户 / 角色对话与消息，含软删除回收站，支持彻底删除（物理清除会话与消息） |
| 用户与系统 | 对话调试器 | `debugger` | 仅超级管理员：查看每次调用 AI 模型的最终提示词、请求参数与结果摘要 |
| 用户与系统 | 发送通知 | `notifications` | 选择用户与渠道、预览、发送 |
| 用户与系统 | 审计日志 | `audit` | 操作人、动作、对象、数据摘要、IP |

- **桌面端（>960px）**：左侧固定 252px 工作台菜单（品牌 + 导航 + 管理员卡片 + 返回前台站点），右侧顶栏（面包屑 / 仅管理员 / 返回前台 / 刷新数据）+ 内容区；内容区最大 1360px。
- **移动端（≤960px）**：侧栏收纳为抽屉（最大宽度 286px / 84vw），顶栏左侧菜单按钮打开，遮罩 / Esc / 选择板块后自动收起；顶栏按钮在窄屏下只显示图标，返回前台与刷新仍可点。
- 侧栏计数来自已加载 / 已缓存资源，直接在菜单项右侧显示，方便确认各管理域数量；切到未访问过的板块时只加载该板块需要的资源。

## 侧栏外的工作台核心：项目总览

总览页（`panels/Dashboard.jsx`）聚焦「管理员需要看的项目配置」，而非客户端内容：

1. **核心配置卡片（4 张，最显眼）**：角色卡管理 / 世界书管理 / 预设管理 / 模型管理。每张卡片显示：
   - 当前配置数量（角色卡 / 世界书 / 预设 / 模型连接）；
   - 关键状态摘要（已发布 & 草稿、条目数 & 公开数、默认 & 公开 & 默认预设名、启用 & 异常 & 主连接默认模型）；
   - 「进入管理」入口，整卡可点击跳转对应板块。
2. **配置检查**：按 模型连接 / 默认预设 / 角色卡 / 世界书 / 提示词模板 / 支付渠道 六项检查当前可用性，显示 `已就绪 / 待配置`、原因说明与 `查看 / 去配置` 一键跳转；汇总已就绪项数量。
3. **更多配置与运营**：提示词模板 / 插件 / 标签 / 成长任务 / 支付渠道 / 用户与钱包 / 发送通知 / 审计日志 8 个次级入口，带关键计数。
4. **最近操作**：来自审计日志的最近 7 条管理员操作 + 访问控制说明（仅管理员、后端再次校验、写审计日志）。
5. 顶部展示当前管理员姓名与角色、核心配置数量；任一数据源加载失败时顶部出现错误条与「重试」。

## 文件导入与导出（SillyTavern 兼容）

三个核心配置板块的面板头部有「导入文件」按钮，列表每行（以及世界书条目子页面）有「导出」按钮；表格右侧的操作列统一包含 `导出 / 编辑 / 删除`。导入采用同一套流程：**拖拽或选择文件 → 本地解析并展示预览 / 校验错误 → 确认导入 → 后端落库 → 失效管理台缓存**。

| 资源 | 导入文件 | 预览内容 | 后端处理 | 导出文件 |
| --- | --- | --- | --- | --- |
| 角色卡 | `.png` 或 `.json`：PNG 读取 `ccv3`（优先）/ `chara` / `character` 元数据块；JSON 支持 Chara Card V1 / V2 / V3 | 原图缩略图、名称、创作者、版本、spec、标签、描述、开场白数、首条消息 / 专属提示词有无、内嵌世界书条目数；普通 PNG 给出明确错误 | `POST /characters/import`（multipart `file`）：再解析一次 PNG / JSON → 保存原 PNG 为头像与封面 → 创建草稿 / 私有角色（`source=import`）→ 有 `character_book` 时自动创建世界书、绑定默认世界书与多对多关系 → 写审计 `character.import` | `<角色名称>.png`：保留原头像 / 封面图片字节，写入 `chara`（V2）与 `ccv3`（V3）文本块；若角色绑定默认世界书则内嵌 `character_book`；原图不可用时以占位头像生成 PNG |
| 世界书 | `.json`：SillyTavern World Info 导出格式（`entries` 映射 / 数组）、角色卡内嵌 `character_book`、Risu Lorebook、NovelAI Lorebook、Agnai Memory Book | 格式标签、名称 / 描述、条目总数、常驻 / 关键词触发 / 停用数量、关键词总数、停用警告、前 6 条条目标题 / 关键词 / 内容摘要 | `POST /world-books/import`：后端 `WorldBookImportService` 再次解析并映射 `key(s)` / `keysecondary` / `disable` / `position` / `group` / `groupOverride` / `sticky` / `cooldown` / `delay` / `probability` / `role` / `automationId` 等完整字段 → 事务写入世界书（草稿）与条目，UID 去重，上限 2000 条 → 写审计 `worldbook.import` | `<世界书名称>.json`：SillyTavern World Info 导出结构，保留 `settings` 顶层字段与条目的全部已存字段（`disable` / `constant` / `position` / `order` / `sticky` / `role` 等） |
| 预设 | `.json`：SillyTavern Chat Completion 预设、Prompt Manager `type:'full'` 导出、文本补全预设（参数） | 文件名作为预设名、格式标签（Chat Completion / Prompt Manager / 文本补全）、Temperature / Top P / Max Tokens、提示词块数、排序分组数、扩展参数项数、敏感字段剔除提示、主提示词映射说明 | 前端归一为 `model_presets` 字段后调用 `POST /admin/presets`：`parameters` 保存其余采样 / 模型 / 格式字段，`prompts` / `prompt_order` 原样保留，`system_prompt` 在缺失时取 `prompts.main` 内容；默认剔除 `reverse_proxy` / `proxy_password` / `custom_url` 等敏感连接字段 | `<预设名称>.json`：`{ ...parameters, prompts, prompt_order, system_prompt, ... }` 可直接再次导入或交给 SillyTavern；已剔除的敏感字段不会被还原 |

导入预览与校验在前端完成，真正的文件解析 / 落库由后端服务再次执行，避免伪造请求绕过校验或产生半成品数据。上传大小上限 20 MB（预设 10 MB）；导入成功后自动刷新总览计数与列表。

## 模型预设编辑器（SillyTavern Prompt Manager 风格）

模型预设的新增 / 编辑不再弹出「生成参数 JSON、提示词列表 JSON、提示词顺序 JSON」的通用表单，而是专用大尺寸可视化编辑器（`components/PresetEditorModal.jsx`）。纯数据模型在 `presets/presetModel.js`，所有归一化 / 校验 / 载荷组装都是可单测的纯函数。

### 编辑模式

- **顶部基础信息**：预设名称（必填）、对话模型连接、描述；「设为默认预设」「对租户公开」两个开关。同一租户只保留一个默认预设：保存 `is_default=true` 时后端 `ModelPresetController::afterWrite()` 自动取消同租户其他预设的默认标记。列表每行还有星标快捷操作「设为默认 / 取消默认」，默认列以徽标展示。
- **页签一：生成参数**
  - 采样参数 8 项：`temperature`、`top_p`、`top_k`、`top_a`、`min_p`、`frequency_penalty`、`presence_penalty`、`repetition_penalty` —— 每项为「滑块 + 数字输入 + 范围说明」；已显式设置的参数用卡片高亮，可点「恢复默认」从 `parameters` 移除该键。
  - 长度与上下文：`openai_max_tokens`（最大回复 Tokens）、`openai_max_context`（最大上下文 Tokens）。旧键 `max_tokens` / `max_context` 等加载时归一为规范键并保留原值。
  - 请求行为：`stream_openai`（流式输出）、`continue_prefill`（继续预填充）、`squash_system_messages`（合并系统消息）、`show_thoughts`（显示思考过程）。
  - 高级参数（可选）：仅保留未归类到上述控件的模型 / 服务商专有字段，以可折叠 JSON 展示，默认折叠并显示字段数；与结构化字段重名时前端报错并阻止保存。
- **页签二：提示词管理**
  - 按发送顺序列出所有提示词，每行独立开关（写入 `prompt_order[].enabled`），停用保留内容；支持上移 / 下移、展开修改名称 / 角色（system / user / assistant）/ 内容、复制 / 删除自定义提示词。内置系统提示词与 marker 槽位可停用但不可删除。
  - marker 槽位（Char Description、World Info before/after、Chat History 等）不显示可编辑文本，改为说明其内容由角色卡 / 世界书 / 会话记录注入，避免误以为可以手改。
  - 工具栏：全部启用、全部停用、添加提示词；多顺序组（`character_id` 不同）可切换，默认选中 `#100000` 全局组；状态摘要「已启用 X / 共 Y」实时更新。搜索名称 / identifier / 内容 + 筛选（全部 / 已启用 / 已停用）便于管理大型预设（实测 144 个提示词）。
  - 新建预设默认载入 SillyTavern 官方默认 12 个提示词与默认顺序（`enhanceDefinitions` 默认停用，其余 11 个启用）；导入的预设保留原有 `prompts` 与 `prompt_order`，只读打开真实预设不会写入。
  - 保存时 `system_prompt` ← Main Prompt 内容、`post_history_instructions` ← Post-History Instructions 内容、`impersonation_prompt` ← Impersonate（若存在），与后端 `PromptAssemblyService` 的槽位取值一致；顶部与提示词管理不再出现两份互相冲突的主提示词。
- **页签三：系统与扩展**：只读预览并一键跳转编辑 Main Prompt / Post-History Instructions / Impersonate；没有 Impersonate 槽位时可编辑 `impersonation_prompt`；另有 `continue_postfix` 续写后缀。说明本站后端已按 `prompt_order` 组装聊天提示词，开启 / 停用与顺序修改保存后立即生效。

### 兼容性与校验

- `normalizePromptState()` 保证每个顺序组恰好列出每个提示词一次：保留原顺序；缺失的 prompt 定义从顺序引用中反推；只在 `prompts` 中存在、未出现在某顺序组的提示词追加到末尾并默认停用（不改变原发送内容，由用户决定是否启用）。
- 前端校验：空名称 / 名称超长 / 描述或续写后缀超长、扩展参数非对象或 JSON 语法错误、扩展参数与结构化参数冲突；失败时标红字段、不调用接口。服务端校验错误映射为横幅提示。
- 打开聚焦预设名称、关闭归还焦点、Esc / 遮罩关闭、`role=tablist/tab/tabpanel`、`aria-expanded` / `aria-label`、保存中防重复提交。
- 列表新增「提示词」列显示 `已启用 / 总数 启用`；≤1180px 行操作显示图标（title / aria-label 仍提供完整说明），≥960px 预设表操作列 sticky，1044px 视口下表格无横向滚动、提示词数量 / 默认 / 操作均可见。

## 前端结构

```text
src/modules/SillyTavernTool/
├─ index.jsx                     Gate：管理员校验 / 板块解析 / 旧 ?tab= 链接规范化 / 404
├─ access.js                     ADMIN_ROLES / isAdminUser
├─ api.js                        兼容旧导入路径，重新导出 src/api/admin.js
├─ SillyTavernToolPage.jsx       板块控制器：按板块加载资源、二级页面与导入弹窗状态
├─ schema/
│  ├─ index.js                   Barrel 统一导出
│  ├─ options.js                 全部选项字典（provider / status / role / wallet / task ...）
│  ├─ fields.js                  字段构造器 text/textarea/json/select/number/toggle/relation/image + 独立表单字段
│  ├─ resources.js               RESOURCES：10 个管理域的 label / icon / fields / columns / formHint
│  ├─ navigation.js              WORKBENCH_GROUPS / ADMIN_SECTION_MAP / resourcesForSection / 旧 tab 解析
│  ├─ format.js                  toneFor / fmtDateTime / fmtAmount / 审计动作文案 + actionTone
│  └─ form.js                    纯函数 emptyForm / formFromItem / buildPayload
├─ hooks/
│  └─ useAdminResources.js       按资源 key 建独立 useQuery（共享缓存 / 单独失败）
├─ io/                           文件导入导出引擎（无第三方依赖）
│  ├─ png.js                     PNG 块读取 / chara·ccv3 写入 / CRC32 / base64
│  ├─ characterCard.js           角色卡 PNG·JSON 解析预览、Chara Card V3 构建、PNG 导出
│  ├─ worldBook.js               World Info / character_book / Risu / Novel / Agnai 解析与导出构建
│  ├─ preset.js                  Chat Completion / Prompt Manager 预设解析、剔除敏感字段、导出还原
│  ├─ download.js                下载、文件名安全化、获取图片字节、SVG 占位图转 PNG
│  └─ index.js                   Barrel
├─ presets/
│  └─ presetModel.js             参数描述表 / ST 默认提示词与顺序 / 归一化 / 校验 / 载荷组装（纯函数）
├─ layout/
│  ├─ AdminShell.jsx             独立布局壳：侧栏 + 顶栏 + 内容区 + 移动端抽屉 / 遮罩
│  ├─ AdminSidebar.jsx           仅工作台菜单（核心配置优先、计数、真实链接）
│  └─ AdminTopbar.jsx            面包屑 / 仅管理员 / 刷新数据 / 返回前台
├─ components/
│  ├─ FormModal.jsx              通用弹窗表单（JSON 校验/格式化、图片上传 / 预览、字段错误、焦点管理）
│  ├─ FileImportModal.jsx        文件导入弹窗：拖拽 / 选择 / 解析状态 / 预览 / 校验 / 提交
│  ├─ PresetEditorModal.jsx      SillyTavern 风格预设编辑器（参数 / 请求行为 / 提示词管理 / 系统与扩展）
│  ├─ CharacterCardGrid.jsx      角色卡专用卡片视图（封面 / 评级 / 状态 / 标签 / 时间 / 快捷操作）
│  └─ ResourcePanel.jsx          通用资源列表（搜索、刷新、CRUD、测试连接、插件开关、导入 / 导出行操作、子页面入口）
├─ panels/
│  ├─ Dashboard.jsx              新总览页（核心卡片 / 配置检查 / 更多配置 / 最近操作）
│  ├─ WorldBookEntriesPanel.jsx  世界书条目子页面
│  ├─ UserWalletPanel.jsx        用户钱包：余额 / 调整 / 流水筛选 / 冲正
│  ├─ ChatManagerPanel.jsx       对话管理：回收站筛选 / 搜索 / 分页 / 消息详情 / 彻底删除
│  ├─ NotificationPanel.jsx      通知表单与预览
│  └─ AuditPanel.jsx             审计日志列表
├─ sillytavern-tool.css          通用面板/表格/弹窗/子页面样式（.stt-*）
└─ admin-workbench.css           工作台布局壳与总览样式（.adm-*）+ 响应式
```

前端数据约定：

- API 定义在 `src/api/admin.js`（`ADMIN_ENDPOINTS` + `adminApi`）；管理台缓存统一在 `['admin', ...]` 前缀下，写操作通过 `invalidateAdmin` 失效。
- 板块取数依赖见 `schema/navigation.js` 的 `resourcesForSection(section)`：总览加载全部汇总；其他板块只加载自身 + 表单/列关联所需资源（如角色卡带 `presets`、`worldbooks`；预设带 `connections`；用户带 `tenants`）。世界书条目、钱包流水由对应面板按 bookId / userId 单独查询。
- 侧栏计数同时读取 Query 缓存：从总览加载全部资源后，切换到任意板块仍能看到所有已加载资源的数量。
- 文件导入 / 导出解析与格式约定见 [`docs/FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md) 第 5.5 节。
- 完整架构说明见 [`docs/FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md)。

### 可靠性 / 可访问性改动

- 管理台内容由 `ErrorBoundary` 包裹（按板块复位），根级也有错误兜底，不再整页白屏。
- API 请求默认 25 秒超时；401 自动清除本地 token；只对网络错误 / 超时 / 5xx / 429 重试一次，4xx 直接失败。
- 每个资源列表独立查询：某个接口失败展示对应错误与重试，不影响其他资源。
- 表单弹窗：打开聚焦首个可编辑控件、关闭归还焦点、Esc / 遮罩关闭、`aria-modal` + 标题关联、保存时防重复提交；服务端字段错误映射到对应字段。
- 移动端抽屉支持遮罩 / Esc / 选择板块自动收起；菜单使用真实 `href` 支持新标签打开；`prefers-reduced-motion` 下关闭动效。

## 通用表单约定（保持）

- `json` 字段在客户端解析、可用「格式化」按钮美化；不合法时直接标红，不发请求。
- `password` 字段编辑时留空 → 不随请求发送 → 后端保持原密钥。
- `keepOnEdit: true` 的 JSON 字段（支付渠道 config）编辑时留空 → 不覆盖原配置。
- `relation` 字段从已加载的列表取下拉选项并用 `name` 显示。
- 后端校验错误（`errors` 对象）按字段名映射到对应表单项。

## 后端配套（tutubang_backend，保持有效）

- 新增 `EnsureAdmin` 中间件并注册为 `admin`，包在 `routes/api.php` 的 `/api/v1/admin` 组上（控制器里原有的 `requireAdmin()` 保留为第二层）。
- `AdminAuditLog` 增加 `UPDATED_AT = null`：审计表只有 `created_at`。
- `CrudController::query()` 的过滤 / 搜索 / 排序只在 `index` 动作生效。
- 新增 `AdminAuditLogController` + `GET /admin/audit-logs`，仅管理员可读，支持搜索与租户隔离。
- `WorldBookController`：修复 `broadcastEntry()` 参数顺序与条目删除路由；世界书条目增删改正常。
- 迁移 `2026_12_18_000009_fix_payment_channel_config_column`：`payment_channels.config_encrypted` 由 JSON 改为 LONGTEXT。
- `CommunityController::notify()` 发通知后写审计；`Admin\UserController::index` 支持 `per_page` 上限 100。
- `CrudController::store()` 对非超管创建的带 `tenant_id` 资源自动归到当前租户。
- 新增 `Admin\WalletTransactionController`：`GET /admin/wallet-transactions` 与 `POST /admin/wallet-transactions/{id}/reverse`（只允许冲正管理员手动调整的流水，追加反向流水、保留原记录）。
- `WalletController::adjust()`（`POST /wallet/adjust`）补充 `amount != 0`、原因枚举校验，余额不足返回 422；调整同步更新 `wallet_accounts`、`users` 冗余余额并写流水 / 审计。

### 文件导入配套（2026-12-19 追加）

- 新增 `app/Services/CharacterCardImportService.php`：PNG `tEXt` / `iTXt`（含 gzip 压缩）提取 `ccv3` / `chara`，PNG 原图保存到 `storage/app/characters/{uuid}.png`，JSON 角色卡 V1 / V2 / V3 归一；`character_book` 自动导入为世界书并绑定 `default_world_book_id` 与 `character_world_book`。
- 新增 `app/Services/WorldBookImportService.php`：统一解析 SillyTavern World Info、character_book、Risu、NovelAI、Agnai；补齐 `position` / `disable` / `display_index` / `add_memo` / `group_override` / `group_weight` / `delay` / `use_probability` / `role` / `vectorized` / `exclude_recursion` / `prevent_recursion` / `delay_until_recursion` / `case_sensitive` / `match_whole_words` / `use_group_scoring` / `automation_id` 等字段落库；`DB::transaction` + 批量插入，条目上限 2000。
- `POST /api/v1/characters/import` 支持 multipart `file` 上传（PNG / JSON），保留 `content` JSON 文本兼容；角色卡导入默认 `draft` / `private`；写审计 `character.import`。
- 新增 `POST /api/v1/world-books/import`（`content` 或 `file` 上传），写审计 `worldbook.import`；`WorldBookController::validateEntry` 补齐高级条目字段校验规则；条目表单新增「停用条目」开关，条目列表显示「已停用」徽标。
- 新增公开只读 `GET /api/v1/media/characters/{uuid}.png`（UUID 文件名 + 防路径穿越，30 天缓存）；头像 / 封面地址保存相对路径，前端 `resolveApiAsset` 解析。
- `CharacterResource` 返回 `tags_raw`（列表标签列与角色卡导出使用）；`CharacterCardImportService` 存储 `spec` / `spec_version` / `character_version` / `alternate_greetings` 等卡片字段。

### 封面图片上传配套（2026-12-19 追加）

- 新增 `Admin\MediaUploadController`：
  - `POST /api/v1/admin/uploads/image`（仅管理员，multipart `file` + `scope=characters|worldbooks`，支持 JPG / PNG / WebP / GIF，≤ 8MB）→ 以随机 UUID 文件名保存到 `storage/app/uploads/{scope}/`，返回相对地址 `{ url: '/api/v1/media/uploads/...' }`。
  - `GET /api/v1/media/uploads/{scope}/{file}` 公开只读（仅 UUID + 允许扩展名，防路径穿越、长缓存）。
- 新增迁移 `2026_12_19_120000_add_cover_url_to_world_books_table.php`：`world_books.cover_url`；`WorldBookController` 校验与 `WorldBookResource` 输出 `cover_url`。角色卡复用已有 `cover_url` / `avatar_url`。
- 管理台角色卡新增 / 编辑弹窗的「封面图片」「头像图片」、世界书弹窗的「封面图片」使用通用 `image` 字段：URL 输入 + 本地图片上传 + 预览 + 移除；角色卡、世界书列表均新增封面缩略图列。
- 角色卡表单的 `language` 默认值改为 `zh`，避免空表单创建时向后端非空 `language` 列写入 `null`。

实测（2026-12-19）：管理员上传两张封面并在角色卡（新增 → 列表封面 → 编辑回显 → 删除）、世界书（新增 → 替换封面 → 列表封面 → 删除）走通；未登录 401、普通用户 403、非法文件 / scope 422；390px 移动端弹窗无横向溢出。

### 对话管理配套（2026-12-20 追加）

- 用户侧 `DELETE /chats/{id}` 仍是软删除（`SoftDeletes`），保留在回收站供恢复 / 审计；管理台新增管理员专用接口（后端 `Admin\ChatController`，提交 `ac45663` 已推送 `main` 并自动部署）：
  - `GET /api/v1/admin/chats`：分页查看全部会话（默认 `withTrashed`），支持 `trashed=with|without|only`、`user_id`、`character_id`、`status`、`search`（标题 / 用户昵称 / 邮箱 / 角色名 / 会话 ID）、`page`、`per_page`（≤100）；返回 `{ items, total, page, last_page, per_page }`，每项包含用户与角色摘要、实际消息数、软删除标记与 `deleted_at`。
  - `GET /api/v1/admin/chats/{id}`：会话详情 + 最近最多 500 条消息（`messages_total` / `messages_truncated`）。
  - `DELETE /api/v1/admin/chats/{id}`：在数据库事务内物理删除该会话全部 `chat_messages`（无软删除）并 `forceDelete()` 会话（绕过 `SoftDeletes`）；写审计 `chat.force_delete`（含 `messages_deleted` / `was_trashed`）并广播 `ResourceChanged('chat_sessions','delete')`。
- 管理台新增 `chats` 板块与 `panels/ChatManagerPanel.jsx`：全部 / 正常 / 已删除标签、搜索、20 条分页、会话详情弹窗（用户 / 角色 / 状态 / 时间 / 消息气泡 / 思考过程折叠）与彻底删除二次确认（行内和详情底部均有入口）；`format.js` 注册审计动作「彻底删除对话」。
- 用户侧聊天记录的「…」菜单同步修复：`/chat` 列表与对话页桌面侧栏的每条会话都可点击三个点弹出「删除对话」→ 二次确认（显示会话名、消息数、相对时间、会话 ID）→ `DELETE /chats/{id}`（软删除，可在管理台回收站查到并彻底删除）；删除当前会话会切到同角色其他会话 / 其他会话 / 聊天记录页，不会自动补建空会话；`/chat` 点击记录正文会带 `?session=` 打开对应会话。
- 验证（2026-12-20）：管理员列表 / 详情 / 分页 / 三标签 / 搜索 / 正常与软删除会话彻底删除通过；清空后详情 404 且列表无记录；审计日志记录 `messages_deleted=1`、`was_trashed=true/false`；普通用户访问 403、未登录 401；390px 移动端列表无页面横向溢出、详情弹窗适配；测试临时会话已清理。

### 生图提示词模型来源设置（2027-01-02 追加）

- 入口：管理工作台「核心配置 → 生图提示词设置」（`/admin/sillytavern-tool/image-prompt`）；后端对应 `GET/PUT /api/v1/admin/image-prompt-setting`，数据表 `image_prompt_settings`（平台全局一条，租户可覆盖）。
- 开关「跟随当前使用的对话模型」默认打开：每个会话编译生图提示词时使用该会话当前选择的对话连接与模型；关闭后显示“自定义服务商 / 对话连接”和“自定义模型名称”两个必填项，所有会话固定使用该服务商连接与模型。
- 自定义连接选项来自后台已登记的全部对话模型连接（未启用连接置灰不可选）；切换连接时自动回填连接默认模型，仍可手动改写模型 ID。关闭跟随时两字段缺一保存会 422；打开跟随时自定义值保留，便于下次关闭继续使用。
- 该设置只影响 `MessageCreationService::compileImagePrompt()` 使用的文本编译模型，不影响图片生成模型或 TTS模型；`config/billing.php` 的 `image_prompt_model`（默认 `deepseek-v4.1-flash`）仅作为新配置的默认模型建议值。

### 对话调试器（2027-01-01 追加，仅超级管理员）

- 入口：管理工作台「用户与系统 → 对话调试器」（`/admin/sillytavern-tool/debugger`），仅 `super_admin` 菜单可见；普通 `admin` 直接访问该路径显示 404，不渲染调试数据。对话详情弹窗底部对超管额外显示「提示词调试」按钮，跳转时带 `?session=会话ID`，自动筛选当前会话的调用记录。
- 记录口径：只记录真实发往上游 `/chat/completions` 的调用（发送消息 / 重新生成 / 生图提示词编译），不记录未通过计费预授权等尚未真正调用模型的失败。每次调用保存完整请求体（`model`、`messages`、`temperature`、`max_tokens`、`top_p`、`stream_options` 等原始字段）、调用时快照、结果摘要以及本次实际返回的完整输出（`response_content` 正文与可选的 `response_reasoning` 思考内容）；对话的 `messages` 是角色卡、世界书、预设、人设与最近历史经 `PromptAssemblyService` 组装后的最终版本，生图提示词编译则为固定导演规则 + 用户素材消息，编译失败后的纠正重试会单独记录一条。失败或手动停止时也保留已收到的部分输出。
- 列表：按时间倒序分页（每页 30 条），支持关键词搜索（对话标题、用户 / 邮箱、角色、预设、模型、调用 ID / 会话 ID）、状态（全部 / 已完成 / 失败 / 已停止 / 进行中）与类型（发送消息 / 重新生成 / 生图提示词编译）筛选，可单独查看某个会话。摘要列展示调用时间、对话 / 角色、调用者、模型 / 预设、提示词规模、状态、耗时与 tokens；失败记录显示错误摘要。
- 详情弹窗：展示状态、调用类型、对话 / 角色、调用者、模型 / 服务商、预设、采样参数、耗时 / tokens / 输出字符与错误信息；三个页签分别为「提示词消息」（逐条按 `system / user / assistant / tool` 着色，可单条复制）、「完整输出」（完整正文 + 可选思考过程，支持分别复制与内部滚动查看）与「完整请求 JSON」（可一键复制）。旧记录缺少输出字段时显示“没有记录到完整的输出结果”，不把旧数据当空回复。记录只包含请求体与模型输出，不包含 API Key、请求头或上游地址。
- 权限：后端接口为 `GET /api/v1/admin/debugger/model-calls` 与 `GET /api/v1/admin/debugger/model-calls/{id}`，除管理员中间件外再套 `super_admin` 中间件，控制器内二次校验；普通管理员 / 创作者 / 普通用户均为 403，未登录 401。前端隐藏菜单与入口仅作 UX 防护，真正拦截在后端。
- 清理：管理员彻底删除会话时，后端同一事务内删除该会话的全部调试记录，避免「彻底删除」后仍残留完整提示词与历史消息。
- 验证：后端特性测试覆盖发送 / 重新生成两次调用均追加记录且 `messages` 与最终请求完全一致、完整正文与思考内容落库、失败调用错误落库、超管可读而普通管理员 / 普通用户 403、匿名 401、筛选搜索、彻底删除清理；前端 `npm run build` 通过。

### 角色卡评级、游玩攻略与提示词脱敏配套（2026-12-20 追加）

- 新增迁移 `2026_12_20_180000_add_play_guide_to_characters_table.php`：`characters.play_guide`（longText nullable），与角色卡提示词 `description` 分离；线上已执行。**不自动回填旧 description**，避免把提示词展示给用户。
- 新增迁移 `2026_12_20_190000_add_grade_to_characters_table.php`：`characters.grade`（string nullable；空 = 无评级，可选 `R / SR / SSR / UR`），并把旧 `rating`（0–5）按原前端规则回填一次（≥4.7 SSR / ≥4.0 SR / 其余 R，空值保持无评级）；线上已执行。
- `CharacterResource`：普通登录用户 / 非作者只返回公开信息（含 `play_guide` / `grade`），`description`、`creator_notes`、`personality`、`scenario`、`first_mes`、`mes_example`、`system_prompt`、`post_history_instructions`、`alternate_greetings` 仅管理员与作者本人可见；`PublicCharacterResource` 去掉 `description`，新增 `play_guide` / `grade`；公开 / 登录列表搜索改为按名称 / `play_guide`（不再搜索提示词）。
- `CharacterController`：新增 `play_guide` / `grade` 校验（`grade` nullable in `R,SR,SSR,UR`）；`grade` 仅管理员可写（普通用户 store/update 时忽略 grade，作者可编辑自己角色卡提示词与玩法攻略）；前端 `FormModal` 数字字段支持 `min / max` 属性与客户端范围校验。
- 后台工作台角色卡表单新增「卡片评级」下拉选择（无评级 / R / SR / SSR / UR）与「游玩攻略（用户可见）」多行文本；角色列表新增「卡片评级」列（空值显示无评级）；提示词字段标注「仅后台与作者可见」。前端 `mappers.js` 改为读取 `raw.grade`（不兼容旧数字 rating 作为评级来源），`CharacterCard` 新增 UR 档位（tier 4）与无评级样式；`GradeBadge` 新增 UR / 无评级视觉。
- 用户端：发现页卡片、对话页顶部说明区只读取 `play_guide`（label 改为「游玩攻略」），不再读取 `description` / `creator_notes`；作者工作室编辑页新增「游玩攻略」字段（可回填保存），并将「角色描述」「创作者备注」明确标注为提示词 / 内部字段。
- 验证（2026-12-20）：提示词脱敏 / 游玩攻略配套 API 25/25、浏览器 14/14 通过；评级枚举改造另经 API 15/15（含旧数据回填、非法值 422、普通用户越权写被忽略）与浏览器 12/12（下拉选项顺序、UR 保存 / 回填 / 清空、UR 与无评级角标、旧 SSR 保持）通过；测试角色与会话已清理。

### 模型预设编辑器配套（2026-12-19 追加）

- 后端 `app/Services/PromptAssemblyService.php`（提交 `53c75e1`）已按 `prompt_order` 逐槽位组装聊天提示词：角色卡字段注入 marker 槽位；`main` / `jailbreak` / `impersonate` 槽位优先读取顶层 `system_prompt` / `post_history_instructions` / `impersonation_prompt`；`prompt_order` 按角色 id → `#100000` 全局组 → 第一组回退。编辑器保存时自动回写这三个顶层字段，使界面修改立即作用到真实聊天组装。
- `ModelPresetController::afterWrite()`（提交 `0300afe`）在同一租户内保证默认预设唯一：保存或 PATCH `is_default=true` 时自动取消同租户其他预设的默认标记；`created_by` 只在创建时写入。已推送 `main` 并由 Hostinger 自动部署。
- 预设列表新增「提示词」列（`summarizePreset()` 统计生效顺序组的启用数）；行内星标按钮直接切换默认状态，不打开编辑器。

## 验证记录（2026-12-19 重构后）

- `npm run build` 通过（Vite 6 / React 19）。
- 桌面（1024×610 窗口，管理台内容区）：13 个板块逐一加载成功，无 `.ui-error`、无请求报错；所有板块均无前台 `.app-sidebar` / `.app-shell`。
- 总览：核心卡片数值 24 / 0 / 0 / 2；配置检查 `2 / 6 项已就绪`（模型连接、角色卡已就绪）；最近操作展示 7 条审计记录；页面无横向溢出。
- 导航：点击侧栏「角色卡管理」→ `/admin/sillytavern-tool/characters`（24 行）；直接打开 `/presets` 只加载预设 + 连接依赖并正常打开「新增模型预设」弹窗（服务端关联下拉显示「未绑定 / MiniMax 对话 / 默认 OpenAI 连接」，自动聚焦预设名称）；模型管理 2 行含测试 / 编辑 / 删除。
- 旧链接兼容：`?tab=tags` → `/tags`（30 行）；`?tab=dashboard` → 根路径总览；未知板块显示工作台 404 并可一键回到总览。
- 世界书真实 CRUD：新增临时世界书 → 列表出现 → 进入条目子页面 → 返回列表 → 删除确认 → 列表恢复为空（已清理测试数据）。
- 用户钱包子页面：从用户行「钱包」进入，显示当前钻石 / 金币、空流水空态与「用户列表」返回按钮；返回后恢复 13 行用户列表。
- 移动端（390×844 模拟，DPR 2）：抽屉默认移出视口；点击菜单按钮后 `data-drawer="open"`、侧栏 286px 完整在视口内、遮罩 opacity 1；13 个菜单项均在视口高度内；指针点击「角色卡管理」成功跳转并自动收起抽屉；页面横向溢出为 0，顶栏无溢出，表格容器内部横向滚动（322 / 720）。
- 普通用户：`/admin/sillytavern-tool` 与 `/admin/sillytavern-tool/characters` 均显示 404，不渲染 `.adm-shell` / 管理导航；`GET /api/v1/admin/users` 返回 403。
- 前台回归（拆分页面后）：`/`、`/search`、`/chat`、`/generate`、`/profile`、`/profile/leaderboard`、`/profile/membership`、`/profile/tasks`、`/profile/ambassador`、`/profile/settings`、`/studio/list`、`/studio/create` 均正常渲染，无错误边界兜底、无横向溢出；管理员前台 `/profile` 仍保留「管理 → SillyTavernTool」入口。
- **文件导入导出（2026-12-19 追加）**
  - `npm run build` 通过；后端修改经 php-parser 语法检查（PHP 8.3 语法）并推送到 `main`，Hostinger 自动部署完成（`tags_raw` 已返回、`/world-books/import` 路由生效）。
  - 角色卡：浏览器导入 `character-month-tea.png`（V2 `chara` + V3 `ccv3` + 3 条内嵌 `character_book`）→ 预览显示图片、名称、创作者、版本、标签、描述、开场白 / 提示词 / 内嵌世界书统计 → 导入成功（新角色 `draft` / `private`，头像 `/api/v1/media/characters/{uuid}.png` 返回 200 `image/png`，`default_world_book_id` 指向自动创建的世界书，3 条条目字段完整：`position` / `disable` / `group_override` / `group_weight` / `role` / `sticky` 等）。
  - 普通 PNG（无角色卡元数据）在前端给出明确错误、不上传；JSON V1 角色卡（`content` 与 multipart）导入成功并正确记录 `chara_card_v1 / 1.0` 与标签。
  - 角色卡导出：点击行内「导出」下载 `月见茶屋的老板娘.png`；再次用 `extractCardFromPng` 解析确认 `ccv3` / `chara` 块存在、字段完整、内嵌 `character_book` 3 条（含停用、权重、角色字段）。
  - 世界书：浏览器导入 `worldbook-fengwu.json`（3 条，1 常驻 / 1 停用 / 5 关键词 / 顶层 `scan_depth` & `token_budget`）→ 预览统计与停用提示正确 → 导入成功并保留 `disable` / `position` / `role` / `sticky` / `cooldown` / `delay` / `automation_id` 等；Risu 格式 API 导入 2 条成功；导出 JSON 再导入（roundtrip）字段保持一致。
  - 预设：浏览器导入 `preset-roleplay.json` → 预览识别 Chat Completion、参数 0.85 / 0.92 / 2048、4 个提示词块、1 个排序分组，提示剔除 `reverse_proxy` / `proxy_password` / `custom_url` → 导入成功（名称取自文件名，`system_prompt` 取自主提示词）；导出 JSON 确认敏感字段不存在、采样参数 / prompts / prompt_order 保留并可以再次解析。Prompt Manager 导出信封（`type:'full'`）解析为 2 个提示词块通过解析器测试。
  - 移动端（390×844，DPR 2）：角色卡导入弹窗 370×640 完整落入视口（上下留白 102 / 102），世界书导入弹窗 370×798（上下 23 / 23），统计网格 2 / 3 列自适应，无横向溢出；底部提交按钮均在视口内。
  - 测试数据清理：`月见茶屋的老板娘` 2 张、`旧式 JSON 角色卡` 1 张、`月见茶屋设定集` ×2、`雾见山风物志` ×2、`worldbook-risu` 1 本、`preset-roleplay` 1 个全部删除，恢复为角色 24 / 世界书 0 / 预设 0。
- **模型预设可视化编辑器（2026-12-19 深夜追加）**
  - 纯函数单测（`presetModel.js` + Node/esbuild）：新建默认状态 = 10 个数值参数 + 4 个行为开关 + 12 个 ST 默认提示词 / 11 启用 + `#100000` 全局组；空名称 / 高级 JSON 非法 / 非对象 / 与结构化字段冲突校验；旧键 `max_tokens`、`stream_openai` 等类型归一；顶层 `system_prompt` / `post_history_instructions` / `impersonation_prompt` 回填对应提示词并在保存时回写；未定义但出现在 `prompt_order` 的 `impersonate` 槽位可反推定义；真实 ST 预设 fixture 保存载荷与原字段一致。
  - 浏览器新建流程：名称 / 连接 / 描述 + 顶部开关；Temperature 0.72、Top P 0.9、最大回复 Tokens 2048、Min P 滑块 0.05、Top K 设置 40 后「恢复默认」回到未设置、打开流式输出；空名称点击保存提示「请填写预设名称」且不提交。
  - 提示词管理：12 条默认提示词的名称 / 顺序 / 标签正确；逐条关闭 Auxiliary Prompt 与 Chat Examples 后计数从 11 / 12 → 10 / 12 → 9 / 12；Main Prompt 下移一位再上移恢复；展开编辑 Main Prompt 内容；新增自定义提示词（名称「回复格式约束」、角色 User、内容）自动展开并排在末尾；复制得到第 14 条、删除副本回到 13 条；搜索「Main Prompt」命中 1 / 13；状态筛选 已停用 3 条 / 已启用 10 条 / 全部 13 条；全部启用 → 全部停用等按钮经代码走查与样式确认，状态筛选与搜索实测通过。
  - 系统与扩展：Main Prompt 保存内容修改后，系统页签同步预览实时更新；历史后指令空态占位正确；`impersonation_prompt` 与 `continue_postfix` 保存成功。
  - 保存落库校验：新预设 `id=12` 返回 13 条提示词、`prompt_order=[{character_id:100000, order: 13 项}]`，`main:on` 第一位、`nsfw:off`、`dialogueExamples:off`、`enhanceDefinitions:off`、自定义提示词 `enabled:true` 且 `system_prompt:false`；`parameters` 含 temperature 0.72 / top_p 0.9 / openai_max_tokens 2048 / stream_openai true / min_p 0.05，`top_k` 已移除、无 `max_tokens` 别名；`system_prompt === main.content`；`impersonation_prompt`、`continue_postfix`、`description` 落库；`is_default=true`、`is_public=false`、`api_connection_id=null`；同租户无其他默认预设。列表行展示「10 / 13 启用」与默认徽标 / 实心星。
  - 默认管理：API 创建默认预设 B 后 A 自动取消默认；刷新后点击 A 行内星标「设为默认」→ A 默认、B 取消；按钮变为「取消默认」→ 点击后 A 取消默认、按钮恢复「设为默认」，全程 API 轮询与 DOM 状态一致。后端提交 `0300afe` 部署后用临时 A / B 预设 API 复测通过（随后已清理）。
  - 校验：打开新增 → 高级参数填 `{"temperature":0.5,"vendor_x":1}` → 提示「扩展参数里包含已在上方管理的字段：temperature」并展开高级区，未创建任何数据。
  - 真实预设只读兼容：打开已导入的 `pojiam4`（36 个参数、12 个提示词、2 个顺序组）→ 13 项结构化已设、高级参数自动展开并保留 `use_sysprompt` 等 23 项、12 条提示词中当前全局组 2 条停用、组下拉 2 项；打开 `夏瑾 天琴座 V2 Beta 1.0`（43 个参数、144 个提示词、2 个顺序组）→ 144 条正常渲染、全局组显示 `10 / 144 启用`、搜索过滤正常、切换到角色专属组显示 `31 / 144 启用`、无横向溢出。仅打开 / 切换 / 关闭，未保存，真实预设数据未修改。
  - 列表：1044 视口实测预设表宽 = 容器宽（688px）、无横向滚动，提示词列、默认徽标、4 个图标操作（默认 / 导出 / 编辑 / 删除，title + aria-label 完整）全部可见。
  - 移动端（390×844，DPR 2）：编辑器 378×832 落入视口（6 / 6 边距），`document` 与编辑器横向溢出均为 0；参数单列、提示词页签 13 条正常、三页签可切换无溢出；底部取消 / 保存按钮完整可见。
  - 测试数据清理：仅删除本次创建的测试预设（名称 `回归测试·可视化预设` / `回归测试·默认B`），线上保留原有 2 个真实预设且字段未被改动。

### 角色卡卡片视图（2027-01-01 追加）

- 角色卡管理默认进入**卡片视图**，工具栏右侧提供「卡片 / 表格」切换；每次进入角色卡管理都默认回到卡片视图，其他管理域保持原表格视图。
- 卡片展示封面（无封面时显示占位图，封面加载失败自动回退）、评级角标、NSFW 标记、角色名、版本、发布状态、可见性、前 3 个标签与剩余标签数、更新时间，以及底部「导出 / 编辑 / 删除」快捷操作；点击卡片标题也可直接进入编辑。
- 卡片视图每页 24 张，表格视图仍为每页 50 条；切换视图时回到第 1 页，搜索、分页、导入、导出、编辑与删除二次确认沿用原接口和交互。卡片列表与表格共用同一套后端分页 / 搜索数据和权限校验，无需调整后端接口。
- 卡片栅格自适应列数（桌面 3–4 列、中等宽度 2 列、窄屏 1 列），页面与工具栏无横向溢出。

### 角色卡批量管理（2027-01-01 追加）

- 角色卡管理面板头部新增「批量管理 / 完成批量」开关。进入批量模式后，卡片视图隐藏导出 / 编辑 / 删除并允许整卡点击选择；表格视图新增首列复选框、表头半选 / 全选状态，点击行或复选框均可选择，退出批量模式后恢复原有操作。
- 批量工具条显示已选数量与上限（单次最多 100 张），支持「选择本页 / 取消本页」「清空选择」和「删除所选」；选择可跨页保留，工具条会提示跨页选择。搜索条件变化时自动清空已选，避免误删当前不可见项目。
- 批量删除使用独立的二次确认弹窗，确认后调用 `POST /api/v1/characters/batch-delete`（请求体 `{ ids: number[] }`），成功后刷新列表并清空选择；删除当前页末尾导致空页时自动回退到有效页。
- 兼容旧后端：若批量删除接口返回 `405`（线上尚未部署新路由或路由缓存未刷新），前端自动降级为调用既有 `DELETE /api/v1/characters/{id}`，按每批 5 条分批执行；部分失败时保留未删除项供重试。后端批量接口部署并生效后会优先使用原子批量删除。
- 后端在事务内校验全部 ID 存在且当前用户有权删除（管理员可删全部，普通用户仅能删自己的角色卡），任一不存在或无权限时不产生部分删除；成功后逐条写入资源变更事件并追加一条 `character.batch_delete` 审计日志（含 ID、数量和前 20 个名称）。`ids` 为空、重复、非法或超过 100 个时返回 422。

## 已知边界

- 前端 404 只是 UX 隐藏，真正的权限控制在后端；不要给普通用户授予 `admin` / `super_admin`。
- 支付渠道 config 写后不回显，编辑时留空表示保持原值（管理台没有「清空 config」的单独操作）。
- Telegram / 邮件通知目前只记录 channel 标记，实际投递需后续接入。
- 角色卡 PNG 元数据支持 `tEXt` 与非压缩 `iTXt`（后端另支持 gzip `iTXt`）；`zTXt` 压缩块未支持（SillyTavern 本身只写 `tEXt`）。角色卡内的 `extensions` / `assets` 暂不落库；导出时 `extensions` 为空对象，但 `character_book` 会随默认绑定世界书内嵌导出。
- 世界书高级字段已落库并在导出时还原，但 `selectiveLogic`、`ignoreBudget`、角色 / 人设匹配触发器等少量 ST 字段当前表结构无独立列，导入时忽略、导出时使用默认值；世界书导入上限 2000 条。
- 预设编辑器已结构化 10 个数值采样 / 长度参数 + 4 个请求行为开关，并完整可视化提示词顺序、启用、角色、内容与多顺序组；其余模型 / 服务商专有字段（如 `reasoning_effort`、`use_sysprompt`、`names_behavior`、`function_calling` 等）仍保存在可折叠的「高级参数 JSON」中，未逐一做成控件。提示词的 `injection_position` / `injection_depth` 等 SillyTavern 深度注入字段会随预设保存和导出，但本站 `PromptAssemblyService` 目前按 `prompt_order` 顺序组装，不执行按聊天深度的绝对注入。文本补全预设导入后也可在编辑器中管理提示词，但补全参数本身仍在高级 JSON 中。
- 钱包流水采用只追加账本：系统流水（购买 / 奖励 / 任务 / 会员）只读，管理台只能冲正管理员手动调整的记录；冲正不会删除原记录，而是追加一笔反向流水；若用户余额不足以扣回，冲正会被拒绝。
- 封面图片上传会写入服务器本地 `storage/app/uploads/`，不做对象存储；更换 / 移除封面不会自动删除旧文件（旧文件保留以便回滚与缓存稳定）。
- 通用表格在窄容器中按既有交互横向滚动（表头与操作列保持单行），未做卡片化重排；桌面宽屏无溢出。
