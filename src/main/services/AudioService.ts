/**
 * 音频服务
 * 负责麦克风录音和音频处理
 * 
 * 使用内置的 ffmpeg-static 进行录音，无需用户安装额外依赖
 */
import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import { spawn, ChildProcess, execSync } from 'child_process';
import { EventEmitter } from 'events';

/**
 * 获取 ffmpeg 可执行文件路径
 * 在打包后的应用中，需要处理 asar 路径
 */
function getFfmpegPath(): string | null {
  // 尝试从 ffmpeg-static 获取路径
  let ffmpeg: string | null = null;
  
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    ffmpeg = require('ffmpeg-static');
    console.log('[AudioService] ffmpeg-static path:', ffmpeg);
  } catch (e) {
    console.error('[AudioService] Failed to load ffmpeg-static:', e);
    return null;
  }
  
  if (!ffmpeg) {
    console.error('[AudioService] ffmpeg-static path is null');
    return null;
  }
  
  // 在打包的应用中，ffmpeg-static 的路径可能在 asar 中
  // 需要替换为 app.asar.unpacked 路径
  if (ffmpeg.includes('app.asar')) {
    ffmpeg = ffmpeg.replace('app.asar', 'app.asar.unpacked');
    console.log('[AudioService] Unpacked ffmpeg path:', ffmpeg);
  }
  
  // 检查文件是否存在
  if (!fs.existsSync(ffmpeg)) {
    console.error('[AudioService] FFmpeg binary not found at:', ffmpeg);
    
    // 尝试列出目录内容以便调试
    const dir = path.dirname(ffmpeg);
    if (fs.existsSync(dir)) {
      console.log('[AudioService] Directory contents:', fs.readdirSync(dir));
    } else {
      console.log('[AudioService] Directory does not exist:', dir);
    }
    
    return null;
  }
  
  console.log('[AudioService] Using ffmpeg at:', ffmpeg);
  return ffmpeg;
}

export class AudioService extends EventEmitter {
  private static instance: AudioService;
  private recordProcess: ChildProcess | null = null;
  private isRecording: boolean = false;
  private audioDir: string;
  private currentAudioPath: string | null = null;

  private constructor() {
    super();
    this.audioDir = path.join(app.getPath('userData'), 'audio');
    this.ensureAudioDir();
  }

  static getInstance(): AudioService {
    if (!AudioService.instance) {
      AudioService.instance = new AudioService();
    }
    return AudioService.instance;
  }

  private ensureAudioDir(): void {
    if (!fs.existsSync(this.audioDir)) {
      fs.mkdirSync(this.audioDir, { recursive: true });
    }
  }

  /**
   * 获取录音命令配置
   * 使用内置的 ffmpeg-static，无需用户安装额外依赖
   */
  private getRecordingCommand(): { cmd: string; args: string[]; audioPath: string } | null {
    const timestamp = Date.now();
    const audioPath = path.join(this.audioDir, `recording_${timestamp}.wav`);

    // 优先使用内置的 ffmpeg-static
    const ffmpegPath = getFfmpegPath();
    
    if (ffmpegPath) {
      if (process.platform === 'darwin') {
        // macOS: 使用 avfoundation 音频输入
        return {
          cmd: ffmpegPath,
          args: ['-f', 'avfoundation', '-i', ':0', '-ar', '16000', '-ac', '1', '-acodec', 'pcm_s16le', '-y', audioPath],
          audioPath,
        };
      } else if (process.platform === 'win32') {
        // Windows: 使用 dshow 音频输入
        // 注意：需要先列出设备找到正确的音频设备名称
        return {
          cmd: ffmpegPath,
          args: ['-f', 'dshow', '-i', 'audio=Microphone', '-ar', '16000', '-ac', '1', '-acodec', 'pcm_s16le', '-y', audioPath],
          audioPath,
        };
      } else {
        // Linux: 使用 alsa 或 pulse 音频输入
        return {
          cmd: ffmpegPath,
          args: ['-f', 'pulse', '-i', 'default', '-ar', '16000', '-ac', '1', '-acodec', 'pcm_s16le', '-y', audioPath],
          audioPath,
        };
      }
    }

    // 如果内置 ffmpeg 不可用，回退到系统工具
    console.warn('[AudioService] Built-in ffmpeg not available, trying system tools...');

    if (process.platform === 'darwin') {
      // macOS: 优先使用 sox，其次系统 ffmpeg
      try {
        execSync('which sox', { stdio: 'ignore' });
        return {
          cmd: 'sox',
          args: ['-d', '-r', '16000', '-c', '1', '-b', '16', audioPath],
          audioPath,
        };
      } catch {
        try {
          execSync('which ffmpeg', { stdio: 'ignore' });
          return {
            cmd: 'ffmpeg',
            args: ['-f', 'avfoundation', '-i', ':0', '-ar', '16000', '-ac', '1', '-y', audioPath],
            audioPath,
          };
        } catch {
          console.error('[AudioService] No recording tool found');
          return null;
        }
      }
    } else if (process.platform === 'win32') {
      // Windows: 使用系统 ffmpeg
      try {
        execSync('where ffmpeg', { stdio: 'ignore' });
        return {
          cmd: 'ffmpeg',
          args: ['-f', 'dshow', '-i', 'audio=Microphone', '-ar', '16000', '-ac', '1', '-y', audioPath],
          audioPath,
        };
      } catch {
        console.error('[AudioService] No recording tool found');
        return null;
      }
    } else {
      // Linux: 使用系统 ffmpeg 或 arecord
      try {
        execSync('which ffmpeg', { stdio: 'ignore' });
        return {
          cmd: 'ffmpeg',
          args: ['-f', 'alsa', '-i', 'default', '-ar', '16000', '-ac', '1', '-y', audioPath],
          audioPath,
        };
      } catch {
        try {
          execSync('which arecord', { stdio: 'ignore' });
          return {
            cmd: 'arecord',
            args: ['-f', 'S16_LE', '-r', '16000', '-c', '1', audioPath],
            audioPath,
          };
        } catch {
          console.error('[AudioService] No recording tool found');
          return null;
        }
      }
    }
  }

  /**
   * 开始录音
   */
  async startRecording(): Promise<string> {
    // 如果正在录音，先取消
    if (this.isRecording || this.recordProcess) {
      console.log('[AudioService] Cancelling previous recording...');
      this.cancelRecording();
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const recordConfig = this.getRecordingCommand();
    if (!recordConfig) {
      throw new Error('No recording tool available. Please install sox or ffmpeg.');
    }

    const { cmd, args, audioPath } = recordConfig;
    this.currentAudioPath = audioPath;
    this.isRecording = true;
    
    console.log('[AudioService] Starting recording with:', cmd, args.join(' '));

    return new Promise((resolve, reject) => {
      this.recordProcess = spawn(cmd, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let resolved = false;

      this.recordProcess.stdout?.on('data', (data: Buffer) => {
        const output = data.toString().trim();
        if (output) {
        console.log('[AudioService] stdout:', output);
        }
      });

      this.recordProcess.stderr?.on('data', (data: Buffer) => {
        const errMsg = data.toString();
        // ffmpeg 输出进度信息到 stderr，这不是错误
        if (!errMsg.includes('size=') && !errMsg.includes('time=')) {
          console.log('[AudioService] stderr:', errMsg);
        }
      });

      this.recordProcess.on('error', (error) => {
        this.isRecording = false;
        this.recordProcess = null;
        if (!resolved) {
          resolved = true;
          reject(error);
        }
      });

      this.recordProcess.on('close', (code) => {
        // 进程结束时重置状态
        if (code !== 0 && code !== null) {
          console.log('[AudioService] Recording process exited with code:', code);
        }
      });

      // 录音已开始
      this.emit('recording-started');
      resolve(audioPath);
    });
  }

  /**
   * 停止录音
   */
  async stopRecording(): Promise<{ path: string; duration: number } | null> {
    if (!this.isRecording || !this.recordProcess) {
      return null;
    }

    const audioPath = this.currentAudioPath;
    const proc = this.recordProcess;

    return new Promise((resolve) => {
      proc.on('close', () => {
        this.isRecording = false;
        this.recordProcess = null;
        this.currentAudioPath = null;

        // 检查文件是否存在并获取时长
        if (audioPath && fs.existsSync(audioPath)) {
          const stats = fs.statSync(audioPath);
          // 估算时长：16000 采样率 * 2 字节 * 1 通道 = 32000 字节/秒
          const duration = stats.size / 32000;
          console.log('[AudioService] Recording saved:', audioPath, 'duration:', duration);
          resolve({ path: audioPath, duration });
        } else {
          console.log('[AudioService] No audio file created');
          resolve(null);
        }
      });

      // 发送停止信号
      try {
        if (process.platform === 'win32') {
          // Windows: 发送 'q' 到 ffmpeg 的 stdin
          proc.stdin?.write('q');
        } else {
          // macOS/Linux: 发送 SIGINT
          proc.kill('SIGINT');
        }
      } catch (e) {
        console.error('[AudioService] Failed to stop recording:', e);
        proc.kill('SIGKILL');
      }
    });
  }

  /**
   * 取消录音
   */
  cancelRecording(): void {
    console.log('[AudioService] Cancelling recording...');
    this.forceCleanup();
  }

  /**
   * 强制清理录音进程（确保麦克风被正确释放）
   */
  forceCleanup(): void {
    console.log('[AudioService] Force cleanup triggered');
    
    if (this.recordProcess) {
      const proc = this.recordProcess;
      const audioPath = this.currentAudioPath;
      
      this.recordProcess = null;
      this.isRecording = false;
      this.currentAudioPath = null;
      
      // 终止进程
        try {
          if (!proc.killed) {
            proc.kill('SIGTERM');
          }
        } catch (e) {
          console.debug('[AudioService] SIGTERM failed:', e);
        }
      
      // 强制终止
      setTimeout(() => {
        try {
          if (!proc.killed) {
            proc.kill('SIGKILL');
          }
        } catch (e) {
          console.debug('[AudioService] SIGKILL failed:', e);
        }
      }, 100);

      // 清理临时文件
      if (audioPath && fs.existsSync(audioPath)) {
        try {
          fs.unlinkSync(audioPath);
        } catch (e) {
          console.debug('[AudioService] Failed to cleanup audio file:', e);
        }
      }
    } else {
      this.isRecording = false;
    }
  }

  /**
   * 获取录音状态
   */
  getIsRecording(): boolean {
    return this.isRecording;
  }

  /**
   * 清理旧的音频文件
   */
  cleanupOldAudio(maxAgeDays: number = 7): void {
    const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    
    try {
      const files = fs.readdirSync(this.audioDir);
      for (const file of files) {
        if (file.startsWith('recording_') && file.endsWith('.wav')) {
          const filePath = path.join(this.audioDir, file);
          const stats = fs.statSync(filePath);
          if (stats.mtimeMs < cutoff) {
            fs.unlinkSync(filePath);
          }
        }
      }
    } catch (error) {
      console.error('[AudioService] Cleanup error:', error);
    }
  }
}
