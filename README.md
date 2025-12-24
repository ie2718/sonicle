# Sonicle

<div align="center">

<img src="resources/icon.png" alt="Sonicle Logo" width="128" height="128">

### Your Voice Interaction Terminal
### 你的语音交互终端

---

[![Electron](https://img.shields.io/badge/Electron-28+-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18+-61DAFB?logo=react&logoColor=black)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5+-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![ONNX Runtime](https://img.shields.io/badge/ONNX-Runtime-blue?logo=onnx&logoColor=white)](https://onnxruntime.ai/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[English](#english) | [中文](#中文)

</div>

---

<a name="english"></a>
## 🌟 English

Sonicle is a privacy-first desktop voice assistant that integrates local speech recognition, voice typing, and system control into a seamless experience.

### ✨ Core Features

#### 1. 🎙️ High-Fidelity Voice Recognition
- **Local ONNX Engine**: Powered by **SenseVoice** and **Whisper** models running entirely on your device.
- **Privacy First**: No audio data is uploaded to the cloud. Your voice stays yours.
- **File Transcription**: Drag and drop audio/video files to transcribe them instantly with timestamps.

#### 2. ⌨️ Instant Voice Typing
- **Push-to-Talk**: Hold `Alt` (or custom key) to speak, release to type.
- **Universal Input**: Works in any application—Word, VS Code, Browser, Notes, etc.
- **Smart Formatting**: Automatically handles punctuation and capitalization.

#### 3. ⚡ Quick Wake & Commands
- **Global Hotkeys**: Activate Sonicle from anywhere with customizable shortcuts.
- **System Control**: Execute commands like "Open Browser", "Mute System", or "Screenshot" via voice.
- **Liquid HUD**: Beautiful, non-intrusive visual feedback that floats on your screen.

### 🛠️ Advanced Tools

- **📝 Text Editor**: Built-in editor for reviewing and refining transcriptions.
- **🤖 AI Enhancement**: Integrate with **Ollama**, **OpenAI**, **Claude**, or **Gemini** to summarize, proofread, or translate your text.
- **📚 Voice Library**: Manage your recording history with search and playback capabilities.

### 🚀 Quick Start

1. **Download**: Get the latest release for macOS or Windows.
2. **Install**: Run the installer.
3. **Setup**:
   - Launch Sonicle.
   - Go to Settings > Models and download a speech model (SenseVoice recommended).
   - Configure your preferred AI provider (optional).
4. **Use**: Hold `Alt` to start speaking!

---

<a name="中文"></a>
## 🌟 中文

Sonicle 是一款隐私优先的桌面语音助手，集成了本地语音识别、语音输入和系统控制，为您带来流畅的交互体验。

### ✨ 核心功能

#### 1. 🎙️ 高保真语音识别 (纯语音/视频)
- **本地 ONNX 引擎**：基于 **SenseVoice** 和 **Whisper** 模型，无需联网即可在设备上高效运行。
- **隐私安全**：所有音频数据仅在本地处理，绝不上传云端。
- **文件转写**：支持拖拽音频或视频文件，快速生成带时间戳的逐字稿。

#### 2. ⌨️ 极速语音输入
- **按住说话**：按住 `Alt`（或自定义键）说话，松开即刻上屏。
- **通用输入**：支持所有应用程序——Word、VS Code、浏览器、备忘录等。
- **智能排版**：自动处理标点符号和大小写，让输入更流畅。

#### 3. ⚡ 快捷唤醒与指令
- **全局热键**：随时随地通过自定义快捷键唤醒。
- **系统控制**：通过语音执行"打开浏览器"、"静音"、"截图"等系统指令。
- **液态 HUD**：精美的悬浮视觉反馈，不打扰您的工作流。

### 🛠️ 辅助功能

- **📝 文本编辑**：内置编辑器，方便查看和校对转写内容。
- **🤖 AI 文字处理**：接入 **Ollama**、**OpenAI**、**Claude** 或 **Gemini**，一键对识别结果进行润色、摘要或翻译。
- **📚 语音库**：本地管理所有录音历史，支持全文搜索和音频回放。

### 🚀 快速开始

1. **下载**：获取适用于 macOS 或 Windows 的最新版本。
2. **安装**：运行安装程序。
3. **配置**：
   - 启动 Sonicle。
   - 进入 设置 > 模型管理，下载语音识别模型（推荐 SenseVoice）。
   - 配置 AI 服务商（可选）。
4. **使用**：按住 `Alt` 键开始说话！

### 💻 开发构建

```bash
# 克隆仓库
git clone https://github.com/ie2718/sonicle.git
cd sonicle

# 安装依赖
npm install

# 开发模式
npm run dev

# 构建安装包
npm run build
```

---

### ❤️ Acknowledgements / 致谢

Sonicle stands on the shoulders of giants. We deeply appreciate the following open-source projects:

- **[Sherpa-ONNX](https://github.com/k2-fsa/sherpa-onnx)**: Next-gen Kaldi with ONNX Runtime, enabling our robust local speech recognition.
- **[SenseVoice](https://github.com/FunAudioLLM/SenseVoice)**: FunAudioLLM's high-accuracy multilingual speech model.
- **[Whisper](https://github.com/openai/whisper)**: OpenAI's robust speech recognition model.
- **[Electron](https://www.electronjs.org/)** & **[React](https://reactjs.org/)**: The foundation of our cross-platform desktop experience.

<div align="center">

Made with ❤️ by Sonicle Team

</div>
