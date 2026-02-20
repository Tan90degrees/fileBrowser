package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// FileServer 文件服务器
type FileServer struct {
	RootDir string
}

// NewFileServer 创建一个新的文件服务器
func NewFileServer(rootDir string) *FileServer {
	absPath, err := filepath.Abs(rootDir)
	if err != nil {
		absPath = rootDir
	}
	return &FileServer{RootDir: absPath}
}

// safePath 安全地解析请求路径，防止目录遍历攻击
func (fs *FileServer) safePath(reqPath string) (string, error) {
	// 清理路径
	cleaned := filepath.Clean(reqPath)
	// 禁止绝对路径和 .. 遍历
	if filepath.IsAbs(cleaned) && !strings.HasPrefix(cleaned, fs.RootDir) {
		cleaned = strings.TrimPrefix(cleaned, "/")
		cleaned = strings.TrimPrefix(cleaned, "\\")
	}

	fullPath := filepath.Join(fs.RootDir, cleaned)
	fullPath = filepath.Clean(fullPath)

	// 确保路径在根目录下
	if !strings.HasPrefix(fullPath, fs.RootDir) {
		return "", fmt.Errorf("access denied: path traversal detected")
	}

	return fullPath, nil
}

// APIResponse API 响应结构
type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
}

// DirContent 目录内容响应
type DirContent struct {
	Path  string     `json:"path"`
	Items []FileItem `json:"items"`
}

// HandleListFiles 处理文件列表请求
func (fs *FileServer) HandleListFiles(w http.ResponseWriter, r *http.Request) {
	reqPath := r.URL.Query().Get("path")
	if reqPath == "" {
		reqPath = "/"
	}

	fullPath, err := fs.safePath(reqPath)
	if err != nil {
		writeJSON(w, http.StatusForbidden, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	info, err := os.Stat(fullPath)
	if err != nil {
		writeJSON(w, http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "路径不存在",
		})
		return
	}

	if !info.IsDir() {
		writeJSON(w, http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "请求路径不是目录",
		})
		return
	}

	entries, err := os.ReadDir(fullPath)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   "无法读取目录",
		})
		return
	}

	items := make([]FileItem, 0, len(entries))
	for _, entry := range entries {
		// 跳过隐藏文件（以 . 开头的文件）
		if strings.HasPrefix(entry.Name(), ".") {
			continue
		}

		entryInfo, err := entry.Info()
		if err != nil {
			continue
		}

		item := FileItem{
			Name:      entry.Name(),
			Size:      entryInfo.Size(),
			SizeStr:   FormatSize(entryInfo.Size()),
			ModTime:   entryInfo.ModTime(),
			IsDir:     entry.IsDir(),
			Extension: strings.ToLower(strings.TrimPrefix(filepath.Ext(entry.Name()), ".")),
		}

		if entry.IsDir() {
			item.SizeStr = "-"
		}

		items = append(items, item)
	}

	// 排序：目录在前，文件在后；同类按名称排序
	sort.Slice(items, func(i, j int) bool {
		if items[i].IsDir != items[j].IsDir {
			return items[i].IsDir
		}
		return strings.ToLower(items[i].Name) < strings.ToLower(items[j].Name)
	})

	// 规范化路径为 Unix 风格
	displayPath := filepath.ToSlash(reqPath)
	if !strings.HasPrefix(displayPath, "/") {
		displayPath = "/" + displayPath
	}
	displayPath = filepath.Clean(displayPath)
	displayPath = filepath.ToSlash(displayPath)
	if displayPath != "/" && strings.HasSuffix(displayPath, "/") {
		displayPath = strings.TrimSuffix(displayPath, "/")
	}

	writeJSON(w, http.StatusOK, APIResponse{
		Success: true,
		Data: DirContent{
			Path:  displayPath,
			Items: items,
		},
	})
}

// HandleDownload 处理文件下载请求
func (fs *FileServer) HandleDownload(w http.ResponseWriter, r *http.Request) {
	reqPath := r.URL.Query().Get("path")
	if reqPath == "" {
		writeJSON(w, http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "缺少 path 参数",
		})
		return
	}

	fullPath, err := fs.safePath(reqPath)
	if err != nil {
		writeJSON(w, http.StatusForbidden, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	info, err := os.Stat(fullPath)
	if err != nil || info.IsDir() {
		writeJSON(w, http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "文件不存在",
		})
		return
	}

	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, info.Name()))
	w.Header().Set("Content-Type", GetMimeType(info.Name()))
	w.Header().Set("Content-Length", fmt.Sprintf("%d", info.Size()))

	file, err := os.Open(fullPath)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   "无法打开文件",
		})
		return
	}
	defer file.Close()

	io.Copy(w, file)
}

// HandlePreview 处理文件预览请求
func (fs *FileServer) HandlePreview(w http.ResponseWriter, r *http.Request) {
	reqPath := r.URL.Query().Get("path")
	if reqPath == "" {
		writeJSON(w, http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "缺少 path 参数",
		})
		return
	}

	fullPath, err := fs.safePath(reqPath)
	if err != nil {
		writeJSON(w, http.StatusForbidden, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	info, err := os.Stat(fullPath)
	if err != nil || info.IsDir() {
		writeJSON(w, http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "文件不存在",
		})
		return
	}

	file, err := os.Open(fullPath)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   "无法打开文件",
		})
		return
	}
	defer file.Close()

	// 使用 http.ServeContent 自动支持 Range 请求，
	// 这样视频和音频的进度条拖拽才能正常工作
	mimeType := GetMimeType(info.Name())
	w.Header().Set("Content-Type", mimeType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, info.Name()))
	http.ServeContent(w, r, info.Name(), info.ModTime(), file)
}

// writeJSON 写入 JSON 响应
func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
