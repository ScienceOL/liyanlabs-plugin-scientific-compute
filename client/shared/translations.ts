import type {
  ClusterStatus,
  ComputeStatus,
  IdentityRole,
  JobCleanup,
  JobFilter,
  JobStatus,
} from "./contract";

const en = {
  title: "Launch Scientific Compute",
  subtitle:
    "Monitor your Launch identity, accessible idle compute, and scientific jobs",
  isolationHint:
    "Shows only compute in workspaces you can access and jobs submitted by your account",
  connection: "Device connection",
  chooseConnection: "Choose a device connection",
  refresh: "Refresh",
  refreshing: "Refreshing",
  refreshed: "Refreshed",
  retry: "Try again",
  noConnections:
    "Configure Launch Scientific Compute on an online Desktop to create a device connection.",
  unavailable:
    "This connection is unavailable. Bring its device online and refresh.",
  connectionsFailed: "Device connections could not be loaded.",
  identitySection: "Launch Identity",
  roleAdmin: "Admin",
  roleUser: "User",
  writableWorkspaces: "Writable workspaces",
  noWorkspaces: "No writable workspace assigned",
  lastUpdated: "Updated",
  loadingOverview: "Loading compute overview…",
  overviewFailed: "Could not load compute overview.",
  kpiClusters: "Accessible Clusters",
  kpiIdleGpus: "Idle GPUs",
  kpiFreeCpu: "Free CPU",
  kpiFreeMemory: "Free Memory",
  kpiActiveJobs: "Active Jobs",
  metricUnavailable: "—",
  unitCores: "cores",
  unitGb: "GB",
  computeSection: "Idle Compute & Clusters",
  modelsSection: "Models",
  modelAvailable: "Available",
  modelUnavailable: "Unavailable",
  noModels: "No scientific models reported.",
  computeStatusReady: "Ready",
  computeStatusPartial: "Partial",
  computeStatusUnavailable: "Unavailable",
  computeStatusNoWorkspace: "No workspace",
  clusterStatusReady: "Ready",
  clusterStatusUnavailable: "Unavailable",
  computeNoWorkspaceHint:
    "Your Launch account has no accessible workspace yet. Contact a workspace administrator to gain compute access.",
  computeUnavailableHint:
    "Compute capacity is currently unavailable across your accessible clusters.",
  nodesLabel: "Nodes",
  nodesReady: "ready",
  nodesSchedulable: "schedulable",
  nodesTotal: "total",
  cpuLabel: "CPU free / total",
  memoryLabel: "Memory free / total",
  acceleratorsLabel: "Accelerators",
  noAccelerators: "No accelerators reported on this cluster.",
  acceleratorAvailable: "idle",
  acceleratorAllocatable: "allocatable",
  acceleratorCapacity: "capacity",
  jobsSection: "My Jobs",
  loadingJobs: "Loading jobs…",
  jobsFailed: "Could not load jobs.",
  noJobs: "No scientific compute jobs have been submitted by this account yet.",
  noFilteredJobs: "No jobs match the selected filter.",
  hasMoreJobs: "Showing the 50 most recent jobs. Older runs remain on Launch.",
  filterAll: "All",
  filterActive: "Active",
  statusQueued: "Queued",
  statusRunning: "Running",
  statusSucceeded: "Succeeded",
  statusFailed: "Failed",
  statusCancelled: "Cancelled",
  cleanupLabel: "Cleanup",
  cleanupPending: "Pending",
  cleanupComplete: "Complete",
  cleanupUnknown: "Unknown",
  createdAtLabel: "Submitted",
  meanPlddtLabel: "Mean pLDDT",
  artifactsLabel: "Artifacts",
  inspectConfidence: "Inspect confidence",
  hideConfidence: "Hide confidence",
  loadingConfidence: "Loading confidence.json…",
  confidenceFailed: "Could not load confidence scores.",
  confidenceResidues: "Residues",
  confidenceRange: "Range",
  bandVeryHigh: "Very high (≥90)",
  bandConfident: "Confident (70–90)",
  bandLow: "Low (50–70)",
  bandVeryLow: "Very low (<50)",
  cancelJob: "Cancel job",
  cancellingJob: "Cancelling…",
  cancelFailed: "Could not cancel job.",
};

const zh: typeof en = {
  title: "先启科学计算平台",
  subtitle: "查看当前账号的登录状态、可调用算力与任务运行情况",
  isolationHint: "仅显示当前账号可访问的工作空间算力与本人提交的任务",
  connection: "设备连接",
  chooseConnection: "选择设备连接",
  refresh: "刷新",
  refreshing: "刷新中",
  refreshed: "已刷新",
  retry: "重试",
  noConnections: "请在在线的桌面端配置先启科学计算平台，以创建设备连接。",
  unavailable: "当前连接不可用，请让所选桌面设备上线后刷新。",
  connectionsFailed: "无法加载设备连接。",
  identitySection: "登录身份",
  roleAdmin: "管理员",
  roleUser: "普通用户",
  writableWorkspaces: "可写工作空间",
  noWorkspaces: "暂无可写工作空间",
  lastUpdated: "更新于",
  loadingOverview: "正在加载算力概览…",
  overviewFailed: "无法加载算力概览。",
  kpiClusters: "可用集群",
  kpiIdleGpus: "空闲 GPU",
  kpiFreeCpu: "空闲 CPU",
  kpiFreeMemory: "空闲内存",
  kpiActiveJobs: "进行中任务",
  metricUnavailable: "—",
  unitCores: "核",
  unitGb: "GB",
  computeSection: "空闲算力与集群",
  modelsSection: "模型状态",
  modelAvailable: "可用",
  modelUnavailable: "不可用",
  noModels: "暂未报告可用科学模型。",
  computeStatusReady: "就绪",
  computeStatusPartial: "部分可用",
  computeStatusUnavailable: "不可用",
  computeStatusNoWorkspace: "无工作空间",
  clusterStatusReady: "就绪",
  clusterStatusUnavailable: "不可用",
  computeNoWorkspaceHint:
    "当前先启账号尚未分配可访问的工作空间，请联系管理员配置工作空间权限。",
  computeUnavailableHint: "当前可访问集群的算力状态暂不可用。",
  nodesLabel: "节点",
  nodesReady: "就绪",
  nodesSchedulable: "可调度",
  nodesTotal: "总计",
  cpuLabel: "空闲 / 总 CPU",
  memoryLabel: "空闲 / 总内存",
  acceleratorsLabel: "加速卡",
  noAccelerators: "该集群未报告加速卡资源。",
  acceleratorAvailable: "空闲",
  acceleratorAllocatable: "可分配",
  acceleratorCapacity: "总量",
  jobsSection: "我的任务",
  loadingJobs: "正在加载任务列表…",
  jobsFailed: "无法加载任务列表。",
  noJobs: "当前账号尚未提交科学计算任务。",
  noFilteredJobs: "当前筛选条件下暂无任务。",
  hasMoreJobs: "仅展示最近 50 条任务，更早记录请查看先启服务端。",
  filterAll: "全部",
  filterActive: "进行中",
  statusQueued: "排队中",
  statusRunning: "运行中",
  statusSucceeded: "已完成",
  statusFailed: "失败",
  statusCancelled: "已取消",
  cleanupLabel: "清理状态",
  cleanupPending: "清理中",
  cleanupComplete: "已完成",
  cleanupUnknown: "未知",
  createdAtLabel: "提交时间",
  meanPlddtLabel: "平均 pLDDT",
  artifactsLabel: "产物",
  inspectConfidence: "查看置信度",
  hideConfidence: "收起置信度",
  loadingConfidence: "正在读取 confidence.json…",
  confidenceFailed: "无法加载置信度分数。",
  confidenceResidues: "残基数",
  confidenceRange: "分值范围",
  bandVeryHigh: "极高 (≥90)",
  bandConfident: "较高 (70–90)",
  bandLow: "较低 (50–70)",
  bandVeryLow: "很低 (<50)",
  cancelJob: "取消任务",
  cancellingJob: "取消中…",
  cancelFailed: "无法取消任务。",
};

const ja: typeof en = {
  title: "Launch 科学計算プラットフォーム",
  subtitle: "ログイン状態・利用可能な空き計算資源・自分のジョブを確認",
  isolationHint:
    "現在のアカウントがアクセス可能なワークスペースの計算資源と本人が投入したジョブのみ表示します",
  connection: "デバイス接続",
  chooseConnection: "デバイス接続を選択",
  refresh: "更新",
  refreshing: "更新中",
  refreshed: "更新しました",
  retry: "再試行",
  noConnections:
    "オンラインのデスクトップで Launch 科学計算プラットフォームを設定し、デバイス接続を作成してください。",
  unavailable:
    "この接続は利用できません。デバイスをオンラインにして更新してください。",
  connectionsFailed: "デバイス接続を読み込めませんでした。",
  identitySection: "ログイン情報",
  roleAdmin: "管理者",
  roleUser: "一般ユーザー",
  writableWorkspaces: "書き込み可能なワークスペース",
  noWorkspaces: "割り当てられたワークスペースはありません",
  lastUpdated: "更新時刻",
  loadingOverview: "計算資源の概要を読み込み中…",
  overviewFailed: "計算資源の概要を読み込めませんでした。",
  kpiClusters: "利用可能クラスター",
  kpiIdleGpus: "空き GPU",
  kpiFreeCpu: "空き CPU",
  kpiFreeMemory: "空きメモリ",
  kpiActiveJobs: "実行中ジョブ",
  metricUnavailable: "—",
  unitCores: "コア",
  unitGb: "GB",
  computeSection: "空き計算資源・クラスター",
  modelsSection: "モデル状態",
  modelAvailable: "利用可能",
  modelUnavailable: "利用不可",
  noModels: "利用可能なモデル情報はありません。",
  computeStatusReady: "準備完了",
  computeStatusPartial: "一部利用可能",
  computeStatusUnavailable: "利用不可",
  computeStatusNoWorkspace: "ワークスペースなし",
  clusterStatusReady: "準備完了",
  clusterStatusUnavailable: "利用不可",
  computeNoWorkspaceHint:
    "現在のアカウントにはアクセス可能なワークスペースがありません。管理者に権限を依頼してください。",
  computeUnavailableHint:
    "アクセス可能なクラスターの計算資源情報を現在取得できません。",
  nodesLabel: "ノード",
  nodesReady: "稼働",
  nodesSchedulable: "割当可",
  nodesTotal: "合計",
  cpuLabel: "空き / 合計 CPU",
  memoryLabel: "空き / 合計メモリ",
  acceleratorsLabel: "アクセラレーター",
  noAccelerators: "このクラスターにアクセラレーターはありません。",
  acceleratorAvailable: "空き",
  acceleratorAllocatable: "割当可",
  acceleratorCapacity: "総数",
  jobsSection: "自分のジョブ",
  loadingJobs: "ジョブを読み込み中…",
  jobsFailed: "ジョブを読み込めませんでした。",
  noJobs: "このアカウントで投入されたジョブはまだありません。",
  noFilteredJobs: "選択した条件に一致するジョブはありません。",
  hasMoreJobs:
    "最新 50 件のジョブを表示しています。過去の実行履歴は Launch に保持されます。",
  filterAll: "すべて",
  filterActive: "進行中",
  statusQueued: "待機中",
  statusRunning: "実行中",
  statusSucceeded: "成功",
  statusFailed: "失敗",
  statusCancelled: "キャンセル済",
  cleanupLabel: "クリーンアップ",
  cleanupPending: "保留中",
  cleanupComplete: "完了",
  cleanupUnknown: "不明",
  createdAtLabel: "投入日時",
  meanPlddtLabel: "平均 pLDDT",
  artifactsLabel: "成果物",
  inspectConfidence: "信頼度を表示",
  hideConfidence: "信頼度を閉じる",
  loadingConfidence: "confidence.json を読み込み中…",
  confidenceFailed: "信頼度スコアを読み込めませんでした。",
  confidenceResidues: "残基数",
  confidenceRange: "範囲",
  bandVeryHigh: "非常に高い (≥90)",
  bandConfident: "高い (70–90)",
  bandLow: "低い (50–70)",
  bandVeryLow: "非常に低い (<50)",
  cancelJob: "ジョブをキャンセル",
  cancellingJob: "キャンセル中…",
  cancelFailed: "ジョブをキャンセルできませんでした。",
};

export type ScientificComputeLabels = typeof en;

export function labels(language: string | undefined): ScientificComputeLabels {
  return language?.startsWith("zh") ? zh : language?.startsWith("ja") ? ja : en;
}

export function roleLabel(
  copy: ScientificComputeLabels,
  role: IdentityRole,
): string {
  return role === "admin" ? copy.roleAdmin : copy.roleUser;
}

export function computeStatusLabel(
  copy: ScientificComputeLabels,
  status: ComputeStatus,
): string {
  switch (status) {
    case "ready":
      return copy.computeStatusReady;
    case "partial":
      return copy.computeStatusPartial;
    case "unavailable":
      return copy.computeStatusUnavailable;
    case "no_workspace":
      return copy.computeStatusNoWorkspace;
  }
}

export function clusterStatusLabel(
  copy: ScientificComputeLabels,
  status: ClusterStatus,
): string {
  return status === "ready"
    ? copy.clusterStatusReady
    : copy.clusterStatusUnavailable;
}

export function jobStatusLabel(
  copy: ScientificComputeLabels,
  status: JobStatus,
): string {
  switch (status) {
    case "queued":
      return copy.statusQueued;
    case "running":
      return copy.statusRunning;
    case "succeeded":
      return copy.statusSucceeded;
    case "failed":
      return copy.statusFailed;
    case "cancelled":
      return copy.statusCancelled;
  }
}

export function jobFilterLabel(
  copy: ScientificComputeLabels,
  filter: JobFilter,
): string {
  if (filter === "all") return copy.filterAll;
  if (filter === "active") return copy.filterActive;
  return jobStatusLabel(copy, filter);
}

export function cleanupStatusLabel(
  copy: ScientificComputeLabels,
  cleanup: JobCleanup,
): string {
  switch (cleanup) {
    case "pending":
      return copy.cleanupPending;
    case "complete":
      return copy.cleanupComplete;
    case "unknown":
      return copy.cleanupUnknown;
  }
}

export function modelDisplayName(modelId: string): string {
  return modelId === "alphafold2" ? "AlphaFold 2" : modelId;
}

export function formatMetricNumber(value: number | null, digits = 1): string {
  if (value === null) return "—";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits);
}

export function formatRatio(
  free: number | null,
  total: number | null,
  unit: string,
  digits = 1,
): string {
  if (free === null && total === null) return "—";
  const left = formatMetricNumber(free, digits);
  const right = formatMetricNumber(total, digits);
  return `${left} / ${right} ${unit}`;
}

export function formatTimestamp(
  timestampMs: number | null | undefined,
): string {
  if (timestampMs === null || timestampMs === undefined) return "—";
  return new Date(timestampMs).toLocaleString();
}

export function formatClockTime(timestampMs: number | undefined): string {
  if (timestampMs === undefined) return "—";
  return new Date(timestampMs).toLocaleTimeString();
}
