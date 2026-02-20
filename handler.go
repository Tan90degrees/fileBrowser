package main

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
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

// HandleDownloadDir 处理目录下载请求（流式打包为 ZIP）
func (fs *FileServer) HandleDownloadDir(w http.ResponseWriter, r *http.Request) {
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
	if err != nil || !info.IsDir() {
		writeJSON(w, http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "目录不存在",
		})
		return
	}

	// 使用目录名作为 ZIP 文件名
	zipName := info.Name() + ".zip"
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, zipName))

	// 流式写入 ZIP，边打包边传输，无需临时文件
	zw := zip.NewWriter(w)
	defer zw.Close()

	baseDir := filepath.Dir(fullPath)
	err = filepath.WalkDir(fullPath, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return nil // 跳过无法访问的文件
		}

		// 计算 ZIP 内的相对路径
		rel, err := filepath.Rel(baseDir, path)
		if err != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)

		if d.IsDir() {
			// 目录条目结尾加 /
			_, err = zw.Create(rel + "/")
			return err
		}

		fw, err := zw.Create(rel)
		if err != nil {
			return nil
		}

		f, err := os.Open(path)
		if err != nil {
			return nil
		}
		defer f.Close()

		_, err = io.Copy(fw, f)
		return err
	})
	if err != nil {
		// 头部已发送，无法再返回错误响应
		return
	}
}

// HandleUpload 处理文件上传请求（流式处理，无大小限制）
func (fs *FileServer) HandleUpload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, APIResponse{
			Success: false,
			Error:   "仅支持 POST 请求",
		})
		return
	}

	// 目标目录
	targetDir := r.URL.Query().Get("path")
	if targetDir == "" {
		targetDir = "/"
	}

	basePath, err := fs.safePath(targetDir)
	if err != nil {
		writeJSON(w, http.StatusForbidden, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	// 使用流式 multipart reader，逐个处理文件，不缓存到内存
	reader, err := r.MultipartReader()
	if err != nil {
		writeJSON(w, http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "无法解析上传数据",
		})
		return
	}

	uploaded := 0
	checkedTopDirs := map[string]bool{} // 已检查过的顶层目录

	processPart := func(part *multipart.Part) error {
		defer part.Close() // 保证无论是正常退出还是出错都会关闭 part

		if part.FileName() == "" {
			return nil
		}

		contentDisp := part.Header.Get("Content-Disposition")
		_, params, _ := mime.ParseMediaType(contentDisp)
		rawFilename := params["filename"]
		if rawFilename == "" {
			return nil
		}

		relPath := rawFilename
		cleanRel := filepath.Clean(relPath)
		if strings.HasPrefix(cleanRel, "..") || filepath.IsAbs(cleanRel) {
			return nil
		}

		parts := strings.SplitN(filepath.ToSlash(cleanRel), "/", 2)
		if len(parts) > 1 {
			topDir := parts[0]
			if !checkedTopDirs[topDir] {
				checkedTopDirs[topDir] = true
				topDirPath := filepath.Join(basePath, topDir)
				if info, err := os.Stat(topDirPath); err == nil && info.IsDir() {
					return fmt.Errorf("conflict:%s", topDir)
				}
			}
		}

		destPath := filepath.Join(basePath, cleanRel)
		destPath = filepath.Clean(destPath)

		if !strings.HasPrefix(destPath, fs.RootDir) {
			return nil
		}

		if err := os.MkdirAll(filepath.Dir(destPath), 0755); err != nil {
			return nil
		}

		dst, err := os.Create(destPath)
		if err != nil {
			return nil
		}
		defer dst.Close() // 关键：利用 defer 确保第一时间释放文件句柄

		_, err = io.Copy(dst, part)
		if err == nil {
			uploaded++
		}
		return nil
	}

	for {
		part, err := reader.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			break
		}

		err = processPart(part)
		if err != nil && strings.HasPrefix(err.Error(), "conflict:") {
			topDir := strings.TrimPrefix(err.Error(), "conflict:")
			writeJSON(w, http.StatusConflict, APIResponse{
				Success: false,
				Error:   fmt.Sprintf("目录 \"%s\" 已存在，无法上传", topDir),
			})
			return
		}
	}

	writeJSON(w, http.StatusOK, APIResponse{
		Success: true,
		Data:    fmt.Sprintf("成功上传 %d 个文件", uploaded),
	})
}

// HandleDelete 处理文件或目录删除请求
func (fs *FileServer) HandleDelete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete {
		writeJSON(w, http.StatusMethodNotAllowed, APIResponse{
			Success: false,
			Error:   "仅支持 DELETE 请求",
		})
		return
	}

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

	// 禁止删除根目录
	if filepath.Clean(fullPath) == filepath.Clean(fs.RootDir) {
		writeJSON(w, http.StatusForbidden, APIResponse{
			Success: false,
			Error:   "不能删除根目录",
		})
		return
	}

	// Windows 下新建文件可能被杀毒软件短暂占用，导致 RemoveAll 偶尔失败
	// 加入简单的重试机制
	var removeErr error
	for i := 0; i < 5; i++ {
		if removeErr = os.RemoveAll(fullPath); removeErr == nil {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}

	if removeErr != nil {
		writeJSON(w, http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   fmt.Sprintf("删除失败: %v", removeErr),
		})
		return
	}

	writeJSON(w, http.StatusOK, APIResponse{
		Success: true,
		Data:    "删除成功",
	})
}

// writeJSON 写入 JSON 响应
func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
