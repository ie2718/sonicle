/**
 * 热键服务
 * 支持两种录音触发方式：
 * 1. 切换模式（toggle）：按一次开始，再按一次停止（适合组合键，基于 Electron globalShortcut）
 * 2. 按住说话（hold）：按住开始，松开停止（适合单键/修饰键，基于 uiohook-napi）
 * 
 * 推荐使用 Alt/Option 键作为按住说话的触发键（行业最佳实践）
 */
import { globalShortcut } from 'electron';
import { WindowManager } from '../windows/WindowManager';
import { SettingsService } from './SettingsService';
import { RecognitionService } from './RecognitionService';
import { DatabaseService } from './DatabaseService';
import { CommandService } from './CommandService';
import { IPC_CHANNELS } from '../../shared/constants';
import type { AppState } from '../../shared/types';

// uiohook-napi 键盘事件类型
interface UiohookKeyboardEvent {
  type: number;
  time: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  keycode: number;
}

// uiohook-napi 接口
interface UiohookNapi {
  start: () => void;
  stop: () => void;
  on: (event: 'keydown' | 'keyup', listener: (e: UiohookKeyboardEvent) => void) => UiohookNapi;
  removeAllListeners: (event?: string) => UiohookNapi;
}

// uiohook-napi 按键码常量（从 node_modules/uiohook-napi/dist/index.d.ts 获取）
const UIOHOOK_KEY = {
  // 修饰键
  Alt: 56,
  AltRight: 3640,
  Ctrl: 29,
  CtrlRight: 3613,
  Shift: 42,
  ShiftRight: 54,
  Meta: 3675,      // Windows: Win键, macOS: Command键
  MetaRight: 3676,
  // 功能键
  F1: 59, F2: 60, F3: 61, F4: 62, F5: 63, F6: 64,
  F7: 65, F8: 66, F9: 67, F10: 68, F11: 87, F12: 88,
  // 常用键
  Space: 57,
  Enter: 28,
  Escape: 1,
  Tab: 15,
  Backspace: 14,
  CapsLock: 58,
} as const;

export class HotkeyService {
  private windowManager: WindowManager;
  private settingsService: SettingsService;
  private recognitionService: RecognitionService;
  private databaseService: DatabaseService;
  private commandService: CommandService;
  
  // 录音状态
  private isRecording: boolean = false;
  private recordingStartTime: number = 0;

  // uiohook-napi（按住说话/双击模式）
  private uiohook: UiohookNapi | null = null;
  private pushToTalkIsDown: boolean = false;
  private holdTimer: NodeJS.Timeout | null = null;
  private holdTriggered: boolean = false;
  
  // 双击检测
  private lastTapTime: number = 0;
  private tapCount: number = 0;
  private doubleTapTimer: NodeJS.Timeout | null = null;

  constructor(windowManager: WindowManager) {
    this.windowManager = windowManager;
    this.settingsService = SettingsService.getInstance();
    this.recognitionService = RecognitionService.getInstance();
    this.databaseService = DatabaseService.getInstance();
    this.commandService = CommandService.getInstance();
  }

  private hideHudTimer: NodeJS.Timeout | null = null;

  private scheduleHideHud(ms: number): void {
    if (this.hideHudTimer) {
      clearTimeout(this.hideHudTimer);
      this.hideHudTimer = null;
    }
    this.hideHudTimer = setTimeout(() => {
      if (!this.isRecording) {
        this.windowManager.hideHud();
      }
    }, ms);
  }

  /**
   * 注册全局热键
   */
  registerHotkeys(): void {
    // 先清理旧的注册，避免重复监听
    this.stop();

    const settings = this.settingsService.getSettings();
    const { pushToTalk, pushToTalkMode, cancel } = settings.hotkeys;

    console.log('[HotkeyService] registerHotkeys:', { pushToTalk, pushToTalkMode, cancel });

    if (pushToTalkMode === 'hold') {
      // 按住说话模式：使用 uiohook-napi 监听修饰键或单键
      this.registerHoldHotkey(pushToTalk);
      this.registerCancelHotkey(cancel);
      return;
    }

    if (pushToTalkMode === 'double_tap') {
      // 双击模式：使用 uiohook-napi 监听双击
      this.registerDoubleTapHotkey(pushToTalk);
      this.registerCancelHotkey(cancel);
      return;
    }

    // 切换模式（globalShortcut）- 需要组合键，单键不支持
    // 如果是单键（如 Alt、Ctrl），自动切换到 hold 模式
    if (this.isSingleKey(pushToTalk) && this.isModifierKey(pushToTalk)) {
      console.warn('[HotkeyService] Single modifier key in toggle mode, switching to hold mode:', pushToTalk);
      this.registerHoldHotkey(pushToTalk);
      this.registerCancelHotkey(cancel);
      return;
    }

    this.registerToggleHotkey(pushToTalk);
    this.registerCancelHotkey(cancel);
  }

  /**
   * 判断是否为单键（不含 + 号）
   */
  private isSingleKey(value: string): boolean {
    const trimmed = value.trim();
    return trimmed !== '' && !trimmed.includes('+');
  }

  /**
   * 判断是否为修饰键
   */
  private isModifierKey(keyName: string): boolean {
    const normalized = keyName.trim().toLowerCase();
    return ['alt', 'option', 'ctrl', 'control', 'shift', 'meta', 'command', 'win'].includes(normalized);
  }

  /**
   * 注册切换模式快捷键
   */
  private registerToggleHotkey(accelerator: string): void {
    if (!accelerator || accelerator.trim() === '') {
      console.error('[HotkeyService] Invalid hotkey: empty');
      return;
    }

    try {
      console.log('[HotkeyService] Registering toggle hotkey:', accelerator);
      
      const success = globalShortcut.register(accelerator, () => {
        // single tap toggles
        if (this.isRecording) this.stopRecording();
        else this.startRecording();
      });

      if (!success) {
        console.error(`[HotkeyService] Failed to register hotkey: ${accelerator}`);
      } else {
        console.log('[HotkeyService] Hotkey registered successfully');
      }
    } catch (error) {
      console.error('[HotkeyService] Error registering hotkey:', error);
    }
  }

  private registerCancelHotkey(accelerator: string): void {
    if (!accelerator || accelerator.trim() === '') return;

    try {
      console.log('[HotkeyService] Registering cancel hotkey:', accelerator);
      const success = globalShortcut.register(accelerator, () => {
        // 仅在录音中才有意义
        if (this.isRecording) {
          this.cancelRecording();
        }
      });
      if (!success) {
        console.error(`[HotkeyService] Failed to register cancel hotkey: ${accelerator}`);
      }
    } catch (error) {
      console.error('[HotkeyService] Error registering cancel hotkey:', error);
    }
  }

  /**
   * 注册按住说话快捷键：基于 uiohook-napi 全局键盘事件
   * 支持修饰键（Alt/Option、Ctrl、Shift、Meta/Command）和普通单键（F1-F12 等）
   * - 按住 -> 开始录音
   * - 松开 -> 停止并识别
   */
  private registerHoldHotkey(keyName: string): void {
    const settings = this.settingsService.getSettings();
    const { holdThresholdMs } = settings.hotkeys;

    // 解析目标键
    const target = this.resolveHoldKeyTarget(keyName);
    if (!target) {
      console.error('[HotkeyService] Hold hotkey unsupported key:', keyName, '- using fallback key Alt');
      this.registerHoldHotkey('Alt');
      return;
    }

    // 加载 uiohook-napi
    const uiohook = this.tryLoadUiohook();
    if (!uiohook) {
      console.error('[HotkeyService] uiohook-napi not available, fallback to globalShortcut toggle mode');
      // 如果是修饰键，无法用 globalShortcut，提示用户
      if (this.isModifierKey(keyName)) {
        console.warn('[HotkeyService] Modifier keys require uiohook-napi. Please install it.');
      }
      this.registerToggleHotkey('Alt+Space'); // fallback 到组合键
      return;
    }

    this.uiohook = uiohook;
    this.pushToTalkIsDown = false;
    this.holdTriggered = false;

    console.log('[HotkeyService] Registering hold hotkey via uiohook-napi:', { keyName, target, holdThresholdMs });

    // 监听键盘事件
    uiohook.on('keydown', (e: UiohookKeyboardEvent) => {
      if (!this.matchHoldTarget(e, target)) return;

      this.windowManager.broadcast(IPC_CHANNELS.HOTKEY_PRESSED, keyName);

      // 避免按住时的 repeat keydown 反复触发
      if (this.pushToTalkIsDown) return;

      this.pushToTalkIsDown = true;
      this.holdTriggered = false;

      if (this.holdTimer) clearTimeout(this.holdTimer);
      
      if (holdThresholdMs <= 0) {
        // 立即开始录音
        this.holdTriggered = true;
        void this.startRecording();
        return;
      }
      
      // 延迟触发（防止误触）
      this.holdTimer = setTimeout(() => {
        if (!this.pushToTalkIsDown) return;
        if (this.isRecording) return;

        this.holdTriggered = true;
        void this.startRecording();
      }, holdThresholdMs);
    });

    uiohook.on('keyup', (e: UiohookKeyboardEvent) => {
      if (!this.matchHoldTarget(e, target)) return;

      this.windowManager.broadcast(IPC_CHANNELS.HOTKEY_RELEASED, keyName);

      if (this.holdTimer) {
        clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }

      // 只处理一次 keyup
      if (!this.pushToTalkIsDown) return;
      this.pushToTalkIsDown = false;

      // 若刚刚是按住触发的录音，则松开结束
      if (this.holdTriggered) {
        this.holdTriggered = false;
        if (this.isRecording) {
          void this.stopRecording();
        }
      }
    });

    try {
      uiohook.start();
      console.log('[HotkeyService] uiohook-napi started successfully');
    } catch (error) {
      console.error('[HotkeyService] Failed to start uiohook-napi:', error);
      this.detachUiohook();
      this.registerToggleHotkey('Alt+Space');
    }
  }

  /**
   * 注册双击模式快捷键：基于 uiohook-napi 全局键盘事件
   * 支持修饰键（Alt/Option、Ctrl、Shift、Meta/Command）和普通单键（F1-F12 等）
   * - 双击 -> 开始录音
   * - 再次双击 -> 停止并识别
   */
  private registerDoubleTapHotkey(keyName: string): void {
    const settings = this.settingsService.getSettings();
    const { doubleTapIntervalMs } = settings.hotkeys;

    // 解析目标键
    const target = this.resolveHoldKeyTarget(keyName);
    if (!target) {
      console.error('[HotkeyService] Double-tap hotkey unsupported key:', keyName, '- using fallback key Alt');
      this.registerDoubleTapHotkey('Alt');
      return;
    }

    // 加载 uiohook-napi
    const uiohook = this.tryLoadUiohook();
    if (!uiohook) {
      console.error('[HotkeyService] uiohook-napi not available, fallback to globalShortcut toggle mode');
      this.registerToggleHotkey('Alt+Space');
      return;
    }

    this.uiohook = uiohook;
    this.lastTapTime = 0;
    this.tapCount = 0;

    console.log('[HotkeyService] Registering double-tap hotkey via uiohook-napi:', { keyName, target, doubleTapIntervalMs });

    // 监听键盘事件（只监听 keyup，因为双击是基于释放时机）
    uiohook.on('keyup', (e: UiohookKeyboardEvent) => {
      if (!this.matchHoldTarget(e, target)) return;

      this.windowManager.broadcast(IPC_CHANNELS.HOTKEY_RELEASED, keyName);

      const now = Date.now();
      const timeSinceLastTap = now - this.lastTapTime;

      // 检测是否为双击
      if (timeSinceLastTap < doubleTapIntervalMs) {
        // 双击检测成功
        this.tapCount++;
        
        if (this.doubleTapTimer) {
          clearTimeout(this.doubleTapTimer);
          this.doubleTapTimer = null;
        }

        if (!this.isRecording) {
          // 开始录音
          console.log('[HotkeyService] Double-tap detected: starting recording');
          void this.startRecording();
        } else {
          // 停止录音
          console.log('[HotkeyService] Double-tap detected: stopping recording');
          void this.stopRecording();
        }
        
        this.tapCount = 0;
        this.lastTapTime = 0;
      } else {
        // 单击，重置计数
        this.tapCount = 1;
        this.lastTapTime = now;
        
        // 设置超时重置
        if (this.doubleTapTimer) {
          clearTimeout(this.doubleTapTimer);
        }
        this.doubleTapTimer = setTimeout(() => {
          this.tapCount = 0;
          this.lastTapTime = 0;
        }, doubleTapIntervalMs);
      }
    });

    // 也监听 keydown 以广播事件
    uiohook.on('keydown', (e: UiohookKeyboardEvent) => {
      if (!this.matchHoldTarget(e, target)) return;
      this.windowManager.broadcast(IPC_CHANNELS.HOTKEY_PRESSED, keyName);
    });

    try {
      uiohook.start();
      console.log('[HotkeyService] uiohook-napi started successfully (double-tap mode)');
    } catch (error) {
      console.error('[HotkeyService] Failed to start uiohook-napi:', error);
      this.detachUiohook();
      this.registerToggleHotkey('Alt+Space');
    }
  }

  /**
   * 解析按住说话的目标键配置
   */
  private resolveHoldKeyTarget(keyName: string): HoldKeyTarget | null {
    const normalized = keyName.trim().toLowerCase();

    // 修饰键映射
    const modifierMap: Record<string, HoldKeyTarget> = {
      'alt': { type: 'modifier', modifier: 'alt', keycodes: [UIOHOOK_KEY.Alt, UIOHOOK_KEY.AltRight] },
      'option': { type: 'modifier', modifier: 'alt', keycodes: [UIOHOOK_KEY.Alt, UIOHOOK_KEY.AltRight] },
      'ctrl': { type: 'modifier', modifier: 'ctrl', keycodes: [UIOHOOK_KEY.Ctrl, UIOHOOK_KEY.CtrlRight] },
      'control': { type: 'modifier', modifier: 'ctrl', keycodes: [UIOHOOK_KEY.Ctrl, UIOHOOK_KEY.CtrlRight] },
      'shift': { type: 'modifier', modifier: 'shift', keycodes: [UIOHOOK_KEY.Shift, UIOHOOK_KEY.ShiftRight] },
      'meta': { type: 'modifier', modifier: 'meta', keycodes: [UIOHOOK_KEY.Meta, UIOHOOK_KEY.MetaRight] },
      'command': { type: 'modifier', modifier: 'meta', keycodes: [UIOHOOK_KEY.Meta, UIOHOOK_KEY.MetaRight] },
      'win': { type: 'modifier', modifier: 'meta', keycodes: [UIOHOOK_KEY.Meta, UIOHOOK_KEY.MetaRight] },
    };

    if (modifierMap[normalized]) {
      return modifierMap[normalized];
    }

    // 功能键 F1-F12
    const fMatch = normalized.match(/^f(\d{1,2})$/);
    if (fMatch) {
      const n = Number(fMatch[1]);
      if (n >= 1 && n <= 12) {
        const fKey = `F${n}` as keyof typeof UIOHOOK_KEY;
        return { type: 'keycode', keycode: UIOHOOK_KEY[fKey] };
      }
    }

    // 其他常用键
    const keyMap: Record<string, number> = {
      'space': UIOHOOK_KEY.Space,
      'enter': UIOHOOK_KEY.Enter,
      'escape': UIOHOOK_KEY.Escape,
      'esc': UIOHOOK_KEY.Escape,
      'tab': UIOHOOK_KEY.Tab,
      'backspace': UIOHOOK_KEY.Backspace,
      'capslock': UIOHOOK_KEY.CapsLock,
    };

    if (keyMap[normalized]) {
      return { type: 'keycode', keycode: keyMap[normalized] };
    }

    return null;
  }

  /**
   * 匹配按住说话的目标键
   */
  private matchHoldTarget(event: UiohookKeyboardEvent, target: HoldKeyTarget): boolean {
    if (target.type === 'modifier') {
      // 修饰键：检查 keycode 是否匹配
      return target.keycodes.includes(event.keycode);
    }
    // 普通键：直接比较 keycode
    return event.keycode === target.keycode;
  }

  /**
   * 卸载 uiohook-napi
   */
  private detachUiohook(): void {
    if (!this.uiohook) return;
    try {
      this.uiohook.removeAllListeners();
      this.uiohook.stop();
    } catch (error) {
      console.debug('[HotkeyService] uiohook-napi stop error:', String(error));
    }
    this.uiohook = null;
  }

  /**
   * 加载 uiohook-napi 模块
   */
  private tryLoadUiohook(): UiohookNapi | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { uIOhook } = require('uiohook-napi') as { uIOhook: UiohookNapi };
      return uIOhook;
    } catch (error) {
      console.error('[HotkeyService] Failed to load "uiohook-napi" module:', error);
      return null;
    }
  }

  /**
   * 开始录音
   */
  private async startRecording(): Promise<void> {
    if (this.isRecording) return;

    this.isRecording = true;
    this.recordingStartTime = Date.now();

    console.log('[HotkeyService] Starting recording...');

    // 显示 HUD
    this.windowManager.showHud();

    // 更新状态
    this.broadcastState({
      status: 'listening',
      isRecording: true,
      isDictationMode: false,
      currentText: '',
    });

    // 开始录音
    try {
      await this.recognitionService.startRecording();
    } catch (error) {
      console.error('[HotkeyService] Failed to start recording:', error);
      this.isRecording = false;
      this.windowManager.hideHud();
      this.broadcastState({
        status: 'error',
        isRecording: false,
        isDictationMode: false,
        currentText: '',
        errorMessage: '录音启动失败',
      });
    }
  }

  /**
   * 停止录音并识别
   */
  private async stopRecording(): Promise<void> {
    if (!this.isRecording) return;

    this.isRecording = false;
    const duration = Date.now() - this.recordingStartTime;

    console.log('[HotkeyService] Stopping recording, duration:', duration, 'ms');

    // 更新状态为处理中
    this.broadcastState({
      status: 'processing',
      isRecording: false,
      isDictationMode: false,
      currentText: '识别中...',
    });

    try {
      // 停止录音并获取识别结果
      const result = await this.recognitionService.stopRecording();

      if (result && result.text) {
        // 更新状态为成功
        this.broadcastState({
          status: 'success',
          isRecording: false,
          isDictationMode: false,
          currentText: result.text,
        });

        // 发送识别结果
        this.windowManager.broadcast(IPC_CHANNELS.RECOGNITION_RESULT, result);

        const text = result.text.trim();
        const settings = this.settingsService.getSettings();

        // 1) 优先匹配指令
        const commandMatch = this.commandService.matchCommand(text);
        if (commandMatch.matched && commandMatch.command) {
          await this.commandService.executeCommand(commandMatch.command);
          this.databaseService.addRecord({
            text,
            actionType: 'command_execute',
            commandName: commandMatch.command.name,
            timestamp: result.timestamp,
            duration: result.duration,
            audioPath: result.audioPath,
          });
          this.scheduleHideHud(1500);
          return;
        }

        // 2) 默认：听写粘贴输入（已移除 AI 卡片生成逻辑）
        await this.recognitionService.inputText(text);
        this.databaseService.addRecord({
          text,
          actionType: 'text_input',
          timestamp: result.timestamp,
          duration: result.duration,
          audioPath: result.audioPath,
        });
        this.scheduleHideHud(1500);
      } else {
        this.broadcastState({
          status: 'idle',
          isRecording: false,
          isDictationMode: false,
          currentText: '',
        });
      }
    } catch (error) {
      console.error('[HotkeyService] Recognition error:', error);
      this.broadcastState({
        status: 'error',
        isRecording: false,
        isDictationMode: false,
        currentText: '',
        errorMessage: '识别失败',
      });
    }
    this.scheduleHideHud(1500);
  }

  /**
   * 取消录音
   */
  private cancelRecording(): void {
    if (!this.isRecording) return;

    console.log('[HotkeyService] Cancelling recording...');
    
    this.isRecording = false;

    this.recognitionService.cancelRecording();

    this.broadcastState({
      status: 'idle',
      isRecording: false,
      isDictationMode: false,
      currentText: '',
    });

    this.windowManager.hideHud();
  }

  /**
   * 广播应用状态
   */
  private broadcastState(state: AppState): void {
    // respect HUD showText（避免 HUD 未开启文字时仍显示）
    const settings = this.settingsService.getSettings();
    const finalState: AppState = settings.hud.showText ? state : { ...state, currentText: '' };

    // 保存最新状态，供 HUD 窗口晚加载时补发
    this.windowManager.setLastAppState(finalState);
    this.windowManager.broadcast(IPC_CHANNELS.APP_STATUS_CHANGED, finalState);
  }

  /**
   * 注销所有热键
   */
  unregisterAll(): void {
    globalShortcut.unregisterAll();
  }

  /**
   * 更新热键配置
   */
  updateHotkeys(): void {
    this.stop();
    this.registerHotkeys();
  }

  /**
   * 停止服务
   */
  stop(): void {
    if (this.isRecording) {
      this.cancelRecording();
    }

    this.unregisterAll();

    if (this.holdTimer) {
      clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    if (this.hideHudTimer) {
      clearTimeout(this.hideHudTimer);
      this.hideHudTimer = null;
    }
    if (this.doubleTapTimer) {
      clearTimeout(this.doubleTapTimer);
      this.doubleTapTimer = null;
    }
    this.pushToTalkIsDown = false;
    this.holdTriggered = false;
    this.lastTapTime = 0;
    this.tapCount = 0;
    this.detachUiohook();
  }
}

/**
 * 按住说话目标键类型
 */
type HoldKeyTarget =
  | { type: 'modifier'; modifier: 'alt' | 'ctrl' | 'shift' | 'meta'; keycodes: number[] }
  | { type: 'keycode'; keycode: number };
