# Sonicle 开发计划 (Development Plan)

## 📊 项目状态

| 模块 | 状态 | 完成度 |
|------|------|--------|
| 项目框架 | ✅ 完成 | 100% |
| UI 组件 | ✅ 完成 | 90% |
| 模型管理 | ✅ 完成 | 85% |
| 语音识别 | 🔄 进行中 | 40% |
| 键盘模拟 | ⏳ 待开发 | 0% |
| 系统打包 | ⏳ 待开发 | 0% |

---

## 🏗️ Phase 1: 核心功能 (当前阶段)

### Sprint 1: 基础架构 ✅
**时间**: 2025-12-11

- [x] Electron + React + TypeScript 项目搭建
- [x] Vite 构建配置
- [x] TailwindCSS + shadcn/ui 集成
- [x] 主进程/渲染进程/预加载脚本架构
- [x] IPC 通信层设计

### Sprint 2: 核心服务 ✅
**时间**: 2025-12-11

- [x] WindowManager 窗口管理
- [x] SettingsService 设置服务
- [x] DatabaseService 数据库服务
- [x] HotkeyService 热键服务
- [x] CommandService 指令服务
- [x] ModelService 模型管理服务

### Sprint 3: UI 界面 ✅
**时间**: 2025-12-11

- [x] 液态玻璃 HUD 组件
- [x] 设置页面（通用/模型/快捷键/指令/历史）
- [x] 悬浮球组件
- [x] 动效系统（Framer Motion）

### Sprint 4: 语音识别 🔄
**目标时间**: 2025-12-12

- [x] Python 推理引擎脚本
- [x] ModelScope 模型下载
- [ ] 麦克风录音实现
- [ ] 音频格式转换
- [ ] SenseVoice 集成测试
- [ ] 实时语音流处理

### Sprint 5: 输入输出 ⏳
**目标时间**: 2025-12-13

- [ ] nut.js 键盘模拟集成
- [ ] 文本输入到光标位置
- [ ] 指令执行优化
- [ ] 剪贴板操作

---

## 🚀 Phase 2: 功能完善

### Sprint 6: 系统集成
- [ ] 系统托盘完善
- [ ] 开机自启动
- [ ] 多显示器支持
- [ ] Windows 平台适配

### Sprint 7: 用户体验
- [ ] 首次使用引导
- [ ] 错误处理优化
- [ ] 性能优化
- [ ] 动画细节打磨

### Sprint 8: 打包发布
- [ ] 应用图标设计
- [ ] Electron Builder 配置
- [ ] 代码签名
- [ ] 自动更新

---

## 🔮 Phase 3: 智能化 (规划中)

### LLM 集成
- [ ] OpenAI API 对接
- [ ] Claude API 对接
- [ ] 本地 LLM 支持
- [ ] 语义理解引擎

### Computer Use
- [ ] 屏幕分析
- [ ] GUI 元素识别
- [ ] 自动化操作
- [ ] 复杂指令执行

---

## 📁 项目结构

```
sonicle/
├── docs/                    # 文档
│   ├── PRD.md              # 产品需求文档
│   ├── CHANGELOG.md        # 更新日志
│   └── DEVELOPMENT.md      # 开发计划（本文件）
│
├── python/                  # Python 推理引擎
│   ├── inference.py        # SenseVoice 推理脚本
│   └── requirements.txt    # Python 依赖
│
├── resources/               # 应用资源
│   └── (待添加图标资源)
│
├── src/
│   ├── main/               # Electron 主进程
│   │   ├── index.ts        # 主进程入口
│   │   ├── ipc/            # IPC 处理器
│   │   ├── services/       # 核心服务
│   │   └── windows/        # 窗口管理
│   │
│   ├── preload/            # 预加载脚本
│   │   └── index.ts
│   │
│   ├── renderer/           # React 渲染进程
│   │   ├── components/     # UI 组件
│   │   ├── hooks/          # 自定义 Hooks
│   │   ├── pages/          # 页面组件
│   │   ├── stores/         # Zustand 状态
│   │   └── styles/         # 全局样式
│   │
│   └── shared/             # 共享代码
│       ├── constants/      # 常量定义
│       └── types/          # TypeScript 类型
│
├── package.json
├── tsconfig.json
├── vite.config.ts
└── tailwind.config.js
```

---

## 🛠️ 开发环境

### 必需工具
- Node.js 18+
- Python 3.8+ (用于 SenseVoice)
- npm 或 yarn

### 推荐 IDE
- VS Code / Cursor
- 推荐插件: ESLint, Prettier, Tailwind CSS IntelliSense

### 开发命令
```bash
# 安装依赖
npm install

# 安装 Python 依赖（首次）
pip install -r python/requirements.txt

# 启动开发服务器
npm run dev

# 构建应用
npm run build

# 打包应用
npm run dist
```

---

## 📝 开发规范

### 代码风格
- 使用 TypeScript strict 模式
- 遵循 ESLint 规则
- 组件使用函数式 + Hooks
- 文件命名使用 PascalCase（组件）或 camelCase（工具）

### Git 提交规范
```
feat: 新功能
fix: Bug 修复
docs: 文档更新
style: 代码格式
refactor: 重构
perf: 性能优化
test: 测试
chore: 构建/工具
```

### 分支策略
- `main`: 稳定版本
- `develop`: 开发分支
- `feature/*`: 功能分支
- `fix/*`: 修复分支

---

## 🤝 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'feat: Add some AmazingFeature'`)
4. 推送分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

---

## 📞 联系方式

如有问题或建议，请通过以下方式联系：

- GitHub Issues
- Email: (待添加)

---

*最后更新: 2025-12-11*






