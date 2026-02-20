package main

import (
	"fmt"
	"mime"
	"path/filepath"
	"strings"
	"time"
)

// FileItem 表示一个文件或目录的信息
type FileItem struct {
	Name      string    `json:"name"`
	Size      int64     `json:"size"`
	SizeStr   string    `json:"sizeStr"`
	ModTime   time.Time `json:"modTime"`
	IsDir     bool      `json:"isDir"`
	Extension string    `json:"extension"`
}

// FormatSize 将字节大小转换为人类可读的格式
func FormatSize(bytes int64) string {
	const (
		KB = 1024
		MB = KB * 1024
		GB = MB * 1024
		TB = GB * 1024
	)

	switch {
	case bytes >= TB:
		return fmt.Sprintf("%.2f TB", float64(bytes)/float64(TB))
	case bytes >= GB:
		return fmt.Sprintf("%.2f GB", float64(bytes)/float64(GB))
	case bytes >= MB:
		return fmt.Sprintf("%.2f MB", float64(bytes)/float64(MB))
	case bytes >= KB:
		return fmt.Sprintf("%.2f KB", float64(bytes)/float64(KB))
	default:
		return fmt.Sprintf("%d B", bytes)
	}
}

// GetMimeType 根据文件扩展名获取 MIME 类型
func GetMimeType(filename string) string {
	ext := strings.ToLower(filepath.Ext(filename))
	mimeType := mime.TypeByExtension(ext)
	if mimeType == "" {
		return "application/octet-stream"
	}
	return mimeType
}

// IsPreviewable 判断文件是否可以在浏览器中预览
func IsPreviewable(filename string) bool {
	ext := strings.ToLower(filepath.Ext(filename))
	previewExts := map[string]bool{
		// 图片
		".jpg": true, ".jpeg": true, ".png": true, ".gif": true,
		".bmp": true, ".webp": true, ".svg": true, ".ico": true,
		".tiff": true, ".tif": true, ".avif": true, ".heic": true,
		".heif": true, ".jfif": true, ".psd": true, ".raw": true,
		// 视频
		".mp4": true, ".webm": true, ".ogg": true, ".avi": true,
		".mkv": true, ".mov": true, ".flv": true, ".wmv": true,
		".m4v": true, ".3gp": true, ".m3u8": true,
		".rmvb": true, ".rm": true,
		// 音频
		".mp3": true, ".wav": true, ".flac": true, ".aac": true,
		".m4a": true, ".wma": true, ".ape": true, ".opus": true,
		".amr": true, ".mid": true, ".midi": true,
		// 文本
		".txt": true, ".md": true, ".json": true, ".xml": true,
		".html": true, ".css": true, ".js": true, ".ts": true,
		".go": true, ".py": true, ".java": true, ".c": true, ".cpp": true,
		".h": true, ".rs": true, ".rb": true, ".php": true, ".sh": true,
		".bat": true, ".ps1": true, ".yaml": true, ".yml": true,
		".toml": true, ".ini": true, ".cfg": true, ".conf": true,
		".log": true, ".csv": true, ".sql": true, ".graphql": true,
		".dockerfile": true, ".makefile": true, ".gitignore": true,
		// PDF
		".pdf": true,
	}
	return previewExts[ext]
}
