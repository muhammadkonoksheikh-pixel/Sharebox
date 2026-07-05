import { auth, db } from './firebase-config.js';
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, set, push, onValue, get, update, remove } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// --- Configuration ---
const CLOUDINARY_URL = "https://api.cloudinary.com/v1_1/drnozpnqy/auto/upload";
const CLOUDINARY_UPLOAD_PRESET = "sharebox_preset"; 
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB Limit

const DOM = {
    themeToggle: document.getElementById('themeToggle'),
    authBtn: document.getElementById('authBtn'),
    logoutBtn: document.getElementById('logoutBtn'),
    userProfile: document.getElementById('userProfile'),
    userNameDisplay: document.getElementById('userNameDisplay'),
    uploadSection: document.getElementById('uploadSection'),
    adminSection: document.getElementById('adminSection'),
    dropZone: document.getElementById('dropZone'),
    fileInput: document.getElementById('fileInput'),
    uploadBtn: document.getElementById('uploadBtn'),
    fileTitle: document.getElementById('fileTitle'),
    searchInput: document.getElementById('searchInput'),
    toast: document.getElementById('toast'),
    catBtns: document.querySelectorAll('.cat-btn'),
    
    mainDashboard: document.getElementById('mainDashboard'),
    topDownloadsGrid: document.getElementById('topDownloadsGrid'),
    recentUploadsGrid: document.getElementById('recentUploadsGrid'),
    searchResults: document.getElementById('searchResults'),
    searchGrid: document.getElementById('searchGrid'),
    searchResultsTitle: document.getElementById('searchResultsTitle'),
    
    qrModal: document.getElementById('qrModal'),
    previewModal: document.getElementById('previewModal'),
    previewContainer: document.getElementById('previewContainer')
};

let currentUser = null;
let allFiles = [];

// --- UI & Utilities ---
const savedTheme = localStorage.getItem('theme') || 'dark-mode';
document.body.className = savedTheme;
DOM.themeToggle.innerHTML = savedTheme === 'dark-mode' ? '<i class="fa-solid fa-moon"></i>' : '<i class="fa-solid fa-sun"></i>';

DOM.themeToggle.addEventListener('click', () => {
    const isDark = document.body.classList.contains('dark-mode');
    document.body.className = isDark ? 'light-mode' : 'dark-mode';
    localStorage.setItem('theme', document.body.className);
    DOM.themeToggle.innerHTML = isDark ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
});

const showToast = (msg, isError = false) => {
    DOM.toast.textContent = msg;
    DOM.toast.style.background = isError ? "var(--danger)" : "var(--primary)";
    DOM.toast.classList.remove('hidden');
    setTimeout(() => DOM.toast.classList.add('hidden'), 4500);
};

const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024, dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

// --- Authentication ---
onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
        DOM.authBtn.classList.add('hidden');
        DOM.userProfile.classList.remove('hidden');
        DOM.userNameDisplay.textContent = user.email.split('@')[0];
        DOM.uploadSection.classList.remove('hidden');
        if(user.email === 'admin@sharebox.com' || user.email.startsWith('admin')) {
            DOM.adminSection.classList.remove('hidden');
        }
    } else {
        DOM.authBtn.classList.remove('hidden');
        DOM.userProfile.classList.add('hidden');
        DOM.uploadSection.classList.add('hidden');
        DOM.adminSection.classList.add('hidden');
    }
});

DOM.logoutBtn.addEventListener('click', () => {
    signOut(auth).then(() => showToast("Logged out successfully")).catch(err => showToast(err.message, true));
});

// --- Upload Logic ---
let selectedFile = null;

DOM.dropZone.addEventListener('click', () => DOM.fileInput.click());
DOM.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); DOM.dropZone.classList.add('dragover'); });
DOM.dropZone.addEventListener('dragleave', () => DOM.dropZone.classList.remove('dragover'));
DOM.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    DOM.dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFileSelection(e.dataTransfer.files[0]);
});
DOM.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFileSelection(e.target.files[0]);
});

const handleFileSelection = (file) => {
    if (file.size > MAX_FILE_SIZE) {
        return showToast(`File size exceeds 100MB limit. Current: ${formatBytes(file.size)}`, true);
    }
    selectedFile = file;
    DOM.dropZone.querySelector('p').textContent = selectedFile.name;
    if(!DOM.fileTitle.value) DOM.fileTitle.value = selectedFile.name.split('.').slice(0, -1).join('.');
};

const getFileTypeCategory = (mime, name) => {
    if(mime.startsWith('image/')) return 'image';
    if(mime.startsWith('video/')) return 'video';
    if(mime.startsWith('audio/')) return 'audio';
    if(mime.includes('pdf') || mime.includes('document') || mime.includes('text') || name.endsWith('.txt') || name.endsWith('.pdf')) return 'document';
    if(mime.includes('zip') || mime.includes('rar') || mime.includes('tar') || name.endsWith('.zip') || name.endsWith('.rar')) return 'archive';
    if(mime.includes('android.package-archive') || name.endsWith('.apk')) return 'apk';
    return 'other';
};

const uploadToCloudinary = (file, onProgress) => {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', CLOUDINARY_URL, true);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percentComplete = (e.loaded / e.total) * 100;
                onProgress(percentComplete);
            }
        };

        xhr.onload = () => {
            try {
                let response = JSON.parse(xhr.responseText);
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(response);
                } else {
                    reject(new Error(response.error?.message || `Cloudinary Error: ${xhr.status}`));
                }
            } catch(e) {
                reject(new Error("Cloudinary Error: File type block or server error."));
            }
        };

        xhr.onerror = () => reject(new Error("Network error during upload. Please check your internet connection."));

        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
        xhr.send(formData);
    });
};

DOM.uploadBtn.addEventListener('click', async () => {
    if (!selectedFile) return showToast("Please select a file first", true);
    const title = DOM.fileTitle.value.trim();
    if (!title) return showToast("Please enter a title", true);

    DOM.uploadBtn.disabled = true;
    DOM.uploadBtn.textContent = "Checking title...";

    try {
        const isDuplicate = allFiles.some(f => f.title.toLowerCase() === title.toLowerCase());
        
        if (isDuplicate) {
            DOM.uploadBtn.disabled = false;
            DOM.uploadBtn.textContent = "Upload to ShareBox";
            return showToast("Title already exists! Please choose another.", true);
        }

        document.getElementById('uploadProgressContainer').classList.remove('hidden');
        const progressBar = document.getElementById('uploadProgressBar');
        progressBar.style.width = '0%';
        DOM.uploadBtn.textContent = "Uploading to Server...";

        // Step 1: Upload to Cloudinary
        const data = await uploadToCloudinary(selectedFile, (progress) => {
            progressBar.style.width = `${progress}%`;
            if(progress === 100) DOM.uploadBtn.textContent = "Saving File Info...";
        });
        
        // Step 2: Save to Firebase with 10-second Auto Timeout Guard
        if(data.secure_url) {
            const newFileRef = push(ref(db, 'files'));
            
            const fileData = {
                title: title,
                fileUrl: data.secure_url,
                fileType: getFileTypeCategory(selectedFile.type, selectedFile.name),
                rawType: selectedFile.type,
                fileSize: selectedFile.size,
                uploader: currentUser.email,
                uploadDate: Date.now(),
                downloadCount: 0
            };

            const saveTask = set(newFileRef, fileData);
            const timeoutTask = new Promise((_, reject) => setTimeout(() => reject(new Error("Firebase Database is blocked or offline! Check Firebase Rules.")), 10000));
            
            await Promise.race([saveTask, timeoutTask]);

            showToast("File uploaded successfully!");
            DOM.fileTitle.value = '';
            selectedFile = null;
            DOM.dropZone.querySelector('p').textContent = "Drag & Drop files here or click to browse";
            DOM.fileInput.value = '';
        }
    } catch (err) {
        showToast(err.message, true);
    } finally {
        setTimeout(() => {
            document.getElementById('uploadProgressContainer').classList.add('hidden');
            DOM.uploadBtn.disabled = false;
            DOM.uploadBtn.textContent = "Upload to ShareBox";
            document.getElementById('uploadProgressBar').style.width = '0%';
        }, 1000);
    }
});

// --- UI Rendering ---
const renderSkeletons = (container, count = 4) => {
    container.innerHTML = '';
    for(let i=0; i<count; i++){
        container.innerHTML += `
            <div class="glass-card skeleton-card">
                <div class="skeleton" style="height: 150px; border-radius: 8px; margin-bottom: 1rem;"></div>
                <div class="skeleton" style="height: 20px; width: 80%; margin-bottom: 0.5rem;"></div>
                <div class="skeleton" style="height: 15px; width: 50%; margin-bottom: 1rem;"></div>
                <div style="display: flex; gap: 0.5rem;">
                    <div class="skeleton" style="height: 35px; flex: 1; border-radius: 6px;"></div>
                    <div class="skeleton" style="height: 35px; flex: 1; border-radius: 6px;"></div>
                    <div class="skeleton" style="height: 35px; flex: 1; border-radius: 6px;"></div>
                </div>
            </div>
        `;
    }
};

const renderEmptyState = (container, message) => {
    container.innerHTML = `
        <div class="empty-state">
            <i class="fa-regular fa-folder-open fa-4x"></i>
            <p>${message}</p>
        </div>
    `;
};

const generateCardHTML = (file) => {
    let preview = '';
    if(file.fileType === 'image') preview = `<img src="${file.fileUrl}" alt="preview" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">`;
    else if(file.fileType === 'video') preview = `<i class="fa-solid fa-file-video fa-2x"></i>`;
    else if(file.fileType === 'audio') preview = `<i class="fa-solid fa-file-audio fa-2x"></i>`;
    else if(file.fileType === 'archive') preview = `<i class="fa-solid fa-file-zipper fa-2x"></i>`;
    else if(file.fileType === 'document') preview = `<i class="fa-solid fa-file-lines fa-2x"></i>`;
    else if(file.fileType === 'apk') preview = `<i class="fa-brands fa-android fa-2x"></i>`;
    else preview = `<i class="fa-solid fa-file fa-2x"></i>`;

    const isAdmin = currentUser && (currentUser.email === 'admin@sharebox.com' || currentUser.email.startsWith('admin'));

    return `
        <div class="glass-card">
            <div class="card-preview" data-type="${file.fileType}" data-url="${file.fileUrl}" title="Click to open/preview">
                ${preview}
                ${file.fileType === 'video' ? '<i class="fa-solid fa-circle-play" style="position:absolute; color:white; font-size:3.5rem; text-shadow:0 4px 10px rgba(0,0,0,0.8); opacity:0.85;"></i>' : ''}
            </div>
            <h3 class="card-title" title="${file.title}">${file.title}</h3>
            <div class="card-meta">
                <span><i class="fa-solid fa-hard-drive"></i> ${formatBytes(file.fileSize)}</span>
                <span title="Downloads"><i class="fa-solid fa-download"></i> <span id="dl-${file.id}">${file.downloadCount || 0}</span></span>
            </div>
            <div class="card-meta">
                <span title="Uploader"><i class="fa-solid fa-user"></i> ${file.uploader.split('@')[0]}</span>
                <span title="Upload Date"><i class="fa-regular fa-calendar"></i> ${formatDate(file.uploadDate)}</span>
            </div>
            <div class="card-actions">
                <button class="btn-primary dl-btn" data-id="${file.id}" data-url="${file.fileUrl}" title="Download"><i class="fa-solid fa-download"></i></button>
                <button class="btn-secondary copy-btn" data-url="${file.fileUrl}" title="Copy Link"><i class="fa-solid fa-link"></i></button>
                <button class="btn-secondary qr-btn" data-url="${file.fileUrl}" title="QR Code"><i class="fa-solid fa-qrcode"></i></button>
                ${isAdmin ? `<button class="btn-secondary del-btn" style="color:var(--danger); border-color:var(--danger);" data-id="${file.id}" title="Delete File"><i class="fa-solid fa-trash"></i></button>` : ''}
            </div>
        </div>
    `;
};

const attachCardListeners = () => {
    document.querySelectorAll('.dl-btn').forEach(btn => btn.addEventListener('click', handleDownload));
    document.querySelectorAll('.copy-btn').forEach(btn => btn.addEventListener('click', handleCopy));
    document.querySelectorAll('.qr-btn').forEach(btn => btn.addEventListener('click', handleQR));
    document.querySelectorAll('.del-btn').forEach(btn => btn.addEventListener('click', handleDelete));
    
    document.querySelectorAll('.card-preview').forEach(el => {
        el.addEventListener('click', (e) => {
            const type = e.currentTarget.dataset.type;
            const url = e.currentTarget.dataset.url;
            if (type === 'image') {
                DOM.previewContainer.innerHTML = `<img src="${url}" alt="Preview">`;
                DOM.previewModal.classList.remove('hidden');
            } else if (type === 'video') {
                DOM.previewContainer.innerHTML = `<video src="${url}" controls autoplay></video>`;
                DOM.previewModal.classList.remove('hidden');
            } else {
                window.open(url, '_blank');
            }
        });
    });
};

const renderFiles = (files, container, emptyMsg) => {
    if(files.length === 0) return renderEmptyState(container, emptyMsg);
    container.innerHTML = files.map(file => generateCardHTML(file)).join('');
    attachCardListeners();
};

const updateDashboard = () => {
    const top = [...allFiles].sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0)).slice(0, 8);
    renderFiles(top, DOM.topDownloadsGrid, "No files downloaded yet.");

    const recent = [...allFiles].sort((a, b) => b.uploadDate - a.uploadDate).slice(0, 12);
    renderFiles(recent, DOM.recentUploadsGrid, "No files uploaded yet.");
};

// Start Data Fetch
renderSkeletons(DOM.topDownloadsGrid, 4);
renderSkeletons(DOM.recentUploadsGrid, 8);

// Firebase Database Listener (Added error checking)
onValue(ref(db, 'files'), (snapshot) => {
    allFiles = [];
    let totalDownloads = 0;
    snapshot.forEach((child) => {
        const data = child.val();
        data.id = child.key;
        allFiles.push(data);
        totalDownloads += data.downloadCount || 0;
    });
    
    if (DOM.searchResults.classList.contains('hidden')) updateDashboard();
    else triggerSearchOrFilter();

    document.getElementById('statUploads').textContent = allFiles.length;
    document.getElementById('statDownloads').textContent = totalDownloads;
}, (error) => {
    // If Firebase Rules block access, this error will show!
    showToast(`Firebase Error: ${error.message}`, true);
    renderEmptyState(DOM.topDownloadsGrid, "Database permission denied. Change Firebase Rules to true.");
    renderEmptyState(DOM.recentUploadsGrid, "Database permission denied. Change Firebase Rules to true.");
});

onValue(ref(db, 'users'), (snapshot) => {
    document.getElementById('statUsers').textContent = snapshot.numChildren() || 0;
});

// --- Search & Filtering ---
let currentCategory = 'all';
let currentSearchTerm = '';

const triggerSearchOrFilter = () => {
    if (currentSearchTerm === '' && currentCategory === 'all') {
        DOM.searchResults.classList.add('hidden');
        DOM.mainDashboard.classList.remove('hidden');
        updateDashboard();
        return;
    }

    DOM.mainDashboard.classList.add('hidden');
    DOM.searchResults.classList.remove('hidden');

    let filtered = allFiles;
    if (currentCategory !== 'all') filtered = filtered.filter(f => f.fileType === currentCategory);
    if (currentSearchTerm !== '') filtered = filtered.filter(f => f.title.toLowerCase().includes(currentSearchTerm));

    DOM.searchResultsTitle.innerHTML = `<i class="fa-solid fa-filter"></i> Results (${filtered.length})`;
    renderFiles(filtered, DOM.searchGrid, "No files match your criteria.");
};

DOM.searchInput.addEventListener('input', (e) => {
    currentSearchTerm = e.target.value.toLowerCase().trim();
    triggerSearchOrFilter();
});

DOM.catBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        DOM.catBtns.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        currentCategory = e.target.dataset.cat;
        triggerSearchOrFilter();
    });
});

// --- Actions (Download, Copy, QR, Delete) ---
async function handleDownload(e) {
    e.stopPropagation();
    const id = e.currentTarget.dataset.id;
    const url = e.currentTarget.dataset.url;
    
    const fileRef = ref(db, `files/${id}`);
    const snapshot = await get(fileRef);
    if(snapshot.exists()) {
        const currentCount = snapshot.val().downloadCount || 0;
        await update(fileRef, { downloadCount: currentCount + 1 });
    }
    
    const dlUrl = url.replace('/upload/', '/upload/fl_attachment/');
    const a = document.createElement('a');
    a.href = dlUrl;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function handleCopy(e) {
    e.stopPropagation();
    navigator.clipboard.writeText(e.currentTarget.dataset.url);
    showToast("Link copied to clipboard!");
}

function handleQR(e) {
    e.stopPropagation();
    const url = e.currentTarget.dataset.url;
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = ''; 
    new QRCode(qrContainer, { text: url, width: 200, height: 200, colorDark : "#000000", colorLight : "#ffffff" });
    DOM.qrModal.classList.remove('hidden');
}

async function handleDelete(e) {
    e.stopPropagation();
    if(confirm("Admin: Are you sure you want to delete this file?")) {
        try {
            await remove(ref(db, `files/${e.currentTarget.dataset.id}`));
            showToast("File deleted successfully.");
        } catch (error) { showToast("Failed to delete.", true); }
    }
}

// Modals Handling
document.getElementById('closeQrBtn').addEventListener('click', () => DOM.qrModal.classList.add('hidden'));
document.getElementById('closePreviewBtn').addEventListener('click', () => {
    DOM.previewModal.classList.add('hidden');
    DOM.previewContainer.innerHTML = ''; 
});
window.addEventListener('click', (e) => {
    if(e.target === DOM.qrModal) DOM.qrModal.classList.add('hidden');
    if(e.target === DOM.previewModal) {
        DOM.previewModal.classList.add('hidden');
        DOM.previewContainer.innerHTML = '';
    }
});