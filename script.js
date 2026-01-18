
    const CONFIG = {
        warningSizeGB: 1.5,
        compressionLevel: 1 // Level 1 is fastest for web browsers.
    };

    const fileCategories = {
        Images: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico', 'heic', 'tiff'],
        Documents: ['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'xlsx', 'pptx', 'epub'],
        Video: ['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm', 'm4v'],
        Audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'],
        Code: ['js', 'html', 'css', 'py', 'java', 'cpp', 'c', 'php', 'rb', 'json', 'sql', 'ts', 'jsx'],
        Archives: ['zip', 'rar', '7z', 'tar', 'gz']
    };

    const colorMap = {
        Images: '#6366f1', Documents: '#10b981', Video: '#f43f5e',
        Audio: '#f59e0b', Code: '#8b5cf6', Archives: '#64748b', Others: '#94a3b8'
    };

    // State
    let allFiles = [];
    let organizedData = {};

    // Elements
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const dashboard = document.getElementById('dashboard');
    const uploadSection = document.getElementById('uploadSection');
    const distributionContainer = document.getElementById('distributionBars');
    const downloadBtn = document.getElementById('downloadBtn');
    const overlay = document.getElementById('overlay');
    const progressTitle = document.getElementById('progressTitle');
    const progressDetail = document.getElementById('progressDetail');
    const docModal = document.getElementById('docModal');

    // --- MODAL FUNCTIONS ---
    window.openModal = function() {
        docModal.style.display = 'flex';
        document.body.style.overflow = 'hidden'; 
    }
    window.closeModal = function() {
        docModal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
    window.onclick = function(event) {
        if (event.target == docModal) closeModal();
    }

    // --- EVENTS ---
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        processFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => processFiles(e.target.files));
    downloadBtn.addEventListener('click', startDownload);

    // --- CORE LOGIC ---
    function getExtension(name) {
        return name.split('.').pop().toLowerCase();
    }

    function getCategory(ext) {
        for (const [cat, exts] of Object.entries(fileCategories)) {
            if (exts.includes(ext)) return cat;
        }
        return 'Others';
    }

    function formatSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    function processFiles(fileList) {
        if (!fileList.length) return;

        const newFiles = Array.from(fileList);
        allFiles = [...allFiles, ...newFiles];

        const totalSize = allFiles.reduce((acc, f) => acc + f.size, 0);
        const totalSizeGB = totalSize / (1024 * 1024 * 1024);

        organizedData = {};
        const catStats = {};

        allFiles.forEach(file => {
            const ext = getExtension(file.name);
            const cat = getCategory(ext);
            const folderName = ext.toUpperCase();

            if (!organizedData[folderName]) organizedData[folderName] = [];
            organizedData[folderName].push(file);

            if (!catStats[cat]) catStats[cat] = { count: 0, size: 0 };
            catStats[cat].count++;
            catStats[cat].size += file.size;
        });

        updateDashboard(allFiles.length, totalSize, organizedData, catStats);
        
        const warningEl = document.getElementById('memoryWarning');
        warningEl.style.display = totalSizeGB > CONFIG.warningSizeGB ? 'block' : 'none';

        uploadSection.style.display = 'none';
        dashboard.style.display = 'block';
    }

    function updateDashboard(count, size, organized, catStats) {
        document.getElementById('statCount').innerText = count.toLocaleString();
        document.getElementById('statSize').innerText = formatSize(size);
        document.getElementById('statFolders').innerText = Object.keys(organized).length;
        document.getElementById('typeCount').innerText = Object.keys(catStats).length + ' Categories';

        distributionContainer.innerHTML = '';
        const sortedCats = Object.entries(catStats).sort((a, b) => b[1].size - a[1].size);

        sortedCats.forEach(([cat, data]) => {
            const percentage = (data.size / size) * 100;
            const color = colorMap[cat] || colorMap.Others;
            
            const html = `
                <div class="bar-container">
                    <div class="bar-label-row">
                        <span style="font-weight:600; color: ${color}"><i class="fas fa-circle" style="font-size:0.6rem; margin-right:5px;"></i> ${cat}</span>
                        <span style="color: var(--text-muted)">${data.count} files (${formatSize(data.size)})</span>
                    </div>
                    <div class="bar-track">
                        <div class="bar-fill" style="width: ${percentage}%; background: ${color}"></div>
                    </div>
                </div>
            `;
            distributionContainer.innerHTML += html;
        });
    }

    async function startDownload() {
        if (allFiles.length === 0) return;

        const folderName = document.getElementById('folderName').value || 'Organized_Files';
        
        overlay.style.display = 'flex';
        downloadBtn.disabled = true;

        try {
            const zip = new JSZip();
            const root = zip.folder(folderName);
            const totalFiles = allFiles.length;
            let processed = 0;

            progressTitle.innerText = "Building Structure...";
            
            const folderKeys = Object.keys(organizedData);
            
            for (const key of folderKeys) {
                const folder = root.folder(`${key}_Files`);
                const files = organizedData[key];

                for (const file of files) {
                    folder.file(file.name, file.file);
                    processed++;
                    if (processed % 50 === 0) {
                        progressDetail.innerText = `Adding file ${processed} of ${totalFiles}`;
                        await new Promise(r => setTimeout(r, 0));
                    }
                }
            }

            progressTitle.innerText = "Compressing...";
            progressDetail.innerText = "This may take a moment for large batches";

            const content = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: { level: CONFIG.compressionLevel }
            }, (meta) => {
                progressDetail.innerText = `Progress: ${meta.percent.toFixed(0)}%`;
            });

            progressTitle.innerText = "Downloading...";
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${folderName}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            overlay.style.display = 'none';
            downloadBtn.disabled = false;
            alert('Success! Your organized files are downloading.');

        } catch (err) {
            console.error(err);
            overlay.style.display = 'none';
            downloadBtn.disabled = false;
            alert('Error: ' + err.message);
        }
    }