要实现 Electron 桌面端在 Windows 和 macOS 上的双平台兼容并部署 ONNX Runtime（针对 SenseVoice/Whisper），核心挑战在于**原生插件的跨平台构建**、**动态链接库管理**以及**硬件加速器的差异化配置**。

以下是详细、可落地的专业技术方案：

-----

### 1\. 技术栈选型

  * **基础框架**: Electron (最新稳定版)
  * **原生中介**: **`cmake-js`** (比 `node-gyp` 更适合处理复杂的 C++ 项目和 ONNX 依赖)
  * **C++ 接口**: **`node-addon-api` (N-API)** (确保 ABI 稳定性，一次编写多版本运行)
  * **推理引擎**: **ONNX Runtime C++ API** (官方库)
  * **打包工具**: `electron-builder`

-----

### 2\. 跨平台开发环境准备

| 平台 | 编译器 | 必须工具 |
| :--- | :--- | :--- |
| **Windows** | Visual Studio 2022 (C++ 桌面开发) | CMake, Python 3.x |
| **macOS** | Xcode | CMake, Homebrew |

-----

### 3\. 核心目录结构

建议将 AI 推理逻辑独立为一个原生插件目录，与 Electron 代码解耦：

```text
my-electron-app/
├── src/                # Electron 前端/主进程代码
├── native/             # C++ 原生插件目录
│   ├── CMakeLists.txt  # 跨平台构建配置文件
│   ├── main.cpp        # N-API 绑定入口
│   ├── inference.cpp   # ONNX 推理核心逻辑
│   └── third_party/    # 存放 Windows (.dll) 和 macOS (.dylib) 的 ONNX 库
├── binding.gyp         # (如果不使用 cmake-js)
└── package.json
```

-----

### 4\. 关键步骤：实现跨平台 C++ 插件

#### (1) 编写 `CMakeLists.txt`

这是兼容双平台的关键，用于自动寻找不同系统的库文件：

```cmake
cmake_minimum_required(VERSION 3.15)
project(onnx_addon)

# 自动链接 node-addon-api
execute_process(COMMAND node -p "require('node-addon-api').include"
                OUTPUT_VARIABLE NODE_ADDON_API_DIR OUTPUT_STRIP_TRAILING_WHITESPACE)

include_directories(${NODE_ADDON_API_DIR})

# 根据系统加载不同的 ONNX 库路径
if(WIN32)
    set(ONNX_LIB "${CMAKE_SOURCE_DIR}/third_party/win/onnxruntime.lib")
    set(ONNX_DLL "${CMAKE_SOURCE_DIR}/third_party/win/onnxruntime.dll")
elseif(APPLE)
    set(ONNX_LIB "${CMAKE_SOURCE_DIR}/third_party/mac/libonnxruntime.dylib")
endif()

add_library(${PROJECT_NAME} SHARED main.cpp inference.cpp)
target_link_libraries(${PROJECT_NAME} ${ONNX_LIB})
```

#### (2) 硬件加速差异化配置 (C++)

在 `inference.cpp` 初始化 Session 时，检测系统并启用硬件加速：

```cpp
// Windows: 优先使用 DirectML (兼容 Intel/AMD/NVIDIA)
#ifdef _WIN32
Ort::ThrowOnError(OrtSessionOptionsAppendExecutionProvider_DML(session_options, 0));
#endif

// macOS: 优先使用 CoreML (针对 Apple Silicon 极致优化)
#ifdef __APPLE__
uint32_t coreml_flags = 0;
Ort::ThrowOnError(OrtSessionOptionsAppendExecutionProvider_CoreML(session_options, coreml_flags));
#endif
```

-----

### 5\. Electron 侧的高性能集成

#### (1) 使用 Worker Threads 避免卡顿

不要在 Electron 主进程中运行推理，即使是异步 C++ 也会占用 Node 事件循环。建议将原生插件放在 **Node.js Worker Thread** 中：

```javascript
// worker.js
const { parentPort } = require('worker_threads');
const addon = require('./build/Release/onnx_addon.node');

parentPort.on('message', (audioData) => {
    const result = addon.runInference(audioData); // 调用 C++ 推理
    parentPort.postMessage(result);
});
```

#### (2) 预处理优化

Whisper/SenseVoice 需要将音频转换为 **16kHz 单声道 PCM** 格式。

  * **方案**：在 Electron 中集成 `ffmpeg-static` 或使用 Web Audio API 在渲染进程预处理，只将 `Float32Array` 通过 `SharedArrayBuffer` 传给 C++ 插件，避免大内存拷贝。

-----

### 6\. 打包与分发 (关键避坑)

#### (1) 动态库拷贝

`electron-builder` 默认不会包含 C++ 依赖的 `.dll` 或 `.dylib`。
在 `package.json` 中配置：

```json
"build": {
  "extraResources": [
    {
      "from": "native/third_party/win/onnxruntime.dll",
      "to": "bin/onnxruntime.dll"
    },
    {
      "from": "native/third_party/mac/libonnxruntime.dylib",
      "to": "bin/libonnxruntime.dylib"
    }
  ]
}
```

#### (2) macOS 公证 (Notarization)

macOS 严禁加载未签名的二进制文件。

  * **必须**：使用 Apple Developer 证书对生成的 `.node` 插件和嵌入的 `libonnxruntime.dylib` 进行签名。
  * **配置**：在 `electron-builder` 的 `entitlements.mac.plist` 中开启 `com.apple.security.cs.disable-library-validation`，否则无法加载自定义的 `.node` 文件。

-----

### 7\. 方案总结：如何落地？

1.  **第一步**：从 ONNX Runtime 官网下载 Windows (x64) 和 macOS (ARM64/x64) 的预编译库。
2.  **第二步**：编写 N-API 包装器，将 C++ 推理逻辑导出为 Node.js 函数。
3.  **第三步**：使用 `cmake-js` 分别在 Windows 和 Mac 机器上运行构建命令。
4.  **第四步**：在 Electron 中通过 `ipcMain` 处理 UI 的语音识别请求，并交给后台 Worker 线程运行。
5.  **第五步**：针对 Mac M1/M2 芯片启用 CoreML，针对 Windows 启用 DirectML。

**该方案的优势：**

  * **专业性**：利用了各平台最底层的硬件加速（CoreML/DirectML）。
  * **稳定性**：N-API 确保了 Electron 版本升级后插件不需要重写。
  * **落地性**：解决了 Electron 打包原生库最容易失败的签名和动态链接路径问题。

