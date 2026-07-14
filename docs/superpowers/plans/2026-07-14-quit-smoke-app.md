# 戒烟助手 APP 实施计划 v3

> 本计划已根据设计文档 v3 重写。所有业务状态以 IndexedDB 为权威来源，结算与重新打开必须通过事务服务完成。实现前先按 TDD 写失败测试。

**目标**：先交付一个可运行、移动端优先的首页骨架，再逐步接入真实本地数据、结算、成就、健康、应对工具和备份恢复。

**首个切片**：真实本地设置 + 无数据空状态的首页；不注入伪造历史数据。

**技术栈**：React 18、TypeScript、Vite、Tailwind CSS、React Router、Recharts、idb、Vitest、jsdom、fake-indexeddb、vite-plugin-pwa。

## 一、目录结构

```text
src/
├── types/index.ts
├── data/
│   ├── healthMilestones.ts
│   ├── encouragements.ts
│   ├── badges.ts
│   └── advice.ts
├── utils/
│   ├── date.ts
│   ├── validation.ts
│   ├── plan.ts
│   ├── settlement.ts
│   └── achievement.ts
├── storage/
│   ├── db.ts
│   ├── repository.ts
│   └── migrations.ts
├── services/
│   ├── settlementService.ts
│   ├── settingsService.ts
│   └── backupService.ts
├── providers/
│   └── AppStateProvider.tsx
├── hooks/
│   ├── useAppState.ts
│   ├── useTodayRecord.ts
│   └── useDateLifecycle.ts
├── components/
│   ├── Layout.tsx
│   ├── StatCard.tsx
│   ├── ProgressBar.tsx
│   ├── EmptyState.tsx
│   └── BreathingExercise.tsx
├── pages/
│   ├── HomePage.tsx
│   ├── RecordPage.tsx
│   ├── AchievementPage.tsx
│   ├── HealthPage.tsx
│   ├── CopingPage.tsx
│   └── ProfilePage.tsx
└── tests/
    ├── date.test.ts
    ├── validation.test.ts
    ├── plan.test.ts
    ├── settlement.test.ts
    ├── achievement.test.ts
    ├── advice.test.ts
    ├── settlementService.test.ts
    ├── settingsService.test.ts
    └── backupService.test.ts
```

## 二、Task 1：项目初始化

**目标**：建立可构建、可测试、可安装的最小 Vite 项目。

- [ ] 在项目根目录创建 Vite React TypeScript 项目
- [ ] 安装 `react-router-dom`、`recharts`、`idb`、`uuid`
- [ ] 安装 `vitest`、`jsdom`、`fake-indexeddb`、`@testing-library/react`、`@testing-library/jest-dom`
- [ ] 安装并配置 `tailwindcss`、`@tailwindcss/vite`、`vite-plugin-pwa`
- [ ] 添加 `test`、`test:watch`、`build`、`preview` 脚本
- [ ] 配置 Vitest `environment: 'jsdom'`、测试 setup 和路径别名
- [ ] 配置 PWA manifest、图标、离线资源和 SPA fallback
- [ ] 确认 `BrowserRouter` 在 Vercel/Netlify 部署时有 history fallback
- [ ] 清理默认模板，保留最小 `main.tsx`、`App.tsx` 和 `index.css`
- [ ] 运行 `npm run build` 与空测试，记录基线结果

## 三、Task 2：核心类型与运行时校验

**文件**：`src/types/index.ts`、`src/utils/validation.ts`

### 类型要求

- [ ] 定义 `UserSettings`、`DailyRecord`、`PlanPhase`、`PlanState`
- [ ] 定义 `DailySettlement`、`Achievement`、`AppState`
- [ ] 定义 `DailySettlement.adjustmentApplied` 为 `'extended' | 'slowed_down' | null`
- [ ] 增加 `DailySettlement.planStateBefore?: PlanState`
- [ ] 增加 `Achievement.quitStartedAtEstimated: boolean`
- [ ] 定义 `CravingRecord`、`AppBackup`
- [ ] 定义 `ValidationResult`、`SettlementResult`、`BackupValidationResult`
- [ ] `AppState.initialized` 为布尔值，未初始化时 `settings` 为 `null`
- [ ] `SettlementResult` 明确区分 `committed`、`already-settled`、`rejected`
- [ ] `ValidationResult` 携带稳定的字段路径和用户可读错误
- [ ] `AppBackup` 携带 `initialized`，允许未初始化应用导出空业务数据
- [ ] 所有日期字段明确为 `YYYY-MM-DD`
- [ ] 所有时间戳明确为带时区 ISO 8601

### 校验 API

```ts
validateSettings(value): ValidationResult
validateDailyRecord(value): ValidationResult
validateSettlement(value): ValidationResult
validatePlanState(value): ValidationResult
validateBackup(value): ValidationResult
```

```ts
interface TransactionScope {
  getAppState(): Promise<AppState>;
  getRecord(date: string): Promise<DailyRecord | undefined>;
  getSettlement(date: string): Promise<DailySettlement | undefined>;
  listSettlements(): Promise<DailySettlement[]>;
  putRecord(record: DailyRecord): Promise<void>;
  putSettlement(settlement: DailySettlement): Promise<void>;
  deleteSettlement(date: string): Promise<void>;
  putSettings(settings: UserSettings | null): Promise<void>;
  putPlanState(planState: PlanState): Promise<void>;
  putAchievement(achievement: Achievement): Promise<void>;
  putMeta(meta: { initialized: boolean; version: number }): Promise<void>;
  clearBusinessStores(): Promise<void>;
  bulkPutBackup(backup: AppBackup): Promise<void>;
}

type SettlementResult =
  | { status: 'committed'; advice: string | null; state: AppState }
  | { status: 'already-settled'; settlement: DailySettlement }
  | { status: 'rejected'; reason: string };
```

- [ ] 基线烟量和减量间隔必须为正整数
- [ ] 烟价必须为有限正数
- [ ] 开始日期必须是合法本地日期且不得晚于今天
- [ ] 记录日期、结算日期和阶段日期必须合法
- [ ] `count === entries.length`
- [ ] 烟瘾强度必须为 1-10 的整数
- [ ] 基线烟量限制为 1-100，减量间隔限制为 1-30，烟价限制为 0.01-1000
- [ ] 结算日期唯一，记录日期唯一
- [ ] 计划阶段 ID 唯一、日期连续、无重叠、无空洞且最多一个 `endDate=null`
- [ ] 结算引用的 `phaseId` 必须存在，或能由 `planStateBefore` 解释
- [ ] 记录与结算一一对应时，日期、count 和 settled 状态必须一致
- [ ] 备份版本不支持时拒绝导入，不执行清空

## 四、Task 3：先写失败测试

**目标**：在实现领域逻辑前锁定此前发现的边界行为。

- [ ] `date.test.ts`
  - 本地日期不受 UTC 转换影响
  - 跨午夜后日期切换正确
  - 带时区时间戳能正确计算经过小时数
  - 非法日期被拒绝
- [ ] `validation.test.ts`
  - 小数基线和小数间隔被拒绝
  - 超过最大基线、间隔和烟价被拒绝
  - 重复记录日期、重复结算日期被拒绝
  - 记录支数与明细长度不一致被拒绝
- [ ] `plan.test.ts`
  - 初始阶段包含 quota=0
  - 阶段日期无重叠、无空洞
  - 延长阶段后续阶段整体顺延
  - 减速从当前配额继续，不回到基线
  - `findCurrentPhase` 对计划前日期、间隙日期不会错误返回最后阶段
- [ ] `settlement.test.ts`
  - 结算使用阶段快照计算省钱
  - 连续超标只在日期连续时触发
  - 当前阶段已调整时不会再次调整
  - 减速调整不会在后续日期重复触发
  - 完全戒烟时间戳带时区
  - 无前一天记录时设置 `quitStartedAtEstimated=true`
  - 连续3天规则优先于最近3天中的偶发超标规则
  - 已调整阶段不再执行第二次自动调整，但返回明确建议
- [ ] `achievement.test.ts`
  - 漏结算会中断连续天数
  - 复吸清除当前健康时间线
  - 复吸保留历史徽章与累计省钱
- [ ] `advice.test.ts`
  - 每7个已结算日生成一次建议
- [ ] `settlementService.test.ts`
  - 结算一次性锁定记录、写入结算、更新计划和成就
  - 任意写入失败时全部回滚
  - 已存在结算时不能静默接受新记录
  - 重新打开恢复结算前计划快照
  - 结算与记录日期不匹配时拒绝操作
  - 0支烟日能原子创建空记录并完成结算
  - 事务从数据库最新状态读取，不使用调用方过期快照
- [ ] `settingsService.test.ts`
  - 首次保存设置生成初始阶段并将 `initialized` 置为 true
  - 当天已结算时拒绝直接修改设置
  - 设置、计划和初始化状态任一写入失败时全部回滚
  - 设置修改不改写历史阶段和历史结算
- [ ] `backupService.test.ts`
  - 无效备份在清空前被拒绝
  - 导入覆盖在一个事务中完成
  - 导入失败后旧数据仍完整

执行：

```bash
npm test -- --run
```

每组测试必须先观察到预期失败，再进入实现。

## 五、Task 4：日期、校验和纯领域逻辑

**文件**：`src/utils/date.ts`、`src/utils/validation.ts`、`src/utils/plan.ts`、`src/utils/settlement.ts`、`src/utils/achievement.ts`

- [ ] 实现本地日期格式化、解析、加减天数、日期差
- [ ] 实现带时区的 ISO 时间戳格式化
- [ ] 实现 `getDateKey()`、`refreshIfDateChanged()` 所需的纯函数
- [ ] 实现 `generateInitialPhases`
- [ ] 实现 `findCurrentPhase`，遇到计划空洞时返回明确错误或 null
- [ ] 实现 `extendCurrentPhase`
- [ ] 实现 `rebuildFromCurrentSlower`
- [ ] 减速时把当前阶段 `endDate` 截止到今天，新阶段从明天开始，禁止阶段重叠
- [ ] 调整函数必须显式写入 `adjustmentApplied`
- [ ] 先判断连续3天超标，再判断偶发超标
- [ ] 已调整阶段不再自动修改计划，只返回建议
- [ ] 实现 `createSettlement`
- [ ] 实现完全戒烟与复吸检测，并返回 `quitStartedAtEstimated`
- [ ] 实现成就重算，但徽章采用历史集合合并，不能因复吸删除已获得徽章
- [ ] 实现 `getWeeklyAdvice`，按已结算日计数每7天生成一次建议
- [ ] 实现 `BADGE_DEFINITIONS` 和可测试的徽章授予规则
- [ ] 运行 Task 3 全部测试，直到通过

## 六、Task 5：IndexedDB 存储层

**文件**：`src/storage/db.ts`、`src/storage/repository.ts`、`src/storage/migrations.ts`

### 数据库

- [ ] 数据库名固定为 `quit-smoke-db`
- [ ] 使用版本迁移，不在每次打开时重复创建 store
- [ ] 创建 `meta`、`settings`、`planState`、`achievement`、`records`、`settlements`、`cravings` store
- [ ] 明确固定 key：`meta/app`、`settings/current`、`planState/current`、`achievement/current`
- [ ] 记录按 `date` 唯一
- [ ] 结算按 `date` 唯一
- [ ] 烟瘾记录按 `id` 唯一
- [ ] 为日期范围查询建立必要索引

### Repository API

```ts
loadAppState(): Promise<AppState>
saveRecord(record): Promise<void>
getRecord(date): Promise<DailyRecord | undefined>
getSettlement(date): Promise<DailySettlement | undefined>
listSettlements(): Promise<DailySettlement[]>
listRecords(start, end): Promise<DailyRecord[]>
listCravings(): Promise<CravingRecord[]>
runReadWriteTransaction<T>(
  callback: (tx: TransactionScope) => Promise<T>
): Promise<T>
```

- [ ] Repository 不直接暴露业务层可变数据库对象
- [ ] `TransactionScope` 提供事务内读取和写入所有相关 store 的方法
- [ ] `TransactionScope` 至少包含 `getAppState`、`getRecord`、`getSettlement`、`listSettlements`、`putRecord`、`putSettlement`、`putPlanState`、`putAchievement`、`deleteSettlement`
- [ ] `runReadWriteTransaction` 内所有读写使用同一个 `IDBTransaction`
- [ ] `commitSettlement`、`reopenSettlement`、`updateSettingsAndPlan` 必须通过 `runReadWriteTransaction`
- [ ] 所有读写完成后关闭或复用连接，不创建重复连接
- [ ] 统一处理数据库打开失败、版本升级失败和浏览器不支持
- [ ] 测试使用真实 IndexedDB 测试环境，不只 mock `idb`

## 七、Task 6：结算事务服务

**文件**：`src/services/settlementService.ts`

### `commitSettlement`

输入：当天日期和已保存的当天记录草稿；服务在事务内读取最新 `AppState`。

事务内按以下顺序完成：

1. 在事务内读取最新设置、计划、成就、当天记录和结算列表
2. 若当天记录不存在则创建 0 支空记录
3. 校验记录日期等于当前本地日期、记录未锁定且当天不存在结算
4. 创建结算快照
5. 先判断连续3天超标，再判断偶发超标；如有调整，保存调整前 `PlanState`
6. 计算戒烟时间线、复吸状态和每7天建议
7. 重算成就并合并历史徽章
8. 写入结算、锁定记录、写入计划和成就
9. 事务成功后返回 `SettlementResult` 和新的 `AppState`

- [ ] 任一写入失败时事务整体回滚
- [ ] 重复调用必须返回明确的 `already-settled` 结果，不覆盖旧结算
- [ ] 不允许先写结算再通过另一个函数锁定记录

### `reopenSettlement`

- [ ] 只允许当天已锁定记录
- [ ] 校验记录日期与结算日期相同
- [ ] 在同一事务中删除结算、恢复 `planStateBefore`、解锁记录、重算成就
- [ ] 若当天未触发调整，保留当前计划
- [ ] 找不到对应结算时拒绝操作，不执行任何删除
- [ ] 重新打开后允许重新结算，不能复用旧结算结果
- [ ] 结算缺失或记录/结算 `count` 不一致时拒绝操作

## 七、Task 7：设置事务服务

**文件**：`src/services/settingsService.ts`

### `updateSettingsAndPlan`

- [ ] 在同一事务内读取最新设置和计划
- [ ] 校验新设置范围
- [ ] 首次初始化（`initialized=false`）时生成完整初始阶段、写入默认成就并置 `initialized=true`
- [ ] 已初始化且当天已有结算时拒绝修改，提示先重新打开当天结算
- [ ] 保留历史阶段和历史结算快照
- [ ] 从当前阶段配额重建未来阶段
- [ ] 同时写入设置、计划和初始化状态
- [ ] 任一写入失败时全部回滚

## 八、Task 8：应用状态与日期生命周期

**文件**：`src/providers/AppStateProvider.tsx`、`src/hooks/useAppState.ts`、`src/hooks/useTodayRecord.ts`、`src/hooks/useDateLifecycle.ts`

- [ ] Provider 启动时加载完整 AppState
- [ ] 提供 loading、initialization error、ready 三种状态
- [ ] 首页使用真实设置和真实计划计算数据
- [ ] 每次 `visibilitychange`、`focus`、路由进入和写操作前检查本地日期
- [ ] 日期改变时重新加载当天记录
- [ ] 所有页面共享同一个状态上下文，避免每个页面各自维护过期副本
- [ ] 状态更新只通过 repository/service 完成，不直接写 LocalStorage
- [ ] 未初始化状态只显示引导，不生成伪造历史记录

## 九、Task 9：应用壳与首页首屏

**文件**：`src/App.tsx`、`src/components/Layout.tsx`、`src/components/StatCard.tsx`、`src/components/ProgressBar.tsx`、`src/components/EmptyState.tsx`、`src/pages/HomePage.tsx`

- [ ] 建立 BrowserRouter 和 SPA fallback
- [ ] 建立底部导航：首页、记录、成就、健康、我的
- [ ] 首页提供明显的“开始记录”主行动
- [ ] 首页提供烟瘾应对入口
- [ ] 未初始化设置时展示设置引导空状态
- [ ] 无结算记录时展示“从今天开始记录”的空状态
- [ ] 有设置但无记录时显示真实配额、剩余配额和减量进度
- [ ] 统计卡片不显示伪造历史数据
- [ ] 移动端与桌面窄屏验证无横向溢出
- [ ] 首屏不依赖网络图片或外部字体

验证：

```bash
npm run dev
npm run build
```

## 十、Task 10：记录页与真实结算闭环

**文件**：`src/pages/RecordPage.tsx`、`src/components/RecordTimeline.tsx`

- [ ] 支持记录一支烟、备注和撤销最后一支
- [ ] 页面进入时确保当天存在未锁定的 0 支空记录
- [ ] 已锁定记录禁用写操作
- [ ] 显示当前配额、已记录支数和剩余配额
- [ ] 提供今日结算按钮
- [ ] 0 支烟也能直接点击结算，生成确认记录
- [ ] 显示结算 advice 和错误状态
- [ ] 结算成功后显示锁定状态
- [ ] 提供重新打开按钮并显示确认提示
- [ ] 重新打开失败时不改变界面状态
- [ ] 周趋势和月趋势从真实记录读取
- [ ] 不使用 `loading` 期间的空对象覆盖真实记录

## 十一、Task 11：成就、健康和烟瘾应对

### 成就页

- [ ] 显示当前连续达标、无烟、记录天数
- [ ] 显示最长记录和历史徽章
- [ ] 显示累计省钱
- [ ] 徽章历史不因复吸消失

### 健康页

- [ ] 无 `quitStartedAt` 时只显示减量状态
- [ ] 有 `quitStartedAt` 时显示估算/精确标记
- [ ] 里程碑数据为静态、可审计的数据表
- [ ] 每条健康文案包含来源标识和统一免责声明
- [ ] 不把健康收益文案冒充寿命延长数值

### 烟瘾应对页

- [ ] 深呼吸练习支持开始、停止、完成和卸载清理
- [ ] 强度 1-10 自评
- [ ] 保存应对方式、是否克服和时间戳
- [ ] 从首页或记录页可进入 `/coping`

## 十二、Task 12：设置与备份恢复

**文件**：`src/pages/ProfilePage.tsx`、`src/services/backupService.ts`

- [ ] 编辑设置时验证整数、价格、日期和范围
- [ ] 设置保存后从当前阶段重建未来计划
- [ ] 当天已有结算时禁用设置保存，并引导先重新打开当天结算
- [ ] 历史结算快照、历史阶段和累计成就不被重写
- [ ] 导出完整 AppBackup
- [ ] 导入先解析和完整校验，再显示覆盖确认
- [ ] 清空、写入、校验在一个 IndexedDB 事务中完成
- [ ] 导入失败时旧数据保持可读
- [ ] 导入成功后重新加载 Provider，不依赖页面局部状态
- [ ] 导出文件名使用本地日期
- [ ] 导入前验证每个结算都有同日期记录，`count` 一致，记录锁定状态与结算存在性一致
- [ ] 导入前验证 `phaseId` 能由当前计划或 `planStateBefore` 解释
- [ ] 导入时以结算重算成就计数、累计省钱和连续天数
- [ ] `CravingRecord` 是烟瘾强度的唯一权威来源，不再同步写入 `DailyRecord`
- [ ] 设置修改、计划重建和初始化状态通过 `updateSettingsAndPlan` 在同一事务中提交

## 十三、Task 13：最终验证

- [ ] `npm test -- --run`
- [ ] `npm run build`
- [ ] `npm run preview`
- [ ] 桌面窄屏验证首页、记录页、设置页
- [ ] 移动端验证底部导航、输入、锁定和重新打开
- [ ] 验证离线启动、刷新和直接访问子路由
- [ ] 验证跨午夜刷新记录
- [ ] 验证导出、导入、损坏备份和导入失败恢复
- [ ] 验证 PWA manifest、图标和 service worker
- [ ] 检查 `git diff --check`

完成后再创建最终提交，不在测试失败时宣称完成。
