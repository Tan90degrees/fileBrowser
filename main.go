package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
)

//go:embed static/*
var staticFiles embed.FS

func main() {
	dir := flag.String("dir", ".", "要共享的目录路径")
	port := flag.Int("port", 8080, "监听端口")
	addr := flag.String("addr", "0.0.0.0", "监听地址")
	flag.Parse()

	// 验证目录是否存在
	absDir, err := filepath.Abs(*dir)
	if err != nil {
		log.Fatalf("无法解析目录路径: %v", err)
	}

	info, err := os.Stat(absDir)
	if err != nil || !info.IsDir() {
		log.Fatalf("指定的目录不存在或不是目录: %s", absDir)
	}

	fileServer := NewFileServer(absDir)

	// API 路由
	http.HandleFunc("/api/files", fileServer.HandleListFiles)
	http.HandleFunc("/api/download", fileServer.HandleDownload)
	http.HandleFunc("/api/download-dir", fileServer.HandleDownloadDir)
	http.HandleFunc("/api/preview", fileServer.HandlePreview)
	http.HandleFunc("/api/upload", fileServer.HandleUpload)
	http.HandleFunc("/api/delete", fileServer.HandleDelete)

	// 静态文件服务
	staticFS, err := fs.Sub(staticFiles, "static")
	if err != nil {
		log.Fatalf("无法加载静态资源: %v", err)
	}
	http.Handle("/", http.FileServer(http.FS(staticFS)))

	listenAddr := fmt.Sprintf("%s:%d", *addr, *port)
	fmt.Println("┌─────────────────────────────────────────┐")
	fmt.Println("│         📁 FileBrowser 文件浏览器        │")
	fmt.Println("├─────────────────────────────────────────┤")
	fmt.Printf("│  共享目录: %-28s │\n", absDir)
	fmt.Printf("│  访问地址: %-28s │\n", fmt.Sprintf("http://localhost:%d", *port))
	fmt.Println("└─────────────────────────────────────────┘")

	log.Printf("服务器启动在 %s", listenAddr)
	if err := http.ListenAndServe(listenAddr, nil); err != nil {
		log.Fatalf("服务器启动失败: %v", err)
	}
}
