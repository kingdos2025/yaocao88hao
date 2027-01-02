# 用户全链路补齐说明（2026-12-20）

本文记录从 **登录 → 选卡 → USDT 充值 → 接任务 → 开始对话 → 对话页设置 → AI 回话 / 生图 / 生语音 → 用户级角色创建** 这一整条链路上新增 / 修复的能力、后台配置方式与当前边界。对应后端提交：`4815df8`、`0b8a8c6`、`0b964d0`、`1b090ea`（多人设）、`7c9b527`（思考状态 SSE）（`tutubang_backend` 仓库 `main` 分支）。

## 1. 已实现能力一览

| 环节 | 用户可做的事 | 关键接口 |
| --- | --- | --- |
| 登录 / 注册 | 邮箱密码登录；**注册必须完成邮箱验证码校验**（发送验证码、60 秒重发倒计时、6 位数字校验，验证通过后自动登录）；不再在登录面板展示演示账号密码；已有 token 但 `/auth/me` 网络失败时提供“重试连接 / 重新登录”门禁，不再白屏 | `POST /auth/register/code`、`POST /auth/register`（必填 `code`）、`POST /auth/login`、`GET /auth/me` |
| 选卡 | 游客可看公开已发布角色；登录后自己的草稿与已发布角色均可进入对话；首页五个频道与搜索结果按每页 24 条**滚动预加载下一页**（加载中 / 到底 / 重试状态） | `GET /public/characters`、`GET /characters`（`page`、`per_page`、频道筛选/排序参数） |
| 充值（先接 USDT） | 选套餐 → 创建订单 → 复制 TRC-20 收款地址与应付金额 → 转账后提交 TxID → 后端向链上核验 → 自动开通会员并发放赠送钻石；支持“我的订单 / 继续支付 / 取消订单” | `GET /payment-options`、`POST /orders`、`POST /orders/{id}/submit-tx`、`POST /orders/{id}/cancel`、`GET /orders`、`GET /orders/{id}` |
| 任务 | 真实任务列表 / 每日聊天进度 / 北京时间重置倒计时 / 签到 / 领取奖励 / “去完成”行动入口；已完成任务可折叠展开；错误可重试 | `GET /tasks`、`POST /tasks/sign-in`、`POST /tasks/{id}/claim`、`GET /tasks/{id}/progress` |
| 开始对话 | 给自己可见的角色自动建会话并落库显示角色 `first_mes` 开场白（替换 `{{char}}` / `{{user}}` 等变量）；可保留同一角色的多个会话并在聊天记录栏切换 | `POST /chats`、`GET /chats`、`GET /chats/{id}/messages` |
| 对话设置 | “模型与设置”底部抽屉：**模型设置** tab（文字模型 + 图片模型 + 语音模型，图片 / 语音模型下各有“在对话后自动生成图片 / 语音”勾选）、提示词预设、Temperature 0–2（步进 0.05）、**我的人设库（最多 20 个账号级人设，可新建 / 编辑 / 删除 / 设为默认；每段对话独立切换当前使用的人设）**、长期记忆（多选额外世界书，写入会话 `world_book_ids`） | `GET /chat/options`、`GET /media/options`、`PATCH/PUT /chats/{id}`、`PUT /preferences` |
| AI 回话 | SSE 流式发送；**发送后立即在用户消息下方显示“角色正在思考中”占位（旋转圆环 + 三点动画 + 等待/深入思考阶段文案 + 超过 3 秒显示已用时与停止提示），正文首 token 到达后自动切换为流式正文**；真实“停止生成”（调用后端 stop，写入共享取消标记，服务端中断上游并保存部分回复）；重新生成最后一轮（保留用户消息，删除其后的助手消息并重生成）；撤回最后一轮（删除最后一轮用户消息与助手回复，输入回填输入框）；新建 / 删除对话；**AI 回复楼层壁纸（初始角色封面，生成配图楼层切换为该图，未生成配图楼层继承上一层）+ 自动生成语音后自动播放朗读** | `POST /chats/{id}/messages`、`POST /chats/{id}/stop`、`POST /chats/{id}/regenerate`、`DELETE /chats/{id}/messages/last`、`DELETE /chats/{id}`、`POST /chats/{id}/messages/{message}/image`、`POST /chats/{id}/messages/{message}/voice` |
| 对话楼层定位条 | 对话窗口右侧悬浮刻度导航（类似 DeepSeek 网页版）：每个助手回复楼层（含初始欢迎语）一个短横线刻度，当前阅读楼层为更宽的紫色高亮条；点击刻度平滑滚动到对应楼层，滚动时自动更新当前楼层并支持底部规则；只有 1 个楼层时隐藏，楼层多时定位条自身可滚动 | 前端本地计算（无新增接口） |
| AI 生图 / 生语音 | 对话页“AI 创作”底部抽屉：生成配图（模型 / 比例 / 提示词优化）与生成语音（音色 / TTS 模型 / 语速 / 格式），使用后台图片/TTS 连接与 `/media/options` 下发的选项，生成结果即时展示；AI 回复气泡的“朗读”使用 `resolveApiAsset` 拼接后端媒体 URL，修复跨源 404 | `GET /media/options`、`POST /images/generate`、`POST /voices/generate`、`GET /media/voices/{file}` |
| 用户级角色创建 | 所有已登录用户都可以在工作室创建 / 编辑 / 删除自己的角色卡；编辑页支持回填、标签同步、本地封面图片上传（≤8MB，JPG/PNG/WebP/GIF）、草稿 / 仅链接可见 / 私密 / 公开可见性；发布前校验名称、至少 32 字创作者备注、描述或开场白；发布保留所选可见性，不再强制 public；草稿仅自己可见，同租户他人不能读写 / 编辑 / 发布别人的私密角色 | `POST /uploads/image`、`POST /characters`、`PUT /characters/{id}`、`POST /characters/{id}/publish`、`POST /characters/{id}/unpublish`、`DELETE /characters/{id}` |

### 注册邮箱验证码（2026-12-26）

- 登录面板切到「注册」后出现「邮箱验证码」一栏：填写邮箱 → 点击「获取验证码」→ 收到 6 位数字邮件后填入，再填写昵称、密码（可选邀请码）提交。邮箱未填写或格式不对时给出提示；验证码只能输入 6 位数字。
- 发送成功后按钮显示「`N`s 后重发」倒计时（默认 60 秒），输入框下方显示验证码已发送到的邮箱，10 分钟内有效；修改邮箱后倒计时与提示只对原邮箱生效，改为新邮箱可立即重新获取。后端返回 429 时会读取 `data.retry_after` 同步倒计时。
- 前端提交注册时若验证码不是 6 位数字会直接提示「请输入 6 位邮箱验证码」；后端校验失败会返回具体原因（验证码不正确 / 已过期 / 错误次数过多 / 请先获取验证码）。
- 后端新增 `POST /api/v1/auth/register/code`（body `{ email }`，返回 `{ expires_in, resend_after }`），注册接口 `POST /api/v1/auth/register` 新增必填 `code`。规则：6 位数字、10 分钟有效、60 秒冷却、同一验证码最多输错 5 次、重发后旧码失效、验证码一次性使用；同一邮箱每天最多 10 次、同一 IP 每小时最多 20 次。验证通过后写入 `users.email_verified_at` 并自动登录。
- **上线依赖真实 SMTP**：后端 `MAIL_*` 未配置为可发信通道时，发送验证码接口返回 503「邮件服务尚未配置，暂时无法发送验证码，请联系管理员」，前端会在登录面板原样展示该错误；配置 `MAIL_MAILER=smtp` 等变量后即可正常收到邮件（示例见后端 `.env.example`）。

## 2. USDT (TRC-20) 充值：后台配置与规则

### 2.1 上线前必须配置

当前生产环境**没有任何启用的 USDT 收款渠道**（`GET /payment-options` 返回 `usdt_available=false`），用户在会员中心会看到“USDT 充值渠道尚未开通”的提示，无法下单。管理员登录后台 → **支付渠道** → 新增，填写：

| 字段 | 说明 |
| --- | --- |
| 名称 / code | 例如“USDT TRC-20 官方收款”，code 唯一 |
| driver | 选择 **USDT (TRC-20)**（后端对用户侧统一呈现为 `usdt_trc20`） |
| 启用 | 打开 |
| 配置（JSON，只写不读） | 至少填 `wallet_address`，示例见下 |

```json
{
  "wallet_address": "你的 TRON 收款地址（T 开头，34 位）",
  "network": "TRC20",
  "rate": 1,
  "confirmations": 19,
  "contract": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
}
```

- `wallet_address`：必填，TRON 主网 Base58Check 地址，保存时会做格式与校验和验证。
- `rate`：1 USDT 折合多少 USD，默认 `1`。套餐美元价 ÷ rate 后向上取整到 0.01 USDT 作为应付金额（`pay_amount`）与 6 位整数单位（`pay_units`）。
- `confirmations`：到账所需的最小区块确认数，1–100，默认 19；可结合金额与风控调整。
- `contract`：默认主网 TRC-20 USDT 合约 `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`；**不要**改成其它网络代币。
- 可选 `api_base` / `api_key`：TronGrid 地址与 API Key（也可用后端环境变量 `TRONGRID_API_KEY` 配置）。
- 编辑已有 USDT 渠道时 JSON 留空表示保持原配置不变，驱动仍保持 USDT (TRC-20)；不要在未改配置时把驱动切回“手动”。

> 生产库 `payment_channels.driver` 是历史 ENUM（只含 stripe/alipay/wechat/paypal/manual），因此 USDT 渠道在库中以 `driver=manual` + `config.gateway=usdt_trc20` 持久化，模型访问器对后台与用户侧统一还原为 `usdt_trc20`，**无需执行数据库迁移**。后台列表、编辑回显与用户侧下单/核验看到的都是 USDT (TRC-20)。

### 2.2 支付流程

1. 用户选择套餐 → `POST /orders`，后端校验启用的 USDT 渠道并创建 `pending` 订单（30 分钟有效），返回 `order.meta`：`pay_asset=USDT`、`pay_network`、`pay_address`、`pay_contract`、`pay_rate`、`pay_amount`、`pay_units`、`confirmations_required`。
2. 用户通过 TRC-20 网络向收款地址转入**精确金额**（金额不足会拒绝，不找零；多付按应付结算）。
3. 用户在支付弹窗粘贴 64 位十六进制 TxID（允许 `0x` 前缀 / 大小写混排，后端规范化）。前端先做格式校验，后端向链上数据源查证。
4. 链上校验：**TronGrid** `GET /v1/transactions/{txid}/events?event_name=Transfer` 为主源；遇到 429/5xx/网络失败时自动降级到 **Tronscan** `GET /api/transaction-info?hash={txid}`。已确认交易的转账明细缓存 60s、最新区块高度缓存 3s，减少公共节点限速压力。校验 USDT 合约、收款地址、转入金额合计 ≥ `pay_units`、交易执行成功、区块确认数 ≥ 渠道要求。
5. 确认数不足：返回 200 `{paid:false,state:'pending',confirmations,required_confirmations}`，订单保持 `pending`；前端显示“等待区块确认（x/y）”，每 8 秒自动复查，用户也可手动“重新检查”。
6. 确认数达标：`OrderService::fulfill` 在事务 + 行锁内将订单改为 `paid`、写 `payments` 成功记录（同 TxID 全局防重放，跨订单复用会被拒绝）、按套餐创建 `user_memberships`、延长 `users.vip_until`、用钱包流水入账赠送钻石，并返回到账结果。
7. 幂等：同一订单重复提交同一 TxID 返回“订单已支付”，不会重复发奖；已取消 / 已过期订单不可再支付；订单取消只能操作自己的待支付订单。
8. **旧 `POST /payments/callback` 已移除（404）**，前端模拟支付代码已删除；所有支付结果必须由服务端链上查证后入账，不信任客户端“已支付”声明。

> 说明：USDT 链上核验只读取公开交易哈希，不托管用户资金、不索要私钥或助记词。任何持有订单号的人曾能通过旧回调 0 元开通会员的漏洞已关闭。

## 3. 任务体系

- 周期键按 **Asia/Shanghai** 计算：每日 `Y-m-d`、每周 `o-W`、一次性 `once`；前端重置倒计时按北京时间 0 点实时计算。
- 任务列表 `/tasks` 增加 `current_progress`（当前周期进度），前端优先读取它，避免旧周期进度误判。
- 已接线的真实动作：
  - `sign_in`：任务中心点击“签到” → `POST /tasks/sign-in`，推进至可领取；
  - `chat_count`：发送消息时进度 +1；
  - `like_card`：收藏角色接口推进（原有）；
  - `publish_card`：普通用户发布角色成功时推进；**注意：当前生产任务表未配置 `publish_card` 类型任务**，发布功能正常但不会显示该任务进度，需要管理员在后台“任务管理”新增对应类型任务后才会生效；
  - `invite`：带邀请码注册成功时推进邀请人进度；
  - `telegram`：用户偏好 `push_notifications` 从关闭变为开启时推进；
- 领取奖励：`POST /tasks/{id}/claim` 在事务内对 `user_tasks` 行加锁并二次校验状态，双并发只有一个成功（返回 409 “奖励已领取”）；钱包入账使用行锁，避免并发丢更新。
- 普通用户可在任务行点击“去聊天 / 去收藏角色 / 去创建角色 / 去邀请好友 / 去开启通知”等跳转到对应页面。

## 4. 对话与模型配置

- 对话连接来自后台 **模型管理 → 模型连接**：`model_type=chat` 且启用的连接（平台全局 + 当前租户）才会下发到 `/chat/options`；正常用户不会看到已禁用的连接。
- 提示词预设只下发“公开 / 默认 / 自己创建”的预设（管理员不受此限制）。当前生产两个真实预设均为私密且非默认，所以普通用户的预设下拉只有“自动（角色卡默认预设 / 全局默认预设）”；管理员可将某个预设设为公开或默认后再供用户选择，**不要改动真实用户数据以绕过权限**。
- 世界书同理：当前生产还没有公开世界书，所以“长期记忆”显示空态；创建并公开世界书（或用户自己创建）后即可多选绑定到会话。
- “我的人设”是账号级多人设库：`users.preferences.personas = [{id,name,description}]`（最多 20 个）+ `active_persona_id`（新会话默认人设）；当前对话使用哪个人设写入 `chat_sessions.context.persona_id`，因此不同对话 / 不同角色可以各自使用不同人设，互不影响。详见第 4.1 节。
- 请求参数：Temperature 允许 0–2；模型名必须属于后端启用连接的默认模型白名单。预设 `parameters` 中的 `top_p` / `frequency_penalty` / `presence_penalty` / `max_tokens` 会合并进上游负载。
- 会话 `context` 持久化当前 `model` / `temperature` 并随 `ChatSessionResource` 返回；预设按“会话指定 → 角色卡默认 → 全局默认”解析。
- `ChatSession::connection()` 外键已修正为 `api_connection_id`，修复绑定连接后发消息 500 的问题。
- 历史消息改为取最近 N 条（`orderByDesc('id')->limit->reverse`）并按时间正序返回，不再返回最旧一页。
- 世界书关键词触发语义已修复：`constant` 恒触发；主关键词命中后，若 `selective=true` 且配置了次关键词，则要求次关键词也命中；支持 `case_sensitive` 与整词匹配。
- 世界书 / 预设归属校验：会话创建、更新设置、发送均只允许使用当前用户有权访问的预设 / 连接 / 世界书，避免读取他人私密设定。

### 4.1 多人设（我的人设）

**产品语义**

- 每个人设包含 `name`（最多 64 字，替换 `{{user}}` / `{{personaName}}` / `{{char}}` 等模板中的用户称呼）与 `description`（最多 4000 字，角色卡预设启用 `personaDescription` 槽位时注入；留空则只作为称呼、不注入描述）。
- 账号可保存最多 **20 个**人设，仅当前账号可见；在对话设置 →「我的人设」里：
  - **新人设**：填写名称 / 描述，点「确定」加入草稿列表；
  - **编辑 / 删除**：卡片右侧的铅笔 / 垃圾桶按钮；点击底部「保存设置」前都只改本地草稿，不会影响已保存数据；
  - **切换当前对话**：点击人设卡片，卡片高亮并出现「当前对话」标签；只改变当前会话，不影响其他会话；
  - **设为默认**：卡片右侧星标按钮；带「默认」标签的人设用于未指定人设的新会话 / 新角色首次对话。新建对话（聊天页「新建对话」按钮）则优先复制当前会话正在使用的人设。
- 删除正在被其他会话引用的人设后，那些会话读取时会优雅回退到账号默认人设（不会 500）；用户下次在对应会话保存设置时会写回有效 ID。
- `{{user}}` / `{{userName}}` / `{{personaName}}` 在开场白与新消息提示词中均使用当前会话选中的人设名；若未配置任何人设或序列为空，回退账号昵称 / `display_name`，不注入 `personaDescription`（沿用旧行为回退账号 bio 槽位逻辑仅在没有选择任何有效人设时保留）。

**存储与接口**

- `users.preferences.personas`: `[{ "id": "p_xxx", "name": "流萤", "description": "星海旅人…" }]`，`id` 为 `[A-Za-z0-9_-]{1,64}`；保存时最多 20 个、名称必填、ID 不可重复（否则 422）。
- `users.preferences.active_persona_id`: 新会话默认人设；`persona_name` / `persona_description` 仍作为当前默认人设的兼容镜像同步更新。
- `chat_sessions.context.persona_id`: 当前会话选择的人设 ID；`PATCH/PUT /chats/{id}` 与 `POST /chats` 可传 `persona_id`，传 `null` 表示恢复账号默认；只能传自己人设库中存在的 ID（他人的 / 已删除的 / 不存在的 ID 返回 422）。`DELETE /chats/{id}` 等既有接口不变。
- `GET /chat/options` 同时返回 `personas`（全部人设）、`active_persona_id` 与 `persona`（默认人设，兼容旧字段）；`GET /preferences` 返回同样的人设库与镜像字段。
- **旧单人人设兼容**：升级前仅有 `persona_name` / `persona_description` 的账号（或仍用旧接口只 PUT 这两个字段）会被 `PersonaService` 自动视为一个人设（ID `legacy-default`）；下一次保存会迁移为 `personas` 数组。旧接口清空当前人设会移除对应人设。
- 新会话创建 / PATCH / 开场白生成均由 `PersonaService::forContext()` 解析：`context.persona_id` 有效则优先，否则使用 `active_persona_id`，再否则第一个有效人设。

**验证（2026-12-20）**

- 生产 API 多人设专项测试 **19 / 19 通过**：空人设库、旧单人字段自动兼容、两条人设保存与默认人设、按默认建会话、按 `persona_id` 建会话、会话间互不影响、PATCH 切换 / 清空、非法人设 422、跨用户无法选用他者人设、重复 ID / 空名 / 超过 20 个 422、编辑与删除后一致性、清空后既有会话可读；测试用户 / 角色 / 会话均已清理。
- 浏览器 UI 多人设专项测试 **14 / 14 通过**、控制台 0 未捕获错误：空态、新建两个不同人设、默认 / 当前对话标签区分、空名校验、保存后账号库与当前会话落库、新建对话复制当前人设并用于开场白变量、重新打开正确回显、编辑并切换当前会话、其他会话保持原选择、删除后自动回退、保存后只剩有效人设。

### 4.2 AI 思考中状态提示（2026-12-20 下午）

**问题**：此前前端仅在 `useRafStream` 收到首个正文 `delta` 后才把 `isStreaming` 置为 true；等待模型响应（尤其是 M4 / 深度思考模型长时间只产生 `reasoning_content`、尚无 `content`）期间，聊天区既不显示占位气泡，输入框与发送按钮也保持空闲外观，用户会误以为消息没发出去或页面卡死。

**前端行为（`src/components/ChatView.jsx`、`src/styles/flow-extras.css`）**

- 新增独立的 `generating` 状态：点击发送 / 重新生成后立即置为 true，直到请求结束（正文流结束、报错、停止、中止）才复位；`streaming = generating || stream.isStreaming` 统一驱动气泡、停止按钮、工具按钮禁用与输入框占位。
- 发送消息后，在乐观显示的用户气泡下方立即插入角色思考占位气泡：旋转圆环 + “角色正在思考中”+ 三点动画；`role="status" aria-live="polite"` 便于读屏播报。输入框 placeholder 切为“正在生成回复…”，右下角按钮变为“停止生成”（方形图标），重新生成时标题为“角色正在重新思考中”。
- 阶段文案：
  - 等待阶段：`已收到你的消息，正在等待角色回应…`
  - 后端检测到模型返回 `reasoning_content`（深度思考模式）：`角色正在认真思考，请稍候…`（仅阶段提示，**不向前端展示推理正文**）
  - 等待 ≥ 3 秒：普通等待显示 `已等待 N 秒，角色回应可能较慢，可点击右下角停止`；深度思考显示 `角色正在深入思考，已用时 N 秒；可点击右下角停止`（每 0.5 秒更新计时）
- 首个正文 `delta` 到来后，占位自动替换为流式正文与光标；结束后占位与停止状态一并消失，消息正常落库刷新。

**后端 SSE（`ChatController::relayUpstream`，提交 `7c9b527`）**

- 进入流式回调立即发送 `{ type: 'thinking', phase: 'waiting', message: 'AI 正在思考中…' }`，让前端与 API 客户端在上游长时间未吐字时也能收到存活状态。
- 累计上游 `delta.reasoning_content` 用于落库，但仅在首次出现非空 reasoning 时额外发送一次 `{ type: 'thinking', phase: 'reasoning', message: 'AI 正在思考中…' }`；不发送任何推理正文，只通知“已进入思考阶段”。
- 原有 `meta` / `delta` / `done` / `error` / `stop` 协议与落库逻辑保持不变；`thinking` 是新增的可忽略事件类型，旧客户端兼容。

**验证（生产后端 + 本地 Vite）**

- 浏览器专项测试 **9 / 9 通过、控制台 0 未捕获错误**：真实发送后在处理前即捕获“AI 正在思考中”位于用户气泡下方、停止按钮 / 占位符联动、圆环与三点动画及状态语义、真实回复完成后指示器消失且消息落库 `assistant,user,assistant`；随后通过拦截 fetch 的模拟 SSE 验证完整深度思考链路：初始等待文案 → `thinking(phase=reasoning)` 切换思考模式文案 → 3 秒后“模型正在深入思考，已用时 3 秒；可点击右下角停止” → 正文 delta 替换占位 → done 后发送按钮恢复。测试临时用户 / 角色 / 会话已清理。
- 截图：`docs/screenshots/user-flow/11-thinking-indicator.png`。

### 4.3 模型设置：图片模型 / 语音模型 / 对话后自动生成（2026-12-20 傍晚）

**界面（`src/components/ChatSettingsSheet.jsx`、`src/styles/flow-extras.css`）**

- 对话设置首个 tab 文案由「文字模型」改为「**模型设置**」，其余 tab（我的人设 / 长期记忆）不变。
- 「模型设置」内依次为：
  1. **文字模型**（原有连接 / 提示词预设 / Temperature 0–2）；
  2. **图片模型**：下拉选项来自 `GET /media/options.image_models`（生产为 `image-01`、`image-01-live`），默认选中会话 context 中保存的模型或列表首项；下方有复选框「**在对话后自动生成图片**」；
  3. **语音模型**：下拉选项来自 `GET /media/options.tts_models`（生产为 `speech-2.8-hd`、`speech-2.8-turbo`、`speech-2.6-hd`、`speech-2.6-turbo`、`speech-02-hd`），默认选中会话保存值或首项；下方有复选框「**在对话后自动生成语音**」。
- 每个复选框下方有说明（自动生成按回复内容、消耗相应额度、通常耗时 15–35 秒 / 1–5 秒）；当后台未配置对应模型连接（`image_configured` / `tts_configured` 为 false）时下拉为空、复选框禁用并提示未配置。媒体选项异步加载晚于抽屉打开时，会自动补默认值且不覆盖用户已选的有效模型。
- 保存设置时写入当前会话 `chat_sessions.context`：
  - `image_model`: 字符串（所选生图模型）
  - `tts_model`: 字符串（所选 TTS 模型）
  - `auto_image`: boolean（对话后自动生成图片）
  - `auto_voice`: boolean（对话后自动生成语音）
- 点击「新建对话」时，当前会话的图片模型 / 语音模型 / 两个自动生成开关会与原有文字模型、温度、预设、世界书、人设一起复制到新会话（`POST /chats` 的 `context` 字段，后端既有 context 合并逻辑直接持久化，无需迁移）。重新打开设置会正确回显。
- 图片 / 语音模型选择同时用于回复下方的手动操作按钮：「生成图片」「生成语音」以及重新生成时都会把所选 `image_model` / `tts_model` 作为 `model` 传给消息级创作接口（`POST /chats/{chat}/messages/{message}/image|voice`）；音色沿用消息操作栏 / 对话页选中的音色。

**对话后自动生成流程（`ChatView.jsx` + `MessageActions.jsx`）**

- 发送消息 / 重新生成收到 SSE `done` 后记录 `message_id`；回复成功落库并刷新消息列表后，如果会话 `context.auto_image` / `auto_voice` 为 true 且对应模型连接可用，则把本轮助手消息 id 与所选模型交给 `MessageActions` 的自动生成逻辑（`scheduleAutoCreations` → `autoGenerate` prop）。
- `MessageActions` 用 `autoTriggeredRef` 保证每条新回复的每种类型只自动触发一次；不额外产生聊天消息，结果继续使用既有的消息级 `MessageCreation` 数据：配图挂在回复下方、语音生成可播放音频（不会自动播放，需用户点击播放）。
- 自动生成期间复用消息下方原有加载面板（`正在生成图片，通常需要 15–35 秒…` / `正在合成语音…`），失败时在面板显示上游错误并 toast，不影响文字回复本身；发送结束的“思考中”状态不会被 30 秒的生图耗时拖住。
- 关闭自动生成开关后，新回复不会自动调用图片 / 语音接口；手动按钮仍可用并使用所选模型。停止生成（`stopped`）、报错或没有 `done.message_id` 的回复不会触发自动生成。
- 后端无需新接口 / 新迁移：`PUT/PATCH /chats/{id}` 与 `POST /chats` 的 `context` 字段本就允许持久化上述键；`POST /chats/{chat}/messages/{message}/image|voice` 由 `MessageCreationController` / `MessageCreationService` 校验所选 `model` 并落库 `message_creations`。

**验证（2026-12-20，生产后端 + 本地 Vite）**

- 浏览器专项测试 **18 / 18 通过、控制台 0 未捕获错误**：
  - tab 文案为「模型设置」；设置内依次出现文字模型、图片模型、语音模型及两个默认未勾选的复选框；下拉选项来自 `/media/options`（`image-01 / image-01-live`、5 个 TTS 模型）。
  - 选择 `image-01-live` 与 `speech-2.8-turbo`、勾选两个自动生成开关并保存：`GET /chats/{id}` 的 context 落库四个字段；新建对话复制全部四个字段。
  - 对话后自动触发：真实发送并收到助手回复后，前端分别调用 `POST /chats/{session}/messages/{assistantMessageId}/image` 与 `/voice`，请求体 `model` 分别为所选 `image-01-live` / `speech-2.8-turbo`；对应消息下方先出现两个加载面板，随后挂载配图与音频，模型标识正确，不新增聊天消息（仍为 `assistant,user,assistant`）。
  - 重新打开设置正确回显勾选与模型；取消勾选保存后 context 的 `auto_image/auto_voice` 为 false，再发送新回复不会产生自动媒体请求；手动「生成图片 / 生成语音」仍使用所选模型并正常显示结果。
  - 说明：由于生产 MiniMax Token Plan 当前仍处于 2056 用量上限，自动 / 手动媒体生成在测试中用 fetch 拦截消息级创作接口返回与真实 `MessageCreationResource` 同构的成功响应，以验证触发条件、请求参数、pending 状态、缓存挂载与 UI 展示；真实后端 `context` 保存 / 读取 / 复制与真实聊天回复均走生产接口。上游额度恢复后无需改代码即可真实生图 / 合成语音。
- 截图：`docs/screenshots/user-flow/12-model-settings.png`（模型设置下半部：图片模型 / 语音模型与两个自动生成勾选）、`13-auto-media.png`（自动生成期间消息下方加载面板与语音结果，模型显示 `speech-2.8-turbo`）。

### 4.4 对话楼层壁纸与自动朗读（2026-12-20 晚）

**楼层壁纸（`src/components/ChatView.jsx`、`src/styles/flow-extras.css`）**

- 每条 AI 回复气泡即一个“对话楼层”。`ChatView` 用 `floorWallpapers` 按消息时间顺序计算每条助手楼层的壁纸：
  1. 初始壁纸 = 角色卡封面 `char.image`（来自角色 `cover_url`，缺省回退头像或占位 SVG）；欢迎语 / 首个回复楼层直接使用封面；
  2. 某个楼层如果有已完成（`status=completed`）的图片创作，取该消息最新一张（`result.urls[0]` / `files[0]` / `url`）作为该楼层壁纸，并成为后续楼层的继承源；
  3. 某个楼层没有自己的配图（关闭自动生图、配图生成中或失败）则继续沿用上一层已生效的壁纸（初始时即封面）。
- 只遍历已落库助手消息；发送中的流式 / 思考中占位气泡使用链尾（上一层）壁纸。当自动配图完成后通过 `useMessageCreation` 更新消息缓存，当前楼层壁纸会立即从“继承的上一层”切换为新生成的配图；更早楼层壁纸保持不变，后续无图楼层自动继承新壁纸。
- 气泡通过 `data-wallpaper-source="cover|generated|inherited"` 标记来源；CSS 使用 `--floor-wallpaper` 变量在 `.bubble.is-ai.has-floor-wallpaper::before` 上以 `background-size: cover` 展示壁纸（不透明度 0.46），`::after` 叠加由浅到深的暗色渐变 + 轻微紫色径向光保证文字、按钮和生成面板可读；圆角气泡 `overflow: hidden` 裁切。
- 壁纸来自持久化的 `message.creations`，刷新页面 / 切换会话后从后端消息列表恢复；手动生成 / 重新生成配图同样会更新该楼层壁纸。只作用于 AI 回复气泡（用户消息气泡保持原样）。

**自动朗读（`src/components/MessageActions.jsx`）**

- 自动生成语音（`autoGenerate.voice`）触发时先置 `autoPlayRef.current = true`，语音接口返回并写入消息缓存后递增 `playTick`；既有 `useEffect([playTick])` 立即调用 `audioRef.current.play()`，无需用户点击播放按钮。
- 自动播放使用当前消息语音面板的 `<audio>`（`src` 为消息级语音创作结果的 `result.url` / 文件路径），音色沿用当前选择，音量 / 控件保持默认；生成完成前仍显示“正在合成语音…”加载面板。
- 若浏览器自动播放策略阻止（`play()` promise reject 或同步抛错），toast 提示“语音已生成，浏览器阻止了自动朗读，请点击播放 / 请点击播放开始朗读”，用户仍可点击音频控件播放；自动播放失败不影响语音结果展示。
- 用户手动暂停后不会再次自动播放；新回复生成语音完成时自动播放，既有 `handleAudioPlay` 会在新语音开始时暂停其他正在播放的语音，避免重叠。
- 关闭「在对话后自动生成语音」后新回复不会自动合成也不会自动朗读；已有语音仍可手动播放。

**验证（2026-12-20，生产后端 + 本地 Vite）**

- 浏览器专项测试 **17 / 17 通过、控制台 0 未捕获错误**（临时用户 / 带真实封面的临时角色 / 会话已清理）：
  - 初始欢迎语楼层：`data-wallpaper-source="cover"`，`--floor-wallpaper` 与伪元素 `background-image` 均为角色卡 `cover_url`，`background-size: cover`。
  - 开启自动生图 + 自动语音并真实发送消息：流式思考中楼层继承封面；助手回复落库后配图尚在生成（加载面板可见）时当前楼层仍为 `cover` 壁纸；自动配图完成后该楼层变为 `generated`，伪元素即渲染生成配图；初始楼层保持 `cover`。
  - 自动语音完成后 `HTMLMediaElement.play()` 被自动调用 1 次，目标 `src` 为该回复的语音 URL（测试用 play 探针验证自动朗读调用，避免实际声音输出）；自动生图 / 语音请求的 `message_id` 均为刚完成的助手消息。
  - 关闭自动生成并保存后发送第二条回复：无新的生图 / 语音请求与自动播放；新楼层 `data-wallpaper-source="inherited"`，壁纸 URL 与上一层生成配图完全一致，链为 `cover → generated → inherited`。
  - 说明：生产 MiniMax 上游额度仍限制真实生图 / TTS，以上媒体返回使用与真实资源同构的测试数据（配图为 SVG data URL、语音为测试 URL，并模拟 GET 消息列表保留已落库创作）；壁纸计算、播放调用、持久化字段与真实回复均走当前生产 / 本地代码，额度恢复后无需改代码。
- 截图：`docs/screenshots/user-flow/14-floor-wallpaper-cover.png`（初始封面楼层 + 配图生成中沿用封面）、`15-floor-wallpaper-generated.png`（当前楼层切换为生成配图壁纸）、`16-floor-wallpaper-inherited.png`（无配图的新楼层继承上一层生成配图，链为 cover → generated → inherited）。

### 4.5 对话楼层定位条（2026-12-20 晚）

**界面与交互（`src/components/ChatView.jsx`、`src/styles/flow-extras.css`）**

- 在 `.chat-shell` 内新增绝对定位的 `.chat-floor-nav`（`top: 48%`，右侧 6px，垂直居中），悬浮在对话窗口右侧边缘；外框 `pointer-events: none` 不拦截聊天区滚动，只有刻度按钮可点击。它不占文档流高度，对话区不会因此跳动。
- 楼层刻度：`.chat-floor-tick` 默认显示 10px × 2px 的圆角细横线（`rgba(231,228,242,.28)`）；当前楼层的刻度变为 20px × 4px 的紫色高亮短条（`var(--app-primary)`）并带柔和光晕；悬浮 / 键盘聚焦时横线变长提亮；每个按钮有 `aria-label="跳到第 N 层：<摘要>"`、`title` 悬浮提示与当前楼层的 `aria-current="true"`（`aria-label` / `title` 摘要取助手回复正文前 20 字并剥离常见 Markdown 符号）。
- **每个助手回复楼层一个刻度**（含初始欢迎语，与楼层壁纸的“楼层”定义一致）；用户消息不单独占刻度。仅 1 个欢迎语楼层时不显示定位条，出现第一条角色回复（≥2 个助手楼层）后自动显示；新回复、重新生成、撤回 / 删除消息时刻度同步增删。
- 给右侧刻度预留气泡空间：`.chat-shell.has-floor-nav .chat-thread { padding-right: 36px; }`（移动端 ≤640px 为 27px、定位条宽 24px），避免用户消息或长回复贴到刻度上；聊天区仍可正常滚动。
- 楼层多时 `.chat-floor-nav-list` 限制最大高度（`min(46vh, 340px)`，移动端 `min(40vh, 280px)`）并可纵向滚动（隐藏滚动条，滚动事件不向外穿透）；每个刻度的高度用内联 `--floor-tick-step` 自适应（9–18px，楼层越多越紧凑），100 个楼层也不会溢出视口。

**定位 / 当前楼层算法（`ChatView`）**

- `floorMarkers` 从 `ordered`（已落库助手消息 + 乐观助手消息）中的 `assistant` 消息派生，每条消息的 `.msg` 带 `data-floor-id="<messageId>"` 作为滚动锚点；`ordered.map` 的助手消息、流式占位分别由 `data-floor-id` / `has-floor-wallpaper` 结构保持原有行为。
- `updateActiveFloor()` 使用用户阅读线（`.chat-body` 顶部下方 `clientHeight * 0.38` 处）判断当前楼层：最后一个顶部越过阅读线的楼层高亮；若滚动到底（距底部 <4px）则高亮最后一层。滚动事件 `handleBodyScroll` 中调用，同时由 `ResizeObserver`（观察 `.chat-body`）、窗口 `resize` 与 `ordered` / `sessionId` / `isLoading` 变化后在 `requestAnimationFrame` 中刷新；因此新回复自动吸底、展开攻略、壁纸加载、卸载消息等导致布局变化后当前刻度都保持正确。
- 点击刻度 `jumpToFloor(floorId)`：计算目标楼层并 `bodyRef.current.scrollTo({ top, behavior: 'smooth' })`，将目标滚动到对话区上方约 16% 处（偏移 20–88px 自适应）；立即把 `activeFloorId` 设为目标楼层。
- 点击高亮锁定：`floorJumpPinRef` 记录 `{ id, targetTop, until }`。平滑滚动期间（950ms 内）保持点击楼层高亮；滚动结束后只要 `scrollTop` 仍停留在 `targetTop`（未再手动滚动）就继续保留该楼层高亮。若点击的楼层靠近底部、滚动被夹在最后一段无法对齐到上方，也仍然高亮用户点击的楼层而不是误跳到最后一层；用户再次手动滚动使 `scrollTop` 离开目标位置后，pin 自动清除并恢复阅读线 / 底部规则。切换会话或角色时清除高亮与 pin。
- 只有在有 ≥2 个助手楼层时才渲染定位条；空会话、加载中、没有助手消息时不显示；不新增任何后端接口或数据字段，纯前端基于现有消息列表与滚动位置计算。

**验证（2026-12-20，生产后端 + 本地 Vite）**

- 浏览器专项测试 **13 / 13 通过、控制台 0 未捕获错误**（临时用户 43、带 1395 字长欢迎语的临时角色 305、会话 62 已清理）：用真实生产接口创建角色并真实发送 3 条消息，形成 4 个助手楼层（欢迎语 + 3 条真实回复）。
  - 仅 1 个欢迎语楼层时 `.chat-floor-nav` 不存在，且对话区已可滚动（scrollHeight 1347 / clientHeight 415）。
  - 第 1 条回复后定位条出现且 2 个刻度，高亮第 2 层并带 `aria-current`；第 2、3 条回复后依次变为 3、4 个刻度并从底部自动高亮最后一层；`aria-label` / `title` 带楼层序号和摘要；默认刻度 `10px×2px`、当前刻度 `20px×4px` 紫色。
  - 定位条 `position: absolute`、右侧距 `.chat-shell` 6px、`.chat-shell.has-floor-nav` 生效且 `.chat-thread` 右内边距 36px；外框 `pointer-events: none`、按钮 `auto`，不遮挡滚动。
  - 点击第 1 个刻度：滚动位置从 1443 回到 0，欢迎语楼层顶部位于对话区上方 20px，活动刻度切到第 1 层并平滑定位。
  - 点击第 2 个刻度：滚动到 1344（比点击前明显下移），第 2 个助手楼层顶部位于对话区上方 67px，活动刻度为第 2 层（该位置距底部仅 99px，验证点击锁定不会因接近底部而误跳最后一层）。
  - 手动 `scrollTop = 0`：当前楼层自动切回第 1 层；手动滚到距底 90px（越过阅读线且未触发原有 80px 吸底）：当前楼层自动切到第 2 层；手动滚到底部：当前楼层自动切回最后一层（第 4 层）。
- 截图：`docs/screenshots/user-flow/17-floor-nav-bottom.png`（4 个楼层刻度，底部当前楼层高亮）、`18-floor-nav-top.png`（点击欢迎语定位后顶部楼层高亮）。

### 4.6 首页角色频道 / 搜索：滚动预加载下一页（2026-12-20 深夜）

**问题**：首页角色卡网格（`ExploreGrid`）此前用普通 `useQuery` 一次性拉取第 1 页（登录 `/characters` `per_page=100`、游客 `/public/characters` `per_page=24`），没有分页也没有滚动预加载，生产 700+ 张角色中只有第一页可见；且 `官方 / 榜单 / 最新 / 老公 / 发现` 五个频道都走同一个 `useCharacters`，只能在前端对已加载的少量数据做筛选 / 排序，无法继续加载下一页。搜索页也复用同一个网格与 Hook。

**后端（提交 `fe5b350`，`CrudController` / `CharacterController` / `PublicController` / 两个角色 Resource）**

- `CrudController`（后台通用 CRUD 基类）新增可选能力，默认不改变其他资源：
  - `$searchableRelations`：关键字搜索额外匹配关联表（角色 `tags.name`）；
  - `$searchableJson`：额外以 LIKE 匹配 JSON / 文本列（角色 `tags_raw`）；
  - `$sortable`：追加允许排序字段白名单；
  - 非 `id` 排序时自动追加 `id` 同向次排序，保证相同点赞 / 时间值在分页时稳定，不重复不漏项。
- `CharacterController`（登录 `/characters`）：
  - 新增筛选 `lead`、`source`；搜索覆盖 `name` / `play_guide` / `tags.name` / `tags_raw`；
  - 可排序 `likes_count` / `chats_count` / `views_count` / `favorites_count` / `rating` / `published_at` / `created_at` / `grade`；
  - 新增 `sort=hot`（`COALESCE(likes_count,0)+COALESCE(chats_count,0)+COALESCE(favorites_count,0)`，与前端 `mapCharacter.hot` 一致）与 `sort=latest`（`COALESCE(published_at, created_at)`，与前端 `createdAt` 一致），均用 `id` 同向稳定排序。
- `PublicController`（游客 `/public/characters`）：
  - 新增 `lead`、`source` 筛选；搜索同样覆盖名称 / 游玩攻略 / 标签名 / `tags_raw`；
  - 新增 `hot`、`latest` 排序，其他原有字段排序追加 `id` 同向稳定次排序。
- `CharacterResource` / `PublicCharacterResource` 新增下发 `source`（`created/import/system`，仅用于频道筛选展示，不含任何创作者私有设定）。

**前端数据层（`endpoints.js`、`queryKeys.js`、`hooks.js`）**

- `endpoints.js`：新增 `publicApi.charactersPage(params)` / `charactersApi.listPage(params)`，把后端数组响应（或未来带 meta 的 paginator）归一化为 `{ items, page, perPage, hasMore, nextPage }`；当前每页固定 24 条；现有 `list()` / `characters()`（工作室、搜索计数旧调用）保持兼容。
- `queryKeys.characters(scope, tab, keyword)`：查询键包含登录态 scope、频道 tab 与关键字；`invalidateQueries({ queryKey: ['characters'] })` 仍可整体失效。
- `useCharacters(tab, query)` 改为 TanStack `useInfiniteQuery`：
  - `initialPageParam: 1`、`getNextPageParam: lastPage.nextPage`；每页 24 条；
  - 登录态走 `/characters`（`status=published`），游客走 `/public/characters`；
  - 频道参数下沉到服务端：
    - `discover`：`sort=id&direction=desc`；
    - `official`：`source=system&sort=id&direction=desc`（不再前端 `slice(0,12)` 截断，官方角色有多少加载多少，当前 24 张）；
    - `rank`：`sort=hot&direction=desc`；
    - `latest`：`sort=latest&direction=desc`；
    - `husband`：`lead=male&sort=id&direction=desc`（服务端筛选全部男性角色，当前 6 张；不会因为第 1 页全为女性而显示空列表）；
    - 搜索：附加 `search=<关键字>`，五个频道与搜索共用同一套分页参数。
  - 分页结果按角色 `id` 去重合并（实时新增角色会导致 offset 页边界轻微重叠，去重后不会出现重复 React key / 重复卡片）；
  - 返回仍保留 `data`（合并、按 tab / 关键词安全过滤后的列表）、`items`、`isBackend`，并透出 `isLoading` / `isError` / `error` / `refetch` / `hasNextPage` / `isFetchingNextPage` / `fetchNextPage`。

**前端界面（`ExploreGrid.jsx`、`flow-extras.css`）**

- 哨兵预加载：在网格底部渲染 `.explore-more-inner.is-sentinel`（“继续下滑，自动加载更多”）；`IntersectionObserver` 以 `.app-scroll` 为 root、底部 `rootMargin` 360px 提前预加载下一页（在距离底部约 180px 时就发起第 2 页请求，不必拖到最底）；不支持 `IntersectionObserver` 时回退为 `.app-scroll` scroll 监听。
- 状态提示：
  - 首次加载：`.explore-status.is-loading` 旋转圆环 + “正在加载角色卡…”；
  - 预加载 / 下一页加载中：`.explore-more-inner.is-loading` 紫色圆角胶囊 + 转圈 + “正在加载下一页…”；
  - 下一页失败：`.explore-more-inner.is-error` 显示“加载下一页失败：<后端错误>”与「重试」按钮；失败后停止自动触发，由用户点击重试，不会无限重试；
  - 首次失败：空状态样式 + 错误信息 + 「重试加载」按钮；
  - 没有下一页：`.explore-more-inner.is-end` “已经到底啦 · 共加载 N 张角色卡”；末页刚好整页（官方 24 条）时会在滚动到底后再确认一次空页，然后固定为到底状态；老公频道 6 条首屏即显示到底提示，继续下滑不重复请求。
- 保留原有行为：6 号位后的 VIP 推广卡只在全部已加载列表索引 6 处插入一次；卡片指针高光、搜索页同一 `ExploreGrid`、偏好「显示 NSFW 图片」关闭时的本地过滤均保留；NSFW 隐藏导致当前页可见数量减少时，哨兵仍会自动补拉下一页直到填满或到底。
- 搜索页（`SearchPage.jsx`）复用 `ExploreGrid`，只加载 / 计数当前已加载的匹配角色；随滚动加载下一页后计数自动更新（如搜索“女”：首屏“找到 24 个角色” → 加载完第 2 页“找到 27 个角色”）。

**验证（2026-12-20 深夜，生产后端 + 本地 Vite）**

- 后端 5 个 PHP 文件经 `php-parser` 语法检查通过；推送 `fe5b350` 后生产接口实测：
  - `/public/characters` 与登录 `/characters`：`lead=male` 仅返回 6 张男性卡、`source=system` 返回 24 张官方卡、`sort=hot` 按热度降序（首项“手作面包房的清晨”）、`sort=latest` 按发布时间降序、`search=治愈` 命中标签搜索；`source` 字段正常下发。
- 前端 `npm run build` 通过。
- 浏览器专项测试 **21 / 21 通过、控制台 0 未捕获错误**（临时用户 58、偏好 `show_nsfw=true`、已通过后台删除）：
  - 首屏 24 张；在距底部约 180px 时底部出现“正在加载下一页…”转圈胶囊，页面尚差约 180px 到底就发出 `page=2&per_page=24`（真实预加载，不是触底才请求）；
  - 加载完成后卡片从 24 继续增加（实时入库期间去重后为 47~48 张，无重复渲染），加载胶囊消失并恢复“继续下滑，自动加载更多”；
  - **全部五个频道**逐一验证：官方 `source=system` 首屏 24 张、首卡“山间民宿的冬日”与接口一致、滚动后到底提示“共加载 24 张角色卡”；榜单 `sort=hot` 首卡与全站热度第一一致、滚动加载第 2 页；最新 `sort=latest` 请求正确、滚动加载第 2 页；老公 `lead=male` 6 张全部为男性且顺序与接口一致、首屏即“已经到底啦 · 共加载 6 张角色卡”、继续下滑不重复请求；发现 `sort=id desc` 首屏 24 → 预加载第 2 页；
  - 登录态走 `/characters`（含 `status=published`），游客态走 `/public/characters`，两者都能滚动预加载第 2 页（游客 24 → 47/48 张）；
  - 搜索页输入“女”：请求带 `search=女`，首屏 24 张（“找到 24 个角色”），滚动后自动加载第 2 页至 27 张（“找到 27 个角色”、到底提示“共加载 27 张角色卡”）。
- 截图：`docs/screenshots/user-flow/19-explore-infinite-loading.png`（首页发现频道底部“正在加载下一页…”加载胶囊）、`20-explore-infinite-loaded.png`（第 2 页追加后的首页角色网格）。

### 4.7 模型计费并入对话 / 生图 / TTS 模型管理（2026-12-21）

**入口与字段**

- 管理台移除独立的「模型计费」菜单、资源与 `/admin/model-prices` 接口；计费直接挂在三个模型管理表单中，保存模型连接立即同步到结算价格表 `ai_model_prices`：
  - 对话模型：`输入收费价（USD / 1M tokens）`、`输出收费价（USD / 1M tokens）`、可选的缓存命中 / 缓存写入收费价，以及「启用按量计费」开关；默认模型 `MiniMax-M3.1-Flash` 同步为 `model_type=chat` 价格行。
  - 生图模型：`每张图片收费价（USD / 张）` + 「启用按量计费」；列表直接显示「$0.0035 / 张」。
  - TTS模型：`计费时长（秒）` + `该时长收费价（USD）` + 「启用按量计费」；例如 `10` 秒 + `0.01` 即「每 10 秒 $0.01」，列表显示「$0.01 / 10 秒」。
- 对话模型计费仍按 token 用量（输入 / 输出 / 缓存命中 / 缓存写入，USD / 1M tokens）；生图按成功张数 × 每张价；TTS 改为**按秒计费**：预授权按文本长度和语速估算秒数，成功后按 MiniMax 返回的 `audio_length`（`duration_ms` 毫秒）换算实际秒数结算，公式为 `音频秒数 ÷ unit_seconds × unit_price × 10,000`，缺失时长才回退估算。原先按千字符（kchar）的 TTS 口径已废弃。
- 启用计费且连接为 `active` 时，后端校验必填价必须大于 0（对话输入 / 输出、生图每张价、TTS 时长与价格）；媒体连接的 API Key 可留空，服务端回退 `MINIMAX_API_KEY`，不再因新建生图 / TTS 模型行覆盖环境密钥而失效。
- 数据库迁移：`api_connections` 增加计费列（`input_price`、`output_price`、`cache_read_price`、`cache_write_price`、`unit_price`、`unit_seconds`、`billing_enabled`）；`ai_model_prices` 增加 `api_connection_id`、`unit_seconds`。模型连接删除 / 改为 disabled / 改为 error 时，同步停用其结算价格行。

**已写入生产的 MiniMax 官方 USD 价（2026-12-21）**

| 模型 | 计费口径与落库值 |
| --- | --- |
| `MiniMax-M3.1-Flash`（对话连接 #2） | 输入 $0.15 / 1M tokens；输出 $0.60 / 1M tokens；缓存命中 $0.015 / 1M tokens；缓存写入留空按输入价 |
| `image-01`、`image-01-live` | 各 1 条生图模型连接，每张 $0.0035 |
| `speech-2.8-hd`、`speech-2.6-hd`、`speech-02-hd` | 每 10 秒 $0.01（即 $0.001/秒） |
| `speech-2.8-turbo`、`speech-2.6-turbo`、`speech-02-turbo` | 每 10 秒 $0.006（即 $0.0006/秒） |

价格来自 MiniMax 国际站 USD 官方定价（`https://platform.minimax.io/docs/pricing/overview`），直接作为用户收费价、不另乘倍率。TTS 官方按字符计费（HD $100 / 1M 计费字符、Turbo $60 / 1M 计费字符；国内站 HD ¥3.50 / 万字符、Turbo ¥2.00 / 万字符，1 个汉字算 2 个计费字符），按约 10 个计费字符/秒（约 5 个汉字/秒、1x 语速）折算为每秒价并配置为「每 10 秒」：HD $0.001/秒、Turbo $0.0006/秒。实际结算按生成音频真实时长（秒）计算，因此实际语速与原换算假设的差异会由时长体现；`unit_seconds` 可按需调整。

**验证（生产 API + 本地 Vite）**

- 后端 11 个 PHP 文件语法检查通过；迁移在生产执行成功；提交 `8b2e4f9`（计费并入模型字段与按秒结算）等已推送。
- 生产 API 专项测试 **15 / 15 通过**：对话 / 生图 / TTS 价格字段及开关落库回读；独立 `/admin/model-prices` 返回 404；`/media/options` 中图片 / TTS 可选模型完整且 `image_configured` / `tts_configured` 均为 true；临时用户在预授权测试金币下真实完成对话、生图、TTS 调用并成功结算——对话审计快照 `input_price_usd=0.15 / output_price_usd=0.60 / cache_read_price_usd=0.015`，生图 `unit_price_usd=0.0035 / unit_label=image / unit_count=1`，TTS `unit_price_usd=0.01 / unit_seconds=10 / unit_label=second`，实际音频约 0.756 秒按秒折算并结算。临时会话 / 角色 / 用户已清理。
- 浏览器管理台测试 **10 / 10 通过、控制台 0 未捕获错误**：菜单无独立「模型计费」；对话模型列表及编辑表单展示并回填 $0.15 / $0.6 / $0.015 与计费开启；生图模型列表 / 表单展示并回填 $0.0035 / 张；TTS 模型列表 / 表单展示并回填每 10 秒 $0.01（Turbo $0.006），保存后生产连接字段与结算同步保持不变；旧 `/admin/sillytavern-tool/model-prices` 不再渲染模型计费板块。
- 前端 `npm run build` 通过；前端提交 `9944f2e` 已推送。截图为本机验证产物：`admin-model-pricing-chat.png`、`admin-model-pricing-chat-form.png`、`admin-model-pricing-image.png`、`admin-model-pricing-tts.png`、`admin-model-pricing-tts-form.png`（位于测试工作目录，未纳入版本库）。

### 4.8 积分口径改为 token 加权用量 ÷ 5、向上取整到 100 倍数与尾部透支（2026-12-22）

**计费规则（已生效）**

- 对话 / 翻译原始积分：`(未缓存输入 × 输入价 + 缓存命中 × 缓存读取价 + 缓存写入 × 缓存写入价 + 输出 × 输出价) ÷ 5`；`token_points_divisor=5`。1 积分仍为 $0.0001，`US$1 = 10,000 积分`，不再除 100 再乘 10,000。
- 最终扣分：恢复并保留 **向上取整到 100 的倍数、最低 100 积分**（`point_step=100`、`minimum_points=100`）；价格快照写入 `token_points_divisor=5 / point_step=100 / minimum_points=100`，历史记录保持各自快照。更新提交 `10aa865`。
- **不冻结资金**（`58df34b`，迁移 `2026_12_22_020000_add_estimated_points_to_ai_billing_records.php`）：调用前不再写 `wallet_accounts.locked_coins / locked_diamonds`、不增加 `coin_lots.locked_amount`、不扣余额，`held_coins / held_diamonds / held_credit_points` 新记录均为 0。**2027-01-02 调整后**：文字生成只要求当前实际可用积分 > 0 且无透支欠款，不再按 `messages + max_tokens` 预估值拦截，也不再生成预估敞口；文字待结算记录 `estimated_points=0`，完成后按真实 usage 扣款。固定单价的生图 / 语音仍按“可用余额 + 500 透支额度 ≥ 本次固定成本”校验，生图 / 语音提示改为“本次需要 X 积分…剩余可透支额度 Y 积分，还差 Z 积分”。
- 回复完成后按真实 usage 结算：直接从可用金币批次（FEFO）→ 可用钻石扣除实际积分（按实际值向上取整 100 倍数）；仍不足的部分记入 `wallet_accounts.billing_debt` / `ai_billing_records.overdraft_points`，小额透支上限 `overdraft_limit_points=500`（$0.05），超过上限才记 `uncovered_points`。上游失败 / 取消仅把记录标为 `released`，不涉及资金退回。超时仅在真的 180 秒超时结算时收取「输入 token 积分 + 500 积分」（100 取整）。
- 存在未结清透支欠款时，新 AI 调用直接提示“您有 X 积分透支欠款，充值或完成任务领取积分会自动抵扣；结清后才能继续使用 AI”并拦截，不产生计费记录；充值 / 签到 / 任务奖励 / 后台调增到账（`WalletService::credit`）及查看 `/wallet` 时自动用可用余额抵扣欠款（金币批次 FEFO → 钻石），写钱包流水“AI 计费 · 透支欠款抵扣”。
- 修复 `applySettlement` 超冻结补扣钻石时把本次已消耗的 `held_diamonds` 重复计为可用余额的问题，保证 `charged_coins + charged_diamonds + overdraft_points = rounded_points`、`uncovered_points=0`（在透支额度内）。
- 迁移 `2026_12_22_010000_add_billing_overdraft_and_integrity.php`：`wallet_accounts.billing_debt`、`ai_billing_records.held_credit_points`、`ai_billing_records.overdraft_points`；`2026_12_22_020000_add_estimated_points_to_ai_billing_records.php`：`estimated_points`。旧 held 字段仅用于历史记录兼容，新记录不再使用资金冻结。

**旧“每条都扣 100”核对结论（2026-12-21 生产数据）**

- 公式本身正确：原价格 + 原最低 100 / 100 步长导致 143 条已结算对话中 140 条实扣 100（12-21 当天 133 条全部 100；仅 12-20 旧价 $10/$50 时期的 3 条扣 200/300）。原始积分中位数约 10.07、90 分位约 16.14（旧 /100 口径），因此短对话几乎全部触发 100 保底；用户 4 当时 500 钻石余额被“正常冻结 + 500 超时罚金”组成的 600 冻结拦住，实际成功只需扣 100。
- “除 5 后按 100 向上取整”口径下核算示例（注意加权和）：`3446×0.30 + 470×1.20 = 1033.8 + 564 = 1597.8`，`1597.8 ÷ 5 = 319.56` → 向上取整到 100 的倍数，实扣 **400 积分**（不是 1233.8÷5=246.76；原临时加法少算了输出项）。

**用户侧文案 / UI**

- 顶栏改用“可用积分”净额 = 永久积分（原钻石，不过期）+ 限时积分（原金币，30 天有效）- 透支欠款；悬停 title 展开构成。
- 会员中心钻石页签重写说明：1 积分=$0.0001、加权 token ÷ 5、最终积分向上取整到 100 的倍数（最低 100 积分）；用 `3446×0.30 + 470×1.20 → 1597.8÷5=319.56 → 400 积分` 举例；解释永久/限时积分、先金币后钻石、500 积分透支与欠款结清；有欠款时展示欠款额。前端同步提交 `e16aadd` / `6952fb5`（透支上限 500）/ `23a34c0`（发送时不冻结积分、回复完成后按实际用量从可用积分扣除）。
- 个人页钱包卡片改为“可用积分 / 限时积分（金币）”；`GET /wallet` 新增 `billing_debt`、`available_points`、`overdraft_limit_points`，`UserResource.wallet` 带 `billing_debt`。

**验证（生产 API + 本地 Vite，2026-12-22）**

> 以下为 2026-12-22 当时策略的历史回归记录；其中“按预计消耗拦截文字消息”已被 2027-01-02 的调整取代。

- 后端提交 `9f3a584`（口径/去超时冻结/透支）、`92eb5bb`（结算变量修复）、`f06c9af`（补扣钻石去重）、`10aa865`（恢复 100 取整）、`766eb1e`（小额透支上限改 500）、`58df34b`（取消资金冻结、按实际用量直扣）、`ead7f6e`（清理临时迁移入口）、`855f22c`（文档）；前端 `fb53be4`（积分文案/顶栏/会员中心/个人页）、`e16aadd`（会员中心 100 取整说明）、`6952fb5`（会员中心默认上限 500）、`23a34c0`（不冻结文案）。后端 PHP 语法检查通过，`npm run build` 通过。
- 生产 API 回归 **52 / 52 通过**：
  - 用户 A 初始 500 积分，发送 DeepSeek-Flash 短消息过程中轮询 `/wallet`：4 次采样均为余额 500、可用积分 500、`locked_diamonds=0`、`locked_coins=0`，证明请求期间不冻结资金；输入 100 / 输出 179 tokens，加权 244.8 → `244.8÷5=48.96` → 向上取整 100 → 实扣 **100 积分**，余额 400；MiniMax-M3.1-Flash 短消息加权 24.87 → 4.974 → 实扣 **100**，`estimated_points=200`，`held_coins=held_diamonds=held_credit_points=0`、`hold_allocations=[]`。
  - 用户 B 初始 100 积分发较长消息：预计 `estimated_points=600`（仅敞口校验，不冻结），成功完成；输入 2501 / 输出 37 tokens，加权 794.7 → 158.94 → 实扣 **200 积分**，结算为 100 钻石 + **100 透支欠款**、无 uncovered。下一条请求被“透支欠款/结清后才能继续使用 AI”拦截且不新增计费记录。
  - 给用户 B 充值 500 积分后自动抵扣 100 欠款，钱包剩 **400 可用积分、欠款 0**，流水出现 -100“AI 计费 · 透支欠款抵扣（钻石）”。随后超长消息预计消耗 1400 > 可用 400 + 透支额度 500，被明确拦截（“本次预计最多需消耗 1400 积分，当前可用 400 积分，剩余可透支额度 500 积分，还差 500 积分”），无冻结/预授权字样；余额仍 400、欠款 0、计费记录不新增。结清后新短消息恢复（原始 9.3 → 实扣 100，余额 300）。临时用户、角色、会话均已清理。
- 浏览器钱包文案测试 **6 / 6 通过**：会员中心展示新口径（除以 5 后向上取整到 100 的倍数、最低 100）、示例 319.56→400 积分、500 积分透支上限与“发送时不冻结积分，回复完成后按实际用量从可用积分扣除”说明，不再出现“最小单位 100 点 / 预授权 / 不足1积分取整”；首页顶栏与个人页显示可用积分净额并与 `/wallet.available_points` 一致。

## 5. 角色创建与权限边界

- 所有登录用户都可以创建角色卡；普通用户创建强制进入 `draft`、`source=created`，且不能通过 `PUT /characters/{id}` 的 `status` / `source` 字段绕过发布校验。
- 读取：管理员不受限；普通用户只能看到自己创建的全部角色（含草稿/私密/归档）以及已发布且 `visibility ∈ (public, unlisted)` 的别人的角色。
- 写入：更新 / 删除 / 发布 / 下架只能由管理员或角色所有者本人操作（同租户其他用户访问会得到 404/403）。
- 发布校验：名称必填、`creator_notes` 至少 32 字、描述或开场白至少一项非空；发布保留当前 `visibility`（private / unlisted / public），不再强制公开。
- 标签：编辑时空 `tag_ids` 数组也会清空原标签（修复 `filled([])` 不触发的问题）。
- 发布后可调用 `POST /characters/{id}/unpublish` 下架为草稿。
- 封面：`POST /uploads/image`（登录用户）支持 `scope=characters`，图片保存为 UUID 文件名并可公开只读；世界书等其它 scope 仍仅管理员可上传。

## 6. 已验证内容（2026-12-20 凌晨，针对生产 API + 本地 Vite 页面）

- **后端用户链路 API 测试 26 项，24 项通过，另 2 项为测试脚本假设问题（非功能缺陷）**：注册 → 普通用户封面上传 → 创建草稿 / 防绕过发布 → 发布校验 → 公开展示 → 开场白落库与变量替换 → 设置保存 → 真实 SSE 回话 → 重新生成 → 撤回 → 我的人设 / 通知偏好 → 签到与并发领取（仅一次入账）→ 旧回调 404；测试临时用户 / 角色 / 会话均已清理。两条失败断言分别是：① 断言“发布后 publish_card 进度的状态为 claim”，但当前生产任务表没有 `publish_card` 任务记录，进度为 null 是预期（见第 3 节）；② 重新生成测试断言新旧回复文本必须不同，而模型两次都恰好回复“连接正常”，改为核对消息 ID 递增 / 数量仍为 1 条新助手回复即可确认功能正常。
- **后端 USDT 集成测试 23 项全部通过**：临时测试渠道（rate=0.01 验证金额不足拒绝、rate=1 验证到账）、真实主网已确认交易校验（0x 前缀 + 大小写规范化）、订单 pending/paid、会员 7 天有效期、赠送 105000 钻入账与钱包流水、幂等重放、跨订单防重放、取消订单、已取消不可再支付、编辑渠道保留 USDT 驱动。测试渠道与测试用户已删除，测试后 `payment-options` 恢复 `usdt_available=false`。
- **前端浏览器端到端 UI 测试 29 项全部通过、控制台 0 未捕获错误**：任务中心真实进度 / 签到 / 领取、工作室编辑回填 / 本地封面上传入口 / 保存并发布保持 private、对话自动建会话与开场白、对话设置（模型下拉 / 温度 1.15 保存 / 我的人设写入偏好 / 长期记忆 tab）、AI 创作工具双 tab 与真实 TTS 请求的错误展示、发送消息 SSE / 重新生成 / 撤回 / 新建对话、会员中心 USDT 支付方式、支付弹窗（金额 / 地址 / 倒计时 / 非法 TxID 本地校验 / 取消订单）、我的订单列表。
- **多人设追加测试**：后端 API 19 / 19 通过，浏览器 UI 14 / 14 通过（2026-12-20，详见第 4.1 节）。
- **思考中状态提示追加测试**：浏览器 UI 9 / 9 通过（真实发送 + 模拟思考模式 / 长等待，详见第 4.2 节）。
- **模型设置与自动生成追加测试**：浏览器 UI 18 / 18 通过（模型设置 / 自动生成触发 / 结果挂载 / 关闭开关 / 手动按钮模型传递，详见第 4.3 节）。
- **楼层壁纸与自动朗读追加测试**：浏览器 UI 17 / 17 通过（初始封面 → 生成配图设为本楼层壁纸 → 无配图楼层继承上一层；自动语音完成后自动调用播放朗读，详见第 4.4 节）。
- **对话楼层定位条追加测试**：浏览器 UI 13 / 13 通过（真实 4 个助手楼层、刻度显示 / 高亮样式 / 点击平滑定位 / 阅读线滚动跟踪 / 底部规则，详见第 4.5 节）。
- **首页频道 / 搜索无限滚动追加测试**：后端接口筛选 / 排序实测通过、PHP 语法检查通过；浏览器 UI 21 / 21 通过（五个频道 + 搜索 + 游客预加载 / 加载态 / 到底态 / 实测去重，详见第 4.6 节）。
  - 测试时 MiniMax 生图 / TTS 上游均返回 `2056 已达到 Token Plan 用量上限`：对话页 AI 创作抽屉正确展示可读错误且无静默失败；补充直测 `POST /images/generate` 与 `POST /voices/generate` 同样返回该上游 502 错误。生图 / 语音的模型与音色选项、请求链路、错误展示均已验证；此前既有额度正常时已实测生成真实图片与 MP3。额度恢复后即可用，本次没有为了绕过额度限制而修改上游或后端。
- `npm run build` 通过；后端全部改动 PHP 文件经 `php-parser` 语法检查通过。

## 7. 已知边界 / 后续建议

1. **USDT 收款地址由管理员配置**：当前生产没有启用渠道，必须填写真实可用的 TRON 收款地址并启用后，用户端才会出现 USDT 支付；不要填写测试地址。建议配置 TronGrid API Key 降低公共节点 429 概率（即便 429 也会自动降级到 Tronscan）。
2. **AI 生图 / TTS 已接入按量计费**：生图按张、TTS 按实际音频秒数预授权并结算（2026-12-21 起，见 4.7）；上游额度不足或调用失败会释放预授权并返回可读错误，暂无每日调用次数上限。TTS 上游官方按字符计费，平台按秒价换算是近似口径，语速 / 语言差异或上游调价后可在模型管理表单直接调整价格。
3. **任务表缺少发布类任务**：`publish_card` 动作已接线，但生产任务表当前没有该类型的任务记录；需要在后台新增才会出现进度。若新增 `invite` / `telegram` 等任务，也需确认目标值配置合理。
4. **预设 / 世界书运营配置**：生产预设均私密非默认、世界书为 0，普通用户预设 / 长期记忆下拉为空是权限和数据的正确表现，不是界面没接；建议管理员发布一份公开预设或设置默认预设、创建公开世界书后体验完整设置项。
5. **未纳入本次变更的已知次要项**：角色列表接口尚未返回 paginator 的 `total/last_page` 元信息（当前前端按每页数量判断是否还有下一页，末页刚好整页时会多确认一次空页；搜索“找到 N 个角色”为已加载数量，随滚动递增）、收藏列表页面、会员升级的等值统计字段（`total_spent` 等尚未由 UserResource 返回真实聚合）、图片/语音的历史记录页 “History” 仍是计数提示、提现 / 兑换码仍是未开放提示。这些不影响本次主链路闭环，但建议后续迭代。
6. **旧模拟支付 / 无签名回调永久关闭**：部署后任何调用 `/api/v1/payments/callback` 都会得到 404；前端已无该调用。
7. **测试数据清理**：临时用户通过后台软删除；其测试订单 / 会员流水保留在数据库（仅关联已软删的用户，真实用户不可见）。生产支付渠道测试后已删除，当前 `payment_channels` 为空。
