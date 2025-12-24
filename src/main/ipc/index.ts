/**
 * IPC 处理器注册
 * 统一管理所有 Main <-> Renderer 的通信
 */
import { ipcMain, app, shell, dialog } from 'electron';
import { pathToFileURL } from 'url';
import fs from 'fs';
import path from 'path';
import { WindowManager } from '../windows/WindowManager';
import { SettingsService } from '../services/SettingsService';
import { DatabaseService } from '../services/DatabaseService';
import { RecognitionService } from '../services/RecognitionService';
import { CommandService } from '../services/CommandService';
import { ModelService, ModelState, ModelInfo } from '../services/ModelService';
import { OllamaService } from '../services/OllamaService';
import { TranscriptionService } from '../services/TranscriptionService';
import { IPC_CHANNELS } from '../../shared/constants';
import type { AppSettings, HistoryQuery, Command } from '../../shared/types';

export function registerIPCHandlers(windowManager: WindowManager, hotkeyService?: { updateHotkeys: () => void }): void {
  const settingsService = SettingsService.getInstance();
  const databaseService = DatabaseService.getInstance();
  const recognitionService = RecognitionService.getInstance();
  const commandService = CommandService.getInstance();
  const modelService = ModelService.getInstance();
  const ollamaService = OllamaService.getInstance();
  const transcriptionService = TranscriptionService.getInstance();

  // 设置转写服务的识别服务
  transcriptionService.setRecognitionService(recognitionService);

  // 设置转写进度和完成回调
  transcriptionService.setProgressCallback((progress) => {
    windowManager.broadcast(IPC_CHANNELS.TRANSCRIBE_PROGRESS, progress);
  });

  transcriptionService.setCompleteCallback((doc) => {
    windowManager.broadcast(IPC_CHANNELS.TRANSCRIBE_COMPLETE, doc);
    // 自动打开编辑器
    windowManager.showEditorWindow(doc.id);
  });

  // ============ 语音识别 ============

  ipcMain.handle(IPC_CHANNELS.RECOGNITION_START, async () => {
    await recognitionService.startRecording();
  });

  ipcMain.handle(IPC_CHANNELS.RECOGNITION_STOP, async () => {
    return await recognitionService.stopRecording();
  });

  ipcMain.handle(IPC_CHANNELS.RECOGNITION_CANCEL, async () => {
    recognitionService.cancelRecording();
  });

  // ============ 设置 ============

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, (): AppSettings => {
    return settingsService.getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, (_, settings: Partial<AppSettings>) => {
    const result = settingsService.setSettings(settings);
    
    // 如果更新了快捷键，重新注册
    if (settings.hotkeys && hotkeyService) {
      console.log('[IPC] Hotkeys changed, updating...');
      hotkeyService.updateHotkeys();
    }

    // 如果更新了 HUD 设置，广播给 HUD 窗口立即生效
    if (settings.hud) {
      console.log('[IPC] HUD settings changed, broadcasting...');
      windowManager.broadcast(IPC_CHANNELS.SETTINGS_CHANGED, settingsService.getSettings());
    }

    return result;
  });

  // ============ 历史记录 ============

  ipcMain.handle(IPC_CHANNELS.HISTORY_QUERY, (_, query: HistoryQuery) => {
    return databaseService.queryRecords(query);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, (_, id: string) => {
    return databaseService.deleteRecord(id);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, () => {
    return databaseService.clearRecords();
  });

  // ============ 指令 ============

  ipcMain.handle(IPC_CHANNELS.COMMAND_EXECUTE, async (_, command: Command) => {
    return await commandService.executeCommand(command);
  });

  // ============ 模型管理 ============

  ipcMain.handle('model:get-all', (): Array<ModelInfo & { state: ModelState }> => {
    return modelService.getAllModels();
  });

  ipcMain.handle('model:get-state', (_, modelId: string): ModelState => {
    return modelService.getModelState(modelId);
  });

  ipcMain.handle('model:download', async (_, modelId: string) => {
    try {
      await modelService.downloadModel(modelId);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('model:cancel-download', (_, modelId: string) => {
    modelService.cancelDownload(modelId);
    return { success: true };
  });

  ipcMain.handle('model:delete', async (_, modelId: string) => {
    await modelService.deleteModel(modelId);
    return { success: true };
  });

  ipcMain.handle('model:get-directory', () => {
    return modelService.getModelsDirectory();
  });

  // 监听模型状态变化
  modelService.on('model-state-changed', (modelId: string, state: ModelState) => {
    windowManager.broadcast('model:state-changed', { modelId, state });
  });

  modelService.on('model-downloaded', (modelId: string) => {
    windowManager.broadcast('model:downloaded', { modelId });
  });

  // ============ 系统操作 ============

  ipcMain.handle('shell:open-path', async (_, filePath: string) => {
    return shell.openPath(filePath);
  });

  ipcMain.handle('shell:open-external', async (_event, url: string) => {
    if (!url || typeof url !== 'string' || url.length > 2048) {
      throw new Error('Invalid url');
    }
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new Error('Only http(s) urls allowed');
    }
    await shell.openExternal(u.toString());
    return { success: true };
  });

  // ============ Ollama (本地 AI) ============

  ipcMain.handle('ollama:check', async () => {
    return await ollamaService.check();
  });

  ipcMain.handle('ollama:list-models', async () => {
    return await ollamaService.listModels();
  });

  // ============ 音频 ============

  ipcMain.handle('audio:to-file-url', async (_event, audioPath: string) => {
    if (!audioPath || typeof audioPath !== 'string') {
      throw new Error('Invalid audio path');
    }

    // 安全限制：只允许访问 userData 下的音频目录
    const userDataDir = app.getPath('userData');
    const transcriptionsDir = path.join(userDataDir, 'transcriptions');
    const audioDir = path.join(userDataDir, 'audio'); // 保留旧路径兼容
    const resolved = path.resolve(audioPath);

    const isAllowed = resolved.startsWith(path.resolve(transcriptionsDir) + path.sep) || 
                      resolved.startsWith(path.resolve(audioDir) + path.sep);

    if (!isAllowed) {
      throw new Error('Audio path not allowed');
    }

    if (!fs.existsSync(resolved)) {
      throw new Error('Audio file not found');
    }

    return pathToFileURL(resolved).toString();
  });

  ipcMain.handle('audio:read', async (_event, audioPath: string) => {
    if (!audioPath || typeof audioPath !== 'string') {
      throw new Error('Invalid audio path');
    }

    // 安全限制：只允许访问 userData 下的音频目录
    const userDataDir = app.getPath('userData');
    const transcriptionsDir = path.join(userDataDir, 'transcriptions');
    const audioDir = path.join(userDataDir, 'audio'); // 保留旧路径兼容
    const resolved = path.resolve(audioPath);

    const isAllowed = resolved.startsWith(path.resolve(transcriptionsDir) + path.sep) || 
                      resolved.startsWith(path.resolve(audioDir) + path.sep);

    if (!isAllowed) {
      throw new Error('Audio path not allowed');
    }

    if (!fs.existsSync(resolved)) {
      throw new Error('Audio file not found');
    }

    // 直接返回 Buffer（preload 会转为 Uint8Array/ArrayBuffer）
    return fs.readFileSync(resolved);
  });

  // ============ 窗口控制 ============

  ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    const window = windowManager.getWindow('settings');
    if (window) {
      window.minimize();
    }
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_CLOSE, () => {
    const window = windowManager.getWindow('settings');
    if (window) {
      window.hide();
    }
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_OPEN_SETTINGS, () => {
    windowManager.showSettingsWindow();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_OPEN_EDITOR, (_, documentId?: string) => {
    windowManager.showEditorWindow(documentId);
  });

  // ============ 转写功能 ============

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_FILE, async (_, filePath: string) => {
    return await transcriptionService.transcribeFile(filePath);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_GET, (_, id: string) => {
    return transcriptionService.getDocument(id);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_LIST, (_, offset?: number, limit?: number) => {
    // 如果提供了分页参数，使用 listDocuments，否则返回所有（为了兼容性或特定逻辑）
    if (typeof offset === 'number' && typeof limit === 'number') {
      return transcriptionService.listDocuments(offset, limit);
    }
    return transcriptionService.getAllDocuments();
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_DELETE, (_, id: string) => {
    transcriptionService.deleteDocument(id);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_UPDATE, (_, id: string, text: string) => {
    transcriptionService.updateDocument(id, text);
  });

  ipcMain.handle(IPC_CHANNELS.AI_PROOFREAD, async (_, text: string) => {
    return await transcriptionService.aiProofread(text);
  });

  ipcMain.handle(IPC_CHANNELS.AI_BEAUTIFY, async (_, text: string) => {
    return await transcriptionService.aiBeautify(text);
  });

  ipcMain.handle(IPC_CHANNELS.AI_FORMAT, async (_, text: string) => {
    return await transcriptionService.aiFormat(text);
  });

  ipcMain.handle(IPC_CHANNELS.AI_SUMMARIZE, async (_, text: string) => {
    return await transcriptionService.aiSummarize(text);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIBE_EXPORT, async (event, id: string, format: 'txt' | 'md' | 'docx') => {
    // 获取文档信息以获取默认文件名
    const doc = transcriptionService.getDocument(id);
    if (!doc) {
      throw new Error('文档不存在');
    }
    
    const baseName = doc.audioName.replace(/\.[^.]+$/, '');
    const ext = format === 'docx' ? 'txt' : format; // docx 暂时用 txt
    
    // 弹出保存对话框让用户选择保存位置
    const result = await dialog.showSaveDialog({
      title: '导出转写文档',
      defaultPath: path.join(app.getPath('documents'), `${baseName}.${ext}`),
      filters: [
        format === 'txt' ? { name: '文本文件', extensions: ['txt'] } :
        format === 'md' ? { name: 'Markdown 文件', extensions: ['md'] } :
        { name: '文本文件', extensions: ['txt'] }
      ],
    });
    
    if (result.canceled || !result.filePath) {
      return null; // 用户取消
    }
    
    // 导出到用户选择的路径
    return await transcriptionService.exportDocumentToPath(id, format, result.filePath);
  });

  // ============ HUD 位置控制 ============

  ipcMain.handle('hud:save-position', (_, position: { x: number; y: number }) => {
    const settings = settingsService.getSettings();
    settingsService.setSettings({
      hud: {
        ...settings.hud,
        position: 'custom',
        customX: position.x,
        customY: position.y,
      },
    });
    return { success: true };
  });

  ipcMain.handle('hud:get-position', () => {
    const hud = windowManager.getWindow('hud');
    if (hud && !hud.isDestroyed()) {
      const [x, y] = hud.getPosition();
      return { x, y };
    }
    return null;
  });

  ipcMain.handle('hud:set-draggable', (_, draggable: boolean) => {
    windowManager.setHudDraggable(draggable);
    return { success: true };
  });

  // ============ 应用控制 ============

  ipcMain.on(IPC_CHANNELS.APP_QUIT, () => {
    app.quit();
  });
}
