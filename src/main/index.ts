/**
 * Sonicle 主进程入口
 * 负责应用生命周期管理、窗口创建、IPC 通信
 */

// 设置 sherpa-onnx 动态库路径（必须在任何导入之前）
import path from 'path';
import { app } from 'electron';

// 获取正确的 node_modules 路径
let nodeModulesPath: string;

if (app.isPackaged) {
  // 打包后的应用：sherpa-onnx 模块在 app.asar.unpacked 中
  nodeModulesPath = path.join(process.resourcesPath, 'app.asar.unpacked/node_modules');
} else {
  // 开发环境
  nodeModulesPath = path.join(__dirname, '../../node_modules');
}

console.log('[Sonicle] Using node_modules path:', nodeModulesPath);

if (process.platform === 'darwin') {
  // macOS: 设置 DYLD_LIBRARY_PATH
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const sherpaLibPath = path.join(nodeModulesPath, `sherpa-onnx-darwin-${arch}`);
  process.env.DYLD_LIBRARY_PATH = `${sherpaLibPath}:${process.env.DYLD_LIBRARY_PATH || ''}`;
  console.log('[Sonicle] Set DYLD_LIBRARY_PATH:', sherpaLibPath);
} else if (process.platform === 'win32') {
  // Windows: 设置 PATH
  const arch = process.arch === 'x64' ? 'x64' : 'ia32';
  const sherpaLibPath = path.join(nodeModulesPath, `sherpa-onnx-win-${arch}`);
  process.env.PATH = `${sherpaLibPath};${process.env.PATH || ''}`;
  console.log('[Sonicle] Set PATH:', sherpaLibPath);
} else if (process.platform === 'linux') {
  // Linux: 设置 LD_LIBRARY_PATH
  const arch = process.arch === 'x64' ? 'x64' : 'arm64';
  const sherpaLibPath = path.join(nodeModulesPath, `sherpa-onnx-linux-${arch}`);
  process.env.LD_LIBRARY_PATH = `${sherpaLibPath}:${process.env.LD_LIBRARY_PATH || ''}`;
  console.log('[Sonicle] Set LD_LIBRARY_PATH:', sherpaLibPath);
}

import { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage } from 'electron';
import { WindowManager } from './windows/WindowManager';
import { registerIPCHandlers } from './ipc';
import { HotkeyService } from './services/HotkeyService';
import { SettingsService } from './services/SettingsService';
import { DatabaseService } from './services/DatabaseService';
import { RecognitionService } from './services/RecognitionService';
import { AudioService } from './services/AudioService';

console.log('[Sonicle] Main process starting...');

// 单例锁：确保只有一个应用实例运行
const gotTheLock = app.requestSingleInstanceLock();
console.log('[Sonicle] Got single instance lock:', gotTheLock);

if (!gotTheLock) {
  console.log('[Sonicle] Another instance is running, quitting...');
  app.quit();
} else {
  console.log('[Sonicle] Entering main block...');
  let windowManager: WindowManager | null = null;
  let tray: Tray | null = null;
  let hotkeyService: HotkeyService | null = null;

  // 初始化服务
  const settingsService = SettingsService.getInstance();
  const databaseService = DatabaseService.getInstance();

  /**
   * 创建系统托盘
   */
  function createTray(): void {
    // 获取托盘图标路径 - 使用 app.isPackaged 判断
    const isPacked = app.isPackaged;
    let iconPath: string;
    
    console.log('[Sonicle] Creating tray, isPacked:', isPacked, 'resourcesPath:', process.resourcesPath);
    
    if (process.platform === 'darwin') {
      // macOS 使用 Template 图标（系统会自动处理深色/浅色模式）
      if (isPacked) {
        // 打包后路径
        iconPath = path.join(process.resourcesPath, 'tray/iconTemplate.png');
      } else {
        iconPath = path.join(__dirname, '../../resources/tray/iconTemplate.png');
      }
    } else {
      // Windows/Linux 使用普通图标
      if (isPacked) {
        iconPath = path.join(process.resourcesPath, 'tray/icon-16.png');
      } else {
        iconPath = path.join(__dirname, '../../resources/tray/icon-16.png');
      }
    }
    
    console.log('[Sonicle] Tray icon path:', iconPath);
    
    let trayIcon: nativeImage;
    
    try {
      trayIcon = nativeImage.createFromPath(iconPath);
      // 如果图标为空，尝试备用路径
      if (trayIcon.isEmpty()) {
        console.log('[Sonicle] Primary tray icon empty, trying fallback');
        const fallbackPath = isPacked 
          ? path.join(process.resourcesPath, 'icon.png')
          : path.join(__dirname, '../../resources/icon.png');
        console.log('[Sonicle] Fallback path:', fallbackPath);
        trayIcon = nativeImage.createFromPath(fallbackPath);
      }
      // 如果还是空，创建一个空图标
      if (trayIcon.isEmpty()) {
        console.warn('[Sonicle] Tray icon not found, using empty icon');
        trayIcon = nativeImage.createEmpty();
      }
    } catch (error) {
      console.error('[Sonicle] Failed to load tray icon:', error);
      trayIcon = nativeImage.createEmpty();
    }
    
    // macOS Template 图标设置
    if (process.platform === 'darwin') {
      trayIcon.setTemplateImage(true);
    }
    
    tray = new Tray(trayIcon);
    tray.setToolTip('Sonicle - 语音助手');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: '打开',
        click: () => {
          windowManager?.showSettingsWindow();
        },
      },
      { type: 'separator' },
     
      {
        label: '退出',
        click: () => {
          // 强制退出应用
          forceQuit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
    
    // 点击托盘图标显示设置窗口
    tray.on('double-click', () => {
      windowManager?.showSettingsWindow();
    });
  }

  /**
   * 强制退出应用
   */
  function forceQuit(): void {
    // 停止热键服务
    hotkeyService?.stop();
    
    // 强制清理音频服务（确保麦克风被释放）
    const audioService = AudioService.getInstance();
    audioService.forceCleanup();
    
    // 停止推理服务器
    const recognitionService = RecognitionService.getInstance();
    recognitionService.stopInferenceServer();
    
    // 关闭所有窗口
    windowManager?.closeAll();
    
    // 销毁托盘
    if (tray) {
      tray.destroy();
      tray = null;
    }
    
    // 注销快捷键
    globalShortcut.unregisterAll();
    
    // 关闭数据库
    databaseService.close();
    
    // 退出应用
    app.exit(0);
  }

  /**
   * 应用初始化
   */
  async function initialize(): Promise<void> {
    console.log('[Sonicle] Initializing application...');
    
    // 初始化数据库 - 必须在其他服务之前完成
    try {
      await databaseService.initialize();
      console.log('[Sonicle] Database initialized successfully');
    } catch (error) {
      console.error('[Sonicle] Database initialization failed:', error);
      // 数据库初始化失败不应阻止应用启动，但会影响历史记录功能
    }

    // 创建窗口管理器
    windowManager = new WindowManager();

    // 创建系统托盘
    createTray();

    // 初始化热键服务
    hotkeyService = new HotkeyService(windowManager);
    hotkeyService.registerHotkeys();

    // 注册 IPC 处理器（传入热键服务以支持动态更新）
    registerIPCHandlers(windowManager, hotkeyService);

    // 开发模式下显示设置窗口
    console.log('[Sonicle] App packaged:', app.isPackaged);
    if (!app.isPackaged) {
      console.log('[Sonicle] Opening settings window in dev mode');
      windowManager.showSettingsWindow();
    }
    
    // 预加载推理服务器（后台加载模型）
    const recognitionService = RecognitionService.getInstance();
  recognitionService.startInferenceServer().catch((error) => {
    console.error('[Sonicle] Failed to start inference server:', error);
  });
    
    console.log('[Sonicle] Initialization complete');
  }

  // 应用就绪时初始化
  app.whenReady().then(initialize);

  // 尝试激活已存在的实例
  app.on('second-instance', () => {
    windowManager?.showSettingsWindow();
  });

  // macOS: 点击 dock 图标时重新创建窗口
  app.on('activate', () => {
    // 无论是否有窗口，点击 dock 图标都应该激活主窗口
    windowManager?.showSettingsWindow();
  });

  // 所有窗口关闭时的行为
  app.on('window-all-closed', () => {
    // 不退出应用，保持在托盘运行
    // 快捷键仍然有效
  });

  // macOS dock 图标设置
  if (process.platform === 'darwin') {
    // 设置 dock 图标 - 使用 app.isPackaged 判断
    const isPacked = app.isPackaged;
    const dockIconPath = isPacked
      ? path.join(process.resourcesPath, 'icon.png')
      : path.join(__dirname, '../../resources/icon.png');
    
    console.log('[Sonicle] Dock icon path:', dockIconPath);
    
    try {
      const dockIcon = nativeImage.createFromPath(dockIconPath);
      if (!dockIcon.isEmpty()) {
        app.dock?.setIcon(dockIcon);
        console.log('[Sonicle] Dock icon set successfully');
      } else {
        console.warn('[Sonicle] Dock icon is empty');
      }
    } catch (error) {
      console.error('[Sonicle] Failed to set dock icon:', error);
    }
    
    // 初始隐藏 dock 图标
    app.dock?.hide();
  }

  // 应用退出前清理
  app.on('will-quit', () => {
    // 强制清理音频服务（确保麦克风被释放）
    const audioService = AudioService.getInstance();
    audioService.forceCleanup();
    
    // 停止推理服务器
    const recognitionService = RecognitionService.getInstance();
    recognitionService.stopInferenceServer();
    
    // 注销所有全局快捷键
    globalShortcut.unregisterAll();
    
    // 关闭数据库连接
    databaseService.close();
  });

  // 安全性：阻止新窗口创建
  app.on('web-contents-created', (_, contents) => {
    contents.setWindowOpenHandler(() => {
      return { action: 'deny' };
    });
  });
}

