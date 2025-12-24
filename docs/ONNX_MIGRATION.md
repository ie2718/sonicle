# ONNX Runtime 迁移指南

本文档描述了将 Sonicle 从 Python 推理方案迁移到 ONNX Runtime 方案的改造内容。

## 背景

原方案使用 Python + FunASR 进行语音识别，存在以下问题：

1. **依赖复杂**：需要安装 Python 环境和大量依赖包
2. **启动缓慢**：Python 进程启动和模型加载需要较长时间
3. **跨平台打包困难**：需要为每个平台打包 Python 环境
4. **内存占用高**：Python 进程额外占用内存

## 新方案

使用 `sherpa-onnx-node` 原生 Node.js 插件，优势：

1. **零 Python 依赖**：纯 Node.js 原生插件
2. **启动快速**：原生代码直接加载，无需 Python 解释器
3. **跨平台支持**：自动安装对应平台的原生库
4. **内存高效**：直接在 Node.js 进程中运行
5. **硬件加速**：支持 CoreML (macOS) 和 DirectML (Windows)

## 架构变化

### 新增服务

- `OnnxService.ts`：ONNX Runtime 语音识别服务
  - 管理 ONNX 模型下载
  - 初始化 sherpa-onnx 识别器
  - 执行语音识别

### 修改服务

- `ModelService.ts`：
  - 新增 ONNX 模型类型支持
  - 支持直接下载 tar.bz2 压缩包
  - 自动解压模型文件

- `RecognitionService.ts`：
  - 根据模型类型自动选择识别引擎
  - ONNX 模型使用 `OnnxService`
  - Python 模型使用原有 `PythonService`（兼容）

### 类型更新

- `types/index.ts`：
  - 新增 `ModelBackend` 类型
  - 更新 `RecognitionConfig` 注释

### 配置更新

- `constants/index.ts`：
  - 默认模型改为 `sensevoice-onnx`

- `package.json`：
  - 添加 `sherpa-onnx-node` 依赖
  - 配置 `asarUnpack` 解压原生模块

## 模型对比

| 模型 ID | 类型 | 大小 | 依赖 | 推荐 |
|---------|------|------|------|------|
| `sensevoice-onnx` | ONNX | ~450MB | 无 | ✅ 推荐 |
| `sensevoice-small` | Python | ~450MB | Python + FunASR | 兼容 |

## 使用方式

### 安装依赖

```bash
npm install
```

`sherpa-onnx-node` 会自动安装对应平台的原生库：
- macOS ARM64: `sherpa-onnx-darwin-arm64`
- macOS x64: `sherpa-onnx-darwin-x64`
- Windows x64: `sherpa-onnx-win-x64`
- Linux x64: `sherpa-onnx-linux-x64`

### 下载模型

在设置页面选择 "SenseVoice ONNX (推荐)" 模型并下载。

模型会自动从 GitHub Releases 下载并解压到：
```
~/Library/Application Support/Sonicle/onnx-models/sensevoice-onnx/
```

### 硬件加速

ONNX 引擎会自动检测平台并启用硬件加速：

- **macOS**：使用 CoreML（针对 Apple Silicon 优化）
- **Windows**：使用 DirectML（支持 Intel/AMD/NVIDIA）
- **Linux**：使用 CPU

## 兼容性

### 保留 Python 方案

原有的 Python 推理方案完全保留，用户可以：

1. 选择 `sensevoice-small` 模型使用 Python 方案
2. 如果 ONNX 方案出现问题，可以回退到 Python 方案

### 迁移路径

1. 新用户默认使用 ONNX 方案
2. 现有用户可以在设置中切换模型
3. 切换模型后需要重新下载

## 打包注意事项

### macOS

确保 `entitlements.mac.plist` 包含：
```xml
<key>com.apple.security.cs.disable-library-validation</key>
<true/>
```

### Windows

Windows 用户需要安装 Visual C++ Redistributable。

### 原生模块解压

`package.json` 中配置了 `asarUnpack`，确保原生模块被解压：

```json
"asarUnpack": [
  "node_modules/sherpa-onnx-node/**/*",
  "node_modules/sherpa-onnx-darwin-*/**/*",
  "node_modules/sherpa-onnx-win-*/**/*",
  "node_modules/sherpa-onnx-linux-*/**/*"
]
```

## 性能对比

| 指标 | Python 方案 | ONNX 方案 |
|------|-------------|-----------|
| 首次启动 | ~5-10s | ~1-2s |
| 模型加载 | ~3-5s | ~0.5-1s |
| 识别延迟 | ~200-500ms | ~50-200ms |
| 内存占用 | ~500MB+ | ~200MB |

## 故障排除

### ONNX 模块加载失败

1. 确保已运行 `npm install`
2. 检查是否安装了对应平台的原生库
3. 尝试删除 `node_modules` 重新安装

### 模型下载失败

1. 检查网络连接
2. 尝试使用代理
3. 手动下载模型并解压到指定目录

### 识别结果为空

1. 检查音频格式（需要 16kHz 单声道 PCM）
2. 检查麦克风权限
3. 尝试增加录音时长

## 参考资料

- [sherpa-onnx GitHub](https://github.com/k2-fsa/sherpa-onnx)
- [sherpa-onnx-node NPM](https://www.npmjs.com/package/sherpa-onnx-node)
- [SenseVoice 模型](https://github.com/FunAudioLLM/SenseVoice)




