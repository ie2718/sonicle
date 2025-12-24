/**
 * 窗口管理器
 * 统一管理所有 Electron 窗口的创建、显示、隐藏
 */
import { BrowserWindow, screen, app } from 'electron';
import path from 'path';
import { IPC_CHANNELS, WINDOW_CONFIG } from '../../shared/constants';
import type { AppState, WindowType, HudPosition } from '../../shared/types';
import { SettingsService } from '../services/SettingsService';

// 使用 app.isPackaged 判断是否为开发模式（比 NODE_ENV 更可靠）
const isDev = !app.isPackaged;

export class WindowManager {
  private windows: Map<WindowType, BrowserWindow> = new Map();
  private hudPosition: { x: number; y: number } | null = null;
  private lastAppState: AppState | null = null;
  private settingsService: SettingsService;

  constructor() {
    this.settingsService = SettingsService.getInstance();
  }

  /**
   * 保存最新的应用状态（用于 HUD 窗口晚加载时补发）
   */
  setLastAppState(state: AppState): void {
    this.lastAppState = state;
  }

  /**
   * 获取预加载脚本路径
   */
  private getPreloadPath(): string {
    return path.join(__dirname, '../preload/index.js');
  }

  /**
   * 获取渲染进程 URL
   */
  private getRendererURL(route: string = ''): string {
    console.log('[WindowManager] getRendererURL called, route:', route);
    console.log('[WindowManager] app.isPackaged:', app.isPackaged);
    console.log('[WindowManager] __dirname:', __dirname);
    
    // 开发模式：使用 Vite 开发服务器
    if (!app.isPackaged) {
      const devUrl = `http://127.0.0.1:5179/#${route}`;
      console.log('[WindowManager] Dev URL:', devUrl);
      return devUrl;
    }
    
    // 生产模式：从 ASAR 包内加载
    // main.js 在 app.asar/dist-electron/main/ 下
    // 渲染文件在 app.asar/dist/renderer/index.html
    const indexPath = path.join(__dirname, '../../dist/renderer/index.html');
    
    console.log('[WindowManager] Production index path:', indexPath);
    
    // 使用 file:// 协议
    const fileUrl = `file://${indexPath.replace(/\\/g, '/')}#${route}`;
    console.log('[WindowManager] Final URL:', fileUrl);
    return fileUrl;
  }

  /**
   * 计算 HUD 窗口位置
   * 
   * 设计原则：
   * - HUD 窗口是透明的，内容在窗口中居中显示
   * - 位置计算基于窗口的完整尺寸，确保窗口边界正确
   * - 边距统一使用 margin 常量
   */
  private getHudPosition(width: number, height: number): { x: number; y: number } {
    const display = screen.getPrimaryDisplay();
    const hudSettings = this.settingsService.getSettings().hud;
    const { position, customX, customY } = hudSettings;

    const { workArea } = display;
    // 边距常量
    const margin = 32;

    let x: number;
    let y: number;

    switch (position) {
      case 'center':
        // 屏幕正中央
        x = workArea.x + Math.round((workArea.width - width) / 2);
        y = workArea.y + Math.round((workArea.height - height) / 2);
        break;

      case 'top':
        // 顶部居中
        x = workArea.x + Math.round((workArea.width - width) / 2);
        y = workArea.y + margin;
        break;

      case 'bottom':
        // 底部居中 - 非常靠近 dock（仅留 8px 边距）
        x = workArea.x + Math.round((workArea.width - width) / 2);
        y = workArea.y + workArea.height - height - 8;
        break;

      case 'top-right':
        // 右上角
        x = workArea.x + workArea.width - width - margin;
        y = workArea.y + margin;
        break;

      case 'bottom-right':
        // 右下角
        x = workArea.x + workArea.width - width - margin;
        y = workArea.y + workArea.height - height - margin;
        break;

      case 'top-left':
        // 左上角
        x = workArea.x + margin;
        y = workArea.y + margin;
        break;

      case 'bottom-left':
        // 左下角
        x = workArea.x + margin;
        y = workArea.y + workArea.height - height - margin;
        break;

      case 'custom':
        // 使用用户拖拽保存的自定义位置
        if (customX !== undefined && customY !== undefined) {
          x = customX;
          y = customY;
        } else {
          // 回退到底部居中
          x = workArea.x + Math.round((workArea.width - width) / 2);
          y = workArea.y + workArea.height - height - margin;
        }
        break;

      case 'cursor':
        // 跟随鼠标
        const cursor = screen.getCursorScreenPoint();
        x = cursor.x - Math.round(width / 2);
        y = cursor.y + 30; // 鼠标下方 30px
        break;

      default:
        // 默认底部居中
        x = workArea.x + Math.round((workArea.width - width) / 2);
        y = workArea.y + workArea.height - height - margin;
    }

    // 确保位置在工作区范围内
    x = Math.max(workArea.x, Math.min(x, workArea.x + workArea.width - width));
    y = Math.max(workArea.y, Math.min(y, workArea.y + workArea.height - height));

    return { x, y };
  }

  /**
   * 创建 HUD 悬浮窗 (液态玻璃效果)
   */
  createHudWindow(): BrowserWindow {
    // 如果已存在，直接返回
    const existing = this.windows.get('hud');
    if (existing && !existing.isDestroyed()) {
      return existing;
    }

    const config = WINDOW_CONFIG.hud;
    const { x, y } = this.getHudPosition(config.width, config.height);

    this.hudPosition = { x, y };

    const hudWindow = new BrowserWindow({
      ...config,
      x,
      y,
      show: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      webPreferences: {
        preload: this.getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    // 设置窗口层级为浮动
    hudWindow.setAlwaysOnTop(true, 'floating');
    
    // 设置背景透明
    hudWindow.setBackgroundColor('#00000000');
    
    // 禁用窗口阴影 (macOS)
    if (process.platform === 'darwin') {
      hudWindow.setHasShadow(false);
      hudWindow.setVisibleOnAllWorkspaces(true);
    }

    // 设置忽略鼠标事件 (允许点击穿透)
    hudWindow.setIgnoreMouseEvents(true, { forward: true });

    hudWindow.loadURL(this.getRendererURL('/hud'));

    // HUD 页面加载完成后补发一次最新状态，避免首次打开时丢消息导致不显示文字
    hudWindow.webContents.on('did-finish-load', () => {
      if (this.lastAppState && !hudWindow.isDestroyed()) {
        hudWindow.webContents.send(IPC_CHANNELS.APP_STATUS_CHANGED, this.lastAppState);
      }
    });

    hudWindow.once('ready-to-show', () => {
      // 使用 showInactive 避免抢占焦点
      hudWindow.showInactive();
    });

    hudWindow.on('closed', () => {
      this.windows.delete('hud');
    });

    this.windows.set('hud', hudWindow);
    return hudWindow;
  }

  /**
   * 显示 HUD
   * 使用 showInactive 避免抢占用户当前焦点
   */
  showHud(): void {
    let hud = this.windows.get('hud');
    
    if (!hud || hud.isDestroyed()) {
      hud = this.createHudWindow();
    } else {
      // 更新位置
      const config = WINDOW_CONFIG.hud;
      const { x, y } = this.getHudPosition(config.width, config.height);

      hud.setPosition(x, y);
      // 使用 showInactive 避免抢占焦点，保持用户输入框的焦点
      hud.showInactive();
    }
  }

  /**
   * 隐藏 HUD
   */
  hideHud(): void {
    const hud = this.windows.get('hud');
    if (hud && !hud.isDestroyed()) {
      hud.hide();
    }
  }

  /**
   * 设置 HUD 是否可拖拽
   */
  setHudDraggable(draggable: boolean): void {
    const hud = this.windows.get('hud');
    if (hud && !hud.isDestroyed()) {
      // 设置是否忽略鼠标事件
      hud.setIgnoreMouseEvents(!draggable, { forward: true });
      // 如果可拖拽，允许移动
      if (draggable) {
        hud.setMovable(true);
      }
    }
  }

  /**
   * 保存 HUD 当前位置到设置
   */
  saveHudPosition(): void {
    const hud = this.windows.get('hud');
    if (hud && !hud.isDestroyed()) {
      const [x, y] = hud.getPosition();
      const settings = this.settingsService.getSettings();
      this.settingsService.setSettings({
        hud: {
          ...settings.hud,
          position: 'custom',
          customX: x,
          customY: y,
        },
      });
    }
  }

  /**
   * 向 HUD 发送消息
   */
  sendToHud(channel: string, data: unknown): void {
    const hud = this.windows.get('hud');
    try {
      if (hud && !hud.isDestroyed() && hud.webContents && !hud.webContents.isDestroyed()) {
        hud.webContents.send(channel, data);
      }
    } catch (error) {
      // 忽略窗口销毁相关的错误
      console.debug('[WindowManager] Failed to send message to HUD:', error.message);
    }
  }

  /**
   * 创建设置窗口
   */
  createSettingsWindow(): BrowserWindow {
    const existing = this.windows.get('settings');
    if (existing && !existing.isDestroyed()) {
      existing.focus();
      return existing;
    }

    const config = WINDOW_CONFIG.settings;

    const settingsWindow = new BrowserWindow({
      ...config,
      show: false,
      titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
      trafficLightPosition: { x: 16, y: 16 }, // 调整 macOS 红绿灯位置
      webPreferences: {
        preload: this.getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const url = this.getRendererURL('/settings');
    console.log('[WindowManager] Loading settings window URL:', url);
    
    settingsWindow.loadURL(url);

    // Debug: log when page fails to load
    settingsWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      console.error('[WindowManager] Failed to load:', errorCode, errorDescription);
    });

    settingsWindow.webContents.on('did-finish-load', () => {
      console.log('[WindowManager] Settings page loaded successfully');
      // 在生产模式下也可以通过快捷键打开 DevTools 进行调试
      // 按 Cmd+Option+I (Mac) 或 Ctrl+Shift+I (Windows) 打开
    });

    // 监听渲染进程的控制台消息
    settingsWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      const levelMap = ['verbose', 'info', 'warning', 'error'];
      console.log(`[Renderer ${levelMap[level] || level}] ${message}`);
    });

    // 监听渲染进程错误
    settingsWindow.webContents.on('render-process-gone', (event, details) => {
      console.error('[WindowManager] Render process gone:', details);
    });

    settingsWindow.webContents.on('unresponsive', () => {
      console.error('[WindowManager] Window became unresponsive');
    });

    settingsWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
      console.error('[WindowManager] Failed to load:', errorCode, errorDescription, validatedURL);
    });

    // 检查 DOM 是否正常渲染
    settingsWindow.webContents.on('dom-ready', () => {
      console.log('[WindowManager] DOM ready');
      settingsWindow.webContents.executeJavaScript(`
        console.log('Root element:', document.getElementById('root'));
        console.log('Root innerHTML length:', document.getElementById('root')?.innerHTML?.length || 0);
        
        // 检查 CSS 是否加载
        const root = document.getElementById('root');
        if (root) {
          const styles = window.getComputedStyle(root.firstElementChild || root);
          console.log('Computed background color:', styles.backgroundColor);
          console.log('Computed height:', styles.height);
          console.log('Class list:', root.firstElementChild?.classList.toString());
        }
        
        // 检查 CSS 文件是否加载成功
        const links = document.getElementsByTagName('link');
        console.log('Link tags:', links.length);
        for(let i=0; i<links.length; i++) {
            console.log('Link ' + i + ':', links[i].href);
        }
      `).catch(e => console.error('[WindowManager] JS execution error:', e));
    });

    settingsWindow.once('ready-to-show', () => {
      console.log('[WindowManager] Settings window ready-to-show');
      settingsWindow.show();
      console.log('[WindowManager] Settings window show() called');
      console.log('[WindowManager] Window visible:', settingsWindow.isVisible());
      console.log('[WindowManager] Window bounds:', settingsWindow.getBounds());
    });

    // 确保窗口不会意外置顶
    // macOS 上有时窗口会因为某些操作变成置顶状态
    settingsWindow.on('focus', () => {
      // 确保窗口不是置顶的
      if (settingsWindow.isAlwaysOnTop()) {
        settingsWindow.setAlwaysOnTop(false);
      }
    });

    // 关闭时隐藏到托盘而不是真正关闭
    settingsWindow.on('close', (event) => {
      if (!settingsWindow.isDestroyed()) {
        event.preventDefault();
        settingsWindow.hide();
        
        // macOS: 隐藏窗口后也隐藏 dock 图标
        if (process.platform === 'darwin') {
          const { app } = require('electron');
          app.dock?.hide();
        }
      }
    });

    settingsWindow.on('closed', () => {
      this.windows.delete('settings');
    });

    this.windows.set('settings', settingsWindow);
    return settingsWindow;
  }

  /**
   * 显示设置窗口
   */
  showSettingsWindow(): void {
    let settings = this.windows.get('settings');
    
    if (!settings || settings.isDestroyed()) {
      settings = this.createSettingsWindow();
    } else {
      settings.show();
      settings.focus();
    }
    
    // macOS: 显示窗口时也显示 dock 图标
    if (process.platform === 'darwin') {
      const { app } = require('electron');
      app.dock?.show();
    }
  }


  /**
   * 创建编辑器窗口
   */
  createEditorWindow(documentId?: string): BrowserWindow {
    const existing = this.windows.get('editor');
    if (existing && !existing.isDestroyed()) {
      existing.focus();
      // 如果有 documentId，发送加载文档的消息
      if (documentId) {
        existing.webContents.send('editor:load-document', documentId);
      }
      return existing;
    }

    const config = WINDOW_CONFIG.editor;
    const display = screen.getPrimaryDisplay();
    
    // 居中显示
    const x = Math.round((display.workArea.width - config.width) / 2) + display.workArea.x;
    const y = Math.round((display.workArea.height - config.height) / 2) + display.workArea.y;

    const editorWindow = new BrowserWindow({
      ...config,
      x,
      y,
      show: false,
      titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
      trafficLightPosition: { x: 16, y: 16 },
      webPreferences: {
        preload: this.getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    // 加载编辑器页面，带上 documentId 参数
    const route = documentId ? `/editor?id=${documentId}` : '/editor';
    editorWindow.loadURL(this.getRendererURL(route));

    editorWindow.once('ready-to-show', () => {
      editorWindow.show();
    });

    // 关闭时隐藏
    editorWindow.on('close', (event) => {
      if (!editorWindow.isDestroyed()) {
        event.preventDefault();
        editorWindow.hide();
      }
    });

    editorWindow.on('closed', () => {
      this.windows.delete('editor');
    });

    this.windows.set('editor', editorWindow);
    return editorWindow;
  }

  /**
   * 显示编辑器
   * 改为在主设置窗口中导航显示，不再打开独立窗口
   */
  showEditorWindow(documentId?: string): void {
    // 确保设置窗口显示
    this.showSettingsWindow();
    
    // 发送导航指令
    const settings = this.windows.get('settings');
    if (settings && !settings.isDestroyed()) {
      const route = documentId ? `/editor?id=${documentId}` : '/editor';
      settings.webContents.send('navigate', route);
      settings.focus();
    }
    
    // macOS: 显示窗口时也显示 dock 图标
    if (process.platform === 'darwin') {
      app.dock?.show();
    }
  }

  /**
   * 向编辑器发送消息
   */
  sendToEditor(channel: string, data: unknown): void {
    const editor = this.windows.get('editor');
    try {
      if (editor && !editor.isDestroyed() && editor.webContents && !editor.webContents.isDestroyed()) {
        editor.webContents.send(channel, data);
      }
    } catch (error) {
      console.debug('[WindowManager] Failed to send message to editor:', error.message);
    }
  }

  /**
   * 获取指定类型的窗口
   */
  getWindow(type: WindowType): BrowserWindow | undefined {
    const window = this.windows.get(type);
    if (window && !window.isDestroyed()) {
      return window;
    }
    return undefined;
  }

  /**
   * 向所有渲染进程广播消息
   */
  broadcast(channel: string, data: unknown): void {
    this.windows.forEach((window) => {
      try {
        if (!window.isDestroyed() && window.webContents && !window.webContents.isDestroyed()) {
          window.webContents.send(channel, data);
        }
      } catch (error) {
        // 忽略窗口销毁相关的错误
        console.debug('[WindowManager] Failed to send message to window:', error.message);
      }
    });
  }

  /**
   * 关闭所有窗口
   */
  closeAll(): void {
    this.windows.forEach((window) => {
      if (!window.isDestroyed()) {
        window.destroy();
      }
    });
    this.windows.clear();
  }
}

