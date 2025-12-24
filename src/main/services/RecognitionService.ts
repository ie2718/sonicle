/**
 * 语音识别服务
 * 负责调用语音识别模型进行语音识别
 * 
 * 使用 ONNX 引擎（sherpa-onnx-node）
 */
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { SettingsService } from './SettingsService';
import { ModelService, AVAILABLE_MODELS } from './ModelService';
import { AudioService } from './AudioService';
import { TranscriptionService } from './TranscriptionService';
import { OnnxService, RecognitionProgress } from './OnnxService';
import { RECOGNITION } from '../../shared/constants';
import type { RecognitionResult, SubtitleTrack } from '../../shared/types';

export class RecognitionService {
  private static instance: RecognitionService;
  private settingsService: SettingsService;
  private modelService: ModelService;
  private audioService: AudioService;
  private onnxService: OnnxService;

  private isRecording: boolean = false;
  private recordingStartTime: number = 0;
  private currentAudioPath: string | null = null;
  private streamCallback: ((text: string) => void) | null = null;

  // ONNX 引擎状态
  private onnxInitialized: boolean = false;
  private onnxModelId: string | null = null;

  private transcriptionService: TranscriptionService;

  private constructor() {
    this.settingsService = SettingsService.getInstance();
    this.modelService = ModelService.getInstance();
    this.audioService = AudioService.getInstance();
    this.onnxService = OnnxService.getInstance();
    this.transcriptionService = TranscriptionService.getInstance();
  }

  static getInstance(): RecognitionService {
    if (!RecognitionService.instance) {
      RecognitionService.instance = new RecognitionService();
    }
    return RecognitionService.instance;
  }

  /**
   * 开始录音
   */
  async startRecording(): Promise<void> {
    if (this.isRecording) return;

    this.isRecording = true;
    this.recordingStartTime = Date.now();

    console.log('[Recognition] Starting recording...');

    try {
      this.currentAudioPath = await this.audioService.startRecording();
      console.log('[Recognition] Recording to:', this.currentAudioPath);
    } catch (error) {
      console.error('[Recognition] Failed to start recording:', error);
      this.isRecording = false;
      throw error;
    }
  }

  /**
   * 开始流式录音（听写模式）
   */
  async startStreamRecording(onPartialResult: (text: string) => void): Promise<void> {
    if (this.isRecording) return;

    this.streamCallback = onPartialResult;
    await this.startRecording();
  }

  /**
   * 停止录音并进行识别
   */
  async stopRecording(): Promise<RecognitionResult | null> {
    if (!this.isRecording) return null;

    this.isRecording = false;
    this.streamCallback = null;
    const duration = Date.now() - this.recordingStartTime;

    console.log('[Recognition] Stopping recording, duration:', duration, 'ms');

    // 录音时长太短
    if (duration < RECOGNITION.MIN_AUDIO_DURATION) {
      console.log('[Recognition] Recording too short, ignored');
      this.audioService.cancelRecording();
      return null;
    }

    // 停止录音
    const audioResult = await this.audioService.stopRecording();

    if (!audioResult) {
      console.log('[Recognition] No audio recorded');
      return null;
    }

    console.log('[Recognition] Audio saved:', audioResult.path, 'duration:', audioResult.duration);

    const recognitionConfig = this.settingsService.getSettings().recognition;
    const modelId = recognitionConfig.modelId;

    // 检查模型是否可用
    const modelState = this.modelService.getModelState(modelId);

    let recognizedText: string;

    if (modelState.status === 'downloaded' && modelState.localPath) {
      try {
        // 使用 ONNX 引擎
        recognizedText = await this.recognizeWithOnnx(audioResult.path, modelId, modelState.localPath);
      } catch (error) {
        console.error('[Recognition] Recognition failed:', error);
        recognizedText = '语音识别失败，请检查模型配置：' + (error as Error).message;
      }
    } else {
      recognizedText = '请先下载语音识别模型';
    }

    if (!recognizedText) return null;

    // 检查识别结果是否有效（过滤空内容、单字符等无效结果）
    const trimmedText = recognizedText.trim();
    if (!this.isValidRecognitionResult(trimmedText)) {
      console.log('[Recognition] Invalid result filtered:', trimmedText);
      // 清理临时音频文件
      try {
        if (audioResult.path && fs.existsSync(audioResult.path)) {
          fs.unlinkSync(audioResult.path);
        }
      } catch (e) {
        console.warn('[Recognition] Failed to cleanup audio file:', e);
      }
      return null;
    }

    const { history } = this.settingsService.getSettings();
    const shouldSaveAudio = !!history.saveAudio;

    const result: RecognitionResult = {
      id: uuidv4(),
      text: recognizedText,
      confidence: 0.95,
      timestamp: Date.now(),
      duration,
      audioPath: shouldSaveAudio ? audioResult.path : undefined,
    };

    // 如果保存音频，同时添加到转写服务（语音库）
    if (shouldSaveAudio && audioResult.path) {
      try {
        this.transcriptionService.addRecordingDocument(
          audioResult.path,
          recognizedText,
          Math.round(audioResult.duration * 1000) // 转为毫秒
        );
        console.log('[Recognition] Recording saved to voice library');
      } catch (e) {
        console.warn('[Recognition] Failed to save recording to voice library:', e);
      }
    }

    // 如果不保存音频，则识别结束后清理 wav 文件
    if (!shouldSaveAudio) {
      try {
        if (audioResult.path && fs.existsSync(audioResult.path)) {
          fs.unlinkSync(audioResult.path);
        }
      } catch (e) {
        console.warn('[Recognition] Failed to cleanup audio file:', e);
      }
    }

    return result;
  }

  /**
   * 将文本输入到当前焦点（使用剪贴板 + 粘贴模拟）
   * 注意：这是系统层操作，应只在主进程调用。
   */
  async inputText(text: string): Promise<void> {
    await this.simulateTyping(text);
  }

  /**
   * 取消录音
   */
  cancelRecording(): void {
    this.isRecording = false;
    this.streamCallback = null;
    this.audioService.cancelRecording();
    console.log('[Recognition] Recording cancelled');
  }

  /**
   * 转写音频文件（用于文件上传转写功能）
   * @param audioPath 音频文件路径
   * @param onProgress 进度回调函数
   */
  async transcribeFile(
    audioPath: string,
    onProgress?: (progress: RecognitionProgress) => void
  ): Promise<{ text: string; duration: number; subtitles?: SubtitleTrack }> {
    console.log('[Recognition] Transcribing file:', audioPath);

    const recognitionConfig = this.settingsService.getSettings().recognition;
    const modelId = recognitionConfig.modelId;

    // 检查模型是否可用
    const modelState = this.modelService.getModelState(modelId);

    if (modelState.status !== 'downloaded' || !modelState.localPath) {
      throw new Error('请先下载语音识别模型');
    }

    // 获取音频时长（简单估算，实际可用 ffprobe 等工具）
    const stats = fs.statSync(audioPath);
    const estimatedDuration = Math.round(stats.size / 32000); // 粗略估算

    try {
      // 使用 ONNX 引擎
      const result = await this.recognizeWithOnnxFull(audioPath, modelId, modelState.localPath, onProgress);
      
      // 构建字幕轨道
      let subtitles: SubtitleTrack | undefined;
      if (result.subtitleCues && result.subtitleCues.length > 0) {
        subtitles = {
          cues: result.subtitleCues,
          language: recognitionConfig.defaultInferenceLanguage,
        };
      }
      
      return {
        text: result.text || '',
        duration: estimatedDuration,
        subtitles,
      };
    } catch (error) {
      console.error('[Recognition] File transcription failed:', error);
      throw new Error('语音识别失败，请检查模型配置');
    }
  }

  /**
   * 启动推理服务（初始化 ONNX 识别器）
   */
  async startInferenceServer(modelId?: string): Promise<void> {
    const recognitionConfig = this.settingsService.getSettings().recognition;
    const targetModelId: string = modelId ?? recognitionConfig.modelId;

    const modelState = this.modelService.getModelState(targetModelId);
    if (modelState.status !== 'downloaded' || !modelState.localPath) {
      console.log('[Recognition] Model not downloaded, cannot start inference server');
      return;
    }

    // 初始化 ONNX 识别器
    await this.initOnnxRecognizer(targetModelId, modelState.localPath);
  }

  /**
   * 初始化 ONNX 识别器
   */
  private async initOnnxRecognizer(modelId: string, modelPath?: string): Promise<void> {
    // 如果已经初始化了相同的模型，直接返回
    if (this.onnxInitialized && this.onnxModelId === modelId) {
      console.log('[Recognition] ONNX recognizer already initialized for', modelId);
      return;
    }

    // 如果已经初始化了其他模型，先释放以节省内存
    if (this.onnxInitialized) {
      console.log('[Recognition] Switching model, disposing old recognizer...');
      this.stopInferenceServer();
    }

    // 如果没有提供 modelPath，从 ModelService 获取
    let path = modelPath;
    if (!path) {
      const modelState = this.modelService.getModelState(modelId);
      path = modelState.localPath;
    }

    // 获取默认推理语言设置
    const recognitionConfig = this.settingsService.getSettings().recognition;
    const inferenceLanguage = recognitionConfig.defaultInferenceLanguage;

    try {
      console.log('[Recognition] Initializing ONNX recognizer for', modelId, 'at', path, 'with language:', inferenceLanguage);
      await this.onnxService.initRecognizer(modelId, path, inferenceLanguage);
      this.onnxInitialized = true;
      this.onnxModelId = modelId;
      console.log('[Recognition] ONNX recognizer ready');
    } catch (error) {
      console.error('[Recognition] Failed to initialize ONNX recognizer:', error);
      this.onnxInitialized = false;
      this.onnxModelId = null;
      throw error;
    }
  }

  /**
   * 停止推理服务器
   */
  stopInferenceServer(): void {
    // 释放 ONNX 识别器
    if (this.onnxInitialized) {
      this.onnxService.dispose();
      this.onnxInitialized = false;
      this.onnxModelId = null;
    }
  }

  /**
   * 使用 ONNX 引擎进行识别
   */
  private async recognizeWithOnnx(
    audioPath: string,
    modelId: string,
    modelPath: string,
    onProgress?: (progress: RecognitionProgress) => void
  ): Promise<string> {
    // 确保 ONNX 识别器已初始化
    if (!this.onnxInitialized || this.onnxModelId !== modelId) {
      await this.initOnnxRecognizer(modelId, modelPath);
    }

    try {
      const result = await this.onnxService.recognize(audioPath, onProgress);
      console.log(`[Recognition] ONNX result (${result.duration}ms): ${result.text}`);
      return result.text;
    } catch (error) {
      console.error('[Recognition] ONNX recognition failed:', error);
      throw error;
    }
  }

  /**
   * 使用 ONNX 引擎进行识别（返回完整结果，包含字幕）
   */
  private async recognizeWithOnnxFull(
    audioPath: string,
    modelId: string,
    modelPath: string,
    onProgress?: (progress: RecognitionProgress) => void
  ): Promise<{ text: string; subtitleCues?: Array<{ id: string; startTime: number; endTime: number; text: string }> }> {
    // 确保 ONNX 识别器已初始化
    if (!this.onnxInitialized || this.onnxModelId !== modelId) {
      await this.initOnnxRecognizer(modelId, modelPath);
    }

    try {
      const result = await this.onnxService.recognize(audioPath, onProgress);
      console.log(`[Recognition] ONNX result (${result.duration}ms): ${result.text}`);
      console.log(`[Recognition] Subtitle cues: ${result.subtitleCues?.length || 0}`);
      return {
        text: result.text,
        subtitleCues: result.subtitleCues,
      };
    } catch (error) {
      console.error('[Recognition] ONNX recognition failed:', error);
      throw error;
    }
  }

  /**
   * 模拟键盘输入 - 直接输入到当前焦点位置
   * 使用 Electron clipboard + nut-js 模拟粘贴（像输入法一样输入到当前输入框）
   */
  private async simulateTyping(text: string): Promise<void> {
    console.log('[Recognition] Typing to current focus:', text);
    
    // 等待一小段时间确保焦点稳定（HUD 显示后焦点可能需要恢复）
    await this.sleep(50);
    
    const { clipboard } = require('electron');
    
    // 保存原来的剪贴板内容
    let originalClipboard = '';
    try {
      originalClipboard = clipboard.readText();
    } catch {}
    
    // 将识别文字写入剪贴板
    clipboard.writeText(text);
    
    // 短暂延迟确保剪贴板已更新
    await this.sleep(100);
    
    try {
      // 使用 nut-js 模拟粘贴快捷键
      const { keyboard, Key } = require('@nut-tree/nut-js');
      
      // 设置按键延迟
      keyboard.config.autoDelayMs = 20;
      
      if (process.platform === 'darwin') {
        // macOS: Cmd+V
        await keyboard.pressKey(Key.LeftCmd);
        await keyboard.pressKey(Key.V);
        await keyboard.releaseKey(Key.V);
        await keyboard.releaseKey(Key.LeftCmd);
      } else {
        // Windows/Linux: Ctrl+V
        await keyboard.pressKey(Key.LeftControl);
        await keyboard.pressKey(Key.V);
        await keyboard.releaseKey(Key.V);
        await keyboard.releaseKey(Key.LeftControl);
      }
      
      console.log('[Recognition] Text pasted successfully');
    } catch (error: any) {
      console.error('[Recognition] nut-js paste failed:', error.message);
      console.log('[Recognition] Text is in clipboard, please paste manually');
    }
    
    // 延迟后恢复原来的剪贴板内容
    await this.sleep(200);
    try {
      if (originalClipboard) {
        clipboard.writeText(originalClipboard);
      }
    } catch {}
    
    console.log('[Recognition] Text input complete');
  }

  /**
   * 辅助函数：延迟
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 检查识别结果是否有效
   * 过滤掉空内容、单字符、纯标点符号等无效结果
   */
  private isValidRecognitionResult(text: string): boolean {
    if (!text || text.length === 0) {
      return false;
    }
    
    // 过滤单字符（除非是有意义的单字）
    if (text.length === 1) {
      return false;
    }
    
    // 过滤纯标点符号
    const punctuationOnly = /^[\s\p{P}\p{S}]+$/u;
    if (punctuationOnly.test(text)) {
      return false;
    }
    
    // 过滤常见的噪音识别结果
    const noisePatterns = [
      /^嗯+$/,
      /^啊+$/,
      /^哦+$/,
      /^呃+$/,
      /^唔+$/,
      /^\.+$/,
      /^。+$/,
    ];
    
    for (const pattern of noisePatterns) {
      if (pattern.test(text)) {
        return false;
      }
    }
    
    return true;
  }

  /**
   * 获取录音状态
   */
  getRecordingState(): { isRecording: boolean; duration: number } {
    return {
      isRecording: this.isRecording,
      duration: this.isRecording ? Date.now() - this.recordingStartTime : 0,
    };
  }

  /**
   * 检查模型是否可用
   */
  isModelAvailable(): boolean {
    const { modelId } = this.settingsService.getSettings().recognition;
    const state = this.modelService.getModelState(modelId);
    return state.status === 'downloaded';
  }
}
