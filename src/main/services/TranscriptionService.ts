/**
 * 转写服务
 * 处理音频文件的转写、存储和管理
 */
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { app } from 'electron';
import { spawn } from 'child_process';
import type { TranscriptionDocument, TranscriptionProgress, SubtitleTrack } from '../../shared/types';
import { RecognitionService } from './RecognitionService';
import { OllamaService } from './OllamaService';
import { SettingsService } from './SettingsService';

// 支持的音频格式
const SUPPORTED_AUDIO_FORMATS = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.webm', '.aac'];

// 支持的视频格式（将提取音频进行识别）
const SUPPORTED_VIDEO_FORMATS = ['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.3gp'];

// 所有支持的媒体格式
const SUPPORTED_MEDIA_FORMATS = [...SUPPORTED_AUDIO_FORMATS, ...SUPPORTED_VIDEO_FORMATS];

/**
 * 获取 ffmpeg 可执行文件路径
 * 在打包后的应用中，需要处理 asar 路径
 */
function getFfmpegPath(): string {
  // 尝试从 ffmpeg-static 获取路径
  let ffmpeg: string | null = null;
  
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    ffmpeg = require('ffmpeg-static');
    console.log('[TranscriptionService] ffmpeg-static path:', ffmpeg);
  } catch (e) {
    console.error('[TranscriptionService] Failed to load ffmpeg-static:', e);
  }
  
  if (!ffmpeg) {
    throw new Error('ffmpeg-static 路径为空，请重新安装应用');
  }
  
  // 在打包的应用中，ffmpeg-static 的路径可能在 asar 中
  // 需要替换为 app.asar.unpacked 路径
  if (ffmpeg.includes('app.asar')) {
    ffmpeg = ffmpeg.replace('app.asar', 'app.asar.unpacked');
    console.log('[TranscriptionService] Unpacked ffmpeg path:', ffmpeg);
  }
  
  // 检查文件是否存在
  if (!fs.existsSync(ffmpeg)) {
    console.error('[TranscriptionService] FFmpeg binary not found at:', ffmpeg);
    
    // 尝试列出目录内容以便调试
    const dir = path.dirname(ffmpeg);
    if (fs.existsSync(dir)) {
      console.log('[TranscriptionService] Directory contents:', fs.readdirSync(dir));
    } else {
      console.log('[TranscriptionService] Directory does not exist:', dir);
    }
    
    throw new Error(`FFmpeg 二进制文件不存在: ${ffmpeg}`);
  }
  
  console.log('[TranscriptionService] Using ffmpeg at:', ffmpeg);
  return ffmpeg;
}

/**
 * 将音频/视频文件转换为 WAV 格式
 * 使用内置的 ffmpeg-static 二进制文件，无需用户安装 ffmpeg
 * 
 * @param inputPath 输入文件路径（音频或视频）
 * @param outputPath 输出 WAV 文件路径
 * @param onProgress 进度回调（可选）
 */
async function convertToWav(
  inputPath: string, 
  outputPath: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const ffmpeg = getFfmpegPath();
  
  if (!ffmpeg || !fs.existsSync(ffmpeg)) {
    throw new Error('内置 FFmpeg 不可用，请重新安装应用');
  }

  return new Promise((resolve, reject) => {
    const ffmpegProcess = spawn(ffmpeg, [
      '-i', inputPath,           // 输入文件
      '-vn',                     // 忽略视频流（仅提取音频）
      '-acodec', 'pcm_s16le',   // 16位PCM编码
      '-ar', '16000',           // 采样率16kHz
      '-ac', '1',               // 单声道
      '-y',                     // 覆盖输出文件
      outputPath                // 输出文件
    ]);

    let stderr = '';
    let duration = 0;

    ffmpegProcess.stderr?.on('data', (data) => {
      const output = data.toString();
      stderr += output;
      
      // 解析总时长
      const durationMatch = output.match(/Duration: (\d{2}):(\d{2}):(\d{2})/);
      if (durationMatch) {
        duration = parseInt(durationMatch[1]) * 3600 + 
                   parseInt(durationMatch[2]) * 60 + 
                   parseInt(durationMatch[3]);
      }
      
      // 解析当前进度
      const timeMatch = output.match(/time=(\d{2}):(\d{2}):(\d{2})/);
      if (timeMatch && duration > 0 && onProgress) {
        const currentTime = parseInt(timeMatch[1]) * 3600 + 
                           parseInt(timeMatch[2]) * 60 + 
                           parseInt(timeMatch[3]);
        const percent = Math.min(100, Math.round((currentTime / duration) * 100));
        onProgress(percent);
      }
    });

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        onProgress?.(100);
        resolve();
      } else {
        console.error('[TranscriptionService] FFmpeg stderr:', stderr);
        reject(new Error(`FFmpeg 转换失败 (code ${code})`));
      }
    });

    ffmpegProcess.on('error', (error) => {
      reject(new Error(`FFmpeg 执行错误: ${error.message}`));
    });
  });
}

/**
 * 检查文件是否为视频格式
 */
function isVideoFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_VIDEO_FORMATS.includes(ext);
}

export class TranscriptionService {
  private static instance: TranscriptionService;
  private documents: Map<string, TranscriptionDocument> = new Map();
  private recognitionService: RecognitionService | null = null;
  private ollamaService: OllamaService;
  private settingsService: SettingsService;
  private progressCallback: ((progress: TranscriptionProgress) => void) | null = null;
  private completeCallback: ((doc: TranscriptionDocument) => void) | null = null;
  private storageDir: string;

  private constructor() {
    this.ollamaService = OllamaService.getInstance();
    this.settingsService = SettingsService.getInstance();
    this.storageDir = path.join(app.getPath('userData'), 'transcriptions');
    this.ensureStorageDir();
    this.loadDocuments();
  }

  static getInstance(): TranscriptionService {
    if (!TranscriptionService.instance) {
      TranscriptionService.instance = new TranscriptionService();
    }
    return TranscriptionService.instance;
  }

  /**
   * 设置识别服务（延迟注入避免循环依赖）
   */
  setRecognitionService(service: RecognitionService): void {
    this.recognitionService = service;
  }

  /**
   * 设置进度回调
   */
  setProgressCallback(callback: (progress: TranscriptionProgress) => void): void {
    this.progressCallback = callback;
  }

  /**
   * 设置完成回调
   */
  setCompleteCallback(callback: (doc: TranscriptionDocument) => void): void {
    this.completeCallback = callback;
  }

  /**
   * 确保存储目录存在
   */
  private ensureStorageDir(): void {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  /**
   * 加载已保存的文档
   */
  private loadDocuments(): void {
    const indexPath = path.join(this.storageDir, 'index.json');
    if (fs.existsSync(indexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        for (const doc of data) {
          this.documents.set(doc.id, doc);
        }
      } catch (error) {
        console.error('[TranscriptionService] Failed to load documents:', error);
      }
    }
  }

  /**
   * 保存文档索引
   */
  private saveDocuments(): void {
    const indexPath = path.join(this.storageDir, 'index.json');
    const data = Array.from(this.documents.values());
    fs.writeFileSync(indexPath, JSON.stringify(data, null, 2));
  }

  /**
   * 验证媒体文件格式（音频或视频）
   */
  isValidMediaFile(filePath: string): boolean {
    const ext = path.extname(filePath).toLowerCase();
    return SUPPORTED_MEDIA_FORMATS.includes(ext);
  }

  /**
   * 验证音频文件格式（向后兼容）
   */
  isValidAudioFile(filePath: string): boolean {
    return this.isValidMediaFile(filePath);
  }

  /**
   * 获取支持的文件格式列表
   */
  getSupportedFormats(): { audio: string[]; video: string[]; all: string[] } {
    return {
      audio: SUPPORTED_AUDIO_FORMATS,
      video: SUPPORTED_VIDEO_FORMATS,
      all: SUPPORTED_MEDIA_FORMATS,
    };
  }

  /**
   * 转写媒体文件（音频或视频）
   */
  async transcribeFile(filePath: string): Promise<TranscriptionDocument> {
    // 验证文件
    if (!fs.existsSync(filePath)) {
      throw new Error('文件不存在');
    }

    if (!this.isValidMediaFile(filePath)) {
      throw new Error(`不支持的文件格式。支持的格式: ${SUPPORTED_MEDIA_FORMATS.join(', ')}`);
    }

    // 生成日期目录 YYYYMMDD
    const now = new Date();
    const dateDir = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const targetDir = path.join(this.storageDir, dateDir);
    
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // 复制文件到管理目录
    const ext = path.extname(filePath).toLowerCase();
    const originalName = path.basename(filePath, ext);
    // 使用 uuid 防止重名
    const baseFileName = `${originalName}_${uuidv4().slice(0, 8)}`;
    
    // 判断是否为视频文件
    const isVideo = isVideoFile(filePath);

    // 创建文档（先创建，以便显示进度）
    const id = uuidv4();
    const doc: TranscriptionDocument = {
      id,
      audioPath: '', // 稍后填充
      audioName: path.basename(filePath), // 保留原始显示名称
      originalMediaPath: undefined, // 稍后填充
      mediaType: isVideo ? 'video' : 'audio',
      text: '',
      originalText: '',
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.documents.set(id, doc);
    this.saveDocuments();

    let finalAudioPath: string;
    let originalMediaPath: string | undefined;

    try {
      if (ext === '.wav') {
        // WAV 文件直接复制
        const newFileName = `${baseFileName}.wav`;
        finalAudioPath = path.join(targetDir, newFileName);
        fs.copyFileSync(filePath, finalAudioPath);
        // WAV 音频文件，originalMediaPath 与 audioPath 相同
        originalMediaPath = finalAudioPath;
      } else {
        // 非 WAV 文件需要使用内置 ffmpeg 转换
        // 先复制原始文件（保留原始媒体文件用于播放）
        const originalFileName = `${baseFileName}${ext}`;
        const originalPath = path.join(targetDir, originalFileName);
        fs.copyFileSync(filePath, originalPath);
        
        // 保存原始媒体文件路径（视频或非 WAV 音频）
        originalMediaPath = originalPath;

        // 转换为 WAV（使用内置 ffmpeg-static）
        const wavFileName = `${baseFileName}.wav`;
        finalAudioPath = path.join(targetDir, wavFileName);

        const convertMessage = isVideo ? '正在从视频中提取音频...' : '正在转换音频格式...';
        console.log(`[TranscriptionService] ${convertMessage}: ${originalPath} -> ${finalAudioPath}`);

        // 通知转换进度
        this.notifyProgress({
          documentId: doc.id,
          progress: 2,
          status: 'transcribing',
          message: convertMessage,
        });

        await convertToWav(originalPath, finalAudioPath, (percent) => {
          // 转换阶段占 0-5%
          const progress = Math.round(percent * 0.05);
          this.notifyProgress({
            documentId: doc.id,
            progress,
            status: 'transcribing',
            message: `${convertMessage} ${percent}%`,
          });
        });

        console.log(`[TranscriptionService] Conversion completed`);
      }

      // 更新文档的音频路径和原始媒体路径
      doc.audioPath = finalAudioPath;
      doc.originalMediaPath = originalMediaPath;
      this.saveDocuments();

      // 开始转写（异步执行，不阻塞返回）
      this.startTranscription(doc);

      return doc;
    } catch (error) {
      // 转换失败，更新文档状态
      doc.status = 'error';
      doc.errorMessage = error instanceof Error ? error.message : '文件转换失败';
      doc.updatedAt = Date.now();
      this.saveDocuments();

      this.notifyProgress({
        documentId: doc.id,
        progress: 0,
        status: 'error',
        message: doc.errorMessage,
      });

      throw error;
    }
  }

  /**
   * 执行转写
   */
  private async startTranscription(doc: TranscriptionDocument): Promise<void> {
    try {
      // 更新状态
      doc.status = 'transcribing';
      doc.updatedAt = Date.now();
      this.saveDocuments();

      // 通知进度
      this.notifyProgress({
        documentId: doc.id,
        progress: 5,
        status: 'transcribing',
        message: '准备识别...',
      });

      // 调用识别服务
      if (!this.recognitionService) {
        throw new Error('识别服务未初始化');
      }

      // 使用识别服务转写文件，传递进度回调
      const result = await this.recognitionService.transcribeFile(doc.audioPath, (recognitionProgress) => {
        // 将识别进度映射到 5-95 的范围
        let progress = 5;
        let message = recognitionProgress.message || '正在识别...';
        
        if (recognitionProgress.stage === 'loading') {
          // 加载阶段：5-15
          progress = 5 + Math.round(recognitionProgress.current / recognitionProgress.total * 10);
        } else if (recognitionProgress.stage === 'recognizing') {
          // 识别阶段：15-95
          progress = 15 + Math.round(recognitionProgress.current / recognitionProgress.total * 80);
        } else if (recognitionProgress.stage === 'complete') {
          progress = 95;
        }

        this.notifyProgress({
          documentId: doc.id,
          progress,
          status: 'transcribing',
          text: recognitionProgress.text,
          message,
        });
      });

      // 更新文档
      doc.text = result.text;
      doc.originalText = result.text;
      doc.duration = result.duration;
      
      // 保存字幕数据（如果有）
      if (result.subtitles) {
        doc.subtitles = result.subtitles;
      }
      
      doc.status = 'completed';
      doc.updatedAt = Date.now();
      this.saveDocuments();

      // 通知完成
      this.notifyProgress({
        documentId: doc.id,
        progress: 100,
        status: 'completed',
        text: result.text,
        message: '识别完成',
      });

      if (this.completeCallback) {
        this.completeCallback(doc);
      }
    } catch (error) {
      console.error('[TranscriptionService] Transcription failed:', error);
      doc.status = 'error';
      doc.errorMessage = error instanceof Error ? error.message : '转写失败';
      doc.updatedAt = Date.now();
      this.saveDocuments();

      this.notifyProgress({
        documentId: doc.id,
        progress: 0,
        status: 'error',
        message: doc.errorMessage,
      });
    }
  }

  /**
   * 通知进度
   */
  private notifyProgress(progress: TranscriptionProgress): void {
    if (this.progressCallback) {
      this.progressCallback(progress);
    }
  }

  /**
   * 获取文档
   */
  getDocument(id: string): TranscriptionDocument | null {
    return this.documents.get(id) || null;
  }

  /**
   * 获取所有文档
   */
  getAllDocuments(): TranscriptionDocument[] {
    return Array.from(this.documents.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * 分页获取文档
   */
  listDocuments(offset: number = 0, limit: number = 20): { items: TranscriptionDocument[]; total: number } {
    const all = this.getAllDocuments();
    return {
      items: all.slice(offset, offset + limit),
      total: all.length
    };
  }

  /**
   * 更新文档文本
   */
  updateDocument(id: string, text: string): void {
    const doc = this.documents.get(id);
    if (doc) {
      doc.text = text;
      doc.updatedAt = Date.now();
      this.saveDocuments();
    }
  }

  /**
   * 添加录音记录（来自实时录音识别）
   */
  addRecordingDocument(audioPath: string, text: string, duration: number): TranscriptionDocument {
    const id = uuidv4();
    const doc: TranscriptionDocument = {
      id,
      audioPath,
      audioName: path.basename(audioPath),
      text,
      originalText: text,
      status: 'completed',
      duration,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.documents.set(id, doc);
    this.saveDocuments();
    
    return doc;
  }

  /**
   * 删除文档
   */
  deleteDocument(id: string): void {
    this.documents.delete(id);
    this.saveDocuments();
  }

  /**
   * AI 校对
   */
  async aiProofread(text: string): Promise<string> {
    const settings = this.settingsService.getSettings();
    if (!settings.ai.enabled) {
      throw new Error('AI 功能未启用，请在设置中配置 Ollama');
    }

    const prompt = `你是一个专业的文字校对助手。请校对以下文本，修正其中的错别字、语法错误和标点符号问题。
只输出校对后的文本，不要添加任何解释或说明。

原文：
${text}

校对后的文本：`;

    // 为文本处理设置更长的超时时间（30秒）
    const result = await this.ollamaService.generate(prompt, 30000);
    return result.trim();
  }

  /**
   * AI 美化
   */
  async aiBeautify(text: string): Promise<string> {
    const settings = this.settingsService.getSettings();
    if (!settings.ai.enabled) {
      throw new Error('AI 功能未启用，请在设置中配置 Ollama');
    }

    const prompt = `你是一个专业的文字编辑。请美化以下文本，使其更加通顺、优雅、专业。
保持原文的核心意思不变，但可以：
- 优化句子结构
- 使用更恰当的词汇
- 添加适当的段落分隔
- 改善整体可读性

只输出美化后的文本，不要添加任何解释或说明。

原文：
${text}

美化后的文本：`;

    // 为文本美化设置更长的超时时间（45秒）
    const result = await this.ollamaService.generate(prompt, 45000);
    return result.trim();
  }

  /**
   * AI 格式化
   * 智能添加标点符号、分段、修正错别字
   */
  async aiFormat(text: string): Promise<string> {
    const settings = this.settingsService.getSettings();
    if (!settings.ai.enabled) {
      throw new Error('AI 功能未启用，请在设置中配置 Ollama');
    }

    const prompt = `你是一个专业的文字整理助手。请对以下语音转写文本进行格式化处理：

1. 添加正确的标点符号（句号、逗号、问号、感叹号等）
2. 合理分段，让文本更易阅读
3. 修正明显的错别字和语法错误
4. 去除口语化的语气词（如"嗯"、"那个"、"就是说"等）
5. 保持原文的核心内容和意思不变

只输出格式化后的文本，不要添加任何解释或说明。

原文：
${text}

格式化后的文本：`;

    // 为文本格式化设置更长的超时时间（40秒）
    const result = await this.ollamaService.generate(prompt, 40000);
    return result.trim();
  }

  /**
   * AI 摘要
   * 生成文本的简要摘要
   */
  async aiSummarize(text: string): Promise<string> {
    const settings = this.settingsService.getSettings();
    if (!settings.ai.enabled) {
      throw new Error('AI 功能未启用，请在设置中配置 Ollama');
    }

    const prompt = `你是一个专业的文字摘要助手。请为以下文本生成一个简明扼要的摘要：

要求：
1. 摘要应该概括文本的主要内容和关键信息
2. 长度控制在原文的 1/5 左右
3. 使用清晰、简洁的语言
4. 如果文本包含多个主题，请分点列出

只输出摘要内容，不要添加任何解释或说明。

原文：
${text}

摘要：`;

    // 为摘要生成设置更长的超时时间（60秒），因为摘要生成需要更多处理时间
    const result = await this.ollamaService.generate(prompt, 60000);
    return result.trim();
  }

  /**
   * 导出文档（内部使用，导出到默认目录）
   */
  async exportDocument(id: string, format: 'txt' | 'md' | 'docx'): Promise<string> {
    const doc = this.documents.get(id);
    if (!doc) {
      throw new Error('文档不存在');
    }

    const exportDir = path.join(this.storageDir, 'exports');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    const baseName = doc.audioName.replace(/\.[^.]+$/, '');
    const ext = format === 'docx' ? 'txt' : format;
    const exportPath = path.join(exportDir, `${baseName}.${ext}`);
    
    return this.exportDocumentToPath(id, format, exportPath);
  }

  /**
   * 导出文档到指定路径
   */
  async exportDocumentToPath(id: string, format: 'txt' | 'md' | 'docx', exportPath: string): Promise<string> {
    const doc = this.documents.get(id);
    if (!doc) {
      throw new Error('文档不存在');
    }

    let content: string;

    switch (format) {
      case 'txt':
        content = doc.text;
        break;

      case 'md':
        content = `# ${doc.audioName}\n\n${doc.text}\n\n---\n\n*转写时间: ${new Date(doc.createdAt).toLocaleString()}*`;
        break;

      case 'docx':
        // 简单实现：创建一个包含文本的 txt 文件（完整 docx 需要额外库）
        content = doc.text;
        break;

      default:
        throw new Error('不支持的导出格式');
    }

    fs.writeFileSync(exportPath, content, 'utf-8');
    return exportPath;
  }
}

