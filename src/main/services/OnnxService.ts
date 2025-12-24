/**
 * ONNX Runtime 语音识别服务
 * 使用 sherpa-onnx-node 实现高性能本地语音识别
 * 
 * 优势：
 * - 纯 Node.js 原生插件
 * - 支持 Windows/macOS/Linux 跨平台
 * - 支持 SenseVoice 等多种模型
 * - 支持硬件加速（CoreML/DirectML）
 * - 支持 VAD 分段处理长音频
 * 
 * 注意：模型下载由 ModelService 处理，本服务只负责识别
 */
import path from 'path';
import fs from 'fs';
import https from 'https';
import http from 'http';
import { createWriteStream } from 'fs';
import { app } from 'electron';
import { EventEmitter } from 'events';

// sherpa-onnx-node 类型定义
// 正确的配置格式参考：https://github.com/k2-fsa/sherpa-onnx
interface SherpaOnnxOfflineRecognizerConfig {
  modelConfig: {
    senseVoice?: {
      model: string;
      language: string;
      useInverseTextNormalization: number;
    };
    whisper?: {
      encoder: string;
      decoder: string;
      language: string;
      task?: string;
      tailPaddings?: number;
    };
    tokens: string;
    numThreads: number;
    debug?: number;
  };
  decodingMethod?: string;
}

interface SherpaOnnxOfflineRecognizer {
  createStream(): SherpaOnnxOfflineStream;
  decode(stream: SherpaOnnxOfflineStream): void;
  getResult(stream: SherpaOnnxOfflineStream): SherpaOnnxOfflineRecognizerResult;
}

interface SherpaOnnxOfflineStream {
  acceptWaveform(config: { sampleRate: number; samples: Float32Array }): void;
  // 注意：OfflineStream 没有 inputFinished 方法，这与 OnlineStream 不同
}

interface SherpaOnnxOfflineRecognizerResult {
  text: string;
  timestamps: number[];
  tokens: string[];
}

// VAD 配置接口
interface SherpaOnnxVadConfig {
  sileroVad: {
    model: string;
    threshold: number;
    minSilenceDuration: number;
    minSpeechDuration: number;
    maxSpeechDuration: number;
  };
  sampleRate: number;
  numThreads: number;
}

// VAD 检测器接口
interface SherpaOnnxVad {
  acceptWaveform(samples: Float32Array): void;
  isEmpty(): boolean;
  isDetected(): boolean;
  pop(): void;
  clear(): void;
  front(enableExternalBuffer?: boolean): { samples: Float32Array; start: number };
  reset(): void;
  flush(): void;
}

// 动态导入 sherpa-onnx-node
let sherpaOnnx: any = null;

/**
 * 获取 sherpa-onnx 原生模块的路径
 * 在打包后的应用中，需要指向 app.asar.unpacked 目录
 */
function getSherpaOnnxNativePath(): string | null {
  const platform = process.platform === 'win32' ? 'win' : process.platform;
  const arch = process.arch;
  const moduleName = `sherpa-onnx-${platform}-${arch}`;
  
  // 检查是否在打包环境中
  if (app.isPackaged) {
    // 打包后的路径
    const unpackedPath = path.join(
      process.resourcesPath,
      'app.asar.unpacked',
      'node_modules',
      moduleName,
      'sherpa-onnx.node'
    );
    
    console.log('[OnnxService] Checking packed native module path:', unpackedPath);
    
    if (fs.existsSync(unpackedPath)) {
      return unpackedPath;
    }
    
    console.error('[OnnxService] Native module not found at:', unpackedPath);
    return null;
  }
  
  // 开发环境：使用默认路径
  return null;
}

async function loadSherpaOnnx(): Promise<any> {
  if (sherpaOnnx) return sherpaOnnx;

  try {
    // 在打包环境下，需要直接加载原生模块
    if (app.isPackaged) {
      const nativePath = getSherpaOnnxNativePath();
      
      if (nativePath) {
        console.log('[OnnxService] Loading native module from:', nativePath);
        
        // 直接加载原生模块
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const addon = require(nativePath);
        
        // 加载主模块（它会使用已加载的 addon）
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const sherpaModule = require('sherpa-onnx-node');
        sherpaOnnx = sherpaModule.default || sherpaModule;
        
        console.log('[OnnxService] sherpa-onnx-node loaded successfully (packed), version:', sherpaOnnx?.version);
      } else {
        throw new Error('Native module path not found in packed app');
      }
    } else {
      // 开发环境：正常导入
      const module = await import('sherpa-onnx-node');
      sherpaOnnx = module.default || module;
      console.log('[OnnxService] sherpa-onnx-node loaded successfully (dev), version:', sherpaOnnx?.version);
    }

    // 验证模块是否正确加载
    if (!sherpaOnnx || !sherpaOnnx.OfflineRecognizer) {
      throw new Error('sherpa-onnx-node module not properly loaded');
    }

    return sherpaOnnx;
  } catch (error) {
    console.error('[OnnxService] Failed to load sherpa-onnx-node:', error);
    console.error('[OnnxService] Error details:', error instanceof Error ? error.stack : error);

    // 提供更详细的错误信息
    if (error instanceof Error && error.message.includes('Cannot find module')) {
      throw new Error(`sherpa-onnx-node module not found. Please ensure the native binaries are properly installed and unpacked.`);
    } else if (error instanceof Error && error.message.includes('ERR_DLOPEN_FAILED')) {
      throw new Error(`Failed to load sherpa-onnx native library. Please check DYLD_LIBRARY_PATH/LD_LIBRARY_PATH environment variables.`);
    }

    throw new Error(`sherpa-onnx-node loading failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// VAD 模型下载 URL
const VAD_MODEL_URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx';

// 长音频阈值（秒），超过此时长使用 VAD 分段
const LONG_AUDIO_THRESHOLD_SECONDS = 30;

// 导入 ModelService 的模型定义
import { AVAILABLE_MODELS } from './ModelService';

export interface OnnxRecognitionResult {
  text: string;
  tokens?: string[];
  timestamps?: number[];
  duration?: number;
  /** 字幕条目（带时间戳的文本片段） */
  subtitleCues?: Array<{
    id: string;
    startTime: number;
    endTime: number;
    text: string;
  }>;
}

// 识别进度回调
export interface RecognitionProgress {
  stage: 'loading' | 'vad' | 'recognizing' | 'complete';
  current: number;
  total: number;
  text?: string;
  message?: string;
}

export class OnnxService extends EventEmitter {
  private static instance: OnnxService;
  private recognizer: SherpaOnnxOfflineRecognizer | null = null;
  private currentModelId: string | null = null;
  private isInitialized: boolean = false;
  private vad: SherpaOnnxVad | null = null;
  private vadModelPath: string | null = null;

  private constructor() {
    super();
  }

  static getInstance(): OnnxService {
    if (!OnnxService.instance) {
      OnnxService.instance = new OnnxService();
    }
    return OnnxService.instance;
  }

  /**
   * 初始化识别器
   * @param modelId 模型 ID（来自 ModelService 的 AVAILABLE_MODELS）
   * @param modelPath 模型本地路径（来自 ModelService 的 modelState.localPath）
   * @param language 推理语言（可选，默认使用设置中的语言）
   */
  async initRecognizer(modelId: string, modelPath?: string, language?: 'auto' | 'zh' | 'en' | 'ja' | 'ko' | 'yue' | 'de' | 'fr' | 'es'): Promise<void> {
    // 从 AVAILABLE_MODELS 中查找模型信息
    const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (!model) {
      throw new Error(`Model not found: ${modelId}`);
    }

    if (model.source !== 'onnx') {
      throw new Error(`Model ${modelId} is not an ONNX model`);
    }

    if (!model.extractedName) {
      throw new Error(`Model ${modelId} missing extractedName`);
    }

    // 必须提供 modelPath
    if (!modelPath) {
      throw new Error(`Model path is required for model ${modelId}`);
    }
    const basePath = modelPath;

    // 如果已经初始化了相同的模型，直接返回
    if (this.isInitialized && this.currentModelId === modelId && this.recognizer) {
      return;
    }

    // 加载 sherpa-onnx-node
    const onnx = await loadSherpaOnnx();

    // 模型目录：basePath/extractedName
    const modelDir = path.join(basePath, model.extractedName);

    console.log('[OnnxService] Initializing recognizer with model:', modelDir);

    // 根据模型类型创建配置
    // 参考：https://github.com/k2-fsa/sherpa-onnx/blob/master/nodejs-addon-examples/
    if (model.type === 'sensevoice') {
      // SenseVoice 模型文件路径
      const modelFile = path.join(modelDir, 'model.onnx');
      const tokensFile = path.join(modelDir, 'tokens.txt');
      
      // 检查模型文件是否存在
      if (!fs.existsSync(modelFile)) {
        throw new Error(`SenseVoice model file not found: ${modelFile}`);
      }
      if (!fs.existsSync(tokensFile)) {
        throw new Error(`SenseVoice tokens file not found: ${tokensFile}`);
      }
      
      // 使用传入的语言参数，如果没有提供则使用 'auto'
      const inferenceLanguage = language || 'auto';

      const config: SherpaOnnxOfflineRecognizerConfig = {
        modelConfig: {
          senseVoice: {
            model: modelFile,
            language: inferenceLanguage, // 使用指定的推理语言
            useInverseTextNormalization: 1, // 启用逆文本正则化（ITN）
          },
          tokens: tokensFile,
          numThreads: 4,
          debug: 0,
        },
      };

      console.log('[OnnxService] Creating SenseVoice recognizer with language:', inferenceLanguage);
      this.recognizer = new onnx.OfflineRecognizer(config);
    } else if (model.type === 'whisper') {
      // Whisper 模型配置
      // 获取模型大小名称（tiny, base, small, medium）
      const modelSize = model.extractedName?.replace('sherpa-onnx-whisper-', '') || 'tiny';
      
      // Whisper 模型文件路径
      const encoderFile = path.join(modelDir, `${modelSize}-encoder.onnx`);
      const decoderFile = path.join(modelDir, `${modelSize}-decoder.onnx`);
      const whisperTokensFile = path.join(modelDir, `${modelSize}-tokens.txt`);
      
      // 检查文件是否存在
      if (!fs.existsSync(encoderFile)) {
        throw new Error(`Whisper encoder not found: ${encoderFile}`);
      }
      if (!fs.existsSync(decoderFile)) {
        throw new Error(`Whisper decoder not found: ${decoderFile}`);
      }
      if (!fs.existsSync(whisperTokensFile)) {
        throw new Error(`Whisper tokens not found: ${whisperTokensFile}`);
      }
      
      // Whisper 语言映射
      // 注意：sherpa-onnx 的 Whisper 使用短语言代码，不是完整语言名称
      // 参考：https://github.com/k2-fsa/sherpa-onnx/blob/master/sherpa-onnx/csrc/offline-whisper-greedy-search-decoder.cc
      const whisperLanguageMap: Record<string, string> = {
        'auto': '',  // 空字符串表示自动检测
        'zh': 'zh',
        'en': 'en',
        'ja': 'ja',
        'ko': 'ko',
        'yue': 'zh',  // 粤语映射到中文
        'de': 'de',
        'fr': 'fr',
        'es': 'es',
        'it': 'it',
        'pt': 'pt',
        'ru': 'ru',
      };
      
      const whisperLanguage = whisperLanguageMap[language || 'auto'] || '';
      
      const config: SherpaOnnxOfflineRecognizerConfig = {
        modelConfig: {
          whisper: {
            encoder: encoderFile,
            decoder: decoderFile,
            language: whisperLanguage,
            task: 'transcribe',
            tailPaddings: -1,
          },
          tokens: whisperTokensFile,
          numThreads: 4,
          debug: 0,
        },
        decodingMethod: 'greedy_search',
      };

      console.log('[OnnxService] Creating Whisper recognizer with language:', whisperLanguage || 'auto');
      this.recognizer = new onnx.OfflineRecognizer(config);
    } else {
      throw new Error(`Unsupported model type: ${model.type}`);
    }

    this.currentModelId = modelId;
    this.isInitialized = true;

    console.log('[OnnxService] Recognizer initialized successfully');
  }

  /**
   * 识别音频文件
   * 对于长音频（超过30秒），自动使用 VAD 分段处理
   * @param audioPath 音频文件路径
   * @param onProgress 进度回调函数
   */
  async recognize(audioPath: string, onProgress?: (progress: RecognitionProgress) => void): Promise<OnnxRecognitionResult> {
    if (!this.recognizer || !this.isInitialized) {
      throw new Error('Recognizer not initialized. Call initRecognizer first.');
    }

    const startTime = Date.now();

    // 发送加载进度
    onProgress?.({
      stage: 'loading',
      current: 0,
      total: 100,
      message: '正在加载音频文件...',
    });

    // 读取音频文件
    const samples = await this.readAudioFile(audioPath);
    const audioDurationSeconds = samples.length / 16000;

    console.log(`[OnnxService] Audio loaded: ${samples.length} samples (${audioDurationSeconds.toFixed(1)}s)`);

    onProgress?.({
      stage: 'loading',
      current: 100,
      total: 100,
      message: `音频加载完成 (${audioDurationSeconds.toFixed(1)}秒)`,
    });

    // 如果音频时长超过阈值，使用分段处理
    if (audioDurationSeconds > LONG_AUDIO_THRESHOLD_SECONDS) {
      console.log(`[OnnxService] Long audio detected, using segmented recognition...`);
      return this.recognizeLongAudio(samples, startTime, onProgress);
    }

    // 短音频直接识别
    onProgress?.({
      stage: 'recognizing',
      current: 0,
      total: 1,
      message: '正在识别...',
    });

    const result = this.recognizeShortAudio(samples, startTime);

    onProgress?.({
      stage: 'complete',
      current: 1,
      total: 1,
      text: result.text,
      message: '识别完成',
    });

    return result;
  }

  /**
   * 识别短音频（不使用 VAD）
   */
  private recognizeShortAudio(samples: Float32Array, startTime: number): OnnxRecognitionResult {
    if (!this.recognizer) {
      throw new Error('Recognizer not initialized');
    }

    const sampleRate = 16000;
    const audioDuration = samples.length / sampleRate;

    // 创建流并处理音频
    const stream = this.recognizer.createStream();
    stream.acceptWaveform({
      sampleRate: 16000,
      samples: samples,
    });

    // 解码
    this.recognizer.decode(stream);

    // 获取结果
    const result = this.recognizer.getResult(stream);

    const duration = Date.now() - startTime;

    console.log(`[OnnxService] Recognition completed in ${duration}ms: ${result.text}`);
    console.log(`[OnnxService] Tokens available: ${result.tokens?.length || 0}, Timestamps available: ${result.timestamps?.length || 0}`);

    // 生成字幕条目
    let subtitleCues: Array<{ id: string; startTime: number; endTime: number; text: string }> | undefined;
    
    if (result.text.trim()) {
      if (result.tokens && result.timestamps && result.tokens.length > 0) {
        // 使用 token 时间戳生成字幕
        console.log(`[OnnxService] Generating subtitle cues from ${result.tokens.length} tokens`);
        subtitleCues = this.generateSubtitleCuesFromTokens(result.tokens, result.timestamps, 0, 0);
        console.log(`[OnnxService] Generated ${subtitleCues.length} subtitle cues`);
      } else {
        // 没有 token 时间戳，为整个音频创建一个字幕条目
        console.log(`[OnnxService] No token timestamps, creating single cue for entire audio (${audioDuration}s)`);
        subtitleCues = [{
          id: 'cue-0',
          startTime: 0,
          endTime: audioDuration,
          text: result.text.trim(),
        }];
      }
    }

    return {
      text: result.text,
      tokens: result.tokens,
      timestamps: result.timestamps,
      subtitleCues,
      duration,
    };
  }

  /**
   * 长音频分段识别
   * 将长音频按固定时长分段，逐段识别
   * 
   * 注意：由于 VAD 在处理非常长的音频时存在缓冲区问题，
   * 这里采用固定时长分段的方式，更加稳定可靠
   */
  private async recognizeLongAudio(
    samples: Float32Array,
    startTime: number,
    onProgress?: (progress: RecognitionProgress) => void
  ): Promise<OnnxRecognitionResult> {
    if (!this.recognizer) {
      throw new Error('Recognizer not initialized');
    }

    const sampleRate = 16000;
    const totalDuration = samples.length / sampleRate;
    
    // 每段最大 25 秒（SenseVoice 推荐的单段最大时长）
    const segmentDuration = 25;
    const segmentSamples = segmentDuration * sampleRate;
    
    // 计算分段数量
    const numSegments = Math.ceil(samples.length / segmentSamples);
    
    console.log(`[OnnxService] Splitting ${totalDuration.toFixed(1)}s audio into ${numSegments} segments`);

    onProgress?.({
      stage: 'recognizing',
      current: 0,
      total: numSegments,
      message: `开始识别 (共 ${numSegments} 段)...`,
    });

    // 让出事件循环，确保进度消息被发送
    await this.yieldToEventLoop();

    // 逐段识别并合并结果
    const results: string[] = [];
    const allTokens: string[] = [];
    const allTimestamps: number[] = [];
    const subtitleCues: Array<{ id: string; startTime: number; endTime: number; text: string }> = [];

    for (let i = 0; i < numSegments; i++) {
      const segmentStart = i * segmentSamples;
      const segmentEnd = Math.min((i + 1) * segmentSamples, samples.length);
      const segment = samples.slice(segmentStart, segmentEnd);
      
      const segmentDurationActual = segment.length / sampleRate;
      const segmentStartTime = segmentStart / sampleRate; // 段落开始时间（秒）
      
      console.log(`[OnnxService] Processing segment ${i + 1}/${numSegments} (${segmentDurationActual.toFixed(1)}s)`);

      onProgress?.({
        stage: 'recognizing',
        current: i,
        total: numSegments,
        message: `正在识别第 ${i + 1}/${numSegments} 段 (${segmentDurationActual.toFixed(1)}秒)...`,
        text: results.join(''),
      });

      // 让出事件循环，确保进度消息被发送，UI 保持响应
      await this.yieldToEventLoop();

      try {
        const stream = this.recognizer.createStream();
        stream.acceptWaveform({
          sampleRate: 16000,
          samples: segment,
        });

        this.recognizer.decode(stream);
        const result = this.recognizer.getResult(stream);

        if (result.text.trim()) {
          const trimmedText = result.text.trim();
          results.push(trimmedText);
          if (result.tokens) allTokens.push(...result.tokens);
          if (result.timestamps) allTimestamps.push(...result.timestamps);
          
          // 生成字幕条目
          // 如果模型返回了 token 级别的时间戳，使用它们生成更精确的字幕
          if (result.tokens && result.timestamps && result.tokens.length > 0) {
            // 使用 token 时间戳生成字幕
            const cues = this.generateSubtitleCuesFromTokens(
              result.tokens,
              result.timestamps,
              segmentStartTime,
              subtitleCues.length
            );
            subtitleCues.push(...cues);
          } else {
            // 没有 token 时间戳，为整个段落创建一个字幕条目
            subtitleCues.push({
              id: `cue-${subtitleCues.length}`,
              startTime: segmentStartTime,
              endTime: segmentStartTime + segmentDurationActual,
              text: trimmedText,
            });
          }
        }
      } catch (error) {
        console.error(`[OnnxService] Failed to recognize segment ${i + 1}:`, error);
        // 继续处理下一段
      }
    }

    const finalText = results.join('');
    const duration = Date.now() - startTime;

    console.log(`[OnnxService] Long audio recognition completed in ${duration}ms: ${finalText.substring(0, 100)}...`);
    console.log(`[OnnxService] Generated ${subtitleCues.length} subtitle cues`);

    onProgress?.({
      stage: 'complete',
      current: numSegments,
      total: numSegments,
      text: finalText,
      message: `识别完成 (用时 ${(duration / 1000).toFixed(1)}秒)`,
    });

    return {
      text: finalText,
      tokens: allTokens.length > 0 ? allTokens : undefined,
      timestamps: allTimestamps.length > 0 ? allTimestamps : undefined,
      subtitleCues: subtitleCues.length > 0 ? subtitleCues : undefined,
      duration,
    };
  }

  /**
   * 从 token 时间戳生成字幕条目
   * 将连续的 token 合并成句子级别的字幕
   */
  private generateSubtitleCuesFromTokens(
    tokens: string[],
    timestamps: number[],
    baseTime: number,
    startIndex: number
  ): Array<{ id: string; startTime: number; endTime: number; text: string }> {
    const cues: Array<{ id: string; startTime: number; endTime: number; text: string }> = [];
    
    if (tokens.length === 0) return cues;
    
    // 句子结束标点符号
    const sentenceEnders = /[。！？!?；;]/;
    // 逗号等分隔符
    const clauseEnders = /[，,]/;
    
    let currentText = '';
    let currentStartTime = baseTime + (timestamps[0] || 0);
    let currentEndTime = currentStartTime;
    let cueIndex = startIndex;
    
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const timestamp = timestamps[i] || 0;
      
      // 跳过空白 token
      if (!token.trim()) continue;
      
      currentText += token;
      currentEndTime = baseTime + timestamp;
      
      // 检查是否应该结束当前字幕条目
      const isSentenceEnd = sentenceEnders.test(token);
      const isClauseEnd = clauseEnders.test(token);
      const isLongEnough = currentText.length >= 20;
      const isLastToken = i === tokens.length - 1;
      
      // 在句子结束、子句结束且文本足够长、或最后一个 token 时创建字幕条目
      if (isSentenceEnd || (isClauseEnd && isLongEnough) || isLastToken) {
        if (currentText.trim()) {
          cues.push({
            id: `cue-${cueIndex++}`,
            startTime: currentStartTime,
            endTime: currentEndTime,
            text: currentText.trim(),
          });
        }
        
        // 重置
        currentText = '';
        if (i < tokens.length - 1) {
          currentStartTime = baseTime + (timestamps[i + 1] || timestamp);
        }
      }
    }
    
    return cues;
  }

  /**
   * 让出事件循环
   * 使用 setImmediate 确保 IPC 消息可以被发送，UI 保持响应
   */
  private yieldToEventLoop(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }

  /**
   * 使用 VAD 分段识别长音频（备用方法）
   * 注意：VAD 在处理非常长的音频时可能存在缓冲区溢出问题
   */
  private async recognizeWithVad(samples: Float32Array, startTime: number): Promise<OnnxRecognitionResult> {
    if (!this.recognizer) {
      throw new Error('Recognizer not initialized');
    }

    // 确保 VAD 已初始化
    await this.ensureVadInitialized();

    if (!this.vad) {
      console.warn('[OnnxService] VAD not available, falling back to segmented recognition');
      return this.recognizeLongAudio(samples, startTime);
    }

    // 重置 VAD
    this.vad.reset();

    // 分批次处理音频，每次处理 10 秒
    const sampleRate = 16000;
    const batchSize = 10 * sampleRate; // 10 秒
    
    for (let i = 0; i < samples.length; i += batchSize) {
      const end = Math.min(i + batchSize, samples.length);
      const batch = samples.slice(i, end);
      this.vad.acceptWaveform(batch);
    }
    
    this.vad.flush();

    // 提取所有语音片段
    const segments: Float32Array[] = [];
    while (!this.vad.isEmpty()) {
      const segment = this.vad.front(false);
      // 复制数据以避免外部缓冲区问题
      const segmentCopy = new Float32Array(segment.samples.length);
      segmentCopy.set(segment.samples);
      segments.push(segmentCopy);
      this.vad.pop();
    }

    console.log(`[OnnxService] VAD found ${segments.length} speech segments`);

    if (segments.length === 0) {
      return {
        text: '',
        duration: Date.now() - startTime,
      };
    }

    // 逐段识别并合并结果
    const results: string[] = [];
    const allTokens: string[] = [];
    const allTimestamps: number[] = [];

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      console.log(`[OnnxService] Processing segment ${i + 1}/${segments.length} (${(segment.length / 16000).toFixed(1)}s)`);

      const stream = this.recognizer.createStream();
      stream.acceptWaveform({
        sampleRate: 16000,
        samples: segment,
      });

      this.recognizer.decode(stream);
      const result = this.recognizer.getResult(stream);

      if (result.text.trim()) {
        results.push(result.text.trim());
        if (result.tokens) allTokens.push(...result.tokens);
        if (result.timestamps) allTimestamps.push(...result.timestamps);
      }
    }

    const finalText = results.join(' ');
    const duration = Date.now() - startTime;

    console.log(`[OnnxService] Long audio recognition completed in ${duration}ms: ${finalText.substring(0, 100)}...`);

    return {
      text: finalText,
      tokens: allTokens.length > 0 ? allTokens : undefined,
      timestamps: allTimestamps.length > 0 ? allTimestamps : undefined,
      duration,
    };
  }

  /**
   * 确保 VAD 已初始化
   */
  private async ensureVadInitialized(): Promise<void> {
    if (this.vad) return;

    try {
      // 获取 VAD 模型路径
      const vadPath = await this.getVadModelPath();
      
      if (!vadPath || !fs.existsSync(vadPath)) {
        console.log('[OnnxService] VAD model not found, downloading...');
        await this.downloadVadModel();
      }

      if (!this.vadModelPath || !fs.existsSync(this.vadModelPath)) {
        console.warn('[OnnxService] VAD model still not available after download attempt');
        return;
      }

      // 加载 sherpa-onnx
      const onnx = await loadSherpaOnnx();

      // 创建 VAD 实例
      const vadConfig = {
        sileroVad: {
          model: this.vadModelPath,
          threshold: 0.5,
          minSilenceDuration: 0.5,
          minSpeechDuration: 0.25,
          maxSpeechDuration: 30, // 最大语音片段时长（秒）
        },
        sampleRate: 16000,
        numThreads: 2,
      };

      // 创建 VAD，缓冲区大小设为 60 秒
      this.vad = new onnx.Vad(vadConfig, 60);
      console.log('[OnnxService] VAD initialized successfully');
    } catch (error) {
      console.error('[OnnxService] Failed to initialize VAD:', error);
      this.vad = null;
    }
  }

  /**
   * 获取 VAD 模型路径
   */
  private async getVadModelPath(): Promise<string | null> {
    if (this.vadModelPath && fs.existsSync(this.vadModelPath)) {
      return this.vadModelPath;
    }

    // VAD 模型存放在 userData/models/vad 目录
    const vadDir = path.join(app.getPath('userData'), 'models', 'vad');
    const vadPath = path.join(vadDir, 'silero_vad.onnx');

    if (fs.existsSync(vadPath)) {
      this.vadModelPath = vadPath;
      return vadPath;
    }

    return null;
  }

  /**
   * 下载 VAD 模型
   */
  private async downloadVadModel(): Promise<void> {
    const vadDir = path.join(app.getPath('userData'), 'models', 'vad');
    const vadPath = path.join(vadDir, 'silero_vad.onnx');

    // 确保目录存在
    if (!fs.existsSync(vadDir)) {
      fs.mkdirSync(vadDir, { recursive: true });
    }

    console.log('[OnnxService] Downloading VAD model from:', VAD_MODEL_URL);

    return new Promise((resolve, reject) => {
      const makeRequest = (url: string, redirectCount = 0) => {
        if (redirectCount > 10) {
          reject(new Error('Too many redirects'));
          return;
        }

        const protocol = url.startsWith('https') ? https : http;

        protocol.get(url, (response) => {
          // 处理重定向
          if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 307) {
            const redirectUrl = response.headers.location;
            if (redirectUrl) {
              console.log('[OnnxService] Redirecting to:', redirectUrl);
              makeRequest(redirectUrl, redirectCount + 1);
              return;
            }
          }

          if (response.statusCode !== 200) {
            reject(new Error(`Download failed with status ${response.statusCode}`));
            return;
          }

          const fileStream = createWriteStream(vadPath);

          response.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close();
            this.vadModelPath = vadPath;
            console.log('[OnnxService] VAD model downloaded successfully');
            resolve();
          });

          fileStream.on('error', (err) => {
            fs.unlink(vadPath, () => {});
            reject(err);
          });
        }).on('error', reject);
      };

      makeRequest(VAD_MODEL_URL);
    });
  }

  /**
   * 识别音频数据（Float32Array）
   */
  async recognizeSamples(samples: Float32Array, sampleRate: number = 16000): Promise<OnnxRecognitionResult> {
    if (!this.recognizer || !this.isInitialized) {
      throw new Error('Recognizer not initialized. Call initRecognizer first.');
    }

    const startTime = Date.now();

    // 如果采样率不是 16000，需要重采样
    let processedSamples = samples;
    if (sampleRate !== 16000) {
      processedSamples = this.resample(samples, sampleRate, 16000);
    }

    // 创建流并处理音频
    const stream = this.recognizer.createStream();
    stream.acceptWaveform({
      sampleRate: 16000,
      samples: processedSamples,
    });
    // 注意：OfflineStream 没有 inputFinished 方法，直接调用 decode 即可

    // 解码
    this.recognizer.decode(stream);

    // 获取结果
    const result = this.recognizer.getResult(stream);

    const duration = Date.now() - startTime;

    console.log(`[OnnxService] Recognition completed in ${duration}ms: ${result.text}`);

    return {
      text: result.text,
      tokens: result.tokens,
      timestamps: result.timestamps,
      duration,
    };
  }

  /**
   * 读取音频文件为 Float32Array
   * 注意：直接使用手动 WAV 解析，避免 sherpa-onnx.readWave 的 "External buffers are not allowed" 错误
   */
  private async readAudioFile(audioPath: string): Promise<Float32Array> {
    try {
      // 检查文件是否存在
      if (!fs.existsSync(audioPath)) {
        throw new Error(`Audio file not found: ${audioPath}`);
      }

      // 检查文件大小
      const stats = fs.statSync(audioPath);
      if (stats.size === 0) {
        throw new Error('Audio file is empty');
      }

      console.log(`[OnnxService] Loading audio file: ${audioPath} (${stats.size} bytes)`);

      // 直接使用手动 WAV 解析，sherpa-onnx.readWave 在 Electron 环境下有外部缓冲区问题
      return this.readWavFile(audioPath);
    } catch (error) {
      console.error(`[OnnxService] Failed to read audio file ${audioPath}:`, error);
      throw error;
    }
  }

  /**
   * 手动读取 WAV 文件
   */
  private readWavFile(wavPath: string): Float32Array {
    const buffer = fs.readFileSync(wavPath);

    if (buffer.length < 44) {
      throw new Error('Invalid WAV file: file too small to be a valid WAV');
    }

    // 解析 WAV 头
    const dataView = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);

    // 验证 RIFF 头
    const riff = String.fromCharCode(
      dataView.getUint8(0),
      dataView.getUint8(1),
      dataView.getUint8(2),
      dataView.getUint8(3)
    );
    if (riff !== 'RIFF') {
      throw new Error(`Invalid WAV file: expected RIFF header, got '${riff}'`);
    }

    // 验证 WAVE 格式
    const wave = String.fromCharCode(
      dataView.getUint8(8),
      dataView.getUint8(9),
      dataView.getUint8(10),
      dataView.getUint8(11)
    );
    if (wave !== 'WAVE') {
      throw new Error('Invalid WAV file: missing WAVE format');
    }

    // 查找 fmt 和 data 块
    let offset = 12;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = 0;
    let dataSize = 0;

    while (offset < buffer.length - 8) {
      const chunkId = String.fromCharCode(
        dataView.getUint8(offset),
        dataView.getUint8(offset + 1),
        dataView.getUint8(offset + 2),
        dataView.getUint8(offset + 3)
      );
      const chunkSize = dataView.getUint32(offset + 4, true);

      if (chunkId === 'fmt ') {
        numChannels = dataView.getUint16(offset + 10, true);
        bitsPerSample = dataView.getUint16(offset + 22, true);
      } else if (chunkId === 'data') {
        dataOffset = offset + 8;
        dataSize = chunkSize;
        break;
      }

      offset += 8 + chunkSize;
    }

    if (dataOffset === 0 || dataSize === 0) {
      throw new Error('Invalid WAV file: missing data chunk');
    }

    // 读取音频数据
    const bytesPerSample = bitsPerSample / 8;
    const numSamples = dataSize / bytesPerSample / numChannels;
    const samples = new Float32Array(numSamples);

    for (let i = 0; i < numSamples; i++) {
      let sample = 0;
      const sampleOffset = dataOffset + i * bytesPerSample * numChannels;

      if (bitsPerSample === 16) {
        sample = dataView.getInt16(sampleOffset, true) / 32768;
      } else if (bitsPerSample === 32) {
        sample = dataView.getFloat32(sampleOffset, true);
      } else if (bitsPerSample === 8) {
        sample = (dataView.getUint8(sampleOffset) - 128) / 128;
      }

      // 如果是多声道，只取第一个声道
      samples[i] = sample;
    }

    return samples;
  }

  /**
   * 简单的重采样（线性插值）
   */
  private resample(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
    const ratio = fromRate / toRate;
    const newLength = Math.floor(samples.length / ratio);
    const result = new Float32Array(newLength);

    for (let i = 0; i < newLength; i++) {
      const srcIndex = i * ratio;
      const srcIndexFloor = Math.floor(srcIndex);
      const srcIndexCeil = Math.min(srcIndexFloor + 1, samples.length - 1);
      const t = srcIndex - srcIndexFloor;
      result[i] = samples[srcIndexFloor] * (1 - t) + samples[srcIndexCeil] * t;
    }

    return result;
  }

  /**
   * 释放识别器资源
   */
  dispose(): void {
    this.recognizer = null;
    this.currentModelId = null;
    this.isInitialized = false;
    this.vad = null;
    console.log('[OnnxService] Recognizer disposed');
  }

  /**
   * 检查 sherpa-onnx-node 是否可用
   */
  async checkAvailability(): Promise<boolean> {
    try {
      await loadSherpaOnnx();
      return true;
    } catch {
      return false;
    }
  }
}

