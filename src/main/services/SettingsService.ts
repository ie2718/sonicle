/**
 * 设置服务
 * 负责持久化存储用户设置
 */
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { DEFAULT_SETTINGS, BUILTIN_COMMANDS } from '../../shared/constants';
import type { AppSettings, Command } from '../../shared/types';

export class SettingsService {
  private static instance: SettingsService;
  private settings: AppSettings;
  private configPath: string;

  private constructor() {
    this.configPath = path.join(app.getPath('userData'), 'settings.json');
    this.settings = this.loadSettings();
  }

  /**
   * 获取单例实例
   */
  static getInstance(): SettingsService {
    if (!SettingsService.instance) {
      SettingsService.instance = new SettingsService();
    }
    return SettingsService.instance;
  }

  /**
   * 从文件加载设置
   */
  private loadSettings(): AppSettings {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readFileSync(this.configPath, 'utf-8');
        const saved = JSON.parse(data) as Partial<AppSettings>;
        const settings = this.mergeSettings(saved);
        
        // 修复无效的快捷键
        settings.hotkeys = this.fixInvalidHotkeys(settings.hotkeys);
        
        return settings;
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
    
    return {
      ...DEFAULT_SETTINGS,
      commands: BUILTIN_COMMANDS,
    };
  }

  /**
   * 修复无效的快捷键配置
   */
  private fixInvalidHotkeys(hotkeys: typeof DEFAULT_SETTINGS.hotkeys): typeof DEFAULT_SETTINGS.hotkeys {
    // Electron globalShortcut 不接受“单独修饰键”（如 Control/Alt/Option）作为 accelerator
    // 当前项目热键统一使用 globalShortcut，因此 pushToTalk 也需要校验。

    const invalidKeys = ['Ctrl', 'Alt', 'Shift', 'Meta', 'Command', 'Control', 'Option'];

    const isInvalid = (key: string) => {
      const trimmed = key.trim();
      return invalidKeys.includes(trimmed) || trimmed === '';
    };

    return {
      pushToTalk: isInvalid(hotkeys.pushToTalk) ? DEFAULT_SETTINGS.hotkeys.pushToTalk : hotkeys.pushToTalk,
      dictationToggle: isInvalid(hotkeys.dictationToggle) ? DEFAULT_SETTINGS.hotkeys.dictationToggle : hotkeys.dictationToggle,
      cancel: isInvalid(hotkeys.cancel) ? DEFAULT_SETTINGS.hotkeys.cancel : hotkeys.cancel,
      pushToTalkMode: hotkeys.pushToTalkMode === 'hold' ? 'hold' : 'toggle',
      holdThresholdMs:
        Number.isFinite(hotkeys.holdThresholdMs) && hotkeys.holdThresholdMs >= 0 && hotkeys.holdThresholdMs <= 2000
          ? hotkeys.holdThresholdMs
          : DEFAULT_SETTINGS.hotkeys.holdThresholdMs,
    };
  }

  /**
   * 合并设置（保证所有字段都存在）
   */
  private mergeSettings(saved: Partial<AppSettings>): AppSettings {
    const mergedHotkeys = { ...DEFAULT_SETTINGS.hotkeys, ...saved.hotkeys };
    // 确保没有旧的双击字段
    delete (mergedHotkeys as any).doubleTapToToggle;
    delete (mergedHotkeys as any).doubleTapThresholdMs;

    // 合并 recognition 设置
    const mergedRecognition = { ...DEFAULT_SETTINGS.recognition, ...saved.recognition };

    // 如果用户没有明确设置 defaultInferenceLanguage，并且它仍然是默认值 'auto'，
    // 则根据客户端语言自动设置
    if (mergedRecognition.defaultInferenceLanguage === 'auto' && !saved.recognition?.defaultInferenceLanguage) {
      const clientLanguage = saved.general?.language || DEFAULT_SETTINGS.general.language;
      mergedRecognition.defaultInferenceLanguage = clientLanguage === 'zh-CN' ? 'zh' : 'auto';
    }

    return {
      general: { ...DEFAULT_SETTINGS.general, ...saved.general },
      hotkeys: mergedHotkeys,
      recognition: mergedRecognition,
      ai: {
        ...DEFAULT_SETTINGS.ai,
        ...(saved.ai ?? {}),
        ollama: { ...DEFAULT_SETTINGS.ai.ollama, ...(saved.ai?.ollama ?? {}) },
      },
      hud: { ...DEFAULT_SETTINGS.hud, ...saved.hud },
      history: { ...DEFAULT_SETTINGS.history, ...saved.history },
      commands: saved.commands ?? BUILTIN_COMMANDS,
      customTemplates: saved.customTemplates ?? [],
    };
  }

  /**
   * 保存设置到文件
   */
  private saveSettings(): void {
    try {
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(this.settings, null, 2), 'utf-8');
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  /**
   * 获取所有设置
   */
  getSettings(): AppSettings {
    return this.settings;
  }

  /**
   * 更新设置
   */
  setSettings(newSettings: Partial<AppSettings>): AppSettings {
    const mergedHotkeys = { ...this.settings.hotkeys, ...newSettings.hotkeys };
    // 确保没有旧的双击字段
    delete (mergedHotkeys as any).doubleTapToToggle;
    delete (mergedHotkeys as any).doubleTapThresholdMs;

    this.settings = {
      general: { ...this.settings.general, ...newSettings.general },
      hotkeys: mergedHotkeys,
      recognition: { ...this.settings.recognition, ...newSettings.recognition },
      ai: {
        ...this.settings.ai,
        ...(newSettings.ai ?? {}),
        ollama: { ...this.settings.ai.ollama, ...(newSettings.ai?.ollama ?? {}) },
      },
      hud: { ...this.settings.hud, ...newSettings.hud },
      history: { ...this.settings.history, ...newSettings.history },
      commands: newSettings.commands ?? this.settings.commands,
      customTemplates: newSettings.customTemplates ?? this.settings.customTemplates,
    };

    this.saveSettings();
    return this.settings;
  }

  /**
   * 重置为默认设置
   */
  resetSettings(): AppSettings {
    this.settings = {
      ...DEFAULT_SETTINGS,
      commands: BUILTIN_COMMANDS,
      customTemplates: [],
    };
    this.saveSettings();
    return this.settings;
  }

  /**
   * 获取指令列表
   */
  getCommands(): Command[] {
    return this.settings.commands;
  }

  /**
   * 添加自定义指令
   */
  addCommand(command: Command): void {
    this.settings.commands.push(command);
    this.saveSettings();
  }

  /**
   * 更新指令
   */
  updateCommand(id: string, updates: Partial<Command>): void {
    const index = this.settings.commands.findIndex((cmd) => cmd.id === id);
    if (index !== -1) {
      this.settings.commands[index] = { ...this.settings.commands[index], ...updates };
      this.saveSettings();
    }
  }

  /**
   * 删除指令
   */
  deleteCommand(id: string): void {
    this.settings.commands = this.settings.commands.filter((cmd) => cmd.id !== id);
    this.saveSettings();
  }
}
