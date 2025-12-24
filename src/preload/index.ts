/**
 * 预加载脚本
 * 在渲染进程加载前执行，暴露安全的 API 到 window 对象
 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/constants';
import type {
  SonicleAPI,
  AppSettings,
  AppState,
  RecognitionResult,
  AIResultPayload,
  HistoryQuery,
  HistoryRecord,
  Command,
  TranscriptionDocument,
  TranscriptionProgress,
} from '../shared/types';

// 类型安全的事件监听器存储
const listeners = new Map<string, Set<(...args: unknown[]) => void>>();

function createEventSubscriber<T>(channel: string) {
  return (callback: (data: T) => void): (() => void) => {
    const wrappedCallback = (_: unknown, data: T) => callback(data);

    if (!listeners.has(channel)) {
      listeners.set(channel, new Set());
    }
    listeners.get(channel)!.add(wrappedCallback as (...args: unknown[]) => void);

    ipcRenderer.on(channel, wrappedCallback);

    return () => {
      ipcRenderer.removeListener(channel, wrappedCallback);
      listeners.get(channel)?.delete(wrappedCallback as (...args: unknown[]) => void);
    };
  };
}

// 类型定义
interface ModelInfo {
  id: string;
  name: string;
  description: string;
  size: string;
  modelId: string;
}

interface ModelState {
  status: 'not_downloaded' | 'downloading' | 'extracting' | 'downloaded' | 'error';
  progress?: {
    modelId: string;
    downloaded: number;
    total: number;
    percent: number;
    speed: number;
  };
  error?: string;
  localPath?: string;
}

interface AudioAPI {
  toFileUrl: (audioPath: string) => Promise<string>;
  read: (audioPath: string) => Promise<Uint8Array>;
}

// Sonicle API
const sonicleAPI: SonicleAPI = {
  startRecognition: async (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.RECOGNITION_START);
  },

  stopRecognition: async (): Promise<RecognitionResult> => {
    return ipcRenderer.invoke(IPC_CHANNELS.RECOGNITION_STOP);
  },

  cancelRecognition: async (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.RECOGNITION_CANCEL);
  },

  getSettings: async (): Promise<AppSettings> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET);
  },

  setSettings: async (settings: Partial<AppSettings>): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET, settings);
  },

  queryHistory: async (query: HistoryQuery): Promise<HistoryRecord[]> => {
    return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_QUERY, query);
  },

  deleteHistory: async (id: string): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DELETE, id);
  },

  clearHistory: async (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR);
  },

  executeCommand: async (command: Command): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.COMMAND_EXECUTE, command);
  },

  minimizeWindow: (): void => {
    ipcRenderer.send(IPC_CHANNELS.WINDOW_MINIMIZE);
  },

  closeWindow: (): void => {
    ipcRenderer.send(IPC_CHANNELS.WINDOW_CLOSE);
  },

  openSettings: (): void => {
    ipcRenderer.send(IPC_CHANNELS.WINDOW_OPEN_SETTINGS);
  },

  quitApp: (): void => {
    ipcRenderer.send(IPC_CHANNELS.APP_QUIT);
  },

  // 转写功能
  transcribeFile: async (filePath: string): Promise<TranscriptionDocument> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_FILE, filePath);
  },

  getTranscription: async (id: string): Promise<TranscriptionDocument | null> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_GET, id);
  },

  listTranscriptions: async (): Promise<TranscriptionDocument[]> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_LIST);
  },

  deleteTranscription: async (id: string): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_DELETE, id);
  },

  updateTranscription: async (id: string, text: string): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_UPDATE, id, text);
  },

  aiProofread: async (text: string): Promise<string> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_PROOFREAD, text);
  },

  aiBeautify: async (text: string): Promise<string> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_BEAUTIFY, text);
  },

  aiFormat: async (text: string): Promise<string> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_FORMAT, text);
  },

  aiSummarize: async (text: string): Promise<string> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_SUMMARIZE, text);
  },

  exportTranscription: async (id: string, format: 'txt' | 'md' | 'docx'): Promise<string> => {
    return ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIBE_EXPORT, id, format);
  },

  openEditor: (documentId?: string): void => {
    ipcRenderer.send(IPC_CHANNELS.WINDOW_OPEN_EDITOR, documentId);
  },

  onStatusChanged: createEventSubscriber<AppState>(IPC_CHANNELS.APP_STATUS_CHANGED),
  onRecognitionResult: createEventSubscriber<RecognitionResult>(IPC_CHANNELS.RECOGNITION_RESULT),
  onPartialResult: createEventSubscriber<string>(IPC_CHANNELS.RECOGNITION_PARTIAL),
  onAIResult: createEventSubscriber<AIResultPayload>(IPC_CHANNELS.AI_RESULT),
  onHotkeyPressed: createEventSubscriber<string>(IPC_CHANNELS.HOTKEY_PRESSED),
  onHotkeyReleased: createEventSubscriber<string>(IPC_CHANNELS.HOTKEY_RELEASED),
  onTranscriptionProgress: createEventSubscriber<TranscriptionProgress>(IPC_CHANNELS.TRANSCRIBE_PROGRESS),
  onTranscriptionComplete: createEventSubscriber<TranscriptionDocument>(IPC_CHANNELS.TRANSCRIBE_COMPLETE),
  onEditorLoadDocument: createEventSubscriber<string>('editor:load-document'),
  onNavigate: createEventSubscriber<string>('navigate'),
  onSettingsChanged: createEventSubscriber<AppSettings>(IPC_CHANNELS.SETTINGS_CHANGED),
  
  // 平台信息
  platform: process.platform,
};

// 模型管理 API
const modelAPI = {
  getAllModels: async (): Promise<Array<ModelInfo & { state: ModelState }>> => {
    return ipcRenderer.invoke('model:get-all');
  },

  getModelState: async (modelId: string): Promise<ModelState> => {
    return ipcRenderer.invoke('model:get-state', modelId);
  },

  downloadModel: async (modelId: string): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke('model:download', modelId);
  },

  cancelDownload: async (modelId: string): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('model:cancel-download', modelId);
  },

  deleteModel: async (modelId: string): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('model:delete', modelId);
  },

  getModelsDirectory: async (): Promise<string> => {
    return ipcRenderer.invoke('model:get-directory');
  },

  onStateChanged: createEventSubscriber<{ modelId: string; state: ModelState }>('model:state-changed'),
  onDownloaded: createEventSubscriber<{ modelId: string }>('model:downloaded'),
};

// 系统操作 API
const shellAPI = {
  openPath: async (filePath: string): Promise<string> => {
    return ipcRenderer.invoke('shell:open-path', filePath);
  },
  openExternal: async (url: string): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('shell:open-external', url);
  },
};

// Ollama API（本地 AI）
const ollamaAPI = {
  check: async (): Promise<{ available: boolean; version?: string; error?: string }> => {
    return ipcRenderer.invoke('ollama:check');
  },
  listModels: async (): Promise<
    Array<{
      name: string;
      size?: number;
      modifiedAt?: string;
      digest?: string;
      details?: { family?: string; parameter_size?: string; quantization_level?: string; format?: string };
    }>
  > => {
    return ipcRenderer.invoke('ollama:list-models');
  },
};

// 音频 API（历史播放）
const audioAPI: AudioAPI = {
  toFileUrl: async (audioPath: string): Promise<string> => {
    return ipcRenderer.invoke('audio:to-file-url', audioPath);
  },
  read: async (audioPath: string): Promise<Uint8Array> => {
    // main 返回 Buffer -> 这里会以 Uint8Array 形式落地
    const data = (await ipcRenderer.invoke('audio:read', audioPath)) as Uint8Array;
    return data;
  },
};

// HUD 控制 API
const hudAPI = {
  savePosition: async (position: { x: number; y: number }): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('hud:save-position', position);
  },

  getPosition: async (): Promise<{ x: number; y: number } | null> => {
    return ipcRenderer.invoke('hud:get-position');
  },

  setDraggable: async (draggable: boolean): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('hud:set-draggable', draggable);
  },
};

// 暴露 API
contextBridge.exposeInMainWorld('sonicle', sonicleAPI);
contextBridge.exposeInMainWorld('modelAPI', modelAPI);
contextBridge.exposeInMainWorld('shellAPI', shellAPI);
contextBridge.exposeInMainWorld('audioAPI', audioAPI);
contextBridge.exposeInMainWorld('ollamaAPI', ollamaAPI);
contextBridge.exposeInMainWorld('hudAPI', hudAPI);
