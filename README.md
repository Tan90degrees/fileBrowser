# 📁 FileBrowser - Web 文件浏览器

基于 Go 的轻量级 Web 文件浏览器，用于共享指定目录下的文件。

## 功能特性

- 📂 目录浏览与导航（面包屑路径）
- 📥 文件下载
- 👁️ 文件在线预览（图片、视频、音频、文本、PDF）
- 🔍 文件搜索过滤（Ctrl+K 快捷键）
- 🎨 现代深色主题 UI
- 📱 响应式设计，适配移动端
- 🔒 路径遍历攻击防护

## 快速开始

### 编译

```bash
go build -o filebrowser.exe .
```

### 运行

```bash
# 共享当前目录（默认端口 8080）
./filebrowser

# 指定共享目录和端口
./filebrowser -dir /path/to/share -port 9090

# 指定监听地址
./filebrowser -dir /path/to/share -addr 127.0.0.1 -port 8080
```

### 命令行参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `-dir` | `.` | 要共享的目录路径 |
| `-port` | `8080` | HTTP 监听端口 |
| `-addr` | `0.0.0.0` | 监听地址 |

### 访问

启动后在浏览器中打开 `http://localhost:8080` 即可。

## 技术栈

- **后端**: Go 标准库（net/http、embed）
- **前端**: 原生 HTML/CSS/JavaScript
- **部署**: 单一可执行文件，前端资源通过 `go:embed` 嵌入
