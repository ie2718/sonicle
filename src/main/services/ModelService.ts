/**
 * 模型管理服务
 * 负责语音识别模型的下载、管理和状态追踪
 * 
 * 使用 ONNX 模型，通过 sherpa-onnx 实现
 */
import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import https from 'https';
import http from 'http';
import { createWriteStream } from 'fs';
import { EventEmitter } from 'events';
import { spawn, ChildProcess } from 'child_process';

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  size: string;
  /** 模型 ID 或下载 URL */
  modelId: string;
  /** 模型来源 */
  source: 'onnx';
  /** 下载 URL */
  downloadUrl?: string;
  /** 解压后的目录名 */
  extractedName?: string;
  /** 模型类型 */
  type?: 'sensevoice' | 'whisper' | 'paraformer';
  /** 支持的语言 */
  languages?: string[];
}

export interface DownloadProgress {
  modelId: string;
  downloaded: number;
  total: number;
  percent: number;
  speed: number;
}

export type ModelStatus = 'not_downloaded' | 'downloading' | 'extracting' | 'downloaded' | 'error';

export interface ModelState {
  status: ModelStatus;
  progress?: DownloadProgress;
  error?: string;
  localPath?: string;
}

// 可用模型列表 - ONNX 模型
export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: 'sensevoice-onnx',
    name: 'SenseVoice ONNX',
    description: '阿里达摩院 SenseVoice 模型 ONNX 版本，支持中英日韩粤五种语言',
    size: '~450MB',
    modelId: 'sherpa-onnx-sense-voice',
    source: 'onnx',
    downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2',
    extractedName: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17',
    type: 'sensevoice',
    languages: ['zh', 'en', 'ja', 'ko', 'yue'],
  },
  {
    id: 'whisper-tiny-onnx',
    name: 'Whisper Tiny',
    description: 'OpenAI Whisper Tiny 模型，轻量快速，适合实时转写',
    size: '~260MB',
    modelId: 'sherpa-onnx-whisper-tiny',
    source: 'onnx',
    downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.tar.bz2',
    extractedName: 'sherpa-onnx-whisper-tiny',
    type: 'whisper',
    languages: ['zh', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'ru'],
  },
  {
    id: 'whisper-base-onnx',
    name: 'Whisper Base',
    description: 'OpenAI Whisper Base 模型，平衡速度与精度',
    size: '~150MB',
    modelId: 'sherpa-onnx-whisper-base',
    source: 'onnx',
    downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.tar.bz2',
    extractedName: 'sherpa-onnx-whisper-base',
    type: 'whisper',
    languages: ['zh', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'ru'],
  },
  {
    id: 'whisper-small-onnx',
    name: 'Whisper Small',
    description: 'OpenAI Whisper Small 模型，精度更高，支持多语言',
    size: '~500MB',
    modelId: 'sherpa-onnx-whisper-small',
    source: 'onnx',
    downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2',
    extractedName: 'sherpa-onnx-whisper-small',
    type: 'whisper',
    languages: ['zh', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'ru'],
  },
  {
    id: 'whisper-medium-onnx',
    name: 'Whisper Medium',
    description: 'OpenAI Whisper Medium 模型，高精度多语言识别（需要较多内存）',
    size: '~1.5GB',
    modelId: 'sherpa-onnx-whisper-medium',
    source: 'onnx',
    downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-medium.tar.bz2',
    extractedName: 'sherpa-onnx-whisper-medium',
    type: 'whisper',
    languages: ['zh', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'ru'],
  },
];

export class ModelService extends EventEmitter {
  private static instance: ModelService;
  private modelsDir: string;
  private modelStates: Map<string, ModelState> = new Map();
  private downloadProcesses: Map<string, ChildProcess> = new Map();

  private constructor() {
    super();
    this.modelsDir = path.join(app.getPath('userData'), 'models');
    this.ensureModelsDir();
    this.initModelStates();
  }

  static getInstance(): ModelService {
    if (!ModelService.instance) {
      ModelService.instance = new ModelService();
    }
    return ModelService.instance;
  }

  private ensureModelsDir(): void {
    if (!fs.existsSync(this.modelsDir)) {
      fs.mkdirSync(this.modelsDir, { recursive: true });
    }
  }

  private initModelStates(): void {
    for (const model of AVAILABLE_MODELS) {
      const modelPath = this.getModelPath(model.id);
      if (this.isModelDownloaded(model, modelPath)) {
        this.modelStates.set(model.id, {
          status: 'downloaded',
          localPath: modelPath,
        });
      } else {
        this.modelStates.set(model.id, {
          status: 'not_downloaded',
        });
      }
    }
  }

  private isModelDownloaded(model: ModelInfo, modelPath: string): boolean {
    // ONNX 模型检查
    if (model.extractedName) {
      const modelDir = path.join(modelPath, model.extractedName);
      
      // Whisper 模型检查 - 使用 encoder/decoder 结构
      if (model.type === 'whisper') {
        const encoderFile = path.join(modelDir, 'tiny-encoder.onnx');
        const decoderFile = path.join(modelDir, 'tiny-decoder.onnx');
        const tokensFile = path.join(modelDir, 'tiny-tokens.txt');
        // 也检查通用命名
        const encoderAlt = path.join(modelDir, `${model.extractedName.replace('sherpa-onnx-whisper-', '')}-encoder.onnx`);
        const decoderAlt = path.join(modelDir, `${model.extractedName.replace('sherpa-onnx-whisper-', '')}-decoder.onnx`);
        const tokensAlt = path.join(modelDir, `${model.extractedName.replace('sherpa-onnx-whisper-', '')}-tokens.txt`);
        
        return (fs.existsSync(encoderFile) && fs.existsSync(decoderFile) && fs.existsSync(tokensFile)) ||
               (fs.existsSync(encoderAlt) && fs.existsSync(decoderAlt) && fs.existsSync(tokensAlt));
      }
      
      // SenseVoice 模型检查 - 使用 model.onnx
      const modelFile = path.join(modelDir, 'model.onnx');
      const tokensFile = path.join(modelDir, 'tokens.txt');
      return fs.existsSync(modelFile) && fs.existsSync(tokensFile);
    }
    return false;
  }

  getModelPath(modelId: string): string {
    return path.join(this.modelsDir, modelId);
  }

  getModelState(modelId: string): ModelState {
    return this.modelStates.get(modelId) || { status: 'not_downloaded' };
  }

  getAllModels(): Array<ModelInfo & { state: ModelState }> {
    return AVAILABLE_MODELS.map((model) => ({
      ...model,
      state: this.getModelState(model.id),
    }));
  }

  /**
   * 下载模型
   */
  async downloadModel(modelId: string): Promise<void> {
    const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (!model) {
      throw new Error(`Model not found: ${modelId}`);
    }

    const modelPath = this.getModelPath(modelId);

    // 更新状态
    this.modelStates.set(modelId, {
      status: 'downloading',
      progress: {
        modelId,
        downloaded: 0,
        total: 0,
        percent: 0,
        speed: 0,
      },
    });
    this.emit('model-state-changed', modelId, this.modelStates.get(modelId));

    try {
      // 确保目录存在
      if (!fs.existsSync(modelPath)) {
        fs.mkdirSync(modelPath, { recursive: true });
      }

      // 下载 ONNX 模型
      await this.downloadOnnxModel(model, modelPath);

      // 下载完成
      this.modelStates.set(modelId, {
        status: 'downloaded',
        localPath: modelPath,
      });
      this.emit('model-state-changed', modelId, this.modelStates.get(modelId));
      this.emit('model-downloaded', modelId);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.modelStates.set(modelId, {
        status: 'error',
        error: errorMessage,
      });
      this.emit('model-state-changed', modelId, this.modelStates.get(modelId));
      throw error;
    }
  }

  /**
   * 下载 ONNX 模型
   */
  private async downloadOnnxModel(model: ModelInfo, targetPath: string): Promise<void> {
    if (!model.downloadUrl) {
      throw new Error('ONNX model download URL not specified');
    }

    const archivePath = path.join(targetPath, 'model.tar.bz2');

    // 下载压缩包
    await this.downloadFile(model.downloadUrl, archivePath, (progress) => {
      const state = this.modelStates.get(model.id);
      if (state && state.progress) {
        state.progress.percent = progress;
        this.emit('model-state-changed', model.id, state);
      }
    });

    // 更新状态为解压中
    this.modelStates.set(model.id, {
      status: 'extracting',
      progress: {
        modelId: model.id,
        downloaded: 0,
        total: 0,
        percent: 0,
        speed: 0,
        },
      });
    this.emit('model-state-changed', model.id, this.modelStates.get(model.id));

    // 解压
    await this.extractTarBz2(archivePath, targetPath);

    // 清理压缩包
    if (fs.existsSync(archivePath)) {
      fs.unlinkSync(archivePath);
    }

    console.log(`[ModelService] ONNX model downloaded: ${model.id}`);
  }

  /**
   * 下载文件
   */
  private downloadFile(
    url: string,
    destPath: string,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      console.log('[ModelService] Downloading:', url);

      const makeRequest = (currentUrl: string, redirectCount = 0) => {
        if (redirectCount > 10) {
          reject(new Error('Too many redirects'));
          return;
        }

        const protocol = currentUrl.startsWith('https') ? https : http;

        protocol.get(currentUrl, (response) => {
          // 处理重定向
          if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 307) {
            const redirectUrl = response.headers.location;
            if (redirectUrl) {
              console.log('[ModelService] Redirecting to:', redirectUrl);
              makeRequest(redirectUrl, redirectCount + 1);
              return;
            }
          }

          if (response.statusCode !== 200) {
            reject(new Error(`Download failed with status ${response.statusCode}`));
            return;
          }

          const totalSize = parseInt(response.headers['content-length'] || '0', 10);
          let downloadedSize = 0;

          const fileStream = createWriteStream(destPath);

          response.on('data', (chunk: Buffer) => {
            downloadedSize += chunk.length;
            if (totalSize > 0 && onProgress) {
              const progress = Math.round((downloadedSize / totalSize) * 100);
              onProgress(progress);
            }
          });

          response.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close();
            console.log('[ModelService] Download complete');
            resolve();
          });

          fileStream.on('error', (err) => {
            fs.unlink(destPath, () => {});
            reject(err);
          });
        }).on('error', reject);
      };

      makeRequest(url);
    });
  }

  /**
   * 解压 tar.bz2 文件
   */
  private extractTarBz2(archivePath: string, destDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      console.log('[ModelService] Extracting:', archivePath);

      // 使用系统 tar 命令解压
      const tar = spawn('tar', ['-xjf', archivePath, '-C', destDir], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      tar.on('close', (code) => {
        if (code === 0) {
          console.log('[ModelService] Extraction complete');
          resolve();
        } else {
          reject(new Error(`tar extraction failed with code ${code}`));
        }
      });

      tar.on('error', reject);
    });
  }

  /**
   * 取消下载
   */
  cancelDownload(modelId: string): void {
    const proc = this.downloadProcesses.get(modelId);
    if (proc) {
      proc.kill();
      this.downloadProcesses.delete(modelId);
    }

    this.modelStates.set(modelId, { status: 'not_downloaded' });
    this.emit('model-state-changed', modelId, this.modelStates.get(modelId));
  }

  /**
   * 删除模型
   */
  async deleteModel(modelId: string): Promise<void> {
    const modelPath = this.getModelPath(modelId);

    if (fs.existsSync(modelPath)) {
      fs.rmSync(modelPath, { recursive: true, force: true });
    }

    this.modelStates.set(modelId, { status: 'not_downloaded' });
    this.emit('model-state-changed', modelId, this.modelStates.get(modelId));
  }

  getModelsDirectory(): string {
    return this.modelsDir;
  }
}
