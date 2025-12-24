/**
 * 指令服务
 * 负责指令匹配与执行
 */
import { shell, app } from 'electron';
import { exec } from 'child_process';
import { promisify } from 'util';
import { SettingsService } from './SettingsService';
import type { Command, CommandMatchResult } from '../../shared/types';

const execAsync = promisify(exec);

// Windows 应用路径映射
const WIN_APP_PATHS: Record<string, string> = {
  browser: 'start ""',
  wechat: 'start "" "C:\\Program Files\\Tencent\\WeChat\\WeChat.exe"',
  vscode: 'code',
  finder: 'explorer', // Windows 用 explorer 代替 finder
  explorer: 'explorer',
  notepad: 'notepad',
  notes: 'notepad', // Windows 用记事本代替备忘录
  calc: 'calc',
  terminal: 'start cmd',
  music: 'start "" "shell:AppsFolder\\Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic"',
  settings: 'start ms-settings:',
  calendar: 'start outlookcal:',
  mail: 'start outlookmail:',
};

// macOS 应用路径映射
const MAC_APP_PATHS: Record<string, string> = {
  browser: 'open -a "Safari"',
  wechat: 'open -a "WeChat"',
  vscode: 'open -a "Visual Studio Code"',
  finder: 'open -a "Finder"',
  notes: 'open -a "Notes"',
  terminal: 'open -a "Terminal"',
  music: 'open -a "Music"',
  settings: 'open -a "System Preferences" || open -a "System Settings"',
  calendar: 'open -a "Calendar"',
  mail: 'open -a "Mail"',
};

export class CommandService {
  private static instance: CommandService;
  private settingsService: SettingsService;

  private constructor() {
    this.settingsService = SettingsService.getInstance();
  }

  /**
   * 获取单例实例
   */
  static getInstance(): CommandService {
    if (!CommandService.instance) {
      CommandService.instance = new CommandService();
    }
    return CommandService.instance;
  }

  /**
   * 移除文本中的标点符号
   */
  private removePunctuation(text: string): string {
    // 移除中英文标点符号
    return text.replace(/[。，！？、；：""''（）【】《》·…—\.\,\!\?\;\:\"\'\(\)\[\]\<\>]/g, '').trim();
  }

  /**
   * 匹配指令
   */
  matchCommand(text: string): CommandMatchResult {
    const commands = this.settingsService.getCommands();
    // 移除标点符号后进行匹配
    const normalizedText = this.removePunctuation(text.toLowerCase());

    for (const command of commands) {
      if (!command.enabled) continue;

      for (const keyword of command.keywords) {
        const normalizedKeyword = this.removePunctuation(keyword.toLowerCase());
        
        // 完全匹配或包含关键词
        if (normalizedText === normalizedKeyword || normalizedText.includes(normalizedKeyword)) {
          console.log('[Command] Matched:', command.name, 'keyword:', keyword, 'text:', text);
          return {
            matched: true,
            command,
            confidence: normalizedText === normalizedKeyword ? 1.0 : 0.8,
          };
        }
      }
    }

    return {
      matched: false,
      confidence: 0,
    };
  }

  /**
   * 执行指令
   */
  async executeCommand(command: Command): Promise<boolean> {
    console.log('[Command] Executing:', command.name, command.action);

    try {
      switch (command.type) {
        case 'app_launch':
          return await this.launchApplication(command.action);
        case 'system_control':
          return await this.executeSystemControl(command.action);
        case 'custom':
          return await this.executeCustomAction(command.action);
        default:
          console.error('[Command] Unknown command type:', command.type);
          return false;
      }
    } catch (error) {
      console.error('[Command] Execution error:', error);
      return false;
    }
  }

  /**
   * 启动应用程序
   */
  private async launchApplication(action: string): Promise<boolean> {
    const isWindows = process.platform === 'win32';
    const appPaths = isWindows ? WIN_APP_PATHS : MAC_APP_PATHS;

    // 检查预定义应用
    if (action in appPaths) {
      const command = appPaths[action];
      await execAsync(command);
      return true;
    }

    // 检查是否是完整路径
    if (action.includes('/') || action.includes('\\')) {
      if (isWindows) {
        await execAsync(`start "" "${action}"`);
      } else {
        await execAsync(`open "${action}"`);
      }
      return true;
    }

    // 检查是否是 URL
    if (action.startsWith('http://') || action.startsWith('https://')) {
      shell.openExternal(action);
      return true;
    }

    console.error('[Command] Unknown application:', action);
    return false;
  }

  /**
   * 执行系统控制
   */
  private async executeSystemControl(action: string): Promise<boolean> {
    const isWindows = process.platform === 'win32';

    switch (action) {
      case 'mute':
        if (isWindows) {
          // Windows: 使用 nircmd 或 PowerShell 控制音量
          await execAsync('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"');
        } else {
          await execAsync('osascript -e "set volume with output muted"');
        }
        return true;

      case 'unmute':
        if (isWindows) {
          await execAsync('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"');
        } else {
          await execAsync('osascript -e "set volume without output muted"');
        }
        return true;

      case 'screenshot':
        if (isWindows) {
          // Windows: 使用 Snipping Tool 或 PrintScreen
          await execAsync('snippingtool');
        } else {
          await execAsync('screencapture -i ~/Desktop/screenshot.png');
        }
        return true;

      case 'lock':
        if (isWindows) {
          await execAsync('rundll32.exe user32.dll,LockWorkStation');
        } else {
          await execAsync('pmset displaysleepnow');
        }
        return true;

      case 'sleep':
        if (isWindows) {
          await execAsync('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
        } else {
          await execAsync('pmset sleepnow');
        }
        return true;

      case 'volume_up':
        if (isWindows) {
          await execAsync('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]175)"');
        } else {
          await execAsync('osascript -e "set volume output volume ((output volume of (get volume settings)) + 10)"');
        }
        return true;

      case 'volume_down':
        if (isWindows) {
          await execAsync('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]174)"');
        } else {
          await execAsync('osascript -e "set volume output volume ((output volume of (get volume settings)) - 10)"');
        }
        return true;

      case 'brightness_up':
        if (isWindows) {
          await execAsync('powershell -Command "(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, [Math]::Min(100, (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness + 10))"');
        } else {
          // macOS 使用 AppleScript 调节亮度（需要安装 brightness 工具或使用按键模拟）
          await execAsync('osascript -e "tell application \\"System Events\\" to key code 144"'); // F2 增加亮度
        }
        return true;

      case 'brightness_down':
        if (isWindows) {
          await execAsync('powershell -Command "(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, [Math]::Max(0, (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness - 10))"');
        } else {
          await execAsync('osascript -e "tell application \\"System Events\\" to key code 145"'); // F1 降低亮度
        }
        return true;

      default:
        console.error('[Command] Unknown system control:', action);
        return false;
    }
  }

  /**
   * 执行自定义动作
   */
  private async executeCustomAction(action: string): Promise<boolean> {
    // 自定义动作可以是任意 shell 命令
    await execAsync(action);
    return true;
  }
}


