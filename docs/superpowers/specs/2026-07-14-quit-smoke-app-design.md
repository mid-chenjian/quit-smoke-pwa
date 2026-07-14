# 戒烟助手APP 设计文档 v3

## 概述

戒烟助手是一款面向个人使用的PWA（渐进式Web应用），帮助用户通过渐进式减量方式成功戒烟。应用采用清新健康风格，提供戒烟打卡、健康数据可视化、省钱计算、烟瘾应对工具等功能。

## 目标用户

- 只服务开发者本人
- 设备：华为鸿蒙手机 + 苹果iOS手机
- 编程经验：零

## 用户画像

- 当前吸烟量：中度（10-20支/天）
- 戒烟方式：渐进式减量
- 需求：全方位激励支持（健康可视化、省钱计算、成就打卡、烟瘾应对）
- 推送偏好：不需要，手动打开APP

## 产品功能架构

### 核心模块

#### 1. 仪表盘首页 🏠
- 今日剩余配额（根据持久化计划状态动态计算）
- 连续达标天数（连续每天实际吸烟≤配额的日数）
- 连续无烟天数（连续每天0支烟的日数）
- 今日已省金额（基于基线烟量 - 实际吸烟量计算）
- 健康恢复进度条（仅在完全戒烟后才显示）

#### 2. 吸烟记录 📝
- 手动记录每支烟（记录时间和备注）
- 每日汇总统计（显示当天已抽/配额剩余）
- 历史趋势图表（周/月维度）
- 每日配额进度条

#### 3. 成就系统 🏆
- 连续打卡天数
- 里程碑徽章（如"7天挑战"、"首次省100元"等）
- 累计省钱总额
- 减量百分比进度

#### 4. 健康数据 💚
- 戒烟后身体恢复时间线（从**实际完全戒烟日**算起，即配额归零且当天0支烟的那一天）
- 减量阶段显示减量进展（非健康恢复），避免医疗信息失真
- 关键里程碑节点（20分钟心率恢复、12小时CO正常、2周肺功能改善、1-9个月咳嗽减少等）
- 已达成/当前/未来节点分层展示
- 寿命延长估算（基于完全戒烟后的天数，参照WHO/CDC数据，仅展示区间性描述，标注为"估算参考"而非个人医疗预测）

#### 5. 烟瘾应对工具 🆘
- 深呼吸练习引导（吸气4秒 → 屏气4秒 → 呼气6秒）
- 转移注意力建议（散步、喝水、听歌、看鼓励语）
- 戒烟名言/鼓励语展示
- 烟瘾强度自评记录

#### 6. 设置 ⚙️
- 每日吸烟量基线（初始值，如15支）
- 每支烟价格（用于省钱计算）
- 减量节奏（每N天减1支，如每3天/5天/7天）
- 戒烟开始日期
- 数据导出/导入备份

### 底部导航栏
- 5个Tab：首页 / 记录 / 成就 / 健康 / 我的
- "我的"Tab包含：设置入口（减量节奏、烟价等配置）、数据备份/恢复

## 渐进式减量算法

### 核心架构：阶段模型

计划不再从初始设置和今天日期反推配额，而是持久化为**阶段序列（PlanPhase[]）**。
每个阶段有明确的配额、起止日期和来源。智能调整会创建/修改阶段，而非修改初始参数。

### 初始计划生成

用户设置基线15支、间隔3天后，自动生成阶段序列：
```
Phase 1: quota=15, startDate=开始日, endDate=第3天, origin=initial
Phase 2: quota=14, startDate=第4天, endDate=第6天, origin=scheduled
Phase 3: quota=13, startDate=第7天, endDate=第9天, origin=scheduled
...
Phase N: quota=0, startDate=..., endDate=null, origin=scheduled
```

### 参数配置
- **基线烟量**：用户当前每天吸烟数量（必须 > 0）
- **减量间隔**：每N天减少1支（必须 > 0，默认3天，用户可自定义）
- **戒烟开始日**：用户选择开始日期

### 计划示例（15支 → 0支，每3天减1支）
| 天数 | 每日配额 |
|---|---|
| 第1-3天 | 15支 |
| 第4-6天 | 14支 |
| 第7-9天 | 13支 |
| ... | ... |
| 第40-42天 | 2支 |
| 第43-45天 | 1支 |
| 第46天起 | 0支（戒烟成功）|

### 智能调整规则（操作阶段序列）
1. **达标**：正常按阶段序列推进，不需要额外操作
2. **偶尔超标**：连续超标不超过2天 → 将当前阶段的 endDate 延长3天，后续阶段顺延
3. **连续超标**：连续3天及以上超标 → 将当前阶段 endDate 设为今天，从明天起新建一个 quota 相同但节奏更慢的阶段序列
4. **动态建议**：每7个已结算日根据实际数据给出节奏调整建议（仅建议，不自动执行）

**调整优先级：** 结算时先判断最近连续超标天数；达到3天时优先考虑减速，否则才判断最近窗口是否需要延长。每个阶段最多执行一次自动调整；如果该阶段已经调整过，则不再自动修改计划，只返回建议。

**关键**：所有调整都通过修改/新增 PlanPhase 来实现，持久化到 IndexedDB，确保下次打开APP时计划状态可准确恢复。

### 核心原则
**不惩罚，只调整。** 超标不代表失败，只是节奏需要适应。APP以鼓励为主。

## 数据存储方案

### 存储架构
- **IndexedDB 为权威数据源**：用户配置、计划状态、成就数据、每日吸烟记录、每日结算记录、烟瘾应对记录全部存储在同一个数据库中
- 所有会同时改变多类数据的操作使用同一个 `readwrite` 事务，避免 LocalStorage 与 IndexedDB 跨存储无法原子提交
- **LocalStorage 仅保存非关键 UI 偏好**（如是否看过引导），不保存结算所依赖的业务状态
- IndexedDB 数据库通过版本号迁移；应用启动时先完成迁移，再创建状态上下文

建议的 IndexedDB store：
- `meta`：固定 key `app`，保存 schema 和初始化状态
- `settings`：固定 key `current`
- `planState`：固定 key `current`
- `achievement`：固定 key `current`
- `records`：keyPath `date`
- `settlements`：keyPath `date`
- `cravings`：keyPath `id`，并建立 `date` 索引

### 核心数据模型

```typescript
// 用户配置
interface UserSettings {
  baselineCigarettes: number;  // 每日基线烟量（必须 > 0）
  cigarettePrice: number;      // 每支烟价格（元，必须 > 0）
  reductionInterval: number;   // 每N天减1支（必须 > 0）
  quitStartDate: string;       // 戒烟开始日 YYYY-MM-DD
}

// 每日吸烟记录（每天结束时结算，包括0支的确认记录）
interface DailyRecord {
  id: string;                  // UUID
  date: string;                // 记录日期 YYYY-MM-DD（本地时区）
  count: number;               // 当天吸烟支数（= entries.length）
  entries: Array<{             // 明细
    time: string;              // 吸烟时间 HH:mm
    note?: string;             // 备注
  }>;
  settled: boolean;            // 是否已结算（每日确认）
}

// 计划状态（基于阶段模型，非反推）
// 核心改动：计划不再从初始设置+今天日期反推，而是持久化为可修改的阶段序列
interface PlanState {
  phases: PlanPhase[];         // 阶段序列（按时间顺序）
}

// 每个阶段定义了一段期间内的每日配额
interface PlanPhase {
  id: string;                  // UUID
  quota: number;               // 该阶段每日配额（支）
  startDate: string;           // 阶段开始日期 YYYY-MM-DD（本地时区）
  endDate: string | null;      // 阶段结束日期，null表示当前阶段
  origin: 'initial' | 'scheduled' | 'extended' | 'slowed_down';
  reason?: string;             // 变更原因
  baselineSnapshot: number;    // 创建时的基线烟量快照
  priceSnapshot: number;       // 创建时的烟价快照
  adjustmentApplied: 'extended' | 'slowed_down' | null; // 已应用的调整（每阶段最多1次）
}

// 每日结算数据（用于连续天数计算）
interface DailySettlement {
  date: string;                // YYYY-MM-DD
  count: number;               // 当天吸烟数
  quota: number;               // 当天配额（保存快照，非反推）
  phaseId: string;             // 当天所属阶段ID
  metQuota: boolean;           // 是否达标（count <= quota）
  smokeFree: boolean;          // 是否无烟（count === 0）
  moneySaved: number;          // 当天省下金额 = max(0, baseline - count) * price
  adjustmentApplied: 'extended' | 'slowed_down' | null; // 当天触发的调整类型
  planStateBefore?: PlanState;   // 当天触发计划调整时保存，用于重新打开时精确恢复
}

// 成就数据
interface Achievement {
  recordStreak: number;        // 连续记录天数（有记录的连续日数）
  quotaStreak: number;         // 连续达标天数（count <= quota）
  smokeFreeStreak: number;     // 连续无烟天数（count === 0）
  longestRecordStreak: number;
  longestQuotaStreak: number;
  longestSmokeFreeStreak: number;
  totalMoneySaved: number;     // 累计省下的钱
  lastSettledDate: string;     // 最后结算日期（用于检测连续中断）
  quitStartedAt: string | null;// 完全戒烟开始时刻（带时区ISO 8601），null=尚未完全戒烟
  quitStartedAtEstimated: boolean;// 是否因缺少前一天吸烟时间而使用估算起点
  badges: string[];            // 已获徽章ID列表
}

// 烟瘾应对记录
interface CravingRecord {
  id: string;
  date: string;                // YYYY-MM-DD
  time: string;                // HH:mm
  intensity: number;           // 强度 1-10
  copingMethod: string;        // 应对方式
  resolved: boolean;           // 是否成功克服
}

// 烟瘾强度以 CravingRecord 为唯一权威来源，不在 DailyRecord 中重复保存

// 完全戒烟日期存储在 Achievement.quitStartedAt 中，由结算逻辑自动检测和更新

// 应用全部数据的备份格式
interface AppBackup {
  version: number;
  exportedAt: string;
  initialized: boolean;
  settings: UserSettings | null;
  planState: PlanState;
  records: DailyRecord[];
  settlements: DailySettlement[];
  achievement: Achievement;
  cravingRecords: CravingRecord[];
}

// 应用状态快照：由 IndexedDB 事务统一读取和写入
interface AppState {
  initialized: boolean;        // true iff settings is non-null and an initial plan exists
  settings: UserSettings | null;
  planState: PlanState;
  achievement: Achievement;
  todayRecord: DailyRecord | null;
}
```

### 关键规则补充

**每日结算机制：**
- 用户每天至少打开APP一次并记录（哪怕记录0支烟也算确认）
- 结算时比较 count vs 当天配额，生成 DailySettlement
- 连续天数从 settlements 数组计算，而非从日期差推算

**省钱计算：**
- 每天省下金额 = max(0, baselineSnapshot - count) × priceSnapshot
- 使用创建阶段时的快照值，而非当前值（避免修改价格后历史数据失真）
- totalMoneySaved = 所有 settlement.moneySaved 之和

**完全戒烟检测：**
- 当当前阶段 quota=0 且当天 count=0 时，标记为"实际完全戒烟日"
- 使用 `quitStartedAt`（带时区 ISO 8601 时间戳，精确到分钟）记录完全戒烟开始的时刻，而非仅日期，以支持"20分钟心率恢复"等小时级里程碑
- 优先使用前一天最后一条记录的时间作为戒烟起点；无前一天记录时使用当天本地0:00，并将 `quitStartedAtEstimated` 设为 `true`
- **复吸规则**：完全戒烟后如果某天 count > 0，则视为复吸：
  - 重置 `quitStartedAt`（清除健康时间线起点）
  - 重置 `quitStartedAtEstimated`
  - 健康里程碑进度归零，重新开始
  - 保留历史成就和累计省钱（不清零）
  - APP 显示鼓励语境（如"重新开始也是勇敢的选择"）

**输入验证：**
- baselineCigarettes 必须为 1-100 的整数
- reductionInterval 必须为 1-30 的整数
- cigarettePrice 必须为 0.01-1000 的有限数
- quitStartDate 不得晚于今天
- 日期使用本地时区（非UTC），避免跨日错误
- 计划校验必须拒绝阶段 ID 重复、日期重叠、日期空洞、多个开放阶段和非法阶段引用

**设置修改规则：**
- 修改设置（基线/价格/间隔/开始日期）后，已完成的结算记录和成就**不受影响**（保留历史快照）
- 修改后从当前阶段起重建未来的 PlanPhase 序列（当前配额保持不变，后续阶段按新参数生成）
- 如果修改了基线烟量，新阶段使用新的 baselineSnapshot
- 设置、计划和初始化状态必须通过同一个 IndexedDB 事务一起更新
- 当天已有结算时禁止直接修改设置；必须先重新打开当天结算，避免结算前计划快照覆盖设置修改后的计划
- 首次设置时没有当前阶段，直接生成完整初始阶段序列，并在同一事务中将 `initialized` 置为 `true`

**结算后锁定规则：**
- 每日结算确认后，当天记录**锁定不可修改**（防止数据不一致）
- 如需修改，提供"重新打开今日结算"按钮，在同一个 IndexedDB 事务中校验记录与结算匹配、删除旧结算、恢复结算前计划、解锁记录并重算成就
- 结算写入必须同时完成：记录锁定、结算快照、计划状态更新、成就更新；任一步失败则整个事务回滚
- 结算服务必须幂等：同一天已有结算时不得把新记录静默标记为已结算

**智能调整冷却规则：**
- 每个 PlanPhase 只允许最多1次自动调整（延长或减速），避免重复触发
- PlanPhase 增加 `adjustmentApplied` 字段标记是否已调整

### 数据备份
- 导出：一键导出JSON文件到手机
- 导入：先做运行时 schema 校验（字段类型、日期、唯一键、引用关系、数值范围）→ 用户确认覆盖 → 在同一个 IndexedDB 事务中清空并写入全部业务数据
- 备份格式包含 `version` 和 `exportedAt`；版本不兼容时拒绝导入，不进行任何清空
- 导入校验必须保证：每个结算都有同日期记录、`count` 与记录一致、记录的 `settled` 与结算存在性一致、结算引用的阶段可由当前计划或 `planStateBefore` 解释
- 成就中的计数和累计省钱以结算记录重算；历史徽章只允许增加，不允许被损坏备份删除
- 所有数据仅存储于设备浏览器本地，不上传服务器

### 页面生命周期与日期边界
- 页面挂载、重新获得焦点、`visibilitychange` 和每次写操作前都校验当前本地日期
- 跨午夜后必须重新读取当天记录，不能继续复用前一天的内存对象
- 所有持久化日期使用 `YYYY-MM-DD`；所有时间戳使用带时区的 ISO 8601 格式

### 计划恢复策略
- `DailySettlement.planStateBefore` 只在当天触发计划调整时保存，记录调整前的完整计划快照
- 重新打开当天结算时优先恢复该快照；没有调整时保持当前计划不变
- 不允许通过 `generateInitialPhases(settings)` 覆盖包含历史调整的计划
- 设置修改从当前阶段生成未来阶段，但历史结算和历史阶段不变

## 技术实现栈

### 核心技术
| 类别 | 选择 | 理由 |
|---|---|---|
| 框架 | React + TypeScript | 组件化开发，AI生成代码质量高 |
| 构建 | Vite | 快速启动，热更新即时 |
| 样式 | Tailwind CSS | 实用优先，快速构建清新风格 |
| 图表 | Recharts | React原生图表库，趋势图/进度图 |
| 存储 | IndexedDB（权威业务数据）+ LocalStorage（UI偏好） | 纯本地，无需服务器 |
| PWA | vite-plugin-pwa (Workbox) | 构建期预缓存所有资源，离线可靠可用 |

### 项目结构
```
quit-smoke-app/
├── src/
│   ├── components/    # UI组件（按钮、卡片、图表等）
│   ├── pages/         # 页面（首页/记录/成就/健康/烟瘾应对/我的）
│   ├── hooks/         # 自定义Hook（含状态管理：设置、记录、计划、成就）
│   ├── services/      # 跨实体事务服务（结算、重新打开、备份恢复）
│   ├── utils/         # 纯工具函数（减量算法、日期计算、校验等）
│   ├── providers/     # 应用级状态上下文
│   ├── tests/         # 领域逻辑与存储服务测试
│   ├── data/          # 健康里程碑数据、徽章定义、鼓励语
│   │   ├── badges.ts
│   │   └── advice.ts
│   └── App.tsx        # 入口组件
├── public/
│   ├── manifest.json  # PWA配置（名称、图标、启动画面）
│   └── icons/         # APP图标（多尺寸）
├── package.json
└── vite.config.ts
```

### 开发方式
所有代码由Claude编写，用户零编程经验也可使用。开发完成后可：
1. 本地运行：`npm run dev` 启动开发服务器，手机浏览器访问
2. 部署上线：推送到Vercel/Netlify等免费静态托管，手机浏览器访问URL即可

## 视觉风格

### 主色调
- 主色：绿色系（#2e7d32, #66bb6a）
- 强调：橙色（省钱）、蓝色（连续天数）、紫色（烟瘾应对）
- 背景：浅绿色/米白色渐变

### 设计风格
- 清新健康风，简洁平静
- 圆角卡片式布局
- 数据可视化突出（进度条、图表）
- 鼓励性文案为主

## 非功能需求

### 性能
- 首屏加载 < 2秒
- 页面切换流畅无卡顿
- 图表渲染即时响应

### 可用性
- 移动端优先，适配各尺寸手机
- 大按钮、易点击
- 支持横屏和竖屏

### 兼容性
- 华为鸿蒙浏览器（Chrome内核）
- iOS Safari
- 主流现代浏览器

### 安全性
- 数据仅存本地，无网络传输
- 无用户登录、无账号系统

## 后续扩展（可选）

- 社交功能：分享给朋友，互相监督
- 数据统计：更详细的月度/年度报告
- AI助手：根据记录给出个性化建议
- 多设备同步：通过云存储备份（需要后端）
