/**
 * Sonicle 共享类型定义
 * 用于 Main / Renderer / Preload 进程间的类型安全通信
 */

// ============ 应用状态 ============
export type AppStatus = 'idle' | 'listening' | 'processing' | 'success' | 'error';

export interface AppState {
  status: AppStatus;
  isRecording: boolean;
  isDictationMode: boolean;
  currentText: string;
  errorMessage?: string;
}

// ============ 语音识别 ============
export interface RecognitionResult {
  id: string;
  text: string;
  confidence: number;
  timestamp: number;
  duration: number;
  audioPath?: string;
}

/**
 * 识别引擎类型
 * - sensevoice: SenseVoice 模型（使用 ONNX Runtime）
 * - whisper: OpenAI Whisper 模型（使用 ONNX Runtime）
 */
export type RecognitionEngine = 'sensevoice' | 'whisper';

export interface RecognitionConfig {
  /**
   * 识别引擎
   * - sensevoice: SenseVoice（默认）
   * - whisper: OpenAI Whisper
   */
  engine: RecognitionEngine;
  /**
   * 当前选中的模型 ID（对应 ModelService 的 modelId）
   * 默认使用 ONNX 模型：sensevoice-onnx
   */
  modelId: string;
  /**
   * 默认推理语言
   * - auto: 自动检测
   * - zh: 中文
   * - en: 英文
   * - ja: 日文
   * - ko: 韩文
   * - yue: 粤语
   * - de: 德语（仅 Whisper）
   * - fr: 法语（仅 Whisper）
   * - es: 西班牙语（仅 Whisper）
   */
  defaultInferenceLanguage: 'auto' | 'zh' | 'en' | 'ja' | 'ko' | 'yue' | 'de' | 'fr' | 'es';
  language: 'zh' | 'en' | 'auto';
  sampleRate: number;
  enableVAD: boolean;
  vadThreshold: number;
}

// ============ 历史记录 ============
export type ActionType = 'text_input' | 'command_execute' | 'ai_response';

export interface HistoryRecord {
  id: string;
  text: string;
  actionType: ActionType;
  commandName?: string;
  timestamp: number;
  duration: number;
  audioPath?: string;
}

export interface HistoryQuery {
  limit?: number;
  offset?: number;
  search?: string;
  startDate?: number;
  endDate?: number;
  actionType?: ActionType;
}

// ============ AI (Ollama) ============
export type AIProvider = 'none' | 'ollama' | 'openai' | 'claude' | 'gemini';

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

export interface OpenAIConfig {
  apiKey: string;
  baseUrl?: string;
  model: string;
}

export interface ClaudeConfig {
  apiKey: string;
  model: string;
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface AIConfig {
  enabled: boolean;
  provider: AIProvider;
  ollama: OllamaConfig;
  openai?: OpenAIConfig;
  claude?: ClaudeConfig;
  gemini?: GeminiConfig;
}

export interface AIResultPayload {
  input: string;
  model: string;
  title?: string;
  content: string;
  createdAt: number;
}

// ============ 指令系统 ============
export type CommandType = 'app_launch' | 'system_control' | 'custom';

export interface Command {
  id: string;
  name: string;
  keywords: string[];
  type: CommandType;
  action: string; // 应用路径 / 系统指令 / 自定义脚本
  enabled: boolean;
}

export interface CommandMatchResult {
  matched: boolean;
  command?: Command;
  confidence: number;
}

// ============ 设置 ============
export interface HotkeyConfig {
  pushToTalk: string;
  dictationToggle: string;
  cancel: string;
  /**
   * Push-to-talk 触发方式：
   * - toggle: 按一次开始/再按一次结束（适合组合键，基于 Electron globalShortcut）
   * - hold: 按住说话，松开结束（适合单键，基于 uiohook-napi 全局键盘钩子）
   * - double_tap: 双击开始，双击结束（适合修饰键）
   */
  pushToTalkMode: 'toggle' | 'hold' | 'double_tap';
  /**
   * 按住触发阈值（毫秒）
   * 仅在 pushToTalkMode=hold 时生效：按下后持续超过该时间才会开始录音（防止误触）。
   */
  holdThresholdMs: number;
  /**
   * 双击间隔阈值（毫秒）
   * 仅在 pushToTalkMode=double_tap 时生效：两次按键间隔小于该时间视为双击。
   */
  doubleTapIntervalMs: number;
}

export type HudPosition = 'cursor' | 'center' | 'top' | 'bottom' | 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left' | 'custom';

export interface HudConfig {
  position: HudPosition;
  size: 'small' | 'medium' | 'large';
  /**
   * 动效缩放（仅影响 HUD 内部动效大小，不改变窗口尺寸）
   */
  effectScale: number;
  opacity: number;
  showText: boolean;
  /**
   * HUD 动效样式
   */
  style: 'orb' | 'rings' | 'bars' | 'minimal';
  /**
   * 自定义位置（用户拖拽后保存）
   */
  customX?: number;
  customY?: number;
}


export interface AppSettings {
  general: {
    launchAtStartup: boolean;
    minimizeToTray: boolean;
    language: 'zh-CN' | 'en-US';
    theme: 'system' | 'light' | 'dark';
  };
  hotkeys: HotkeyConfig;
  recognition: RecognitionConfig;
  ai: AIConfig;
  hud: HudConfig;
  history: {
    enabled: boolean;
    saveAudio: boolean;
    retentionDays: number;
    maxStorageMB: number;
  };
  commands: Command[];
  customTemplates: Template[];
}

// ============ 模板 ============
export interface Template {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

// ============ IPC 通信 ============
export interface IPCChannels {
  // Main -> Renderer
  'app:status-changed': AppState;
  'recognition:result': RecognitionResult;
  'recognition:partial': string;
  'ai:result': AIResultPayload;
  'hotkey:pressed': string;
  'hotkey:released': string;

  // Renderer -> Main (Invoke)
  'recognition:start': void;
  'recognition:stop': RecognitionResult;
  'recognition:cancel': void;
  'settings:get': AppSettings;
  'settings:set': Partial<AppSettings>;
  'history:query': HistoryRecord[];
  'history:delete': boolean;
  'history:clear': boolean;
  'command:execute': boolean;
  'window:minimize': void;
  'window:close': void;
  'window:open-settings': void;
  'app:quit': void;
}

// ============ 窗口类型 ============
export type WindowType = 'main' | 'hud' | 'settings' | 'editor';

export interface WindowConfig {
  type: WindowType;
  width: number;
  height: number;
  x?: number;
  y?: number;
  alwaysOnTop?: boolean;
  transparent?: boolean;
  frame?: boolean;
  resizable?: boolean;
}

// ============ 字幕/时间戳 ============
/**
 * 字幕条目
 * 记录文字与音频时间的对应关系
 */
export interface SubtitleCue {
  /** 唯一标识 */
  id: string;
  /** 开始时间（秒） */
  startTime: number;
  /** 结束时间（秒） */
  endTime: number;
  /** 文本内容 */
  text: string;
}

/**
 * 字幕轨道
 * 包含完整的字幕信息
 */
export interface SubtitleTrack {
  /** 字幕条目列表 */
  cues: SubtitleCue[];
  /** 语言 */
  language?: string;
}

// ============ 转写文档 ============
export interface TranscriptionDocument {
  id: string;
  /** 原始音频文件路径（WAV 格式，用于识别） */
  audioPath: string;
  /** 音频文件名 */
  audioName: string;
  /** 原始媒体文件路径（可能是视频或非 WAV 音频） */
  originalMediaPath?: string;
  /** 原始媒体文件类型 */
  mediaType?: 'audio' | 'video';
  /** 转写后的文本 */
  text: string;
  /** 原始转写文本（用于对比） */
  originalText: string;
  /** 字幕轨道（包含时间戳信息） */
  subtitles?: SubtitleTrack;
  /** 转写状态 */
  status: 'pending' | 'transcribing' | 'completed' | 'error';
  /** 错误信息 */
  errorMessage?: string;
  /** 音频时长（秒） */
  duration?: number;
  /** 创建时间 */
  createdAt: number;
  /** 更新时间 */
  updatedAt: number;
}

export interface TranscriptionProgress {
  documentId: string;
  progress: number; // 0-100
  status: TranscriptionDocument['status'];
  text?: string;
  /** 进度消息，用于显示当前阶段 */
  message?: string;
}

// ============ 预加载 API ============
export interface SonicleAPI {
  // 语音识别
  startRecognition: () => Promise<void>;
  stopRecognition: () => Promise<RecognitionResult>;
  cancelRecognition: () => Promise<void>;

  // 设置
  getSettings: () => Promise<AppSettings>;
  setSettings: (settings: Partial<AppSettings>) => Promise<void>;

  // 历史记录
  queryHistory: (query: HistoryQuery) => Promise<HistoryRecord[]>;
  deleteHistory: (id: string) => Promise<boolean>;
  clearHistory: () => Promise<boolean>;

  // 指令
  executeCommand: (command: Command) => Promise<boolean>;

  // 窗口控制
  minimizeWindow: () => void;
  closeWindow: () => void;
  openSettings: () => void;
  quitApp: () => void;

  // 转写功能
  transcribeFile: (filePath: string) => Promise<TranscriptionDocument>;
  getTranscription: (id: string) => Promise<TranscriptionDocument | null>;
  listTranscriptions: (offset?: number, limit?: number) => Promise<TranscriptionDocument[] | { items: TranscriptionDocument[]; total: number }>;
  deleteTranscription: (id: string) => Promise<{ success: boolean }>;
  updateTranscription: (id: string, text: string) => Promise<void>;
  aiProofread: (text: string) => Promise<string>;
  aiBeautify: (text: string) => Promise<string>;
  aiFormat: (text: string) => Promise<string>;
  aiSummarize: (text: string) => Promise<string>;
  exportTranscription: (id: string, format: 'txt' | 'md' | 'docx') => Promise<string>;
  openEditor: (documentId?: string) => void;

  // 事件监听
  onStatusChanged: (callback: (state: AppState) => void) => () => void;
  onRecognitionResult: (callback: (result: RecognitionResult) => void) => () => void;
  onPartialResult: (callback: (text: string) => void) => () => void;
  onAIResult: (callback: (payload: AIResultPayload) => void) => () => void;
  onHotkeyPressed: (callback: (key: string) => void) => () => void;
  onHotkeyReleased: (callback: (key: string) => void) => () => void;
  onTranscriptionProgress: (callback: (progress: TranscriptionProgress) => void) => () => void;
  onTranscriptionComplete: (callback: (doc: TranscriptionDocument) => void) => () => void;
  onEditorLoadDocument: (callback: (documentId: string) => void) => () => void;
  onNavigate: (callback: (route: string) => void) => () => void;
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void;
  platform: NodeJS.Platform;
}

// 音频 API
export interface AudioAPI {
  toFileUrl: (audioPath: string) => Promise<string>;
  read: (audioPath: string) => Promise<Uint8Array>;
}

// 扩展 Window 类型
declare global {
  interface Window {
    sonicle: SonicleAPI;
    audioAPI: AudioAPI;
  }
}


