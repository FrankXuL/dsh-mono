# dsh-mono 实施 TODO

> 每天一个单元，每个单元可独立收尾。**开工前先读同目录的 `plan.md` 与 `report.md`。**
> 每个单元末尾的 prompt 可直接复制给下一个会话。

## 使用方式

1. 找到第一个 `[ ]` 未完成的单元。
2. 把该单元下面的 **Prompt** 整段复制给新会话。
3. 会话结束后，把 `[ ]` 改成 `[x]`，并在该单元末尾追加一行完成日期与实际产物路径。
4. 如果单元做到一半停工，在单元末尾写「**中断点**：...」，下次会话从那里继续。
5. **提交推送**（每个单元必做，见下）。

**规则**：一个会话只做一个单元。做不完就停在干净的状态（能 `node --check`、能构建），不要留半截。

## 每个单元收尾必做：提交并推送

仓库：https://github.com/FrankXuL/dsh-mono （`main` 分支，已设 upstream）。

**过关标准全部验证通过后**，才算这个单元完成。然后按顺序：

```bash
npm run build                      # 确保 client.js 是最新的
node --check client.js             # 语法闸门
git add -A
git commit -m "T0X: <一句话说清这个单元做了什么>"
git push
```

提交信息的要求：

- 标题行 `T0X: <做了什么>`，例如 `T04: 每栏标签条 + preview 临时态`
- 正文写**验证结果**（实测数字、CDP 证据摘要），不要只写"完成了"
- 如果有已知限制或取舍，写进去
- 例：

      T04: 每栏标签条 + preview 临时态

      标签状态改为 {tabs:[{sessionId,preview}], activeIndex}。
      连点 5 个会话后 preview 位始终 1 个；双击与发消息均能转正；
      关光标签后栏保留空态。CDP 实测零异常。

      已知限制：会话标题从 sessions.list 的 field 取，
      取不到时退回 sessionId 前 8 位。

**不要提交半成品**。单元没做完就停在干净状态，不要 commit——下一个会话接着写。

---

## 阶段 1：可用的多栏（L）

### [x] T01 — 工程骨架与开发回路

**目标**：把探针版的单文件拆成可维护的模块结构，并建立「改完能看到」的回路。

**要做**
- 目录：`src/client/`（`index.js` 入口、`layout/`、`panes/`、`session/`、`persist/`、`style.css`）
- 拆掉 `client.js` 里的探针代码，保留已验证的三条：`SessionProvider` + `renderFactorySlot`、`sessions.binding` 现取、`retain(id,{source:"mono"})`
- 写一个 `scripts/dev.mjs`：把 `src/client/*` 拼成 `client.js`（无依赖的最小拼接，不做 tree-shaking）
- `package.json` 的 `files` 更新，`docs/DETAIL.md` 补「开发」一节

**过关**
- `node --check client.js` 通过
- 装进一次性 profile（`dsh plugin --profile dev-mono add file:<repo>`）后，侧栏出现 Mono，点进去不报错
- 改一个字符串，跑 `npm run build` 后刷新页面能看到变化

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 和 todo.md 的 T01。

你现在的任务：把 dsh-mono 的探针版单文件（client.js，约 220 行）拆成可维护的模块结构，并建立开发回路。

约束：
- 只做 T01，不做后续单元的功能。
- 必须保留探针已验证的三条技术要点（SessionProvider + renderFactorySlot 拿原生会话；sessions.binding 每次现取；retain 传自定义 source "mono"），不要"优化"掉它们。
- 不要引入打包器，写一个最小的拼接脚本即可。
- 验证方式：装进一次性 profile（不要碰 desktop），用无头 Chrome + CDP 确认侧栏有 Mono、点进去渲染正常、控制台无异常。

完成后：报告改动文件、验证结果、以及任何你在拆分中发现的问题。
```

**完成** 2026-11-16

产物：`src/client/{index.js,base.js,style.css}`、`src/client/session/reference.js`、`src/client/panes/{Pane.js,PaneTree.js}`、`src/client/layout/tree.js`（占位）、`src/client/persist/index.js`（占位）、`scripts/build.mjs`、`client.js`（产物，239 行 / 10.5 KB）、`docs/DETAIL.md`「开发」节、`package.json`（`scripts.build` + `files`）。拼接脚本按会话指令命名为 `scripts/build.mjs`（本单元原文写作 `dev.mjs`）。

验证：`node --check client.js` 通过；dev-mono 一次性 profile（`link:` 安装）侧栏出现 Mono，点进去 2 栏 2 个原生输入框、真实会话文本，控制台 0 条日志 / 0 条异常；改 `label: () => "Mono"` 为 `"Mono DEV"` → `npm run build` → 新页面侧栏变 `Mono DEV`，回退后复原。

**顺带收口 07 票**（重载时 `SlotAssemblyError: scope 'session-maybe'…`）：差分证明它是宿主卸载期时序噪声，只在「网关已死 + 旧页正在卸载」时偶发，健康刷新不复现；而触发它的 `children: { "mono.pane": … }` 声明是 load-bearing（宿主靠它注入 `SessionProvider`/`renderFactorySlot`，删掉每栏退化成 `no SessionProvider`），因此保留声明并把结论写进 `src/client/index.js` 注释与 `docs/DETAIL.md`。

---

### [x] T02 — 布局树数据模型

**目标**：写好嵌套二分树的纯函数层，**不碰 UI**。

**要做**
- `src/client/layout/tree.js`，导出：
  - 类型形状：`{type:"leaf", paneId}` / `{type:"split", dir:"row"|"column", children:[], sizes:[]}`
  - `splitPane(tree, targetPaneId, dir, newPaneId, before)` —— 同方向归组为兄弟、异方向嵌套
  - `removePane(tree, paneId)` —— 父节点只剩一个孩子时塌缩
  - `movePane(tree, fromPaneId, toPaneId, edge)` —— 同轴交换保 sizes、异轴嵌套
  - `normalizeSizes` / `equalSizes`
  - `neighborPaneId(tree, paneId, dir)` —— 焦点邻接
- 每个函数配 `assert` 自检，`node src/client/layout/tree.js` 能直接跑

**过关**
- `node src/client/layout/tree.js` 全绿
- 覆盖这些边界：连续同向分栏不套娃、垂直边嵌套而非替换、关到只剩一个 leaf 时塌缩、sizes 归一化后和为 1

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 的「三阶段路线」阶段 1，和 todo.md 的 T02。

你现在的任务：只写布局树的纯函数层，不碰任何 React/DOM。

参考思路（不要复制代码，自己实现）：monocode 的 src/features/workspace/model/layout.ts 里 splitPaneRelative / removePane / movePane 的处理方式。可以读 /tmp/monocode 下的源码理解思路，但代码要自己写、风格统一。

必须覆盖的边界：
1. 连续同方向分栏 → 归为兄弟节点等分，不嵌套
2. 垂直方向 → 在目标处嵌套新 split，不是替换
3. 关栏后父节点只剩一个孩子 → 塌缩掉那层 split
4. 同轴移动 → 交换顺序但保留 sizes
5. sizes 归一化后和为 1

每个函数配 assert 自检，node 直接跑能验证。不要写 UI，不要写 CSS。

完成后：报告导出的函数签名、自检覆盖了哪些边界、以及你对"塌缩"和"同轴归组"的具体判定规则。
```

**完成** 2026-11-17

产物：`src/client/layout/tree.js`（布局树纯函数层 + 17 项 assert 自检）。验证：`node src/client/layout/tree.js` 全绿（17 passed，退出码 0）；覆盖同轴归组、异轴嵌套、塌缩、同轴移动保尺寸、sizes 归一化、8% 最小尺寸钳制，以及「5 次分栏 + 2 次关闭」组合用例。

---

### [x] T03 — 渲染布局树 + 原生会话

**目标**：把 T02 的树渲染成真正的多栏，每栏跑宿主原生会话。

**要做**
- `src/client/panes/PaneTree.js`：递归渲染 `split`/`leaf`，用 CSS Grid 或 flex 按 sizes 分配
- `src/client/panes/Pane.js`：`SessionProvider` + `renderFactorySlot("conversation.content")`
- 栏之间可拖宽（先只做拖动，动画归 T08）
- 栏内渲染 `conversation.session.header`（原生头），**去掉 widthControls**
- 一个「+」按钮：在当前栏分出新栏

**过关**
- 能开两栏，各自渲染真实会话和输入框
- 两边都能发消息
- 宿主原生的「标准模式 / 费用明细 / 子智能体」chips 在栏内可见
- 控制台无异常

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 的「技术要点」一节，和 todo.md 的 T03。前置：T02 已完成，布局树纯函数在 src/client/layout/tree.js。

你现在的任务：把布局树渲染成真的多栏，每栏跑宿主原生会话。

关键约束（探针已实测，不要改）：
- 每栏：SessionProvider({session:{sessionId,binding}}) 包住 renderFactorySlot("conversation.content",{variant:"embedded",phase:"active"})
- binding 每次渲染用 sessions.binding(id) 现取，绝不缓存
- 保留会话用 sessions.retain(id,{source:"mono"})，source 必须是 "mono"
- 另外要渲染 conversation.session.header 才有原生头，但**不要**渲染 widthControls

过关：两栏都能显示真实会话+输入框，两边都能发消息，原生 chips 可见，零控制台异常。

验证用一次性 profile + 无头 Chrome CDP，不要碰 desktop profile。

完成后：报告栏内渲染的组件结构、你如何去掉 widthControls、以及实测截图或 DOM 证据。
```

**完成** 2026-11-17

产物：`src/client/panes/PaneTree.js`（递归 split/leaf、sizes→flex-grow、sash）、`src/client/panes/Pane.js`（SessionProvider + 原生体 + 原生头探测）、`src/client/index.js`（布局树状态、+ 分栏、页面级 retain 持有）、`src/client/style.css`（分栏/sash/栏容器）、`scripts/build.mjs`（MODULES 加入 `layout/tree.js`）、`client.js`（46575 bytes）。

验证（一次性 profile `/tmp/dsh-t03` + 无头 Chrome CDP）：分栏前 1 栏 / 分栏后 2 栏 + 1 条 sash，宽度 367/367，两栏 `textbox` 各 1、`data-composer-seat` 各 1，`data-conversation-session` 分别为 `session-965c64a7…` 与 `session-0bc339ab…`；`exceptions/errors/warnings` 全 0；widthControls 选择器全页 0。

**已知缺口（决策：路线 A）**：宿主原生 `conversation.session.header` 挂不进栏。槽名全应用只允许声明一次，且只有声明它的 entry 能渲染（`dsh-client-ui-renderer` 的 `SlotOwnershipError`），第三方 main panel 既不能重复声明（boot 失败）也不能裸渲染（SlotAssemblyError）。因此栏内暂时没有「标准模式 / 费用明细 / 子智能体」chips，本单元过关第 3 条未达成。代码里留了**一次性能力探测**（`useNativeHeader`：在 effect 里 try 一次 `renderSlot`，抛错记 absent，全页共享），宿主哪天放开 slot，栏内原生头与 chips 自动出现，无需改码；探测本身不产生任何控制台输出（实测 0 异常）。分栏时曾出现 `conversation.input: resolved no binding`：根因是 split 重挂载时 retain 计数瞬间归零；已在 `MonoRoot` 加页面级会话持有修复（`index.js:65-78`）。

---

### [x] T04 — 每栏标签条 + preview 临时态

**目标**：每栏一条标签，一标签一会话，带 preview 替换与转正。

**要做**
- 标签数据结构：`{sessionId, preview:boolean}`，栏状态 `{tabs:[], activeTab}`
- 标签条 UI：点击切换、中键/×关闭、`+打开`
- preview 规则：点侧栏开新会话进 preview 态（斜体）；再开一个替换掉它；双击或发消息转正
- 空栏态：没有标签时显示「从这里开始」

**过关**
- 连点 5 个侧栏会话，标签条始终只占 1 个 preview 位
- 双击 preview 标签 → 变常驻（斜体消失）
- 在 preview 标签的输入框发消息 → 自动转正
- 关掉最后一个标签 → 栏还在，显示空态

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 的决策表（第 3、4 条：每栏标签条、preview 临时态），和 todo.md 的 T04。前置：T03 已完成，多栏能渲染原生会话。

你现在的任务：给每栏加标签条，实现 preview 临时态。

规则：
- 一个标签 = 一条会话
- 点开新会话进 preview（斜体标题），下一个点开替换它，不累积
- 双击标签 或 在该标签发消息 → 转正（去掉 preview 标记）
- 关掉最后一个标签后栏保留，显示空态

注意：preview 替换只在「同一栏内」生效。

验证用一次性 profile + 无头 Chrome CDP：连续点开 5 个会话看标签数、双击看是否转正、发消息看是否转正。

完成后：报告标签状态的数据结构、preview 替换的判定逻辑、以及你如何处理"从侧栏点开"这个入口。
```

**完成** 2026-11-22

产物：`src/client/state/workspace.js`（页面级布局 store：`panes: {[paneId]: {tabs:[{sessionId, preview}], activeIndex}}`，T03 的 `{[paneId]: sessionId}` 读取时升级；preview/replace/close/promote 纯函数 + 自检）、`src/client/panes/TabStrip.js`（标签条，标题 title→displayTitle→id 前 8 位）、`src/client/panes/PaneTree.js`（叶子 = 标签条 + 空态）、`src/client/panes/Pane.js`、`src/client/session/reference.js`（`useSessionList`）、`src/client/index.js`（页级 watch：侧栏 mainView 选择 → preview 标签；updatedAt 走时 → 转正；`heldKey` 覆盖所有栏的所有标签）、`src/client/style.css`（标签/空态样式）、`scripts/build.mjs`（MODULES 加入 `state/workspace.js`、`panes/TabStrip.js`）、`client.js`（67913 bytes）。

验证（一次性 profile `/tmp/t04home` + 无头 Chrome CDP，桌面 profile 未动）：连点 5 个侧栏会话，每次读到的都是 2 个标签（1 常驻 + 1 preview）、`previews:1`，preview 标签 `class="mono-tab mono-tab-active mono-tab-preview"` / `data-mono-preview="true"` / `font-style:italic`，标题依次被替换（ksfloan → kspay-ui → [#00] 前端 → kspay-orbit → [#00] 双通道）；双击 preview → `data-mono-preview="false"`、去掉 `mono-tab-preview`、`font-style:normal`；在 preview 标签的输入框发消息（本轮因额度用尽失败，但消息已落盘）→ 同样转正；逐个关掉两个标签 → `panes:1`、空标签条 + `[data-mono-empty]` 文案「从这里开始 / 打开会话」；「Split right」→ `panes:2`、两条标签条、新栏 `tabs:[]` + 空态，不继承邻居标签。控制台 0 条 `[mono]` 输出、0 个未捕获异常。

**已知限制**：① **侧栏点开会切走宿主主栏**（`layout.selectPanel(null)` 会卸载 MonoRoot）——审查实测：开 Mono(1 栏) → 点侧栏会话 → `mono:false`、栏数 0 → 点回 Mono 才看到新的 preview 标签。状态确实保住了（页面级 store 生效），但**视图被打断**：插件的核心用法就是「把侧栏会话拉进我并排的栏」，每拉一次就被踢出去再手点回来。这不是可接受的限制，是本单元的主交互缺口，由 **T04b** 补。也因此"在 preview 标签里发消息"通常发生在宿主的 Conversation 里，转正靠会话列表的 `updatedAt`（`manager.handleSessionActivity` 落盘时间戳），而不是栏内 React 状态。② 首次扫到的 `updatedAt` 可能是本地索引的旧值，baseline 用 `max(updatedAt, Date.now())` 锚定打开时刻，否则一次陈旧重投影会被误判成"发了消息"。③ 会话没有选模型时，发送按钮可点但静默不发（无 `updatedAt` 变化），因此那种会话里的发送不会转正——这是宿主行为，不是标签逻辑。④ 无标签时会话仍被页面级 retain 持有（`heldRef` 只增不减，同 T03 已知权衡）。

---

### [x] T04b — 会话入口：栏内选择器 + 弹回

**为什么单独一个单元**：T04 的 6 条验收都过了，但它没料到「宿主打开会话会卸载 Mono」这件事，于是"把侧栏会话拉进栏里"这个主交互实际不可用。这是 T04 交付缺口，不是新功能，所以挂在它后面而不是改历史结论。

**目标**：往栏里加会话不再被踢出多栏视图；同时保留一条明确的路回宿主视图。

**要做**

1. **栏内会话选择器（D）**：点 `+` 弹出 popover，分两段——「新建会话」+「最近会话」列表（标题取 `title → displayTitle → id 前 8 位`，已在栏里的打勾或置灰）。选一个 → 开进**当前栏**；显式选择不是 preview，直接常驻。点外部/Esc 关闭，键盘可走。
2. **弹回（B）**：页面级（不是 React 内）维护 `monoIntent`：进入 Mono 面板时置 true。`watchSessions` 的 `scan()` 里，宿主打开新会话 → 开成 preview 标签（已有）→ 若 `monoIntent` 且当前面板不是 `mono`，调 `ctx.layout.selectPanel('mono')` 弹回。**判据是意图，不是时序**——不要用「最近 1 秒离开过 Mono」这类窗口，宿主 selectPanel 与会话列表刷新的先后不可靠。
3. **出口（必须同批交付）**：工具栏加「回到宿主视图」按钮 → `monoIntent = false` + `ctx.layout.selectPanel(null)`。没有它就不许开弹回——点侧栏会话是当时唯一的退路，弹回会把它堵死。
4. **注入**：`inject` 加 `layout`；`ctx.layout.panelInfo` 是 `HostObservable<{activePanelId}>`（`getSnapshot`/`subscribe`），在 `apply()` 里订阅，这样 MonoRoot 被卸载后照样能收事件。订阅要放进 `ctx.effect` 以便卸载时释放。

**过关**

- 在 Mono 里点侧栏会话 → **不离开 Mono**，该会话以 preview 标签出现在当前栏
- 在**宿主原生视图**里点侧栏会话 → **留在原生视图**，不被拽进 Mono
- 点「回到宿主视图」→ 回到宿主 Conversation；之后再点侧栏会话仍留在原生视图
- 点 `+` → 出选择器；选「最近会话」里的一个 → 进当前栏且**不是** preview；选「新建会话」→ 建新会话进当前栏
- 选择器里已在本栏的会话有可见标记；开过的会话不重复出现两条标签
- 连点 5 个侧栏会话，标签条仍只占 1 个 preview 位（T04 行为不回归）
- 控制台零异常；`npm run build` + `node --check client.js` 过；store 自检 `node src/client/state/workspace.js` 过

**Prompt**
```
读 .scratch/monocode-ui-parity/todo.md 的 T04 与 T04b，以及 plan.md「三、与宿主共存的策略」里的「『只加不改』的边界」表。前置：T04 已完成（标签条 + preview 态可用），但点侧栏会话会把 Mono 卸载，主交互不可用。

你现在的任务：两件事一起做，缺一不可。
1. 栏内会话选择器：点 + 弹 popover，「新建会话」+「最近会话」两段，选中的会话进当前栏且是常驻标签（不是 preview）。
2. 弹回：页面级维护 monoIntent（进 Mono 置 true），宿主打开新会话时若 monoIntent 为真且当前面板不是 mono，调 ctx.layout.selectPanel('mono') 弹回，并让该会话以 preview 标签进当前栏。
   判据用意图，不要用时序窗口（selectPanel 与会话列表刷新先后不可靠）。

硬约束：弹回必须和「回到宿主视图」按钮在同一批交付。那个按钮清 monoIntent + selectPanel(null)。没有它，用户进了 Mono 就再也回不到宿主原生视图（点侧栏会话是当时唯一退路）。
ctx.layout.panelInfo 是 HostObservable，在 apply() 里用 ctx.effect 订阅，别放进组件（面板会被卸载）。

验证用一次性 profile + 无头 Chrome CDP，不要碰 desktop profile。至少跑通这四条：Mono 内点侧栏→不离开 Mono；原生视图内点侧栏→不被拽走；点出口→回原生且之后不再被拽；点 + →出选择器且能选已有会话入栏。

完成后：报告 monoIntent 的状态机（谁置 true、谁置 false）、选择器如何取会话标题、以及弹回在 panelInfo 上的订阅与释放方式。
```

**完成** 2026-11-24

产物：`src/client/panes/SessionPicker.js`（新，75 行：popover，`新建会话` + `最近会话` 最多 12 条，已在本栏的会话行打 ✓ 并置灰，点外部 / Esc 关闭）、`src/client/panes/TabStrip.js`（`+` 开合 picker；外层 `.mono-tabstrip` 包住 `.mono-tabs`——后者 `overflow` 滚动，绝对定位的子元素会被裁掉）、`src/client/panes/PaneTree.js`（透传 `ids` / `onPickSession`）、`src/client/index.js`（`monoIntent` / `watchPanelIntent()` / `hostMainSession()` / `bounceToMono()` / 工具栏「回到宿主视图」，`inject: ["slots","layout"]`，`apply()` 里 `ctx.effect(watchPanelIntent)`）、`src/client/style.css`（picker / wrapper / exit 按钮）、`scripts/build.mjs`（MODULES 加 `panes/SessionPicker.js`）、`client.js`（51154 → 81154 bytes，11 chunk）。

**monoIntent 状态机**（页面级模块变量，不在 React 里——宿主揭示自己的面板时 MonoRoot 会被卸载，意图必须比组件活得久）
- 置 true：`layout.panelInfo` 快照 `activePanelId === "mono"` 的每一次订阅回调，以及 `watchPanelIntent()` attach 时的首个快照。进栏按钮、恢复选中、从别的面板切回 Mono 都走这一条。
- 置 false：**只有**工具栏「回到宿主视图」——先 `monoIntent = false` 再 `selectPanel(null)`，所以出口自身引起的 panel 变化不会被自己的弹回逮住。这是「弹回 + 出口同批交付」的硬约束：没有出口，意图一旦为真就再也关不掉。
- 弹回触发：意图为真且 `activePanelId` 变成 `null`（Conversation）。变成别的 panel id（插件 / 自动化任务）**不弹**——那是用户主动选的面板，弹回会把人锁死在 Mono 里。

**实测中修正的两处判据**（与 T04b 原文描述不同，原写法在这里跑不通）
1. 原文把弹回挂在 `scan()` 的「会话打开」分支上：`if (host !== null && opened !== host)`。一次性 profile 的页面从首页启动，宿主没有选中任何会话 → `host` 一直是 null → 用户打开的第一个会话被当成基线吞掉，弹回一次都不触发（CDP 抓到 `dbg scan … host null boot true`）。改成显式 `primed` 基线：只有第一次 scan 算基线，且无论有没有会话都消耗掉它；之后新出现的 mainView 保留一律算打开。这修的是 preview 镜像（原生视图里点侧栏会话，标签条也会跟上一格 preview）。
2. 弹回改由 `panelInfo` 独占判定（见上），不再依赖会话保留的变化。因为「点侧栏里**已经选中**的那个会话」是真实的宿主揭示，但保留关系没有 delta，挂在保留变化上会漏掉——正是验收第一条的主场景。

**选择器如何取会话标题**：`tabTitle(byId, sessionId)` 一个函数给标签条和选择器共用——`byId[id].title || byId[id].displayTitle || id.slice(0,8)`。选择器的列表来自 `MonoRoot` 现有的 `useSessionList()` 快照 `ids`（最多 12 条，不额外发请求），「已在本栏」用 `pane.tabs.map(t => t.sessionId)` 的 Set 判断。选中 → `workspaceOpenTab(paneId, sessionId, {})`（空 opts = 常驻，不是 preview）；「新建会话」→ `sessions.create({})` 后同样以常驻标签开进该栏。

**panelInfo 的订阅与释放**：`watchPanelIntent()` 在 `apply()` 里由 `ctx.effect` 调用；服务懒取（`service("layout")?.panelInfo`，取不到时 250ms × 40 重试），订阅返回的解除函数存进闭包，`ctx.effect` 的清理函数里调它（`unsubscribe` 形式也兼容），并置 `stopped` 让在途的 `setTimeout` 不再弹。弹回本身在下一个 task 里执行（`setTimeout(…, 0)`）：先让宿主的揭示事务落定，这样读到的「宿主当前会话」才是它真正选中的那一个；执行前重读面板与意图，用户此时已经点出口就不再弹。

**CDP 验收（一次性 profile `/tmp/t04bhome` + headless Chrome，21/21 通过）**：进 Mono → 点 `+` 出两段选择器 → 「新建会话」进当前栏且 `preview=false` → 选一个不在栏里的已有会话，进当前栏且 `preview=false` → 点侧栏会话：仍在 Mono，该会话成为唯一 preview 标签，宿主原生输入框照常渲染 → 连点 5 次侧栏会话：仍 1 个 preview 位、1 栏 → 点「回到宿主视图」：离开 Mono → 再点侧栏会话：不被拽回 → 控制台零异常零警告。另跑两条边界：Mono 里点宿主「新建会话」（空草稿复用，会话列表无变化）也会弹回；点侧栏「插件」面板不会被拽回。

**已知限制**：① 选择器列「最近会话」用的是会话列表顺序的前 12 条，不是 updatedAt 排序；② 意图为真时用户若先点「插件」再打开会话，仍会被弹回 Mono——意图是「我要待在 Mono 直到我明说」，这是判据的语义，不是 bug；③ 会话既无 title 也无 displayTitle 时标题只能显示 id 前 8 位。
**审查（独立复验，2026-11-24，另一会话）**：一次性 profile `dev-mono` + 无头 Chrome CDP，视口 1680×1050，全程零 console error/warning、零未捕获异常；构建幂等、`node --check client.js`、`node src/client/state/workspace.js` 全绿。

7 条验收逐条实测通过，另有 4 条超出验收的实证：① 已有**常驻**标签再被侧栏点一次不会被降级成 preview（`openTabInPane` 对已存在标签提前 return，preview 位不受影响）；② 退出再进 Mono，标签与布局都在（页面级 store 生效）；③ 分栏后弹回的 preview 落到**最后点击的那一栏**（`activePaneId` 由 `PaneTree` 的 `onMouseDown` 更新）；④ 选择器 Esc / 点外部都能关。

三条缺陷（均未修，待排期）：

1. **中｜`monoIntent` 跨面板泄漏**：Mono → 点「插件」→ 点侧栏会话 → **被拽回 Mono**。`src/client/index.js:156-158` 的注释写的是「任何别的 panel 是用户主动选的，点插件不能把人拽回 Mono」，但代码只做到「当场不弹」：`src/client/index.js:159` 的 `if (activePanel() !== null || !monoIntent) return;` 没清意图，于是下一次点会话就弹。修法一行：`if (activePanel() !== null) { monoIntent = false; return; }`（`null`=Conversation 才保留意图，那正是要弹回的场合）。
2. **低｜选择器点「已在本栏的预览标签」不转正**：`src/client/state/workspace.js:53` 对已存在标签提前 return（注释：Switching tabs must not touch preview state.），`SessionPicker` 的 `onPick` 走 `workspaceOpenTab(paneId, sessionId, {})`（`preview=false`）被吞掉。从菜单里显式选中应算「转正」，现在只能双击标签。修法：picker 的 onPick 走 `workspacePromoteTab`，或给 `openTabInPane` 加 promote 选项。
3. **低｜选择器列的是全应用会话，不是当前工作区**：列表来自 `useSessionList().ids`。实测侧栏 1 条（当前工作区 `087815aa`），选择器 4 条（含 `--private-tmp--` 工作区的 3 条），其中 3 条标题都叫 `tmp` 无法区分；且 `087815aa` 侧栏叫「新会话」、选择器叫 `default-workspace`——`tabTitle`（`title → displayTitle → id 前 8 位`）与侧栏取标题的来源不同。要么按工作区过滤，要么在选择器里标出所属工作区。

审查用的一次性 profile `/tmp/t04bhome` 与 CDP 脚本（`/tmp/revlib.mjs` 等）都在 `/tmp`，未碰 desktop profile。

### [x] T04c — 修 T04b 三条缺陷（约半天）

**目标**：把独立审查开出的三条缺陷修掉。三条都有确定的复现路径，不需要再调研。

**要做**

1. **意图泄漏（中）**：`src/client/index.js:159` 改成 `if (activePanel() !== null) { monoIntent = false; return; }`。`activePanel() === null` 表示 Conversation（宿主原生会话视图）——那正是该弹回的场合，意图要留着继续往下走；用户主动点是**别的**面板（插件/日程等），意图就该清掉，否则下一次点侧栏会话会被拽回来。
2. **选择器点已在本栏的预览标签应转正（低）**：`src/client/index.js:313` 的 `onPickSession` 改成先 `workspacePromoteSession(sessionId)` 再 `workspaceOpenTab(paneId, sessionId, {})`。`workspacePromoteSession` 已经存在（`src/client/state/workspace.js:164`），会清掉所有栏里该会话的 preview 标记；`openTabInPane` 对已存在标签提前 return 的行为**不要改**（切标签不该动 preview 状态，那是给别的入口用的）。
3. **选择器要与侧栏一致（低）**：现在列的是 `useSessionList().ids` 原始全集，实测把别的工作区的会话也列了出来（4 条 vs 侧栏 1 条），还出现多条同标题 `tmp` 无法区分。要求：
   - 只列当前工作区的会话；空白会话按宿主自己的规则只保留当前选中的那条（宿主的规则在 `@deepseek-ai/dsh-client-ui-workspace/src/client/rows/WorkspaceBrowser.tsx`：`session.blank` + archived 过滤，包内 `src` 可直接读：`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/...`）；
   - 若插件拿不到工作区归属（`sessions` 服务的 snapshot 只有 `ids`/`byId`，行里不一定有 workspace 字段），退一步：在选择器每行标出所属工作区或 cwd 名，让同名会话能区分，并在这里记下为什么降级。

**过关**

- Mono → 点「插件」→ 点侧栏会话：**留在插件面板**，不被拽回；再回 Mono 点侧栏会话，弹回仍然生效（意图没修坏）
- 选择器点一个已在本栏、且是 preview 的会话：该标签转正（星号消失），不新增标签
- 选择器里不再出现别的工作区的会话（或每行标出工作区名）；同名多条能区分
- `npm run build` + `node --check client.js` + `node src/client/state/workspace.js` 全绿，控制台零异常

**Prompt**：见 T05 的 Prompt（T04c 与 T05 同批下发，分两次提交）。

**完成** 2026-11-24

产物：
- `src/client/index.js:159-166`（缺陷 1）：`if (activePanel() !== null) { monoIntent = false; return; }` 换成原来的一行判断；`null`=Conversation 时才保留意图继续往下走。
- `src/client/index.js:314-325`（缺陷 2）：`onPickSession` 改成先 `workspacePromoteSession(sessionId)` 再 `workspaceOpenTab(paneId, sessionId, {})`。`openTabInPane` 对已存在标签的提前 return（`src/client/state/workspace.js:53`）一行未动。
- `src/client/panes/SessionPicker.js`（缺陷 3）：新增 `mainSessionId(byId)`（`retainedBy.mainView > 0`）、`pickerScope(pane, byId)`（锚点 = 本栏当前标签 → 宿主主会话，用 `workspaces.list.getSnapshot()` 的 `items[].sessionIds` 找归属，返回 `{members, archived}`；拿不到就返回 `null`）、`pickerIds(all, byId, scope)`（`blank` 只留应用主会话；有 scope 时只要 members 且不在 archived）、`cwdLabel(cwd)`；每行加 cwd 基名后缀。
- `src/client/style.css`：`.mono-picker-dir`。
- `.scratch/monocode-ui-parity/tools/mono-probe.mjs`：宿主规则探针（读根目录 `client.js`，注入 fake `window/document/react/ctx` 后直接跑插件工厂）。
- `client.js`：`npm run build` 重建，11 chunks / 85469 bytes；`node --check client.js`、`node src/client/state/workspace.js`（ok workspace state checks）全绿。

验证：CDP 实点在本会话的沙箱内跑不起来（`dsh plugin --profile mono-cdp add …` → `EPERM mkdir ~/.dsh/profiles/mono-cdp`；`~/Library/Application Support/DeepSeek Harness` 同样 EPERM；换 `DSH_HOME=/tmp/mono-dsh` 能建 profile、能 `--dump-config`，但 `dsh --profile cdp --no-open` 启动后日志 0 字节、端口不监听、`Debugger.pause` 无栈，lsof 见主线程卡在 Security.framework/LaunchServices，即宿主 Electron 在该沙箱内起不来）。改用探针跑真机代码取证，14/14 PASS：

1. 意图泄漏：插件面板（`activePanelId="plugins"`）里点会话 → `selectPanel` 未被调用、`panes` 无新标签；点「回 Mono」后再点会话 → `selectPanel("mono")` 被调用一次、宿主会话落成该栏 preview 标签；出口按钮 `[data-mono-exit]` 存在，点过之后意图清空，再点会话不弹。
2. 选择器转正：`s1` 为 preview → `workspaceActivateTab` 切到别处后 preview 仍在（`openTabInPane` 语义未变）→ `onPickSession("pane-A","s1")` → `preview:false`，标签数不变。
3. 选择器范围：wA（`sessionIds:["s1","s2","s4"]`）里 s3（wB）被剔除、s5（archived）被剔除、s4（blank 且非应用主会话）被剔除，只剩 s1/s2；每行 cwd 后缀 `kspay-ui / tmp / tmp-2 / tmp2`，同标题 `tmp` 可区分。

**已知降级**：归档清单只存在于 `workspaces.list` 的 `archivedSessionIds`（`sessions.list` 行里没有该字段）。插件没有把 `@deepseek-ai/dsh-client-ui-workspace` 列进 `MONO_PLUGIN.inject`（只加不改），`workspaces` 服务按需现取；若该服务缺席，选择器退回全量列表（空白规则仍生效，因为只需行的 `blank`）——此时归档会话会出现，靠 cwd 后缀区分。

**复验方式**（需在工作区外有写权限的环境）：

```bash
DSH_HOME=/tmp/mono-dsh dsh plugin --profile cdp add link:/Users/xulilili/code/github/dsh-mono
DSH_HOME=/tmp/mono-dsh dsh --profile cdp --no-open
```

Mono → 点「插件」→ 点侧栏会话：应停在插件面板；再回 Mono → 点侧栏会话：应弹回 Mono 且该会话是 preview 标签；选择器条数应与侧栏当前工作区一致。

**审查（独立复验，2026-11-25，另一会话）**：真宿主 + 无头 Chrome CDP（`DSH_HOME=/tmp/t05home`，插件装进 **web** profile：`dsh plugin --profile web add link:…`；服务 `dsh web --no-open --port 61600`；Chrome `--headless=new --remote-debugging-port=9222`，视口 1680×1050）。全程零 console error/warning、零未捕获异常。注意：T04c 提交说明里的「CDP 被封死」只对当时那个沙箱成立，换到 web profile 后 CDP 完全可用。

- **缺陷① 已修（实测）**：Mono → 点侧栏「插件」→ 点侧栏会话 → 停在插件面板（`mono:false`），不再被拽回；回 Mono 再点侧栏会话，弹回仍生效（`mono:true`，该会话成为 `*` preview 标签）。实文 `src/client/index.js:159`：`if (activePanel() !== null) { monoIntent = false; return; }`。
- **缺陷② 已修（实测）**：pane1 `[15b146, e6151b*]` → 开选择器 → 点 `e6151b`（该行 `data-mono-picker-held="true"`）→ 变 `e6151b`（星号消失）、标签数不变、选择器自动关。实文 `src/client/index.js:314-325` 先 `workspacePromoteSession` 再 `workspaceOpenTab`。
- **缺陷③ 契约级通过，端到端未跑**：本 profile 只有一个工作区，且「添加工作区」在无头环境弹不出可脚本驱动的目录选择器（原生 file input），第二个工作区建不出来。改核宿主契约：`workspaces.list.getSnapshot()` 真实形状 = `{ items, pinnedSessionIds, archivedSessionIds }`；`items[].sessionIds` 的真实使用点见 `@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts`（`workspace.sessionIds.includes(id)`、`workspaces.items.find(item => item.sessionIds.includes(current))`），空会话规则同处。插件 `pickerScope`/`pickerIds`（`src/client/panes/SessionPicker.js:37-84`）读的正是这两个字段。实测选择器 3 行 = 侧栏 3 行，每行带 `.mono-picker-dir` 后缀（本 profile 显示 `default-workspace`），同名可区分。
- **遗留**：跨工作区过滤只到契约级，要端到端复验需在真实桌面上建两个工作区各放一条会话，再看选择器是否只列当前那个。

---

### [x] T05 — 拖拽分栏

**目标**：拖标签到栏边缘分出新栏，拖回来合回去。

**要做**
- 命中判定：`document.elementFromPoint` + 自己的 `[data-mono-pane]` 属性（**不要**读宿主的 data 属性）
- 边缘判向：归一化中心比，`|nx|>|ny|` 走左右，否则上下
- 落点提示：目标半屏 wash + 2px accent 线
- 阈值 5px 才算拖拽；`Esc` 取消；拖起时先 focus
- 松手调用 T02 的 `movePane`

**过关**
- 拖标签到另一栏的右半边 → 在该栏右侧新建栏
- 拖回 → 合并或重排
- `Esc` 能取消
- 拖拽中不会误触发点击

**Prompt**
```
读 .scratch/monocode-ui-parity/feasibility-matrix.md 的拖拽相关条目（#21–#22、#27、#30），和 todo.md 的 T05。前置：T04 已完成。

你现在的任务：实现拖拽分栏。

关键约束：
- 用 document.elementFromPoint + 自己的 data-mono-pane 属性做命中判定
- **绝对不要**读宿主的 data-dockkit-* / data-sidebar-right-*，官方明令禁止，且不是稳定契约
- 边缘判向：把指针位置归一化到 0..1，取 |nx-0.5| 与 |ny-0.5| 比较
- 5px 阈值、Esc 取消、拖起先 focus
- 松手结果交给布局树的 movePane

参考思路（不复制代码）：/tmp/monocode 的 src/features/workspace/model/paneDrop.ts 与 PaneTree.tsx 的落点提示做法。

验证用一次性 profile + CDP：拖拽后检查 DOM 里栏的数量与位置。

完成后：报告命中判定的实现、落点提示的渲染方式、以及你如何避免拖拽误触发点击。
```

**完成** 2026-11-24

产物：
- `src/client/panes/Drag.js`（新）：`dropEdge(nx, ny)`（|nx-0.5| ≥ |ny-0.5| 走左右）、`dropTargetAt(x, y, fromPaneId)`（`document.elementFromPoint` → `closest("[data-mono-pane]")`，只认自己的属性；命中标的标签条 → `edge:null` 表示合并）、`showHint/hideHint`（两个 `position:fixed`、`pointer-events:none` 的覆盖层，wash 只盖目标半屏、线 2px 落在中线）、`beginTabDrag/dragMove/endDrag`（5px 阈值后才算拖拽、`body.mono-dragging` 禁选、Esc/pointercancel/window blur 取消）、点击兜底 `guardClick/swallowClick`。
- `src/client/state/workspace.js`：`workspaceMoveTab(fromPaneId, sessionId, toPaneId, edge, newPaneId)` 三种结果——合并（edge null，`openTabInPane` + 空源栏 `removePane`）、整栏迁移（源栏只剩这一个标签 → 走 T02 的 `movePane`，同一栏组内是保尺寸的 `reorderInGroup`）、单标签外拖（源栏还有别的标签 → `splitPane` 在目标边新建一栏，只装这一个标签）。
- `src/client/panes/TabStrip.js`：标签加 `onPointerDown` 起手（`onMouseDown` 激活原样保留，`.mono-tab-close` 上的按下被排除）。
- `src/client/style.css`：`body.mono-dragging`、`.mono-drop-wash`、`.mono-drop-line`。
- `scripts/build.mjs`：MODULES 插入 `src/client/panes/Drag.js`（在 `TabStrip.js` 之前）。
- `client.js`：12 chunks / 97103 bytes；`node --check client.js`、`node src/client/layout/tree.js`（17 checks）、`node src/client/state/workspace.js` 全绿。

验证：CDP 同 T04c 被沙箱封死，改由 `.scratch/monocode-ui-parity/tools/mono-probe.mjs` 驱动真机 `client.js`，T05 25/25 PASS（探针合计 39/39）：
- 判向：0.1/0.5→left，0.9/0.45→right，0.5/0.1→top，0.4/0.95→bottom，等距 0.6/0.6→right。
- 命中：右半/左半/上半各自 edge、标签条上 → edge null、自己的栏 → null、栏外/没有 closest 的元素 → null 且不抛。
- 提示：右半 wash `left:500px width:500px height:600px`、线 `left:499px width:2px h 600px`；下半 wash `top:300px height:300px`、线 `top:299px h:2px`；合并时整栏 wash、线 `display:none`；`hideHint` 后两者都 `display:none`。
- 移动：A(s2,s1)|B(s3) 前置；整栏 B 拖到 A 左半边 → 同一行内重排为 B|A、两栏标签不变；从 A 拖 s1 到 B 右半边 → 新建 pane-C 只装 s1，A 剩 s2；再从 C 拖回 A 的标签条 → 合并进 A 末尾、C 的叶子被移除、活动栏=A；同栏/未知栏/非法 edge 全为 no-op。

避免误触发点击：`pointerdown` 只「上膛」，位移不足 5px 时 `endDrag` 直接返回、不碰任何状态，所以普通点击（激活标签、双击转正、中键关闭）一条不落；一旦真的开始拖，`pointerup` 后那个 `click` 由 window 捕获阶段 400ms 的守卫 `preventDefault + stopPropagation` 吃掉，不会落到落点下面的栏/标签/选择器上。拖拽也不读宿主的 `data-dockkit-*` / `data-sidebar-right-*`（feasibility-matrix #30）。

**已知限制**：① 拖到自己这一栏的边上不放（同栏拖 = no-op），所以单栏布局没法用拖拽从自己身上分出新栏，仍走工具栏的 Split；这样避免误触把唯一一栏拆散。② 点击守卫窗口 400ms，拖完立刻点同一个位置的第一下会被吞。③ 指针事件的真实 DOM 行为（`elementFromPoint` 在真页面上的遮挡、覆盖层的 `pointer-events`）在无头环境里没有跑到，需按 T04c 的复验方式在真实宿主里点一次：拖标签到另一栏右半边应新建栏，拖回标签条应合并，拖起后按 Esc 应无变化。

**审查（独立复验，2026-11-25，另一会话）**：真宿主 + 无头 Chrome CDP（环境同上一条 T04c 审查），用 `Input.dispatchMouseEvent` 发真实指针事件，**不是** `mono-probe.mjs` 的假环境。视口 1680×1050，全程零 console error/warning、零未捕获异常。已知限制③ 由此**销账**：指针真行为已在真页面跑通。

四条过关标准逐条实测：

1. **右半边 → 在右侧新建栏**：单栏 1384px 宽（x=288, y=42）拖标签到右 85% 处 → 三栏同排 `x=288/751/1215, w=457/457/457, y=42, h=913`（新栏取目标一半份额后与中间栏等分）；提示线为 x=1326.5 的 2px 竖线、半屏 wash。
2. **下边缘 → 竖直新建栏**：pane1 `[36e7d1, 28c26a*]`、pane2 空 → 拖 `28c26a` 到 pane2 下半 → 树 `[pane-1(36e7d1), pane-2(空), pane-3(28c26a)]`，wash `left:983px top:498.5px w:689px h:456.5px` 正好是 pane2 下半屏；**preview 被转正**（无星号），源栏保住自己的标签。
3. **拖回合并**：拖到目标栏的 `[data-mono-tabs]` 上（命中标签条即 `edge=null`）→ 栏数不变、两栏各得一个标签、目标栏成为活动栏、preview 转正。
4. **Esc 取消**：拖到目标半屏后按 Escape 再松手 → 布局一字未变、`.mono-drop-wash` `display:none`、`body.mono-dragging` 已移除、preview 仍是 `*`（promote 在落点判定之后才执行，取消不转正）。

其余实测（超出验收）：整栏迁移——源栏只剩一个标签时拖到别栏底边 → DOM 顺序变 `[pane-2(上), pane-1(下)]`，走的是 `movePane` 不是 `splitPane`，源栏标签不丢；拖到自己栏 = no-op（无提示、无变化，目标排除 `fromPaneId`）；点击守卫——把标签拖到「回到宿主视图」出口按钮上松手，**仍停在 Mono**（尾随 click 被 400ms 捕获阶段守卫吃掉，否则会误退出）；按住 `.mono-tab-close` 起手拖到别栏边缘松手 → 无新栏、无标签丢失（`beginTabDrag` 里 `closest(".mono-tab-close")` 直接 return）；位移 2px 后松手仍算点击（标签正常激活）；拖完 500ms 后再点同位置能正常激活（守卫已注销）。

实现与行为一致（已通读）：`src/client/panes/Drag.js`（185 行）`DRAG_THRESHOLD=5`/`CLICK_GUARD_MS=400`、`dropTargetAt` 用 `elementFromPoint` → `closest("[data-mono-pane]")`、`endDrag` 顺序 `!active return → guardClick → target null return → workspacePromoteSession → workspaceMoveTab(from, id, to, edge, nextPaneId())`；`src/client/layout/tree.js` 的 `movePane` 对未知 id / 非法 edge / 同栏一律返回原树（**不返回 null**，所以不会把 tree 置空），同组同轴走 `reorderInGroup` 保尺寸。

**待补（低）**：`workspaceMoveTab`（`src/client/state/workspace.js:205-243`）三条分支没有任何可运行自检——`workspaceSelfCheck`（同文件 245 行起）只覆盖 `paneOf`/`openTabInPane`/`promoteTabAt`/`closeTabAt`，移动逻辑全靠 CDP 手测。依仓内「非平凡逻辑留一个可运行检查」的约定，应在 `workspaceSelfCheck` 补三条：合并（源栏清空即塌缩）、整栏迁移（同轴同组保尺寸）、单标签外拖（新建栏只装那一个标签）。

---

### [x] T06 — 布局持久化

**目标**：关掉重开，栏数/栏宽/每栏标签/当前标签全部还原。

**要做**
- `src/client/persist/`：序列化树 + 栏标签 + activeTab 到 localStorage，键 `dsh-mono:workspace:v1`
- 反序列化时：失效会话 id 跳过并清理（不留空位）
- 只剩空栏时保留栏（保留宽度）
- 带版本号，未来可迁移

**过关**
- 开三栏、各放标签、拖成不同宽度 → 刷新页面 → 一模一样
- 删掉其中一条会话再刷新 → 那条标签消失，栏还在
- 全部标签失效 → 栏数与宽度保留，显示空态

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 的决策表第 7 条（布局全存，localStorage，失效会话跳过，保留空栏），和 todo.md 的 T06。前置：T05 已完成。

你现在的任务：布局持久化。

细节：
- 键名 dsh-mono:workspace:v1，带版本号
- 存：树结构（含 sizes）、每栏标签列表、每栏 activeTab
- 还原时：会话 id 已失效的标签直接跳过并从存储里清掉，不留占位
- 如果某栏标签全失效，栏保留（保留宽度），显示空态
- 写入要节流，避免拖拽时刷爆 localStorage

验证用一次性 profile + CDP：构造三栏布局，reload 后比对 DOM。

完成后：报告存储的 JSON 形状、失效会话的清理逻辑、以及节流策略。
```

**实测（真宿主 /tmp/t06home + CDP，1680×1050，控制台零 error/warning）**

存储形状（整份写入，约 400B）：`{version:1, tree:{type:"split"|"leaf", id, dir:"row", children, sizes}, panes:{"pane-1":{tabs:[{sessionId,preview}], activeIndex}}, active:"pane-3"}`。

- ① 三栏各放标签、sizes `[0.5,0.3,0.2]` → 连刷两次，DOM 栏数/坐标/宽度/标签/activeIndex 完全一致（`{x:288,w:686}`、`{x:980,w:412}`、`{x:1398,w:274}`）；T07 尚未实现 sash，宽度用预置 sizes 验证。
- ② 宿主侧栏「归档会话」session-f05859b4 → 立刻 + 刷新后：该标签消失，pane-1 仍在且保留宽度，pane-1 里另一条标签与 activeIndex 正确前移，存储同步清掉该 id。关键发现：**归档的会话仍留在 `sessions.list` 的 ids 里**，只按 ids 判活会漏；改为 `alive = ids - workspaces.archivedSessionIds`（`dsh-api-workspace-controller` 快照字段），并同时订阅 workspaces 列表，归档当场就能剪掉标签。
- ③ 四个标签全部失效（直接移走会话目录）→ 三栏与 `[0.5,0.3,0.2]` 宽度全保留，三格都渲染 `[data-mono-empty]` 空态，存储回写成空 `tabs:[]`。
- 棘手的顺序问题：还原出来的死标签若先渲染一帧，`sessions.retain` 会抛 `unknown session` 并打 warning。`paintedWorkspace`（`src/client/index.js`）在**首帧前**就按当前列表剪一遍再交给 `PaneTree`，scan effect 随后提交到 store；这一改之后 ③ 的控制台才真的清净。
- 边界：垃圾 JSON / `version:99` / 单子节点 split / `sizes:[0,-1]` → 都不白屏、控制台零异常，回落单栏（存储键被删掉后重来）；合法但只剩一个 leaf 的树保留该栏、死标签剪掉后显示空态。
- 节流实测：连点 5 次分栏 → 50ms 时 0 次写入、80ms 仍 0、600ms 后恰好 1 次；改一次后立刻 reload（不等 200ms）→ 改动仍在（`pagehide` flush 生效）。
- 已知限制：宽度只能靠预置 sizes 验证（T07 才有力拖动）；`pruneWorkspaceSessions` 只在 `phase==="ready"` 时跑，冷启动列表未就绪的那一帧仍可能短暂显示已失效标签（首帧已用列表快照再剪一次，实测未出现）。

---

## 阶段 2：完整手势（L）

### [x] T07 — sash 拖动改比例

**目标**：栏之间的分隔条可拖动改宽度，带最小尺寸与取消。

**要做**
- `Sash` 组件：pointerdown 起拖，rAF 节流预览，松手提交
- 最小尺寸 8%（相邻两块各自不低于组内 8%）
- `Esc` 取消回原样
- 拖动中光标变 grabbing、禁选文本

**过关**
- 拖到极窄时停在 8% 不越界
- `Esc` 能还原
- 松手后宽度被持久化（T06）

**Prompt**
```
读 todo.md 的 T07 和 plan.md 阶段 2。前置：T06 已完成，布局持久化可用。

你现在的任务：sash 拖动改比例。

要求：
- pointerdown/pointermove/pointerup + setPointerCapture
- 拖动中用 rAF 节流预览，松手才写入布局树
- 相邻两块各自不得小于组内 8%
- Esc 取消回原样
- 拖动中 grabbing 光标 + 禁止选中文本

参考思路（不复制）：/tmp/monocode 的 PaneTree.tsx Sash 组件与 layout.ts 的 splitSizesAtBoundary。

验证用 CDP 模拟指针拖动，检查 sizes 变化与边界钳制。

完成后：报告最小尺寸的钳制算法、以及拖动预览与提交的分离方式。
```

**审查记录** 2026-11-26（独立会话，真机 CDP，一次性 profile `/tmp/t07rev` + `dsh web --no-open --port 61602` + headless Chrome `--remote-debugging-port=9224`，视口 1680×1050，`Input.dispatchMouseEvent` 发真实指针事件）

提交 `5d29647`（6 文件 +425/−7，`client.js` 12 chunks / 124686 bytes）。静态：`npm run build` 幂等、`node --check client.js`、`node src/client/layout/tree.js` 19 checks、`node src/client/state/workspace.js`、`node src/client/persist/index.js` 全绿；`git status` 干净。

| 过关项 | 独立复验结果 |
|---|---|
| 拖第三块不动 | 三栏 457/457/457，sash `row:0` +100px → 556/358/457，第三栏 457 不变；提交 `sizes [0.405588, 0.261079, 0.333333]` |
| 8% 钳制不越界 | 继续拖到 +2000px → 805/110/457，110px 即 1372 的 8%（`0.07999999999999996`），无过冲 |
| Esc 还原 | 拖到 −120px（预览 110/805/457）后 Esc → 210/705/457，存储**逐字节相同**，写入 0 次，`body` class 已清 |
| 松手后持久化 | 松手后 `Page.reload` 重进 Mono → 210/705/457 与刷新前一致 |
| 嵌套只改被拖层 | 整栏拖到 pane-3 下半 → 外层 row `[pane-2, column(pane-3,pane-1)]`；拖内层 column sash +120px → 内层 `[0.5,0.5] → [0.631435,0.368565]`（120/913），外层 `[0.606389,0.393611]` **逐字未动** |
| 零异常 | 四段探针全程 `errs []` `exc []`（含 boot、进 Mono、三次分栏、六次拖动、Esc、reload） |

超出验收的实测：拖动中 `localStorage` 写入 0 次、松手 1 次（200ms 尾沿合并到一次提交，T06 不被逐帧刷写）；只点不拖不写（写入 0、几何不变）；单帧拖动（press→一次 move→立刻 release，不等 rAF）仍以最后位置提交（+60px → 59px）；连拖三次几何单调、class 每次清干净；松手落在栏体上不触发激活、无文本选中、无 `.mono-drop-wash/.mono-drop-line` 残留；拖动中切到「插件」面板（MonoRoot 卸载）→ `mono-sash-dragging` 被摘掉、后续指针移动与松手都不写存储（`PaneTree` 卸载 effect 起效）；sash 计算样式 `cursor: col-resize / row-resize`、`touch-action: none`。

实现核对：`src/client/panes/PaneTree.js:112-141` `beginSashDrag`（`pointerId` 绑定、`setPointerCapture` 失败也不影响 window 监听）；`:28-40` `flushSashFrame` 取 `drag.splitEl` 自身 rect 沿轴长度做分母（嵌套组按自身量，不是整树）；`:43-50` 每帧只保留最新坐标；`:78-105` `endSashDrag(commit)` 先 flush 再 `workspaceSetSplitSizes`，cancel 时把预览置回；`:143-153` 卸载 effect 按 `splitId` 收尾；`src/client/layout/tree.js:334-341` `sashDelta`（非法输入得 0）、`:363-375` `setSplitSizes`（同值返回同一棵树）。

三条记账（都不必修）：
1. **像素有 0.9% 缩水**：分母用 split 的整段 rect（含 sash 与栏间隙 12px），三栏时 100px 指针位移只让邻块变 99px（1372/1384）。观感无感，要 1:1 就得先减掉 sash 总宽——不值得，留作已知。
2. **`data-mono-sash` 只到 `dir:index`**：同一父下同轴嵌套会出现重复标签（提交说明已记）。实测构造不出同轴嵌套（`splitAt` 同轴时插兄弟、`placeBeside` 同轴时摊平 sizes），身份由闭包承担，无缺陷。
3. **`role="separator"` 无 `tabindex`/`aria-valuenow`**：键盘缩放按 YAGNI 未做；读屏只知「这是分隔条」，不知位置。等 T10 快捷键那单元一起看要不要补。

结论：T07 通过，无必修缺陷。

---

### [x] T08 — 栏进入滑入动画（退出滑出留给 T09）

**目标**：分栏时有方向感，不明显卡顿。

**要做**
- 进入：新栏从「贴着哪条边」的方向滑入；邻栏跟随移动
- `deferBody`：新栏先只挂标签条，动画结束后再挂会话体（避免大会话拖住动画）
- 退出：沿同方向滑出
- 尊重 `prefers-reduced-motion`

**过关**
- 开新栏时方向感明确
- 大会话栏不拖慢动画
- 系统开启减少动效时无动画

**Prompt**
```
读 todo.md 的 T08 和 plan.md 阶段 2。前置：T07 已完成。

你现在的任务：栏进入/退出动画。

做法：
- 先量出每个栏的归一化 rect，从「新栏贴着哪条边」推出滑入方向
- 用 Web Animations API 对 rect 做 keyframe，邻栏自然跟随
- deferBody：新栏先只渲染标签条，动画结束（或 rAF 两帧后）再挂会话体
- 尊重 prefers-reduced-motion

参考思路（不复制）：/tmp/monocode 的 PaneTree.tsx:320-560、906-974。

验证用 CDP Performance 或 requestAnimationFrame 计时，确认动画期间不掉帧。

完成后：报告方向推导算法、deferBody 的触发时机、以及你如何测量帧率。
```

**完成** 2026-11-27

产物：`src/client/layout/tree.js` 新增 `enterOffset(dir, index, count, distance = 16)`（末端子块 +16px、其余 −16px；单子块与未知轴返回 `{x:0,y:0}`，自检 20 checks 里新增一条）；`src/client/panes/PaneTree.js` 抽出 `PaneLeaf` 组件，`ENTER_MS = 150` 与 CSS 同步、`prefersReducedMotion()` 读 `window.matchMedia("(prefers-reduced-motion: reduce)")`、`entering` 用 `react.useState(() => …)` 只读一次（加兄弟不会重放动画）、`entering ? null : 会话体` 就是 deferBody；`src/client/style.css` `.mono-cell { transition: flex-grow 150ms cubic-bezier(0.2,0,0.1,1) }`、`@keyframes mono-pane-slide-in`（`translate3d(var(--mono-enter-x), var(--mono-enter-y), 0)` + opacity 0.35→1）、`body.mono-sash-dragging .mono-cell { transition: none }`、`@media (prefers-reduced-motion: reduce)` 关掉 transition 与 animation。`client.js` 128472 bytes / 12 chunks。

实测（一次性 profile `/tmp/t08rev`，`dsh web --no-open --port 61603`，headless Chrome `--remote-debugging-port=9225`，1680×1050，rAF 逐帧采样）：
- **方向与滑入**：6 栏 row 分栏，新栏 `pane-6` 首帧带 `mono-pane-enter`、`--mono-enter-x: 16px`、`animation-name: mono-pane-slide-in`、`transform: matrix(1,0,0,1,16,0)`、opacity 0.35；t=10/21/38/54/72/88/105/121/136ms 采样 opacity = 0.35/0.45/0.65/0.79/0.87/0.93/0.96/0.98/1.00，150ms 内收束。
- **邻栏跟随**：同一组采样里 pane-1 308→226px、pane-2 157→225px 平滑变化（flex-grow 过渡），不是瞬跳；pane-1 的会话体全程在位（`body: true`），只有新栏被延迟。
- **deferBody**：动画期间新栏 `body: false` 且 `empty: false`（连空态都不挂，标签条就位）；落定后 `enter: false`、`empty: true`，6 栏各 193px。
- **减少动效**：`Emulation.setEmulatedMedia` 置 `prefers-reduced-motion: reduce` 后 `.mono-cell` 的 `transition-duration` 变 `0s`，新栏首帧（t=6ms）就是终态宽度、无 `mono-pane-enter`、空态立刻挂上；`anim: none`。
- **与 T07 不打架**：sash 拖动中 `body.mono-sash-dragging` 让 `.mono-cell` 的 transition 归零，拖动中途宽度与松手后完全一致（`[360,184,272,272,272]` → `[360,184,272,272,272]`），指针仍 1:1。
- 全程 `errs []`、`exc []`。

实现中修掉一个自己引入的缺陷：抽出 `PaneLeaf` 后仍按旧写法只传 `props`，`paneId` 为 `undefined` → React 直接省略 `data-mono-pane` 属性（页面有栏、`[data-mono-pane]` 查不到），命中测试、持久化、TabStrip 全会跟着坏。改为 `h(PaneLeaf, { ...props, paneId: node.paneId })` 后消失。

已知限制：
1. **退出动画（滑出）没做**：关栏时布局树立即提交、React 当场卸载，要滑出就得留一层离场幽灵节点，属于 T09「关栏塌缩」的活，跟着那单元一起做（T09 的过关项已经包含「关中间那栏 → 两侧合并」）。
2. **滑入方向只按「末端/非末端」推**：`splitPane`/`movePane` 新建的栏总是追加，所以够用；若将来出现「插到中间」的入口，`enterOffset` 需要拿到真实插入边（`EDGE_BEFORE` 已在 tree.js 里，接一下即可）。
3. **重进 Mono 与首屏不播动画**（没有 `enter` 偏移就没有 `entering`），刻意如此，避免每次切面板整屏滑一下。
4. **无头 Chrome 默认 `prefers-reduced-motion: reduce`**：headless 下看不到动画是浏览器默认值，不是代码失效；复验前先 `Emulation.setEmulatedMedia({ features: [{ name: "prefers-reduced-motion", value: "no-preference" }] })`。

---

### [x] T09 — 跨栏拖标签 + 关栏塌缩 + 焦点导航

**目标**：把剩下的手势补齐。

**要做**
- 拖标签在栏间移动（不是新开栏，是迁移）
- 关栏时标签的去向（按规则迁移或关闭），父 split 塌缩
- 焦点落到兄弟栏
- `Cmd+Opt+方向键` 换焦点栏

**过关**
- 拖标签从栏 A 到栏 B 的中间 → 迁移过去，A 空了显示空态
- 关中间那栏 → 两侧合并，焦点落到邻居
- `Cmd+Opt+方向` 焦点正确移动

**Prompt**
```
读 todo.md 的 T09 和 plan.md 阶段 2。前置：T08 已完成。

你现在的任务：补齐三个手势——跨栏拖标签、关栏塌缩、焦点导航。

要点：
- 拖标签到目标栏中间（不是边缘）= 迁移，边缘 = 新开栏（T05 已有）
- 关栏后父 split 只剩一个孩子时塌缩（T02 的 removePane 应已实现，这里接 UI）
- 焦点落到兄弟栏的第一个标签
- Cmd+Opt+方向键走布局树的 neighborPaneId

注意：巢状键盘在 Web 上可能被拦，先实现 Desktop 路径。

验证用 CDP：构造三栏，关中间，检查 DOM 与焦点。

完成后：报告标签迁移的判定、塌缩的触发点、以及焦点计算的实现。
```

**完成** 2026-11-30

产物：`src/client/panes/Drag.js:17` `MERGE_DEAD_ZONE = 0.22`，`:24` 中心死区返回 `null`（合并），`:42-46` 补 `ontoTabs` 区分「落在标签条」与「落在栏中心」，`:176` 传给 moveTab；`src/client/panes/TabStrip.js:86-95` 每栏关闭按钮（`data-mono-pane-close`、`aria-label="关闭此栏"`，复用 `.mono-tab-close`）；`src/client/panes/PaneTree.js:10-12` 只在一栏以上渲染关闭按钮，`:176-186` 活跃栏变化后 rAF 把焦点放到首个 `[data-mono-tab]`；`src/client/state/workspace.js:198` `workspaceMoveFocus`、`:294-318` `workspaceClosePane`、`:247-285` `workspaceMoveTab` 增加 `ontoTabs`（中心迁移保留空源栏，标签条合并才塌缩）；`src/client/index.js:402` inject 补 `shortcuts`，`:427-456` 四方向 `ctx.shortcuts.register`（逐个 try/catch）；`src/client/style.css:257` `.mono-drop-wash.mono-drop-merge` 整栏描边淡色。`client.js` 140974 bytes / 12 chunks。

实测（一次性 profile `/tmp/t09home`，`dsh web --no-open --port 61609`，headless Chrome 1680×1050 + CDP 真实指针/按键，`Emulation.setEmulatedMedia` no-preference）：
- **迁移死区**：`|nx-0.5| < 0.22 && |ny-0.5| < 0.22` 判定合并；拖到 pane-2 正中时 wash = `mono-drop-wash mono-drop-merge`、display block、矩形 x751 w461（整栏，不是半屏），`.mono-drop-line` display none；松手后 pane-1 空态、pane-2 = [B,A]、仍 3 栏。
- **边缘分栏回归**：同一标签拖 pane-3 右缘 → `.mono-drop-line` block、`mono-dragging` true；4 栏，新 pane-5 只装 A，pane-2 保留 B（未退化成迁移）。
- **关栏塌缩**：关 pane-5 → 3 栏，A 并入左邻 pane-3，active=pane-3，焦点落 A 标签；再关 pane-2 → 2 栏，B 并入左邻 pane-1，active=pane-1，焦点落 B 标签；`Page.reload` 后仍 p1/p3 两栏、active=p1（T06 回归）。
- **单栏无关闭按钮**：关到只剩 pane-1（标签 [B,A]）后 `[data-mono-pane-close]` 数量 0。
- **焦点导航**：两栏各一标签，焦点在 pane-2 标签；`Cmd+Opt+Left`（CDP meta+alt，modifiers 5）→ active=pane-1、`document.activeElement` 是 pane-1 首个标签（tabIndex 0）；`Cmd+Opt+Right` → active=pane-2、焦点回其标签。
- 全程 `errs []`、`exc []`。自检：`node src/client/state/workspace.js` 新增中心迁移/整栏同轴迁移/单标签外拖/关栏并入左/空栏塌缩/焦点左右与边缘 null；`tree.js` 20 checks、`persist` 通过。

实现中修掉两个自己引入的问题：① 直接运行加载器用 `import.meta.url` 找 tree.js，打进经典脚本后整包 SyntaxError、插件不激活——改为 `path.dirname(process.argv[1])`；② 插件 `inject` 漏了 `shortcuts`，`ctx.shortcuts` 取属性即抛（被 try/catch 吃掉、四方向全不绑）——补 inject 后四方向注册成功。

已知限制：
1. **关栏滑出幽灵没做**（可选）：关闭仍立即卸载，无离场动画；T08 的进入动画不受影响。
2. **Linux 未声明键位**：只写 `desktop:macos/windows` 与 `web:macos/windows`；Linux 上方向键属宿主 reserved，注册会抛，留 T10 按 runtime 分流。
3. **空栏没有焦点落点**：移到空栏时 active 正确变化，但栏内无 `[data-mono-tab]`，DOM 焦点留在原处（空栏只有「打开会话」按钮）。
4. **单标签源拖边缘仍是整栏迁移**：沿用 T05 语义（`workspaceMoveTab` 单标签走 movePane）；实测第 4 栏用「源栏保留 B、A 外拖」触发。

**审查** 2026-11-30（独立会话，一次性 profile `/tmp/t09rev` + `dsh web --no-open --port 61604` + headless Chrome `--remote-debugging-port=9226`，视口 1680×1050，`Input.dispatchMouseEvent` 真指针）

- 静态：`npm run build` → 12 chunks / 140974 bytes；`node --check client.js` ok；`node src/client/layout/tree.js` 20 checks；`node src/client/state/workspace.js`、`node src/client/persist/index.js` 全绿；`git status` 干净。
- 实测 8 条全过：
  1. **中心拖=迁移**：pane-2 唯一标签（preview）拖到 pane-3 正中 → hint 为 `mono-drop-wash mono-drop-merge`、无竖线；松手后 pane-2 **仍在**且空态、pane-3 变 `[7d73d8, e1b9bd>]`（preview 转正）、active=pane-3、DOM 焦点落该栏首个标签。
  2. **边缘拖=新建栏**：pane-1 两标签里的 `27282c` 拖到 pane-3 右缘 95% → hint 只有 `mono-drop-wash` + 竖线 `block`；松手得 3 栏，新栏只装 `27282c`，源栏剩 `852cd6>`，active=新栏。
  3. **标签条合并且源清空→塌缩**：pane-2 单标签拖到 pane-1 标签条 → 2 栏变 1 栏，标签按序并入，`closers:0`，preview 转正。
  4. **关非空栏**：关 pane-2（内含 `27282c`）→ 标签并入左邻 pane-3、栏数 −1、active 与 DOM 焦点都落 pane-3 首个标签。
  5. **关空栏**：关 pane-2（空）→ 栏数 −1、不凭空造标签、active 落左邻。
  6. **持久化回归**：`Page.reload` 后栏数、每栏标签、active 栏全部保持（T06 无回归）。
  7. **Cmd+Opt+←/→**：active 栏在 pane-1 / pane-3 之间切换，DOM 焦点每次落目标栏首个 `[data-mono-tab]`；`Runtime.consoleAPICalled` 里没有 `focus shortcut … unavailable`，即 Web 上四方向注册成功（`primary+alt+Arrow` 在 `isWebBindingAllowed` 白名单内）。
  8. **单标签源拖边缘=整栏迁移**（文档已知限制④）：pane-1 唯一标签拖到 pane-3 右缘 → 栏数不变、两栏换位、标签跟着走。
- 单栏时 `[data-mono-pane-close]` 数量为 0（`canClosePane` 只在 >1 栏渲染）。全程 `errs []`、`exc []`。

发现 1 条缺陷（未修，记在这里）：

1. **中低｜关掉非 active 栏会抢走 active 与焦点**：三栏 `[p1(5 标签, active), p3(空), p2(空)]`，点 p2 的关闭 → active 变成 p3、`document.activeElement` 变 `BODY`。`workspaceClosePane` 无条件 `active: neighbor`，被关的栏不是正在用的那栏时不该动 active（也不该抢 DOM 焦点）。修法：只有 `previous.active === paneId` 时才把 active 设成邻居，否则保持原 active。
   **已修（T09b）**：`workspaceClosePane` 末尾改为 `active: previous.active === paneId ? neighbor : previous.active`；自检加三栏 `[p1(active), p3, p2]` 关 p2 → active 仍 p1、树剩 p1/p3。CDP 实测（一次性 profile、headless Chrome）：三栏 `p1/p2/p3`、active=p3 且焦点在其标签，关非 active 的 p1 → 2 栏、active 仍 pane-3、`document.activeElement` 仍是该标签，errs []。

记账（不改代码）：

- `.mono-tab-close` 被关栏按钮复用，于是「关闭此栏」继承了「关标签」的悬停/尺寸样式；将来拆成 `.mono-pane-close` 单独一条规则更清楚。
- 无头 Chrome 复验注意：宿主「开始使用」弹窗会在每次 reload / 新开页后**重新出现**，其 `._mask_*` 以 `position:absolute` 覆盖整屏且 `pointer-events:auto`，会把所有合成指针事件吞掉（本轮前三次「拖拽不起」假阴性全是它）。CDP 里每次交互前先 `[role=dialog] button[aria-label="关闭"]` 关掉并确认 `[role=dialog]` 与 `[class*=mask]` 都为 0。

---

## 阶段 3：打磨（M）

### [x] T10 — 快捷键（按 runtime 分流）

**目标**：桌面端有原生键位，Web 端不炸。

**要做**
- 用 `ctx.shortcuts.register`
- Desktop：`Cmd+D` 分栏右、`Cmd+Shift+D` 分栏下、`Cmd+Opt+方向` 焦点
- Web：改用 `primary+alt+*` 或干脆不注册
- **避开已占**：`Cmd+B`、`Cmd+\\`、`Cmd+Shift+B`、`Cmd+W`

**过关**
- Desktop 上 `Cmd+D` 能分栏
- Web 上插件能正常激活（不抛 `unsupported-browser`）
- 不与宿主键位冲突

**Prompt**
```
读 .scratch/monocode-ui-parity/plan.md 第五节「键位占用实况」和 todo.md 的 T10。前置：T09 已完成。

你现在的任务：接快捷键。

硬约束：
- Web 端 Cmd+D / Cmd+W 会被 isWebBindingAllowed 白名单拒绝，且是**注册期抛错**，会让整个插件不激活
- 必须按 runtime 分流：Desktop 用 primary+KeyD，Web 用 primary+alt+KeyD 或不注册
- 已占键位（不要碰）：Cmd+B（左栏）、Cmd+\\（pane.split）、Cmd+Shift+B（右栏）、Cmd+W（page.close）

验证：Desktop 上测快捷键生效；Web 上用一次性 profile 确认插件仍激活、控制台无 unsupported-browser。

完成后：报告分流的具体写法、以及你如何验证 Web 端不炸。
```

**完成（T10，2026-11-30）**

实现：`src/client/index.js` 的注册块改成一张命令表（`mono.focus.*` 四项保留，新增两项）。`mono.split.right` = `KeyD` + `["primary"]`，`mono.split.down` = `KeyD` + `["primary","shift"]`，默认值只写 `desktop:macos`/`desktop:windows`；不给任何 `web:*` 默认值，注册器对缺失默认值直接 continue，因此 Web 上等于不注册（不是去猜白名单）。每个 id 单独 try/catch，失败只记 `<id> shortcut unavailable`，不连坐其它命令；`inject` 与 `ctx.effect` disposer 不变。`workspaceSplit(paneId, newPaneId, dir = "row")` 接受 `row|column`，column 即向下分栏，非法 dir 直接 return；自检加一条 column 用例。

Web 实测（一次性 `DSH_HOME=/tmp/t10home`、`dsh web --no-open --port 61610`、headless Chrome CDP）：插件激活（`.mono-root` 存在），初始 2 栏 `pane-2/pane-3`、active=pane-3。`meta+d` 前后都是 2 栏、active 仍 pane-3；`meta+shift+d` 前后都是 2 栏；`meta+alt+Left` → active=pane-2，`meta+alt+Right` → active=pane-3。控制台没有 `Unsupported Web` / `shortcut unavailable`，`errs []`。

Desktop 实测（本机 DeepSeek Harness 0.2.2-rc.5，一次性 `DSH_HOME=/tmp/t10home` + 一次性 `--user-data-dir=/tmp/t10desktop`）：把 `dsh-mono:workspace:v1` 重置为单栏后，用主进程 inspector（`--inspect=9229`）在窗口真正获得焦点后发 `webContents.sendInputEvent`：`Cmd+D` → 2 栏、`dirs ["row"]`、active=pane-2（新栏在右）；`Cmd+Shift+D` → 2 栏、`dirs ["column"]`、active=pane-2（新栏在下）；`Cmd+Opt+Left/Right` → active 在 pane-1/pane-2 间来回。无 `[mono]` 报错。

已知限制：
1. Web 端没有分栏替代键（不给 `web:*` 默认值是刻意的）；要 Web 分栏只能点工具栏。
2. 键盘 resize 未做（T07 记账，按 YAGNI）。
3. Linux 无默认键位（不声明，注册器跳过）。
4. 本机 Desktop 的设置弹窗只有「账号与余额/通用设置/模型/内置插件/Agent 预设」，没有「快捷键」页，未通过 UI 复核偏好；本次用一次性 profile 的默认值实测。

CDP 坑（本单元再次踩到）：① 宿主「开始使用」弹窗每次 reload 重开，`._mask_*` 覆盖整屏且 `pointer-events:auto` 吞合成事件——交互前先点 `[role=dialog] button[aria-label="关闭"]`，确认 `[role=dialog]` 与 `[class*=mask]` 数量为 0。② Desktop 的快捷键走 preload→主进程原生输入，renderer 里的 `Input.dispatchKeyEvent` 到不了；必须让窗口 `isFocused()` 为 true（`app.focus({steal:true})` + `w.show()/moveTop()/focus()`，必要时重试）后由主进程 `webContents.sendInputEvent` 发送。窗口未聚焦时按键全部静默丢弃。
**审查** 2026-11-30（独立会话，一次性 `DSH_HOME=/tmp/t10rev` + `dsh web --no-open --port 61611` + headless Chrome `--remote-debugging-port=9227`，视口 1680×1050，自建 raw CDP helper 发真实按键/指针）

- 静态：`npm run build` → 12 chunks / 143772 bytes；`node --check client.js` ok；`workspace.js` 10 条、`tree.js` 20 checks、`persist/index.js` 全绿；工作树干净。
- 代码核对：T09b 只动 `active: previous.active === paneId ? neighbor : previous.active`（`src/client/state/workspace.js:319`）+ 一条自检；T10 把注册收成一张表，两条分栏命令 `web: false` 不写 `web:*` 默认值（`registry.ts` 对缺失默认值 `continue`，不抛），每条独立 try/catch；`workspaceSplit(paneId, newPaneId, dir = "row")` 非法 dir 直接 return。
- Web 实测全过：单栏下 `meta+d`、`meta+shift+d` 零变化；工具栏 Split right 正常（1384 → 689+689）；`meta+alt+Left` → active pane-1 且焦点落 pane-1 首个标签，`meta+alt+Right` → active pane-2；控制台无 `Unsupported Web` / `shortcut unavailable`，`errs []`、`exc []`。
- T09b 实测：三栏 `[p1(active, 1 标签), p2, p3]` 点 p3 的关栏按钮 → 2 栏、**active 仍 pane-1**；但 `document.activeElement` 变 `BODY`（被点的按钮随栏卸载，浏览器把焦点收回 body）。
- Desktop 键位未独立复验：需要主进程 `webContents.sendInputEvent` + 窗口真聚焦，实现方已用 `--inspect=9229` 取证（Cmd+D → `dirs ["row"]`、Cmd+Shift+D → `dirs ["column"]`）；本次只在代码级确认默认值仅声明 `desktop:macos`/`desktop:windows`，无 `web:*`。

三条发现（均未改代码）：

1. **中低｜焦点快捷键在 editable 区域也拦截**：`src/client/index.js:479` 整张表共用 `regions: ["page", "editable"]`。实测 composer 里按 `meta+alt+Right` → active 栏切到 pane-3；再按 `meta+alt+Left` 回 pane-1 时 PaneLeaf 的 rAF 聚焦把光标从 composer 抢到标签上（`activeElement` 由 `COMPOSER` 变 `session-ed04…`）。macOS 里 `Cmd+Opt+方向` 本来是文本内按段落跳光标。建议焦点四项只声明 `["page"]`（或 editable 放行），分栏命令可保留 editable。
2. **低｜分栏键没有面板守卫**：`splitActive` 只读 `workspaceGet()`，不看 `layout.panelInfo.activePanelId`；Desktop 上在宿主原生视图按 `Cmd+D` 会静默改掉看不见的 Mono 布局（Web 上无键位，测不到）。一行修法：`activePanelId !== PANEL_ID` 时 return。
3. **低｜关栏后焦点落 BODY**：不是 T09b 的回归（active 已不再跳），但焦点没有交还给 active 栏首个标签。要修就在关栏后（或 PaneLeaf 的 active effect）补一次聚焦。

---

### [x] T11 — 空态、错误兜底、中英文案

**完成** 2026-12-01（提交 `73fe6e8`，13 chunks / 154353 bytes）。

**目标**：不白屏、不半英文半中文。

**要做**
- 每栏独立 ErrorBoundary（单栏崩溃其余可用）
- 整块工作区兜底：完全挂掉时提示并给「回到单栏」出口
- 所有可见文案走 `dsh-client-locale`，至少 en + zh
- 空态：无标签时的引导

**过关**
- 人为让某栏抛错，其余栏仍可用
- 中英文切换即时生效
- 无硬编码中文/英文

**Prompt**
```
读 todo.md 的 T11 和 plan.md 阶段 3。前置：T10 已完成。

你现在的任务：空态、错误兜底、中英文案。

要求：
- 每栏一个 ErrorBoundary，单栏崩溃不影响其他栏
- 工作区级兜底：全挂时显示错误摘要 + 「回到单栏视图」按钮
- 文案走 dsh-client-locale，locale/en.json + locale/zh.json，不要在组件里硬编码
- 空态要有引导，不能是空白

验证：人为在某个组件 throw，确认隔离；切语言确认即时生效。

完成后：报告边界的设计、以及文案的组织方式。
```

**独立审查 2026-12-01（T10b `cc93902` + T11 `73fe6e8`，一次性 profile + headless Chrome CDP）**

T10b 三条：

| # | 项 | 结果 |
| --- | --- | --- |
| 1 | 焦点键 `regions: ["page"]`（`src/client/index.js:559`） | 代码确认；**行为未能复验**。合成 `KeyboardEvent` 与 CDP 真实按键都出现「`defaultPrevented=true` 但 active 栏不动、命令 `run` 未执行」，且 T10 基线 `8ee5c96` 现象完全一致 → 不是 T10b 引入的回归，需要真机（真实窗口 + 物理键盘）确认 |
| 2 | `splitActive` 面板守卫（`activePanelId !== PANEL_ID` 时 return） | 仅代码审查：Web 上分栏键 `web:false` 未注册，headless 到不了该分支 |
| 3 | 关栏后焦点交还 active 栏首个标签 | 通过：2 栏下关掉 active 的 `pane-2`，`document.activeElement` 落在幸存栏 `[data-mono-tab]` |
| 4 | 追加：composer 内焦点键不抢 | 通过：2 栏、焦点在 `contenteditable`，`⌥⌘→` 后 active 栏不变、焦点仍在 composer |

T11 四条：

- 静态门：`npm run build` → 13 chunks / 154353 bytes；`node --check client.js` 通过；`workspace.js` / `tree.js`（20 项）/ `persist` 自检全绿；工作树干净。
- 字典与硬编码：`locale/{en,zh}.json` 各 28 键，无缺失、无空值；`src/` 无中文字面量，`client.js` 只有 1 处（内联的 zh 字典）。
- 中英切换即时生效：设置 → 语言 中文→English，不刷新即从「向右分栏/回到宿主视图」变「Split right/Back to host view」，`html[lang]` 同步；选择器、空态、关栏按钮 aria 同期变英文；设置里的快捷键名也已翻译（Focus left / Split right）。
- 空态与错误兜底：空栏英文 `Pick a session from +, or drop a tab here` + `Open a session`；单栏崩溃显示 `This pane crashed … Retry`，其余栏与标签仍在，Retry 后恢复；整体崩溃显示 `The workspace crashed … Back to a single pane / Back to host view`，单栏出口落到 1 栏、退出出口回宿主原生视图，两条都可用。

分层备注（不是缺陷）：崩溃必须发生在 `Pane` 内部（宿主会话渲染）才被 `PaneBoundary` 接住；若崩在 `PaneTree`/标签条这一层（插件自身代码），会冒到 `WorkspaceBoundary` 整块兜底 —— 与设计一致。

**补充审查 2026-12-07（同一对提交，一次性 profile + CDP 复验）**

- 焦点键：**可用**。上一轮「`defaultPrevented=true` 但命令不跑」的原因是宿主「开始使用」弹窗（`aria-modal=true`）一直开着，shortcut 调度按 modal 把所有命令拦掉；关掉后 body 上 `⌥⌘←` 把 active 从 pane-3 移到 pane-2。composer 内同一按键 `defaultPrevented=false`、active 不变、activeElement 仍是 contenteditable。
- 分栏守卫：Web 上 `primary+KeyD` 被 `isWebBindingAllowed` 拒绝，正常注册就会抛（所以 `web:false`）。临时把两条 split 改成 Web 允许的 `primary+alt(+shift)` 后：Mono 可见时 `⌥⌘D` 栏数 3→4；退回宿主视图后同一按键让 `__monoReviewSplitAttempts` 1→2 但栏数不变，再进 Mono 仍是 4 栏 —— 守卫分支确实拦住。
- 关栏焦点：单栏且无标签时关掉 active 栏，`document.activeElement` 落在幸存栏的 `+`（`[data-mono-tab-add]`）。
- 静态：locale en/zh 各 28 键、两侧同 key；`src/` 无中文字面量、无静态英文 title/aria。
- **缺陷（中低）｜恢复单栏不持久**：崩在 MonoRoot 首渲染（store 尚未 boot）时，`resetToSinglePane` 走 `workspaceStart`（`src/client/state/workspace.js:105`，明确 no-notify），而持久化只在 `workspaceSubscribe` 回调里写（`src/client/persist/index.js:211`）。实测：4 栏布局 → 首渲染崩溃 → 点「回到单栏视图」得 1 栏，但 `localStorage['dsh-mono:workspace:v1']` 仍是 4 栏；刷新后 4 栏复活。对比：store 已 boot 时崩溃，recover 走 `workspaceUpdate`，storage 立刻变 1 栏、刷新仍 1 栏。修法建议：null 分支在 `workspaceStart` 后补一次通知/持久化（例如给 `workspaceStart` 加 notify 选项，或 reset 里显式触发一次写入），不要全局改成 notify（render 期调用会踩 React 警告）。

**待办（2026-12-07）**：焦点键与分栏守卫已补验；恢复单栏持久化缺陷待修。

---

### [ ] T12 — 设置项与收尾

**目标**：可调项 + 文档 + 一次完整回归。

**要做**
- 设置页（`ctx.slots` 的 settings 座位或插件自带面板）：最大栏数、是否在侧栏显示入口
- 更新 `docs/DETAIL.md`（功能、限制、用法）
- 跑一次完整回归：三阶段所有过关标准逐条验
- 更新 `package.json` 版本到 1.0.0

**过关**
- 设置项改完即时生效并持久化
- 三条阶段过关标准全部复验通过
- `docs/DETAIL.md` 与实际行为一致

**Prompt**
```
读 todo.md 的 T12，以及 plan.md 三个阶段的全部过关标准。前置：T11 已完成。

你现在的任务：设置项 + 文档 + 完整回归。

要求：
1. 设置项：最大栏数（2/3/4）、是否在侧栏显示入口。改完即时生效并持久化。
2. 更新 docs/DETAIL.md：功能、已知限制、用法。
3. **逐条复验 plan.md 三个阶段的所有过关标准**，把结果写进报告。
4. 版本升到 1.0.0。

验证用一次性 profile + CDP，不要碰 desktop。

完成后：报告设置项实现方式、回归结果逐条对照、以及还剩哪些已知限制。
```

---

## 依赖关系

    T01 → T02 → T03 → T04 → T05 → T06
                                    ↓
                              T07 → T08 → T09
                                            ↓
                                      T10 → T11 → T12

**严格串行**：每个单元都用前一个的产物。T02 可独立验证（纯函数），T01 若卡住可以直接手写模块结构跳过拼接脚本。
