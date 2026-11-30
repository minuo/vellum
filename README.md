# Vellum

Vellum 是一个**本地优先（local-first）** 的 Markdown 笔记与文档工作台。无需账号、无需后端，所有内容保存在当前浏览器中。

## 功能

- **文件夹树**：多级文件夹、内联重命名、拖拽移动笔记/文件夹、展开或折叠全部；删除文件夹后可立即撤销。
- **笔记管理**：新建、删除（可撤销）、置顶、按更新时间/标题/创建时间排序。
- **标签**：为笔记添加或移除标签，点击标签即可筛选（支持中文标签）。
- **全文搜索**：即时匹配标题、标签和正文，显示上下文摘要并高亮。
- **编辑与预览**：编辑 / 分栏 / 预览三种模式，可拖拽调整分栏宽度，支持滚动同步。
- **Markdown 增强**：GitHub 风格表格与任务列表、代码高亮与一键复制、`[[Wiki 双链]]`、反向链接、目录（TOC）。
- **本地图片**：粘贴、拖放或选择图片，存入 IndexedDB，导出时自动内嵌。
- **模板**：将任意笔记保存为模板，从模板快速创建笔记。
- **导入导出**：导入 `.md` / `.markdown` / `.txt`（支持 frontmatter 标题与标签），导出 `.md` 或独立 `.html`。
- **工作区备份**：导出 / 恢复完整 JSON 备份（包含被引用的图片），并显示本地存储占用。
- **专注工具**：焦点模式、番茄钟（15 / 25 / 50 分钟及自定义时长）。
- **命令面板**：`Ctrl/Cmd + K` 快速跳转笔记或执行命令。
- **多标签页提示**：其他标签页写入数据时提示重新加载，避免静默覆盖。
- **离线可用**：生产构建注册 Service Worker，首次加载后可离线打开；提供 Web App Manifest，可安装为独立应用。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 框架 | React 19 + TypeScript |
| 构建 | Vite 8 |
| 样式 | Tailwind CSS 4 |
| Markdown | marked + DOMPurify + highlight.js |
| 图标 | lucide-react |
| 字体 | 自托管 Plus Jakarta Sans / JetBrains Mono（OFL） |
| 测试 | Vitest + jsdom |
| 存储 | localStorage（文本）+ IndexedDB（图片） |

## 快速开始

要求：Node.js 22+ 与 npm。

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`。

### 可用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器（端口 3000） |
| `npm run build` | 输出生产构建到 `dist/` |
| `npm run preview` | 本地预览生产构建 |
| `npm run lint` | TypeScript 类型检查（`tsc --noEmit`） |
| `npm run test` | 运行 Vitest 单元测试 |
| `npm run verify` | 依次运行测试、类型检查与生产构建 |
| `npm run clean` | 删除 `dist/` 构建产物 |

生产构建是纯静态站点，可直接部署到任意静态托管服务，不需要服务端。

## 数据与隐私

- 应用不包含后端，不会上传笔记内容。
- 笔记、文件夹、模板和界面偏好保存在 `localStorage`（常见上限约 5MB）。
- 图片保存在 IndexedDB 中，单张不超过 15MB；较大的图片会自动压缩到最长边 2048px。
- 当 `localStorage` 写入失败（例如配额已满）时，页头与编辑器底部会显示 **Save failed**，请立即通过「Import / Backup」导出备份。
- 超过一周未备份（或首次使用满一周仍未备份）时，启动后会提示一次，可直接打开备份弹窗；备份文件超过 50MB 会被拒绝并给出提示。
- 弹窗支持焦点陷阱；关闭后焦点回到触发按钮，触发元素已卸载时回到主工作区。
- 「Import / Backup」会显示 Workspace 数据占用（以约 5MB 的 localStorage 上限为参考）和浏览器源配额，并可申请持久化存储；获得授权后，浏览器不会在空间不足时自动清理数据。
- 多标签页同时编辑时，其他标签页的写入会触发顶部提示；可选择重新加载以载入最新数据（当前标签页未保存的改动会丢失）。
- 若界面发生未捕获异常，会显示兜底页；数据仍保存在浏览器中，可重新加载，或先导出备份再处理。
- 启动时会清理超过 24 小时且未被任何笔记或模板引用的图片；备份文件只包含实际被引用的图片。
- 数据不会跨浏览器或跨设备同步；清除站点数据会永久删除内容，建议定期导出备份。

## 离线与 PWA

- 生产构建会生成 `sw.js`，预缓存应用壳、全部 JS/CSS chunk、字体和图标；首次在线加载完成后即可离线打开。
- 开发模式（`npm run dev`）不注册 Service Worker，避免缓存干扰；请用 `npm run build` + `npm run preview` 验证离线行为。
- 每次构建都会生成新的缓存版本，旧缓存会在 Service Worker 激活时清理。
- `site.webmanifest` 与 `icons/` 提供安装信息；支持安装为独立窗口应用。
- 字体已本地化到 `public/fonts/`，不再请求 Google Fonts；许可证见同目录 `OFL-*.txt`。

## 部署到 GitHub Pages

1. 在仓库 `Settings → Pages` 中将 Source 设为 **GitHub Actions**。
2. 推送到 `main` 会触发 `.github/workflows/deploy.yml`：安装依赖、运行 `npm run verify`、上传 `dist/` 并发布。
3. 工作流会自动将 `VITE_BASE_PATH` 设为 `/<仓库名>/`，适配 `https://<用户>.github.io/<仓库名>/` 子路径；本地开发与根路径部署仍使用 `/`。
4. 若绑定自定义域名并部署在根路径，请把工作流中的 `VITE_BASE_PATH` 改为 `/`。
5. Manifest、字体、图标与 Service Worker 均按 base 路径生成，切换域名或路径后浏览器会视为新的站点存储。

本地可用以下命令模拟项目页构建：

```bash
VITE_BASE_PATH=/vellum/ npm run build
```

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl/Cmd + K` 或 `Ctrl/Cmd + P` | 打开命令面板 |
| `Ctrl/Cmd + \` | 显示 / 隐藏侧边栏 |
| `Ctrl/Cmd + Shift + F` | 进入 / 退出焦点模式 |
| `Alt + ←` / `Alt + →` | 上一篇 / 下一篇笔记（浏览历史） |
| `Ctrl/Cmd + F` | 在当前笔记中查找 |
| `Ctrl/Cmd + H` | 在当前笔记中查找并替换 |
| `Ctrl/Cmd + B` / `Ctrl/Cmd + I` / `Ctrl/Cmd + L` | 加粗 / 斜体 / 链接 |
| `Tab` / `Shift + Tab` | 缩进 / 取消缩进 |
| `Enter` | 自动续写列表、任务项或引用 |
| `Esc` | 关闭弹层或退出焦点模式 |

在预览区中可直接点击任务复选框、Wiki 链接和代码块的 Copy 按钮。

## 项目结构

```
src/
├─ App.tsx                 # 页面编排、快捷键、弹窗与导出
├─ main.tsx                # React 入口
├─ index.css               # Tailwind 入口与 Markdown 排版样式
├─ components/             # 侧边栏、编辑器、预览、弹窗、番茄钟等
├─ hooks/
│  ├─ useWorkspace.ts      # 全局工作区状态与 localStorage 持久化
│  ├─ useEditorHistory.ts  # 按笔记隔离的撤销 / 重做
│  ├─ useFocusTimer.ts     # 番茄钟状态机
│  └─ useDebouncedValue.ts # 防抖工具
├─ utils/
│  ├─ markdown.ts          # 渲染管线、搜索、导入导出、备份校验
│  └─ imageStore.ts        # IndexedDB 图片存取与回收
├─ data/                   # 内置示例工作区
└─ types/                  # 共享类型定义
```

### 渲染管线

Markdown 渲染顺序：`marked` 解析 → `DOMPurify` 净化 → DOM 后处理（目录 ID、任务索引、代码块工具栏、Wiki 链接、图片占位、搜索高亮）。所有用户内容在进入 DOM 前都会经过净化。

### 构建与性能

- 命令面板、模板弹窗、导入/备份弹窗通过 `React.lazy` 按需加载，首屏只包含编辑器、预览和必要依赖。
- `highlight.js` 使用 `core` 构建并按需注册常用语言（bash、c/cpp/csharp、css、diff、dockerfile、go、ini、java、javascript、json、markdown、php、powershell、python、ruby、rust、scss、sql、typescript、xml、yaml）；新增语言时在 `src/utils/markdown.ts` 中注册。
- 生产构建将 React、Markdown 相关依赖和图标库拆为独立 vendor chunk，便于浏览器长期缓存。
- 全文搜索按笔记对象缓存小写文本，标签统计在标签或笔记集合未变化时直接复用，避免输入时重复扫描。
- Sidebar 使用不含正文的 `NoteMeta`，并按元数据缓存对象；正文变化时只有当前笔记行需要重渲染。
- 字体改为本地 WOFF2，生产构建不再发起任何 Google Fonts 请求；Service Worker 预缓存全部静态资源。

### 状态与持久化

- `useWorkspace` 是唯一的状态源，负责笔记、文件夹、模板、搜索、视图模式等。
- 笔记变更以 350ms 防抖写入 `localStorage`；写入失败会反馈到保存状态。
- 读取时会校验并清洗本地数据（字段兜底、去重、修复失效的 folderId 与循环文件夹），避免损坏数据导致白屏。

## 开发说明

- 单元测试使用 Vitest + jsdom，覆盖任务勾选、Wiki 链接解析、搜索高亮和备份校验；提交前请运行：

```bash
npm run verify
```

- GitHub Actions 在向 `main` 推送或发起 Pull Request 时，会执行 `npm ci` 与 `npm run verify`。

- 新增 Markdown 相关能力时，优先在 `src/utils/markdown.ts` 的渲染管线中实现，并确保经过 DOMPurify 净化。
- 新增持久化字段时，同步更新 `src/types/workspace.ts`、`useWorkspace` 的清洗逻辑与备份校验。

## 浏览器支持

推荐使用最新版 Chrome、Edge、Firefox 或 Safari。应用依赖 IndexedDB、CSS `:has()` 与容器查询等现代浏览器能力。
