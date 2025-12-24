/**
 * 音频播放服务
 * 使用 Howler.js 实现跨平台音频播放
 * 
 * 支持：
 * - 播放用户拖入的音频文件
 * - 播放录音文件
 * - 播放控制（播放、暂停、停止、跳转）
 * - 播放状态监听
 */
import { Howl, Howler } from 'howler';

export interface AudioPlayerState {
  isPlaying: boolean;
  isPaused: boolean;
  duration: number;
  currentTime: number;
  volume: number;
  audioId: string | null;
}

export type AudioPlayerEventType = 'play' | 'pause' | 'stop' | 'end' | 'load' | 'error' | 'progress';

export interface AudioPlayerEvent {
  type: AudioPlayerEventType;
  audioId: string;
  state: AudioPlayerState;
  error?: Error;
}

type AudioPlayerCallback = (event: AudioPlayerEvent) => void;

class AudioPlayerService {
  private static instance: AudioPlayerService;
  private currentSound: Howl | null = null;
  private currentAudioId: string | null = null;
  private listeners: Set<AudioPlayerCallback> = new Set();
  private progressInterval: ReturnType<typeof setInterval> | null = null;

  private constructor() {
    // 设置全局音量
    Howler.volume(1.0);
  }

  static getInstance(): AudioPlayerService {
    if (!AudioPlayerService.instance) {
      AudioPlayerService.instance = new AudioPlayerService();
    }
    return AudioPlayerService.instance;
  }

  /**
   * 从文件路径播放音频（通过 IPC 读取文件数据）
   */
  async playFromPath(audioPath: string, audioId: string): Promise<void> {
    try {
      // 停止当前播放
      this.stop();

      // 通过 IPC 读取音频数据
      const audioData = await window.audioAPI.read(audioPath);
      
      // 根据文件扩展名确定 MIME 类型
      const ext = audioPath.split('.').pop()?.toLowerCase() || 'wav';
      const mimeType = this.getMimeType(ext);
      
      // 创建 Blob 和 URL
      const blob = new Blob([new Uint8Array(audioData)], { type: mimeType });
      const url = URL.createObjectURL(blob);

      // 使用 Howler.js 播放
      this.playFromUrl(url, audioId, ext);
    } catch (error) {
      console.error('[AudioPlayer] Failed to play from path:', error);
      this.emit({
        type: 'error',
        audioId,
        state: this.getState(),
        error: error instanceof Error ? error : new Error(String(error)),
      });
      throw error;
    }
  }

  /**
   * 从 URL 播放音频
   */
  playFromUrl(url: string, audioId: string, format?: string): void {
    // 停止当前播放
    this.stop();

    this.currentAudioId = audioId;

    // 创建 Howl 实例
    this.currentSound = new Howl({
      src: [url],
      format: format ? [format] : undefined,
      html5: true, // 使用 HTML5 Audio 以支持更多格式
      preload: true,
      autoplay: false,
      volume: 1.0,
      onload: () => {
        console.log('[AudioPlayer] Audio loaded:', audioId);
        this.emit({
          type: 'load',
          audioId,
          state: this.getState(),
        });
        // 自动开始播放
        this.currentSound?.play();
      },
      onplay: () => {
        console.log('[AudioPlayer] Playing:', audioId);
        this.startProgressTracking();
        this.emit({
          type: 'play',
          audioId,
          state: this.getState(),
        });
      },
      onpause: () => {
        console.log('[AudioPlayer] Paused:', audioId);
        this.stopProgressTracking();
        this.emit({
          type: 'pause',
          audioId,
          state: this.getState(),
        });
      },
      onstop: () => {
        console.log('[AudioPlayer] Stopped:', audioId);
        this.stopProgressTracking();
        this.emit({
          type: 'stop',
          audioId,
          state: this.getState(),
        });
      },
      onend: () => {
        console.log('[AudioPlayer] Ended:', audioId);
        this.stopProgressTracking();
        this.emit({
          type: 'end',
          audioId,
          state: this.getState(),
        });
        // 清理
        this.cleanup();
      },
      onloaderror: (id, error) => {
        console.error('[AudioPlayer] Load error:', error);
        this.emit({
          type: 'error',
          audioId,
          state: this.getState(),
          error: new Error(String(error)),
        });
      },
      onplayerror: (id, error) => {
        console.error('[AudioPlayer] Play error:', error);
        this.emit({
          type: 'error',
          audioId,
          state: this.getState(),
          error: new Error(String(error)),
        });
      },
    });
  }

  /**
   * 从 File 对象播放音频
   */
  playFromFile(file: File, audioId: string): void {
    const url = URL.createObjectURL(file);
    const ext = file.name.split('.').pop()?.toLowerCase();
    this.playFromUrl(url, audioId, ext);
  }

  /**
   * 从 Blob 播放音频
   */
  playFromBlob(blob: Blob, audioId: string, format?: string): void {
    const url = URL.createObjectURL(blob);
    this.playFromUrl(url, audioId, format);
  }

  /**
   * 暂停播放
   */
  pause(): void {
    if (this.currentSound && this.currentSound.playing()) {
      this.currentSound.pause();
    }
  }

  /**
   * 恢复播放
   */
  resume(): void {
    if (this.currentSound && !this.currentSound.playing()) {
      this.currentSound.play();
    }
  }

  /**
   * 切换播放/暂停
   */
  toggle(): void {
    if (this.currentSound) {
      if (this.currentSound.playing()) {
        this.pause();
      } else {
        this.resume();
      }
    }
  }

  /**
   * 停止播放
   */
  stop(): void {
    if (this.currentSound) {
      this.currentSound.stop();
      this.cleanup();
    }
  }

  /**
   * 跳转到指定时间（秒）
   */
  seek(time: number): void {
    if (this.currentSound) {
      this.currentSound.seek(time);
      this.emit({
        type: 'progress',
        audioId: this.currentAudioId || '',
        state: this.getState(),
      });
    }
  }

  /**
   * 设置音量（0-1）
   */
  setVolume(volume: number): void {
    const clampedVolume = Math.max(0, Math.min(1, volume));
    Howler.volume(clampedVolume);
    if (this.currentSound) {
      this.currentSound.volume(clampedVolume);
    }
  }

  /**
   * 获取当前播放状态
   */
  getState(): AudioPlayerState {
    if (!this.currentSound) {
      return {
        isPlaying: false,
        isPaused: false,
        duration: 0,
        currentTime: 0,
        volume: Howler.volume(),
        audioId: null,
      };
    }

    return {
      isPlaying: this.currentSound.playing(),
      isPaused: !this.currentSound.playing() && this.currentSound.seek() > 0,
      duration: this.currentSound.duration(),
      currentTime: this.currentSound.seek() as number,
      volume: this.currentSound.volume(),
      audioId: this.currentAudioId,
    };
  }

  /**
   * 检查是否正在播放指定音频
   */
  isPlayingAudio(audioId: string): boolean {
    return this.currentAudioId === audioId && this.currentSound?.playing() === true;
  }

  /**
   * 添加事件监听器
   */
  addListener(callback: AudioPlayerCallback): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * 移除事件监听器
   */
  removeListener(callback: AudioPlayerCallback): void {
    this.listeners.delete(callback);
  }

  /**
   * 清理资源
   */
  private cleanup(): void {
    this.stopProgressTracking();
    if (this.currentSound) {
      this.currentSound.unload();
      this.currentSound = null;
    }
    this.currentAudioId = null;
  }

  /**
   * 发送事件
   */
  private emit(event: AudioPlayerEvent): void {
    this.listeners.forEach((callback) => {
      try {
        callback(event);
      } catch (error) {
        console.error('[AudioPlayer] Listener error:', error);
      }
    });
  }

  /**
   * 开始进度追踪
   */
  private startProgressTracking(): void {
    this.stopProgressTracking();
    this.progressInterval = setInterval(() => {
      if (this.currentSound && this.currentSound.playing()) {
        this.emit({
          type: 'progress',
          audioId: this.currentAudioId || '',
          state: this.getState(),
        });
      }
    }, 250); // 每 250ms 更新一次进度
  }

  /**
   * 停止进度追踪
   */
  private stopProgressTracking(): void {
    if (this.progressInterval) {
      clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
  }

  /**
   * 根据文件扩展名获取 MIME 类型
   */
  private getMimeType(ext: string): string {
    const mimeTypes: Record<string, string> = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      flac: 'audio/flac',
      webm: 'audio/webm',
      opus: 'audio/opus',
    };
    return mimeTypes[ext] || 'audio/wav';
  }
}

// 导出单例
export const audioPlayer = AudioPlayerService.getInstance();

// 导出类型
export type { AudioPlayerService };

