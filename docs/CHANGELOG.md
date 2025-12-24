# Sonicle 开发日志 (Changelog)

所有重要的项目变更都记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

---

## [0.1.0] - 2025-12-11

### 🎉 初始版本

#### 新增 (Added)
- **项目框架搭建**
  - Electron 28 + React 18 + TypeScript 5 基础架构
  - Vite 5 构建配置，支持热重载
  - TailwindCSS + shadcn/ui 设计系统
  - Zustand 状态管理

- **主进程架构**
  - `WindowManager`: 统一窗口管理（HUD、设置窗口、悬浮球）
  - `SettingsService`: 用户设置持久化（JSON 文件存储）
  - `DatabaseService`: SQLite 历史记录存储
  - `HotkeyService`: 全局快捷键管理
  - `RecognitionService`: 语音识别服务框架
  - `CommandService`: 指令匹配与执行
  - `ModelService`: SenseVoice 模型管理

- **渲染进程 UI**
  - `HudPage`: 液态玻璃质感的语音反馈悬浮窗
  - `SettingsPage`: 设置主窗口（通用/模型/快捷键/指令/历史）
  - `WidgetPage`: 桌面悬浮球
  - `LiquidOrb`: 动态液态球体组件（Framer Motion 动效）

- **模型管理**
  - ModelScope 模型下载支持
  - Python 环境检测
  - 下载进度显示
  - 模型状态管理（未下载/下载中/已就绪/错误）

- **IPC 通信**
  - 类型安全的 preload 桥接层
  - 完整的 IPC 频道定义

- **Python 推理引擎**
  - `inference.py`: SenseVoice 推理脚本
  - 支持服务器模式（stdin/stdout 通信）
  - 支持单次识别模式

#### 配置文件
- `package.json`: 项目依赖配置
- `tsconfig.json`: TypeScript 配置
- `vite.config.ts`: Vite + Electron 构建配置
- `tailwind.config.js`: TailwindCSS 配置（含自定义动画）
- `.eslintrc.json`: ESLint 规则
- `.gitignore`: Git 忽略规则

---

## 待完成功能

### 高优先级
- [ ] 麦克风录音实现（Web Audio API）
- [ ] 键盘模拟输入（nut.js 集成）
- [ ] SenseVoice 推理引擎完整测试
- [ ] 音频文件保存与管理

### 中优先级
- [ ] 系统托盘图标资源
- [ ] 开机自启动功能
- [ ] 多显示器支持优化
- [ ] Windows 平台适配

### 低优先级
- [ ] 应用签名与打包
- [ ] 自动更新功能
- [ ] 多语言 UI 支持






