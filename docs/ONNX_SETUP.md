# ONNX Runtime 设置指南

## 问题说明

在使用 `sherpa-onnx-node` 时，可能会遇到以下错误：

```
Error: Could not find sherpa-onnx-node. Tried
  ../build/Release/sherpa-onnx.node
  ../build/Debug/sherpa-onnx.node
  ./node_modules/sherpa-onnx-darwin-arm64/sherpa-onnx.node
```

这是因为原生模块需要找到对应的动态链接库。

## 解决方案

### 1. 开发环境

已在 `src/main/index.ts` 中自动设置环境变量：

- **macOS**: `DYLD_LIBRARY_PATH`
- **Windows**: `PATH`
- **Linux**: `LD_LIBRARY_PATH`

**重启开发服务器后生效**：

```bash
# 停止当前开发服务器（Ctrl+C）
# 重新启动
npm run dev
```

### 2. 生产环境

`package.json` 中已配置 `asarUnpack`，确保原生模块被正确解压：

```json
"asarUnpack": [
  "node_modules/sherpa-onnx-node/**/*",
  "node_modules/sherpa-onnx-darwin-*/**/*",
  "node_modules/sherpa-onnx-win-*/**/*",
  "node_modules/sherpa-onnx-linux-*/**/*"
]
```

打包后的应用会自动找到这些库。

### 3. 手动设置（可选）

如果自动设置不生效，可以手动设置环境变量：

#### macOS

```bash
export DYLD_LIBRARY_PATH=/path/to/sonicle/node_modules/sherpa-onnx-darwin-arm64:$DYLD_LIBRARY_PATH
npm run dev
```

#### Windows (PowerShell)

```powershell
$env:PATH = "C:\path\to\sonicle\node_modules\sherpa-onnx-win-x64;$env:PATH"
npm run dev
```

#### Linux

```bash
export LD_LIBRARY_PATH=/path/to/sonicle/node_modules/sherpa-onnx-linux-x64:$LD_LIBRARY_PATH
npm run dev
```

## 验证安装

运行以下命令检查 sherpa-onnx-node 是否正确安装：

```bash
# 检查原生模块文件
ls -la node_modules/sherpa-onnx-darwin-arm64/  # macOS ARM64
ls -la node_modules/sherpa-onnx-win-x64/       # Windows x64
ls -la node_modules/sherpa-onnx-linux-x64/     # Linux x64

# 应该看到 sherpa-onnx.node 和相关 .dylib/.dll/.so 文件
```

## 故障排除

### 问题 1: 找不到动态库

**症状**: `Error: Could not find sherpa-onnx-node`

**解决**:
1. 确认已安装 `sherpa-onnx-node`: `npm install`
2. 检查对应平台的包是否安装（查看 `node_modules/` 目录）
3. 重启开发服务器
4. 如果还是不行，尝试手动设置环境变量

### 问题 2: 架构不匹配

**症状**: `Error: dlopen ... wrong architecture`

**解决**:
1. 确认你的系统架构（`uname -m` 或 `echo $PROCESSOR_ARCHITECTURE`）
2. 删除 `node_modules` 重新安装：
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

### 问题 3: 权限问题

**症状**: `Error: EACCES: permission denied`

**解决**:
```bash
# macOS/Linux
chmod +x node_modules/sherpa-onnx-*/sherpa-onnx.node
chmod +x node_modules/sherpa-onnx-*/*.dylib
chmod +x node_modules/sherpa-onnx-*/*.so
```

## 平台支持

| 平台 | 架构 | npm 包 | 状态 |
|------|------|--------|------|
| macOS | ARM64 | `sherpa-onnx-darwin-arm64` | ✅ |
| macOS | x64 | `sherpa-onnx-darwin-x64` | ✅ |
| Windows | x64 | `sherpa-onnx-win-x64` | ✅ |
| Windows | ia32 | `sherpa-onnx-win-ia32` | ✅ |
| Linux | x64 | `sherpa-onnx-linux-x64` | ✅ |
| Linux | ARM64 | `sherpa-onnx-linux-arm64` | ✅ |

## 参考资料

- [sherpa-onnx GitHub](https://github.com/k2-fsa/sherpa-onnx)
- [sherpa-onnx-node NPM](https://www.npmjs.com/package/sherpa-onnx-node)




