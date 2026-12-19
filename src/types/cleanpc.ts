export type ThemeMode = 'dark' | 'light' | 'system';

export type HealthSeverity = 'healthy' | 'warning' | 'critical' | 'unknown';

export type SafetyLevel = 'safe' | 'moderate' | 'caution';

export type NavSection =
  | 'dashboard'
  | 'scanner'
  | 'analyzer'
  | 'duplicates'
  | 'large-files'
  | 'cleanup'
  | 'pc-info'
  | 'hardware-monitor'
  | 'apps'
  | 'startup'
  | 'custom-tasks'
  | 'processes'
  | 'services'
  | 'health'
  | 'storage-repair'
  | 'disk-health'
  | 'updates'
  | 'driver-updates'
  | 'event-viewer'
  | 'bsod-analyzer'
  | 'security-overview'
  | 'defender'
  | 'firewall'
  | 'security-incidents'
  | 'privacy-checker'
  | 'windows-changes'
  | 'reports'
  | 'settings'
  | 'product-docs';

export interface DriveInfo {
  letter: string;
  label: string;
  fileSystem: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usedPercent: number;
  driveType: string;
  isSystemDrive: boolean;
}

export interface SystemOverview {
  hostname: string;
  osName: string;
  osVersion: string;
  osBuild: string;
  architecture: string;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  totalRamBytes: number;
  usedRamBytes: number;
  freeRamBytes: number;
  ramUsagePercent: number;
  uptimeSeconds: number;
  activationStatus: string;
  drives: DriveInfo[];
  defenderStatus: HealthSeverity;
  lastScanTime: string | null;
}

export interface ScanFileItem {
  path: string;
  name: string;
  sizeBytes: number;
  modifiedAt: string;
  extension: string;
}

export interface CleanupCategoryResult {
  id: string;
  name: string;
  description: string;
  safetyLevel: SafetyLevel;
  safetyNote: string;
  totalBytes: number;
  fileCount: number;
  files: ScanFileItem[];
  locations: string[];
  requiresAdmin?: boolean;
  useRecycleBin?: boolean;
}

export interface ScanProgress {
  scanId: string;
  status: 'idle' | 'scanning' | 'completed' | 'cancelled' | 'error';
  currentLocation: string;
  filesExamined: number;
  totalBytesExamined: number;
  recoverableBytes: number;
  percentComplete: number;
  error?: string;
}

export interface SmartScanResult {
  scanId: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  cancelled: boolean;
  filesExamined: number;
  totalBytesExamined: number;
  recoverableBytes: number;
  categories: CleanupCategoryResult[];
  drives: DriveInfo[];
}

export interface FolderEntry {
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  folderCount: number;
  isDirectory: boolean;
  modifiedAt: string;
  extension?: string;
  percentOfParent: number;
  accessDenied?: boolean;
}

export interface FileTypeBreakdown {
  category: string;
  extensions: string[];
  sizeBytes: number;
  fileCount: number;
  percent: number;
}

export interface StorageAnalysisResult {
  targetPath: string;
  totalBytes: number;
  entries: FolderEntry[];
  largestFiles: ScanFileItem[];
  fileTypes: FileTypeBreakdown[];
  scannedAt: string;
  accessDeniedCount: number;
}

export interface DuplicateFileEntry {
  path: string;
  name: string;
  directory: string;
  sizeBytes: number;
  modifiedAt: string;
  createdAt: string;
}

export interface DuplicateGroup {
  id: string;
  hash: string;
  sizeBytes: number;
  potentialSavingsBytes: number;
  files: DuplicateFileEntry[];
}

export interface DuplicateScanResult {
  targetPath: string;
  filesScanned: number;
  groups: DuplicateGroup[];
  totalDuplicateFiles: number;
  totalPotentialSavingsBytes: number;
  cancelled: boolean;
  durationMs: number;
}

export type AppCategory =
  | 'System Applications'
  | 'Browsers'
  | 'Development Tools'
  | 'Productivity'
  | 'Media & Entertainment'
  | 'Utilities'
  | 'Security Software'
  | 'Other Applications';

export interface InstalledApp {
  id: string;
  name: string;
  publisher: string;
  version: string;
  installDate: string;
  sizeBytes: number | null;
  installLocation: string | null;
  executablePath: string | null;
  iconDataUrl: string | null;
  category: AppCategory;
  uninstallCommand: string | null;
  canUninstall: boolean;
  isSystemComponent: boolean;
  potentialNote: string | null;
  registryKey: string;
}

export interface StartupEntry {
  id: string;
  name: string;
  command: string;
  location: string;
  publisher: string;
  enabled: boolean;
  impact: 'Low' | 'Medium' | 'High' | 'Unknown';
  canToggle: boolean;
  isEssential: boolean;
  iconDataUrl?: string | null;
  registryHive?: 'HKCU' | 'HKLM';
  registrySubKey?: string;
  startupFilePath?: string;
}

export interface CustomStartupTask {
  id: string;
  name: string;
  taskType: 'app' | 'exe' | 'shortcut' | 'script' | 'folder' | 'document' | 'command';
  targetPath: string;
  arguments: string;
  workingDirectory: string;
  delaySeconds: number;
  enabled: boolean;
  createdAt: string;
  lastRunAt: string | null;
}

export interface ProcessItem {
  pid: number;
  name: string;
  memoryBytes: number;
  cpuSeconds: number;
  executablePath: string | null;
  publisher: string;
  signatureStatus: string;
  isEssential: boolean;
}

export interface WindowsServiceItem {
  name: string;
  displayName: string;
  status: 'Running' | 'Stopped' | 'Paused' | 'Unknown';
  startType: 'Automatic' | 'Manual' | 'Disabled' | 'Unknown';
  description: string;
  canModify: boolean;
  isEssential: boolean;
}

export interface LargeFileItem {
  path: string;
  name: string;
  directory: string;
  sizeBytes: number;
  modifiedAt: string;
  ageDays: number;
  extension: string;
  category: 'Video' | 'Archive' | 'Installer' | 'Download' | 'Disk Image' | 'Other';
}

export interface LargeFileScanResult {
  targetPath: string;
  minSizeBytes: number;
  minAgeDays: number;
  files: LargeFileItem[];
  totalSizeBytes: number;
  cancelled: boolean;
}

export interface DiskHealthInfo {
  name: string;
  mediaType: string;
  busType: string;
  healthStatus: HealthSeverity;
  operationalStatus: string;
  sizeBytes: number;
  temperatureC: number | null;
  powerOnHours: number | null;
  wearPercent: number | null;
  firmwareVersion: string;
}

export interface DiagnosticCheckResult {
  id: string;
  name: string;
  status: HealthSeverity;
  summary: string;
  details: string;
  checkedAt: string;
  requiresAdmin?: boolean;
}

export interface PcDetailedInfo {
  cpu: {
    name: string;
    manufacturer: string;
    architecture: string;
    socket: string;
    stepping: string;
    virtualization: string;
    cores: number;
    threads: number;
    baseClockMhz: number;
    maxClockMhz: number;
    currentClockMhz: number;
    l1CacheKb: number | null;
    l2CacheKb: number | null;
    l3CacheKb: number | null;
  };
  motherboard: {
    manufacturer: string;
    product: string;
    serialNumber: string;
    biosVendor: string;
    biosVersion: string;
    biosDate: string;
    bootMode: string;
    secureBoot: string;
    tpmStatus: string;
  };
  ram: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    speedMhz: number | null;
    memoryType: string;
    populatedSlots: number;
    totalSlots: number | null;
    modules: {
      capacityBytes: number;
      speedMhz: number | null;
      manufacturer: string;
      partNumber: string;
      formFactor: string;
      slot: string;
    }[];
  };
  gpus: {
    name: string;
    manufacturer: string;
    vramBytes: number | null;
    driverVersion: string;
    driverDate: string;
    status: string;
  }[];
  storageDrives: {
    model: string;
    interfaceType: string;
    mediaType: string;
    sizeBytes: number;
    partitions: number;
    status: string;
  }[];
  battery: {
    present: boolean;
    name: string;
    chargePercent: number | null;
    status: string;
    designCapacityMwh: number | null;
    fullChargeCapacityMwh: number | null;
  };
  networks: {
    name: string;
    macAddress: string;
    ipAddresses: string[];
    speedMbps: number | null;
    status: string;
  }[];
  displays: {
    name: string;
    resolution: string;
    refreshRateHz: number | null;
  }[];
  os: {
    caption: string;
    version: string;
    build: string;
    architecture: string;
    installDate: string;
    activationStatus: string;
    uptimeSeconds: number;
  };
}

export interface LiveMetricsSample {
  timestamp: number;
  cpuPercent: number;
  ramPercent: number;
  ramUsedBytes: number;
  ramTotalBytes: number;
  diskActivePercent: number | null;
  networkKbps: number | null;
  gpuPercent: number | null;
  temperatureC: number | null;
  processCount: number;
}

export interface RamOptimizeResult {
  beforeUsedBytes: number;
  afterUsedBytes: number;
  beforePercent: number;
  afterPercent: number;
  freedBytes: number;
  processesTrimmed: number;
}

export interface LeftoverAppFolder {
  name: string;
  path: string;
  sizeBytes: number;
  source: string;
  reason: string;
}

export interface WindowsUpdateItem {
  title: string;
  kbArticleIds: string[];
  severity: string;
  isDownloaded: boolean;
  isMandatory: boolean;
}

export interface WindowsUpdateStatus {
  osVersion: string;
  osBuild: string;
  pendingUpdates: WindowsUpdateItem[];
  lastHotFixId: string | null;
  lastHotFixDate: string | null;
  updateServiceStatus: string;
  status: HealthSeverity;
  error: string | null;
  checkedAt: string;
}

export interface DriverInfoItem {
  deviceName: string;
  provider: string;
  driverVersion: string;
  driverDate: string;
  deviceClass: string;
  isSigned: boolean;
}

export interface SecurityOverviewData {
  defender: {
    antivirusEnabled: boolean;
    realTimeProtection: boolean;
    cloudProtection: boolean;
    signatureVersion: string;
    signatureAgeDays: number | null;
    lastQuickScan: string | null;
    status: HealthSeverity;
  };
  firewall: {
    domainEnabled: boolean;
    privateEnabled: boolean;
    publicEnabled: boolean;
    status: HealthSeverity;
  };
  uacEnabled: boolean;
  smartScreenStatus: string;
  secureBootStatus: string;
  tpmPresent: boolean;
  recentFailedLogins: number;
  incidents: SecurityIncident[];
}

export interface SecurityIncident {
  id: string;
  severity: 'Informational' | 'Low' | 'Medium' | 'High' | 'Critical';
  timestamp: string;
  source: string;
  description: string;
  evidence: string;
  whyItMatters: string;
  recommendedAction: string;
  acknowledged: boolean;
  settingsUri?: string;
}

export interface WindowsEventItem {
  id: number;
  level: 'Critical' | 'Error' | 'Warning' | 'Information';
  timestamp: string;
  source: string;
  logName: string;
  message: string;
}

export interface BsodDumpItem {
  fileName: string;
  path: string;
  sizeBytes: number;
  timestamp: string;
  type: 'Minidump' | 'MemoryDump';
}

export interface PrivacySettingStatus {
  id: string;
  name: string;
  description: string;
  status: string;
  settingsUri: string;
}

export interface RestorePointItem {
  sequenceNumber: number;
  description: string;
  creationTime: string;
  restorePointType: string;
}

export interface WindowsChangeEvent {
  id: string;
  timestamp: string;
  component: string;
  description: string;
  previousState: string;
  newState: string;
  risk: 'Safe' | 'Review' | 'Attention';
}

export interface ScheduledScanConfig {
  id: string;
  name: string;
  frequency: 'weekly' | 'monthly' | 'daily';
  time: string;
  enabled: boolean;
  lastRunAt: string | null;
}

export interface CleanupExecutionResult {
  id: string;
  timestamp: string;
  categoriesCleaned: string[];
  filesDeleted: number;
  filesFailed: number;
  bytesRecovered: number;
  usedRecycleBin: boolean;
  beforeFreeBytes: number;
  afterFreeBytes: number;
  errors: string[];
}

export interface SmartRecommendation {
  id: string;
  severity: HealthSeverity;
  title: string;
  whatDetected: string;
  whyItMatters: string;
  recommendedAction: string;
  potentialSavingsBytes: number | null;
  risks: string;
  actionTarget: NavSection;
}

export interface AppNotification {
  id: string;
  severity: HealthSeverity;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  autoScanOnLaunch: boolean;
  lowSpaceThresholdPercent: number;
  preferRecycleBin: boolean;
  notificationsEnabled: boolean;
  scanExclusions: string[];
  githubRepo: string;
}

export interface AppUpdateCheckResult {
  checkedAt: string;
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  releaseName: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
  htmlUrl: string | null;
  error: string | null;
}
