/**
 * Sonicle 全局常量定义
 */

import type { AppSettings } from '../types';

// ============ IPC 频道名 ============
export const IPC_CHANNELS = {
  // 状态
  APP_STATUS_CHANGED: 'app:status-changed',
  
  // 语音识别
  RECOGNITION_START: 'recognition:start',
  RECOGNITION_STOP: 'recognition:stop',
  RECOGNITION_CANCEL: 'recognition:cancel',
  RECOGNITION_RESULT: 'recognition:result',
  RECOGNITION_PARTIAL: 'recognition:partial',

  // AI
  AI_RESULT: 'ai:result',
  
  // 热键
  HOTKEY_PRESSED: 'hotkey:pressed',
  HOTKEY_RELEASED: 'hotkey:released',
  
  // 设置
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  SETTINGS_CHANGED: 'settings:changed',
  
  // 历史记录
  HISTORY_QUERY: 'history:query',
  HISTORY_DELETE: 'history:delete',
  HISTORY_CLEAR: 'history:clear',
  
  // 指令
  COMMAND_EXECUTE: 'command:execute',
  
  // 窗口
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_OPEN_SETTINGS: 'window:open-settings',
  WINDOW_OPEN_EDITOR: 'window:open-editor',
  
  // 转写
  TRANSCRIBE_FILE: 'transcribe:file',
  TRANSCRIBE_GET: 'transcribe:get',
  TRANSCRIBE_LIST: 'transcribe:list',
  TRANSCRIBE_DELETE: 'transcribe:delete',
  TRANSCRIBE_UPDATE: 'transcribe:update',
  TRANSCRIBE_PROGRESS: 'transcribe:progress',
  TRANSCRIBE_COMPLETE: 'transcribe:complete',
  TRANSCRIBE_EXPORT: 'transcribe:export',
  
  // AI 处理
  AI_PROOFREAD: 'ai:proofread',
  AI_BEAUTIFY: 'ai:beautify',
  AI_FORMAT: 'ai:format',
  AI_SUMMARIZE: 'ai:summarize',
  
  // 应用
  APP_QUIT: 'app:quit',
} as const;

// ============ 默认设置 ============
export const DEFAULT_SETTINGS: AppSettings = {
  general: {
    launchAtStartup: false,
    minimizeToTray: true,
    language: 'zh-CN' as const,
    theme: 'system' as const,
  },
  hotkeys: {
    pushToTalk: 'Alt',
    dictationToggle: 'Alt+D',
    cancel: 'Escape',
    pushToTalkMode: 'hold' as const,
    holdThresholdMs: 0,
    doubleTapIntervalMs: 800,
  },
  recognition: {
    engine: 'sensevoice' as const,
    // 使用 ONNX 模型
    modelId: 'sensevoice-onnx',
    defaultInferenceLanguage: 'auto' as const, // 默认自动检测，会根据客户端语言自动调整
    language: 'zh' as const,
    sampleRate: 16000,
    enableVAD: true,
    vadThreshold: 0.5,
  },
  ai: {
    enabled: false,
    provider: 'ollama',
    ollama: {
      baseUrl: 'http://127.0.0.1:11434',
      model: '',
      timeoutMs: 12000,
    },
    openai: {
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      model: '',
      timeoutMs: 30000,
    },
    anthropic: {
      apiKey: '',
      baseUrl: 'https://api.anthropic.com/v1',
      model: '',
      timeoutMs: 30000,
    },
    google: {
      apiKey: '',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: '',
      timeoutMs: 30000,
    },
  },
  hud: {
    position: 'bottom' as const,
    size: 'medium' as const,
    effectScale: 1,
    opacity: 0.95,
    showText: true,
    style: 'orb' as const,
  },
  history: {
    enabled: true,
    saveAudio: false,
    retentionDays: 7,
    maxStorageMB: 500,
  },
  commands: [],
  customTemplates: [],
};

// ============ 内置指令 ============
export const BUILTIN_COMMANDS = [
  // ---- 应用启动 ----
  {
    id: 'cmd_open_browser',
    name: '打开浏览器',
    keywords: ['打开浏览器', '浏览器', '上网', 'open browser', 'safari', 'chrome'],
    type: 'app_launch' as const,
    action: 'browser',
    enabled: true,
  },
  {
    id: 'cmd_open_wechat',
    name: '打开微信',
    keywords: ['打开微信', '微信', 'wechat', '聊天'],
    type: 'app_launch' as const,
    action: 'wechat',
    enabled: true,
  },
  {
    id: 'cmd_open_vscode',
    name: '打开 VSCode',
    keywords: ['打开vscode', 'vscode', 'vs code', '代码编辑器', '打开编辑器', 'code'],
    type: 'app_launch' as const,
    action: 'vscode',
    enabled: true,
  },
  {
    id: 'cmd_open_finder',
    name: '打开访达',
    keywords: ['打开访达', '访达', '文件管理器', 'finder', '打开文件夹', '文件夹'],
    type: 'app_launch' as const,
    action: 'finder',
    enabled: true,
  },
  {
    id: 'cmd_open_terminal',
    name: '打开终端',
    keywords: ['打开终端', '终端', 'terminal', '命令行', '控制台'],
    type: 'app_launch' as const,
    action: 'terminal',
    enabled: true,
  },
  {
    id: 'cmd_open_notes',
    name: '打开备忘录',
    keywords: ['打开备忘录', '备忘录', 'notes', '笔记', '记事本'],
    type: 'app_launch' as const,
    action: 'notes',
    enabled: true,
  },
  {
    id: 'cmd_open_music',
    name: '打开音乐',
    keywords: ['打开音乐', '音乐', 'music', '播放音乐', '听歌'],
    type: 'app_launch' as const,
    action: 'music',
    enabled: true,
  },
  {
    id: 'cmd_open_settings',
    name: '打开设置',
    keywords: ['打开设置', '设置', '系统设置', 'settings', '偏好设置'],
    type: 'app_launch' as const,
    action: 'settings',
    enabled: true,
  },
  {
    id: 'cmd_open_calendar',
    name: '打开日历',
    keywords: ['打开日历', '日历', 'calendar', '日程'],
    type: 'app_launch' as const,
    action: 'calendar',
    enabled: true,
  },
  {
    id: 'cmd_open_mail',
    name: '打开邮件',
    keywords: ['打开邮件', '邮件', 'mail', '邮箱', '收邮件'],
    type: 'app_launch' as const,
    action: 'mail',
    enabled: true,
  },
  // ---- 系统控制 ----
  {
    id: 'cmd_mute',
    name: '静音',
    keywords: ['静音', '关闭声音', 'mute', '闭嘴'],
    type: 'system_control' as const,
    action: 'mute',
    enabled: true,
  },
  {
    id: 'cmd_unmute',
    name: '取消静音',
    keywords: ['取消静音', '打开声音', 'unmute', '恢复声音'],
    type: 'system_control' as const,
    action: 'unmute',
    enabled: true,
  },
  {
    id: 'cmd_screenshot',
    name: '截图',
    keywords: ['截图', '截屏', 'screenshot', '屏幕截图'],
    type: 'system_control' as const,
    action: 'screenshot',
    enabled: true,
  },
  {
    id: 'cmd_lock',
    name: '锁屏',
    keywords: ['锁屏', '锁定', 'lock', '锁定屏幕'],
    type: 'system_control' as const,
    action: 'lock',
    enabled: true,
  },
  {
    id: 'cmd_sleep',
    name: '休眠',
    keywords: ['休眠', '睡眠', 'sleep', '待机'],
    type: 'system_control' as const,
    action: 'sleep',
    enabled: true,
  },
  {
    id: 'cmd_volume_up',
    name: '音量增大',
    keywords: ['音量增大', '大声点', '声音大点', 'volume up', '调大音量'],
    type: 'system_control' as const,
    action: 'volume_up',
    enabled: true,
  },
  {
    id: 'cmd_volume_down',
    name: '音量减小',
    keywords: ['音量减小', '小声点', '声音小点', 'volume down', '调小音量'],
    type: 'system_control' as const,
    action: 'volume_down',
    enabled: true,
  },
  {
    id: 'cmd_brightness_up',
    name: '亮度增加',
    keywords: ['亮度增加', '亮一点', '调亮', 'brightness up', '屏幕亮点'],
    type: 'system_control' as const,
    action: 'brightness_up',
    enabled: true,
  },
  {
    id: 'cmd_brightness_down',
    name: '亮度降低',
    keywords: ['亮度降低', '暗一点', '调暗', 'brightness down', '屏幕暗点'],
    type: 'system_control' as const,
    action: 'brightness_down',
    enabled: true,
  },
];

// ============ 窗口配置 ============
export const WINDOW_CONFIG = {
  hud: {
    width: 320,
    height: 320, // 紧凑尺寸：orb(120) + 间距(16) + 文字(40) + 波形(32) + padding(112)
    alwaysOnTop: true,
    transparent: true,
    frame: false,
    resizable: false,
    skipTaskbar: true,
  },
  settings: {
    width: 800,
    height: 600,
    minWidth: 600,
    minHeight: 400,
    alwaysOnTop: false,
    transparent: false,
    frame: false,
    resizable: true,
  },
  editor: {
    width: 900,
    height: 700,
    minWidth: 600,
    minHeight: 500,
    alwaysOnTop: false,
    transparent: false,
    frame: false,
    resizable: true,
  },
};

// ============ 数据库 ============
export const DATABASE_NAME = 'sonicle.db';
export const AUDIO_FOLDER = 'audio';

// ============ 识别相关 ============
export const RECOGNITION = {
  MIN_AUDIO_DURATION: 300, // 最小录音时长 (ms)
  MAX_AUDIO_DURATION: 60000, // 最大录音时长 (ms)
  SAMPLE_RATE: 16000,
  CHANNELS: 1,
  BIT_DEPTH: 16,
};

