// ===== 全局状态 =====
let currentPath = '/';
let allItems = [];
let isGridView = false;

// ===== 初始化 marked（含 hljs 代码高亮） =====
// 等 DOM + 脚本全部加载后再配置，避免 hljs/marked 未定义
window.addEventListener('DOMContentLoaded', () => {
    if (typeof marked !== 'undefined' && typeof hljs !== 'undefined') {
        marked.setOptions({
            highlight: (code, lang) => {
                if (lang && hljs.getLanguage(lang)) {
                    return hljs.highlight(code, { language: lang }).value;
                }
                return hljs.highlightAuto(code).value;
            },
            breaks: true,
            gfm: true,
        });
    }
});

// ===== DOM 元素 =====
const fileList = document.getElementById('fileList');
const fileListHeader = document.getElementById('fileListHeader');
const breadcrumb = document.getElementById('breadcrumb');
const searchInput = document.getElementById('searchInput');
const loading = document.getElementById('loading');
const emptyState = document.getElementById('emptyState');
const fileCount = document.getElementById('fileCount');
const viewToggle = document.getElementById('viewToggle');
const refreshBtn = document.getElementById('refreshBtn');
const previewModal = document.getElementById('previewModal');
const previewTitle = document.getElementById('previewTitle');
const previewBody = document.getElementById('previewBody');
const previewClose = document.getElementById('previewClose');
const previewDownload = document.getElementById('previewDownload');

// ===== 文件图标映射 =====
const FILE_ICONS = {
    folder: { icon: '📁', type: 'folder' },
    // 图片
    jpg: { icon: '🖼️', type: 'image' }, jpeg: { icon: '🖼️', type: 'image' },
    png: { icon: '🖼️', type: 'image' }, gif: { icon: '🖼️', type: 'image' },
    bmp: { icon: '🖼️', type: 'image' }, webp: { icon: '🖼️', type: 'image' },
    svg: { icon: '🖼️', type: 'image' }, ico: { icon: '🖼️', type: 'image' },
    tiff: { icon: '🖼️', type: 'image' }, tif: { icon: '🖼️', type: 'image' },
    avif: { icon: '🖼️', type: 'image' }, heic: { icon: '🖼️', type: 'image' },
    heif: { icon: '🖼️', type: 'image' }, jfif: { icon: '🖼️', type: 'image' },
    psd: { icon: '🖼️', type: 'image' }, raw: { icon: '🖼️', type: 'image' },
    // 视频
    mp4: { icon: '🎬', type: 'video' }, webm: { icon: '🎬', type: 'video' },
    avi: { icon: '🎬', type: 'video' }, mkv: { icon: '🎬', type: 'video' },
    mov: { icon: '🎬', type: 'video' }, flv: { icon: '🎬', type: 'video' },
    wmv: { icon: '🎬', type: 'video' }, m4v: { icon: '🎬', type: 'video' },
    '3gp': { icon: '🎬', type: 'video' },
    m3u8: { icon: '🎬', type: 'video' }, rmvb: { icon: '🎬', type: 'video' },
    rm: { icon: '🎬', type: 'video' },
    // 音频
    mp3: { icon: '🎵', type: 'audio' }, wav: { icon: '🎵', type: 'audio' },
    flac: { icon: '🎵', type: 'audio' }, aac: { icon: '🎵', type: 'audio' },
    m4a: { icon: '🎵', type: 'audio' }, ogg: { icon: '🎵', type: 'audio' },
    wma: { icon: '🎵', type: 'audio' }, ape: { icon: '🎵', type: 'audio' },
    opus: { icon: '🎵', type: 'audio' }, amr: { icon: '🎵', type: 'audio' },
    mid: { icon: '🎵', type: 'audio' }, midi: { icon: '🎵', type: 'audio' },
    // 代码
    js: { icon: '⚡', type: 'code' }, ts: { icon: '⚡', type: 'code' },
    go: { icon: '🐹', type: 'code' }, py: { icon: '🐍', type: 'code' },
    java: { icon: '☕', type: 'code' }, c: { icon: '⚙️', type: 'code' },
    cpp: { icon: '⚙️', type: 'code' }, rs: { icon: '🦀', type: 'code' },
    rb: { icon: '💎', type: 'code' }, php: { icon: '🐘', type: 'code' },
    html: { icon: '🌐', type: 'code' }, css: { icon: '🎨', type: 'code' },
    sh: { icon: '🐚', type: 'code' }, bat: { icon: '🐚', type: 'code' },
    ps1: { icon: '🐚', type: 'code' },
    // 文档
    txt: { icon: '📝', type: 'document' }, md: { icon: '📝', type: 'document' },
    pdf: { icon: '📕', type: 'document' }, doc: { icon: '📘', type: 'document' },
    docx: { icon: '📘', type: 'document' }, xls: { icon: '📊', type: 'document' },
    xlsx: { icon: '📊', type: 'document' }, ppt: { icon: '📙', type: 'document' },
    pptx: { icon: '📙', type: 'document' }, csv: { icon: '📊', type: 'document' },
    // 数据
    json: { icon: '📋', type: 'code' }, xml: { icon: '📋', type: 'code' },
    yaml: { icon: '📋', type: 'code' }, yml: { icon: '📋', type: 'code' },
    toml: { icon: '📋', type: 'code' }, ini: { icon: '📋', type: 'code' },
    sql: { icon: '🗃️', type: 'code' },
    // 压缩包
    zip: { icon: '📦', type: 'archive' }, rar: { icon: '📦', type: 'archive' },
    '7z': { icon: '📦', type: 'archive' }, tar: { icon: '📦', type: 'archive' },
    gz: { icon: '📦', type: 'archive' },
    // 可执行
    exe: { icon: '⚙️', type: 'default' }, msi: { icon: '⚙️', type: 'default' },
    // 日志
    log: { icon: '📄', type: 'document' },
};

function getFileIcon(item) {
    if (item.isDir) return FILE_ICONS.folder;
    return FILE_ICONS[item.extension] || { icon: '📄', type: 'default' };
}

// ===== API 调用 =====
async function fetchFiles(path) {
    loading.style.display = 'flex';
    emptyState.style.display = 'none';
    fileList.innerHTML = '';

    try {
        const res = await fetch(`/api/files?path=${encodeURIComponent(path)}`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || '加载失败');
        }

        currentPath = json.data.path;
        allItems = json.data.items;

        renderFiles(allItems);
        renderBreadcrumb(currentPath);
        updateFileCount(allItems);

        // 更新浏览器 URL（不刷新页面）
        const url = new URL(window.location);
        url.searchParams.set('path', currentPath);
        window.history.pushState({}, '', url);
    } catch (err) {
        fileList.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="var(--red)" stroke-width="1">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="15" y1="9" x2="9" y2="15"/>
                    <line x1="9" y1="9" x2="15" y2="15"/>
                </svg>
                <p>${err.message}</p>
            </div>`;
    } finally {
        loading.style.display = 'none';
    }
}

// ===== 渲染文件列表 =====
function renderFiles(items) {
    fileList.innerHTML = '';

    if (items.length === 0) {
        emptyState.style.display = 'flex';
        fileListHeader.style.display = 'none';
        return;
    }

    emptyState.style.display = 'none';
    fileListHeader.style.display = isGridView ? 'none' : '';

    items.forEach((item, index) => {
        const el = document.createElement('div');
        el.className = 'file-item';
        el.style.animationDelay = `${index * 0.03}s`;

        const iconInfo = getFileIcon(item);
        const itemPath = currentPath === '/'
            ? `/${item.name}`
            : `${currentPath}/${item.name}`;

        const modTime = new Date(item.modTime);
        const timeStr = modTime.toLocaleDateString('zh-CN', {
            year: 'numeric', month: '2-digit', day: '2-digit'
        }) + ' ' + modTime.toLocaleTimeString('zh-CN', {
            hour: '2-digit', minute: '2-digit'
        });

        el.innerHTML = `
            <div class="file-name-cell">
                <div class="file-icon ${iconInfo.type}">${iconInfo.icon}</div>
                <span class="file-name" title="${item.name}">${item.name}</span>
            </div>
            <span class="file-size">${item.sizeStr}</span>
            <span class="file-date">${timeStr}</span>
            <div class="file-actions">
                ${!item.isDir ? `
                    <button class="action-btn" data-action="preview" data-path="${itemPath}" title="预览">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                    </button>
                    <a class="action-btn" href="/api/download?path=${encodeURIComponent(itemPath)}" download title="下载" onclick="event.stopPropagation()">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                            <polyline points="7 10 12 15 17 10"/>
                            <line x1="12" y1="15" x2="12" y2="3"/>
                        </svg>
                    </a>
                    <button class="action-btn action-delete" data-action="delete" data-path="${itemPath}" title="删除" onclick="event.stopPropagation(); deleteItem('${item.name}', '${itemPath}')">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                    </button>
                ` : `
                    <a class="action-btn" href="/api/download-dir?path=${encodeURIComponent(itemPath)}" download title="下载为 ZIP" onclick="event.stopPropagation()">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                            <polyline points="7 10 12 15 17 10"/>
                            <line x1="12" y1="15" x2="12" y2="3"/>
                        </svg>
                    </a>
                    <button class="action-btn action-delete" data-action="delete" data-path="${itemPath}" title="删除" onclick="event.stopPropagation(); deleteItem('${item.name}', '${itemPath}')">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                `}
            </div>
        `;

        // 点击事件
        el.addEventListener('click', (e) => {
            if (e.target.closest('.action-btn')) return;

            if (item.isDir) {
                navigateTo(itemPath);
            } else {
                openPreview(item.name, itemPath);
            }
        });

        // 预览按钮事件
        const previewBtn = el.querySelector('[data-action="preview"]');
        if (previewBtn) {
            previewBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openPreview(item.name, itemPath);
            });
        }

        fileList.appendChild(el);
    });
}

// ===== 删除文件/文件夹 =====
async function deleteItem(name, path) {
    if (!confirm(`确定要删除 "${name}" 吗？此操作不可恢复。`)) {
        return;
    }

    try {
        const res = await fetch(`/api/delete?path=${encodeURIComponent(path)}`, {
            method: 'DELETE'
        });
        const json = await res.json();

        if (json.success) {
            // 删除成功后刷新当前列表
            fetchFiles(currentPath);
        } else {
            alert('删除失败: ' + (json.error || '未知错误'));
        }
    } catch (err) {
        alert('删除出错: ' + err.message);
    }
}

// ===== 面包屑导航 =====
function renderBreadcrumb(path) {
    breadcrumb.innerHTML = '';

    // 根目录
    const homeLink = createBreadcrumbItem('根目录', '/', `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
            <polyline points="9 22 9 12 15 12 15 22"/>
        </svg>
    `);
    breadcrumb.appendChild(homeLink);

    if (path === '/' || path === '.') return;

    const parts = path.split('/').filter(Boolean);
    let accumulated = '';

    parts.forEach((part, index) => {
        accumulated += '/' + part;
        const isLast = index === parts.length - 1;

        // 分隔符
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-separator';
        sep.textContent = '›';
        breadcrumb.appendChild(sep);

        const link = createBreadcrumbItem(part, accumulated);
        if (isLast) link.classList.add('active');
        breadcrumb.appendChild(link);
    });
}

function createBreadcrumbItem(text, path, iconHTML) {
    const a = document.createElement('a');
    a.href = '#';
    a.className = 'breadcrumb-item';
    a.innerHTML = (iconHTML || '') + `<span>${text}</span>`;
    a.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo(path);
    });
    return a;
}

// ===== 导航 =====
function navigateTo(path) {
    searchInput.value = '';
    fetchFiles(path);
}

// ===== 文件计数 =====
function updateFileCount(items) {
    const dirs = items.filter(i => i.isDir).length;
    const files = items.filter(i => !i.isDir).length;
    const parts = [];
    if (dirs > 0) parts.push(`${dirs} 个文件夹`);
    if (files > 0) parts.push(`${files} 个文件`);
    fileCount.textContent = parts.join('，') || '空目录';
}

// ===== 搜索过滤 =====
searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();
    if (!query) {
        renderFiles(allItems);
        updateFileCount(allItems);
        return;
    }

    const filtered = allItems.filter(item =>
        item.name.toLowerCase().includes(query)
    );
    renderFiles(filtered);
    updateFileCount(filtered);
});

// Ctrl+K 快捷键
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
    }
    if (e.key === 'Escape') {
        if (previewModal.classList.contains('active')) {
            closePreview();
        } else {
            searchInput.blur();
            searchInput.value = '';
            renderFiles(allItems);
            updateFileCount(allItems);
        }
    }
});

// ===== 刷新目录 =====
refreshBtn.addEventListener('click', () => {
    fetchFiles(currentPath);
});

// ===== 视图切换 =====
viewToggle.addEventListener('click', () => {
    isGridView = !isGridView;
    fileList.classList.toggle('grid-view', isGridView);
    document.body.classList.toggle('grid-mode', isGridView);

    const gridIcon = viewToggle.querySelector('.grid-icon');
    const listIcon = viewToggle.querySelector('.list-icon');
    gridIcon.style.display = isGridView ? 'none' : '';
    listIcon.style.display = isGridView ? '' : 'none';

    // 重新渲染以更新表头显示
    fileListHeader.style.display = isGridView ? 'none' : '';
});

// ===== 文件上传 =====
const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const uploadBtn = document.getElementById('uploadBtn');
const uploadMenu = document.getElementById('uploadMenu');
const uploadFileBtn = document.getElementById('uploadFileBtn');
const uploadFolderBtn = document.getElementById('uploadFolderBtn');
let currentXHR = null;

// 取消上传
document.getElementById('uploadCancelBtn').addEventListener('click', () => {
    if (currentXHR) {
        currentXHR.abort();
        currentXHR = null;
    }
});

// 下拉菜单切换
uploadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    uploadMenu.classList.toggle('show');
});

// 点击外部关闭菜单
document.addEventListener('click', () => {
    uploadMenu.classList.remove('show');
});

uploadFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    uploadMenu.classList.remove('show');
    fileInput.click();
});

uploadFolderBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    uploadMenu.classList.remove('show');
    folderInput.click();
});

fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
        uploadFiles(fileInput.files, false);
        fileInput.value = '';
    }
});

folderInput.addEventListener('change', () => {
    if (folderInput.files.length > 0) {
        uploadFiles(folderInput.files, true);
        folderInput.value = '';
    }
});

async function uploadFiles(files, isFolder) {
    // 文件夹上传时，先检查顶层目录是否已存在
    if (isFolder && files.length > 0 && files[0].webkitRelativePath) {
        const topDir = files[0].webkitRelativePath.split('/')[0];
        const existing = allItems.find(item => item.isDir && item.name === topDir);
        if (existing) {
            alert(`上传失败: 目录 "${topDir}" 已存在，无法上传`);
            return;
        }
    }

    const formData = new FormData();

    for (const file of files) {
        const relPath = isFolder && file.webkitRelativePath
            ? file.webkitRelativePath
            : file.name;
        formData.append('files', file, relPath);
    }

    // 计算总大小（用于进度显示）
    let totalSize = 0;
    for (const file of files) totalSize += file.size;

    // 进度条元素
    const progressEl = document.getElementById('uploadProgress');
    const progressText = document.getElementById('uploadProgressText');
    const progressPercent = document.getElementById('uploadProgressPercent');
    const progressFill = document.getElementById('uploadProgressFill');

    // 显示进度条
    progressEl.style.display = '';
    progressFill.style.width = '0%';
    progressText.textContent = `上传中... (${files.length} 个文件)`;
    progressPercent.textContent = '0%';

    // UI 按钮禁用
    uploadBtn.disabled = true;

    const xhr = new XMLHttpRequest();
    currentXHR = xhr;
    xhr.open('POST', `/api/upload?path=${encodeURIComponent(currentPath)}`);

    xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            progressFill.style.width = percent + '%';
            progressPercent.textContent = percent + '%';
            progressText.textContent = `上传中... ${formatSize(e.loaded)} / ${formatSize(e.total)}`;
        }
    };

    xhr.onload = () => {
        progressFill.style.width = '100%';
        progressPercent.textContent = '100%';
        try {
            const json = JSON.parse(xhr.responseText);
            if (json.success) {
                progressText.textContent = '上传完成！';
                fetchFiles(currentPath);
            } else {
                progressText.textContent = '上传失败';
                alert('上传失败: ' + (json.error || '未知错误'));
            }
        } catch {
            progressText.textContent = '上传失败';
            alert('上传出错: 服务器响应异常');
        }
        setTimeout(() => { progressEl.style.display = 'none'; }, 2000);
        uploadBtn.disabled = false;
    };

    xhr.onerror = () => {
        currentXHR = null;
        progressText.textContent = '上传出错';
        progressPercent.textContent = '';
        alert('上传出错: 网络异常');
        setTimeout(() => { progressEl.style.display = 'none'; }, 2000);
        uploadBtn.disabled = false;
    };

    xhr.onabort = () => {
        currentXHR = null;
        progressText.textContent = '已取消上传';
        progressPercent.textContent = '';
        progressFill.style.width = '0%';
        setTimeout(() => { progressEl.style.display = 'none'; }, 2000);
        uploadBtn.disabled = false;
    };

    xhr.send(formData);
}

// 格式化文件大小
function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB';
    return (bytes / 1073741824).toFixed(2) + ' GB';
}

// ===== 文件预览 =====
function openPreview(name, path) {
    previewTitle.textContent = name;
    previewDownload.href = `/api/download?path=${encodeURIComponent(path)}`;

    const previewUrl = `/api/preview?path=${encodeURIComponent(path)}`;
    const ext = name.split('.').pop().toLowerCase();

    previewBody.innerHTML = '';

    // 根据文件类型创建预览元素
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff', 'tif', 'avif', 'heic', 'heif', 'jfif'];
    const videoExts = ['mp4', 'webm', 'avi', 'mkv', 'mov', 'flv', 'wmv', 'm4v', '3gp', 'm3u8', 'rmvb', 'rm'];
    const audioExts = ['mp3', 'wav', 'flac', 'aac', 'm4a', 'wma', 'ape', 'opus', 'amr', 'mid', 'midi'];
    const textExts = [
        'txt', 'json', 'xml', 'html', 'css', 'js',
        'go', 'py', 'java', 'c', 'cpp', 'h', 'rs', 'rb', 'php',
        'sh', 'bat', 'ps1', 'yaml', 'yml', 'toml', 'ini', 'cfg',
        'conf', 'log', 'csv', 'sql', 'graphql', 'makefile',
        'gitignore', 'dockerfile', 'mod', 'sum'
    ];
    // 歧义扩展名：可能是代码也可能是媒体，需要检测文件内容
    // code: 当检测为文本时使用的高亮语言, media: 当检测为二进制时的媒体类型
    const ambiguousExts = {
        ts: { code: 'typescript', media: 'video' },
        ogg: { code: null, media: 'audio' },
    };

    if (imageExts.includes(ext)) {
        const img = document.createElement('img');
        img.src = previewUrl;
        img.alt = name;
        img.style.cursor = 'zoom-in';
        img.addEventListener('click', () => {
            img.style.cursor = img.style.maxWidth === 'none' ? 'zoom-in' : 'zoom-out';
            img.style.maxWidth = img.style.maxWidth === 'none' ? '100%' : 'none';
        });
        previewBody.appendChild(img);
    } else if (videoExts.includes(ext)) {
        const video = document.createElement('video');
        video.src = previewUrl;
        video.controls = true;
        video.autoplay = false;
        video.style.maxWidth = '100%';
        previewBody.appendChild(video);
    } else if (audioExts.includes(ext)) {
        const audio = document.createElement('audio');
        audio.src = previewUrl;
        audio.controls = true;
        audio.style.width = '100%';
        previewBody.appendChild(audio);
    } else if (ext === 'pdf') {
        const iframe = document.createElement('iframe');
        iframe.src = previewUrl;
        previewBody.appendChild(iframe);
    } else if (ext === 'md') {
        fetch(previewUrl)
            .then(res => res.text())
            .then(text => {
                const article = document.createElement('article');
                article.className = 'markdown-body';
                article.innerHTML = marked.parse(text);
                previewBody.appendChild(article);
            })
            .catch(() => {
                previewBody.innerHTML = '<p style="color: var(--text-muted)">无法加载文件内容</p>';
            });
    } else if (textExts.includes(ext)) {
        fetch(previewUrl)
            .then(res => res.text())
            .then(text => {
                const wrap = document.createElement('div');
                wrap.className = 'code-preview';

                const pre = document.createElement('pre');
                const code = document.createElement('code');

                // 语言映射
                const langMap = {
                    js: 'javascript', ts: 'typescript', py: 'python',
                    go: 'go', java: 'java', c: 'c', cpp: 'cpp', h: 'cpp',
                    rs: 'rust', rb: 'ruby', php: 'php', sh: 'bash',
                    bat: 'batch', ps1: 'powershell', html: 'html',
                    css: 'css', xml: 'xml', json: 'json', sql: 'sql',
                    yaml: 'yaml', yml: 'yaml', toml: 'ini', ini: 'ini',
                    md: 'markdown', dockerfile: 'dockerfile',
                };
                const lang = langMap[ext] || 'plaintext';
                code.className = `language-${lang}`;
                code.textContent = text;
                pre.appendChild(code);
                wrap.appendChild(pre);
                // 先渲染内容到 DOM，再尝试高亮
                previewBody.appendChild(wrap);

                try {
                    hljs.highlightElement(code);

                    // 注入行号
                    const lines = code.innerHTML.split('\n');
                    const lineCount = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
                    const nums = document.createElement('div');
                    nums.className = 'line-numbers';
                    nums.innerHTML = Array.from({ length: lineCount }, (_, i) =>
                        `<span>${i + 1}</span>`
                    ).join('');
                    pre.insertBefore(nums, code);
                } catch (e) {
                    // hljs 未加载时降级：纯文本，保留行号
                    const lines = text.split('\n');
                    const lineCount = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
                    const nums = document.createElement('div');
                    nums.className = 'line-numbers';
                    nums.innerHTML = Array.from({ length: lineCount }, (_, i) =>
                        `<span>${i + 1}</span>`
                    ).join('');
                    pre.insertBefore(nums, code);
                }
            })
            .catch(() => {
                previewBody.innerHTML = '<p style="color: var(--text-muted)">无法加载文件内容</p>';
            });
    } else if (ambiguousExts[ext]) {
        // 歧义扩展名：通过读取文件头判断是文本还是二进制
        const ambInfo = ambiguousExts[ext];
        fetch(previewUrl)
            .then(res => res.arrayBuffer())
            .then(buffer => {
                const bytes = new Uint8Array(buffer.slice(0, 512));
                // 判断是否为文本：所有字节都在可打印范围内（含 UTF-8 高字节）
                const isText = bytes.every(b =>
                    b === 9 || b === 10 || b === 13 || (b >= 32 && b !== 127)
                );

                if (isText && ambInfo.code) {
                    // 按代码文件渲染
                    const text = new TextDecoder('utf-8').decode(buffer);
                    const wrap = document.createElement('div');
                    wrap.className = 'code-preview';
                    const pre = document.createElement('pre');
                    const code = document.createElement('code');
                    code.className = `language-${ambInfo.code}`;
                    code.textContent = text;
                    pre.appendChild(code);
                    wrap.appendChild(pre);
                    previewBody.appendChild(wrap);
                    try {
                        hljs.highlightElement(code);
                    } catch (e) { /* 降级纯文本 */ }
                    const lines = code.innerHTML.split('\n');
                    const lineCount = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
                    const nums = document.createElement('div');
                    nums.className = 'line-numbers';
                    nums.innerHTML = Array.from({ length: lineCount }, (_, i) => `<span>${i + 1}</span>`).join('');
                    pre.insertBefore(nums, code);
                } else {
                    // 按媒体文件渲染
                    const tag = ambInfo.media === 'video' ? 'video' : 'audio';
                    const el = document.createElement(tag);
                    el.src = previewUrl;
                    el.controls = true;
                    el.style.maxWidth = '100%';
                    if (tag === 'audio') el.style.width = '100%';
                    previewBody.appendChild(el);
                }
            })
            .catch(() => {
                previewBody.innerHTML = '<p style="color: var(--text-muted)">无法加载文件内容</p>';
            });
    } else {
        previewBody.innerHTML = `
            <div class="empty-state" style="padding: 40px">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                </svg>
                <p>此文件类型暂不支持预览</p>
                <p style="font-size: 12px; color: var(--text-muted)">请下载后使用本地应用打开</p>
            </div>
        `;
    }

    previewModal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closePreview() {
    previewModal.classList.remove('active');
    document.body.style.overflow = '';
    // 停止可能正在播放的视频/音频
    const media = previewBody.querySelector('video, audio');
    if (media) media.pause();
}

previewClose.addEventListener('click', closePreview);
// 用 mousedown 记录起点，防止进度条拖拽时误触发关闭
let _overlayMousedownTarget = null;
previewModal.addEventListener('mousedown', (e) => {
    _overlayMousedownTarget = e.target;
});
previewModal.addEventListener('click', (e) => {
    // 只有 mousedown 和 click 都起源于 overlay 本身时才关闭
    if (e.target === previewModal && _overlayMousedownTarget === previewModal) {
        closePreview();
    }
    _overlayMousedownTarget = null;
});

// ===== 浏览器前进/后退按钮支持 =====
window.addEventListener('popstate', () => {
    const url = new URL(window.location);
    const path = url.searchParams.get('path') || '/';
    fetchFiles(path);
});

// ===== 初始化 =====
function init() {
    const url = new URL(window.location);
    const path = url.searchParams.get('path') || '/';
    fetchFiles(path);
}

init();
