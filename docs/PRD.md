# Sonicle 产品需求文档 (PRD)

| 文档版本 | 修改日期 | 修改人 | 备注 |
| :--- | :--- | :--- | :--- |
| v1.0.0 | 2025-12-11 | Sonicle AI Team | 初始版本：核心语音交互与指令系统 |
| v1.1.0 | 2025-12-11 | Sonicle AI Team | 新增模型管理功能 |

## 1. 产品概述 (Product Overview)

### 1.1 产品定义
**Sonicle** 是一款基于 Electron + React 构建的下一代桌面语音交互终端。它利用 SenseVoice 高精度语音识别模型，将传统的"键盘输入"转变为"按键-语音-文本/指令"的流式交互。它不仅是一个语音转文字工具，更是连接用户意图与桌面操作系统的智能桥梁。

### 1.2 核心价值
- **极致效率**：通过全局热键实现"即按即说，松开即得"，无需切换窗口。
- **视觉享受**：采用液态玻璃质感（Liquid Glass）与拟态设计，提供极具科技感的视觉反馈。
- **智能辅助**：从单纯的听写进化为指令执行（打开应用、系统控制），并为未来接入 LLM Agent 奠定基础。
- **隐私优先**：本地运行 SenseVoice 模型，语音数据不上传云端。

### 1.3 目标用户
- 需要大量文本输入的创作者/程序员。
- 追求极致桌面效率的极客用户。
- 习惯语音交互的现代办公人群。

---

## 2. 功能需求 (Functional Requirements)

### 2.1 核心交互：按键语音输入 (Push-to-Talk)

#### 2.1.1 交互流程
1. **触发**：用户按下全局自定义热键（默认 `Cmd/Ctrl+Shift+Space`，可配置）。
2. **反馈**：
   - 屏幕出现"液态玻璃"质感的微型悬浮窗（Hud）。
   - 悬浮窗根据语音音量产生波纹/液态流动动效。
3. **录音**：系统后台调用 SenseVoice 开始采集音频。
4. **结束**：用户松开按键。
5. **处理**：
   - 系统停止录音并进行 VAD（静音检测）截断。
   - 执行 STT（Speech-to-Text）转换。
6. **输出**：
   - **模式 A（文本上屏）**：模拟键盘敲击，将识别结果直接输入到当前光标所在位置。
   - **模式 B（指令执行）**：若识别内容匹配指令规则，则执行对应系统操作（如打开浏览器），不进行文本上屏。

#### 2.1.2 长时间识别模式 (Dictation Mode)
- **触发**：通过悬浮球点击"麦克风"图标锁定录音状态。
- **交互**：悬浮窗常驻，实时显示识别到的流式文本。
- **结束**：再次点击或按下热键结束。

### 2.2 视觉体验：液态悬浮窗 (Liquid HUD)

#### 2.2.1 视觉风格
- **材质**：磨砂玻璃背景 + 高光液态核心（参考 Siri 新版或 Framer Motion 高级动效）。
- **动效**：
   - **Idle（待机）**：轻微呼吸。
   - **Listening（监听中）**：跟随麦克风分贝值，液态核心发生形变、频率波动。
   - **Processing（处理中）**：核心快速旋转或高频闪烁。
   - **Success（完成）**：扩散消失或收缩至托盘。
- **位置**：
   - 默认：跟随鼠标位置（但避免遮挡光标）。
   - 可选：固定在屏幕中央或顶部。

#### 2.2.2 实时反馈
- 录音过程中，悬浮窗上方需实时显示当前识别到的临时文本（若模型支持流式输出），或显示"正在聆听..."状态提示。

### 2.3 指令系统 (Command System)

#### 2.3.1 基础指令（v1.0）
系统需内置基于规则的指令匹配引擎（Regex/Keywords）：
- **应用控制**：
  - "打开浏览器" -> 启动默认浏览器。
  - "打开微信" -> 启动微信。
  - "打开 VSCode" -> 启动 VSCode。
- **系统控制**：
  - "静音" / "取消静音"。
  - "截图"。

#### 2.3.2 扩展机制
- 允许用户在设置中自定义关键词与对应的文件路径/URL。

### 2.4 历史记录 (History & Memory)

- **存储内容**：
  - 原始音频文件（可选，默认保留最近 7 天或按大小限制）。
  - 识别后的文本内容。
  - 识别时间戳。
  - 执行的动作类型（文本输入 vs 指令执行）。
- **UI 展示**：
  - 在主设置窗口提供"历史记录"选项卡。
  - 支持搜索、复制、再次执行文本上屏。
- **隐私**：数据存放在本地 SQLite 数据库，不做云端同步。

### 2.5 模型管理 (Model Management) ⭐ 新增

#### 2.5.1 模型下载
- **来源**：从 [ModelScope](https://modelscope.cn/models/iic/SenseVoiceSmall) 下载 SenseVoice Small 模型。
- **UI 入口**：设置窗口 -> 模型管理选项卡。
- **功能**：
  - 显示模型列表及当前状态（未下载/下载中/已就绪/错误）。
  - 一键下载按钮，显示下载进度。
  - 支持取消下载、删除模型。

#### 2.5.2 环境检测
- 自动检测 Python 环境是否可用。
- 提示用户安装必要的 Python 依赖（torch, funasr, modelscope）。
- 显示模型存储路径。

#### 2.5.3 模型配置
- 支持选择不同模型版本（预留扩展）。
- 语言设置：自动/中文/英文/日语/韩语/粤语。

### 2.6 应用程序状态 (App Lifecycle)

- **后台运行**：
  - 点击关闭按钮默认最小化到系统托盘。
  - 托盘图标右键菜单：设置、查看历史、退出。
- **桌面悬浮球 (Floating Widget)**：
  - **位置**：默认桌面右下角，支持拖拽吸附边缘。
  - **状态**：
    - 常态：半透明小圆点。
    - 激活：展开显示快捷操作（历史、设置、长语音模式开关）。
  - **功能**：作为鼠标操作的入口，补充键盘快捷键。

---

## 3. 非功能需求 (Non-functional Requirements)

### 3.1 性能要求
- **启动速度**：冷启动 < 2s。
- **唤起延迟**：按下热键到 UI 显示 < 100ms。
- **识别延迟**：松开按键后到文字上屏 < 800ms（依赖本地推理加速）。
- **内存占用**：静默状态下主进程 + 渲染进程 < 200MB（不含模型）。

### 3.2 安全性 (Security)
- **权限最小化**：严格遵循 Electron 安全规范（contextIsolation=true, nodeIntegration=false）。
- **数据隐私**：所有语音数据本地处理（Local Inference）或仅通过用户配置的私有 API 传输，不上传第三方公有云。

### 3.3 兼容性
- **OS**：优先支持 macOS（当前开发环境），同时支持 Windows 10/11。
- **屏幕**：支持多显示器，HUD 需出现在光标所在的屏幕。
- **DPI**：完美支持高分屏（4K），UI 不模糊。

---

## 4. 界面设计规范 (UI/UX Specifications)

### 4.1 核心配色 (Theme)
基于 `shadcn/ui` 定制：
- **Primary**: Deep Blue / Violet Gradient (科技感/AI感)。
- **Background**: Glassmorphism (模糊透明背景)。
- **Text**: Inter / SF Pro Display。

### 4.2 关键界面列表
1. **HUD Overlay**：录音时的视觉反馈窗口（无边框、总是置顶、鼠标穿透）。
2. **Settings Window**：
   - 通用（开机自启、快捷键设置）。
   - **模型（SenseVoice 下载与管理）**。⭐ 新增
   - 指令（自定义指令管理）。
   - 历史（时间轴视图）。
3. **Tray Menu**：极简菜单。

---

## 5. 技术架构 (Technical Architecture)

### 5.1 架构分层
```mermaid
graph TD
    A[Electron Main Process] -->|IPC| B[Renderer Process (React)]
    A -->|Spawn| C[Python Inference Engine]
    A -->|node-ffi/nut.js| D[System Operations]
    B -->|Zustand| E[State Management]
    A -->|Better-SQLite3| F[Local Database]
    
    subgraph AI Engine
    C -->|Audio Input| G[Microphone]
    C -->|Model| H[SenseVoice Small]
    C -->|Download| I[ModelScope]
    end
    
    subgraph Core Features
    D -->|Keyboard| J[Global Shortcuts]
    D -->|Robot| K[Simulate Typing]
    end
```

### 5.2 关键技术栈
- **Framework**: Electron 28+, React 18, TypeScript 5.
- **UI Library**: TailwindCSS, Radix UI (shadcn/ui), Framer Motion (关键动效).
- **State**: Zustand (轻量级状态管理).
- **Database**: Better-SQLite3 (存储历史).
- **AI Inference**: 
  - Python 子进程运行 FunASR + SenseVoice。
  - 模型来源：[ModelScope iic/SenseVoiceSmall](https://modelscope.cn/models/iic/SenseVoiceSmall)。
- **System Control**: `nut.js` (模拟键盘输入), `electron-global-shortcut`.

### 5.3 Python 依赖
```
torch>=2.0.0
funasr>=1.0.0
modelscope>=1.9.0
soundfile>=0.12.0
```

---

## 6. 路线图 (Roadmap)

### Phase 1: 核心听写 (Current Scope) ✅ 进行中
- [x] 完成 Electron + React 基础框架搭建。
- [x] 开发"液态玻璃"悬浮窗 UI。
- [x] 实现全局按键监听。
- [x] 本地历史记录存储。
- [x] 模型管理界面与下载功能。
- [ ] 实现麦克风录音。
- [ ] 模拟打字上屏。
- [ ] SenseVoice 推理引擎集成测试。

### Phase 2: 智能指令 (Next Step)
- [ ] 接入 LLM (OpenAI/Claude/Local LLM) 进行语义理解。
- [ ] 实现模糊指令："帮我把这段话发给张三" -> 识别意图 -> 打开微信 -> 搜索张三 -> 粘贴。
- [ ] 结合 Computer Use 技术实现复杂 GUI 操作自动化。

---

## 附录

### A. 模型信息
- **名称**: SenseVoice Small
- **来源**: 阿里达摩院
- **链接**: https://modelscope.cn/models/iic/SenseVoiceSmall
- **特性**:
  - 支持多语言：中、英、日、韩、粤语
  - 高精度语音识别
  - 支持情感识别、音频事件检测
  - 推理速度快（RTF < 0.05）
