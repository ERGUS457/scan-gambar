// Universal OCR Scanner Logic

// DOM Elements
const themeToggle = document.getElementById('themeToggle');
const imageInput = document.getElementById('imageInput');
const introArea = document.getElementById('introArea');
const processingSection = document.getElementById('processingSection');
const resultSection = document.getElementById('resultSection');
const imagePreview = document.getElementById('imagePreview');
const extBtn = document.getElementById('cropBtn'); // Extract Text Btn
const reselectBtn = document.getElementById('reselectBtn');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');
const statusText = document.getElementById('statusText');
const statusLog = document.getElementById('statusLog');
const resultTextarea = document.getElementById('resultTextarea');
const saveSheetsBtn = document.getElementById('saveSheetsBtn');

// UI States
const idleStatusUI = document.getElementById('idleStatusUI');
const activeStatusUI = document.getElementById('activeStatusUI');
const statusPulse = document.getElementById('statusPulse');

// Toast Notification Elements
const toast = document.getElementById('toast');
const toastIcon = document.getElementById('toastIcon');
const toastMessage = document.getElementById('toastMessage');

// Cropper instance
let cropper = null;

// Theme Management
function initTheme() {
    if (localStorage.getItem('theme') === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
}

themeToggle.addEventListener('click', () => {
    document.documentElement.classList.toggle('dark');
    if (document.documentElement.classList.contains('dark')) {
        localStorage.setItem('theme', 'dark');
    } else {
        localStorage.setItem('theme', 'light');
    }
});

// Load settings from localStorage (if any)
function initSettings() {
    // Currently no dynamic settings to init
}

// File Upload Handling
imageInput.addEventListener('change', handleFileSelect);

// Reselect image handler
if (reselectBtn) {
    reselectBtn.addEventListener('click', () => {
        imageInput.click();
    });
}

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        showToast('Mohon pilih file gambar yang valid (JPG/PNG)', 'error');
        return;
    }

    // Hide intro
    if (introArea) {
        introArea.classList.add('hidden');
    }

    // Reset UI
    resultSection.classList.add('hidden');
    resultTextarea.value = '';
    
    // UI states reset to Idle
    idleStatusUI.classList.remove('hidden');
    activeStatusUI.classList.add('hidden');
    statusPulse.classList.remove('bg-brand-500/20'); // remove pulsing effect initially
    extBtn.disabled = false;
    extBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    extBtn.innerHTML = '<span class="flex items-center"><i class="fa-solid fa-wand-magic-sparkles mr-2"></i> Ekstrak Teks</span><span class="text-[10px] opacity-80 font-normal mt-0.5">(Dari area crop)</span>';
    
    // Show Preview & Crop
    const reader = new FileReader();
    reader.onload = (e) => {
        
        // Destroy old cropper if exists
        if (cropper) {
            cropper.destroy();
        }
        
        imagePreview.src = e.target.result;
        processingSection.classList.remove('hidden');
        
        // Initialize Cropper.js slightly after for image to render
        setTimeout(() => {
            cropper = new Cropper(imagePreview, {
                viewMode: 1,      // restrict crop box to not exceed size of canvas
                dragMode: 'crop', // enable crop mode
                autoCropArea: 0.8,// define auto crop area size
                responsive: true,
                restore: false,
                guides: true,
                center: true,
                highlight: true,
                cropBoxMovable: true,
                cropBoxResizable: true,
                toggleDragModeOnDblclick: true,
                background: false
            });
            
            processingSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
    };
    reader.readAsDataURL(file);
}

// Extrack button handler
extBtn.addEventListener('click', () => {
    if (!cropper) return;
    
    // Switch UI states to Processing
    idleStatusUI.classList.add('hidden');
    activeStatusUI.classList.remove('hidden');
    statusPulse.classList.add('bg-brand-500/20', 'animate-pulse');
    extBtn.disabled = true;
    extBtn.classList.add('opacity-50', 'cursor-not-allowed');
    extBtn.innerHTML = '<span class="flex items-center"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Mengekstrak...</span>';
    
    // Get cropped area as dataURL
    const croppedCanvas = cropper.getCroppedCanvas();
    if (!croppedCanvas) {
        showToast('Gagal memotong gambar.', 'error');
        resetExtBtn();
        return;
    }
    
    const croppedDataURL = croppedCanvas.toDataURL('image/jpeg');
    
    // Start OCR on cropped area
    performOCR(croppedDataURL);
});

function resetExtBtn() {
    extBtn.disabled = false;
    extBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    extBtn.innerHTML = '<span class="flex items-center"><i class="fa-solid fa-wand-magic-sparkles mr-2"></i> Ekstrak Teks</span><span class="text-[10px] opacity-80 font-normal mt-0.5">(Dari area crop)</span>';
    statusPulse.classList.remove('bg-brand-500/20', 'animate-pulse');
}

// Tesseract OCR Logic
async function performOCR(imageSource) {
    // Both English and Indonesian
    const langPattern = 'eng+ind'; 
    
    // Reset Progress
    progressBar.style.width = '0%';
    progressText.innerText = '0%';
    statusText.innerText = 'Menyiapkan Mesin...';
    progressBar.className = 'h-full bg-gradient-to-r from-brand-500 to-brand-300 rounded-full transition-all duration-300 shadow-[0_0_15px_rgba(6,182,212,0.6)] relative overflow-hidden';
    progressBar.innerHTML = '<div class="absolute top-0 bottom-0 left-0 right-0 bg-white/20" style="animation: shimmer 2s infinite linear; background-image: linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent); transform: skewX(-20deg);"></div>';
    statusLog.innerText = 'Initializing variables...';
    
    try {
        const worker = await Tesseract.createWorker({
            logger: m => {
                if (m.status === 'recognizing text') {
                    const progress = Math.round(m.progress * 100);
                    progressBar.style.width = `${progress}%`;
                    progressText.innerText = `${progress}%`;
                    statusText.innerText = 'Menganalisis teks...';
                } else {
                    statusLog.innerText = m.status;
                }
            }
        });
        
        await worker.loadLanguage(langPattern);
        await worker.initialize(langPattern);
        
        statusText.innerText = 'Memproses gambar...';
        const { data: { text } } = await worker.recognize(imageSource);
        
        await worker.terminate();
        
        // Output Result
        progressBar.style.width = '100%';
        progressText.innerText = '100%';
        statusText.innerText = 'Selesai!';
        
        // Success styling for progress bar
        progressBar.className = 'h-full bg-gradient-to-r from-green-500 to-green-400 rounded-full transition-all duration-500 shadow-[0_0_15px_rgba(34,197,94,0.6)] relative overflow-hidden';
        progressBar.innerHTML = '';
        resetExtBtn();
        
        if (text.trim() === '') {
            showToast('Tidak ada teks yang terdeteksi pada area tersebut', 'warning');
            resultTextarea.value = 'Tidak ada teks yang ditemukan pada area potongan gambar tersebut.';
        } else {
            resultTextarea.value = text;
            showToast('Teks berhasil diekstrak!', 'success');
        }
        
        resultSection.classList.remove('hidden');
        setTimeout(() => {
            resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            // Add a subtle highlight animation to textarea
            resultTextarea.classList.add('ring-2', 'ring-brand-500', 'ring-offset-2');
            setTimeout(() => {
                resultTextarea.classList.remove('ring-2', 'ring-brand-500', 'ring-offset-2');
            }, 1000);
        }, 100);
        
    } catch (err) {
        console.error(err);
        statusText.innerText = 'Terjadi Kesalahan';
        progressBar.className = 'h-full bg-red-500 rounded-full transition-all duration-300';
        progressBar.innerHTML = '';
        progressText.innerText = 'Gagal';
        statusLog.innerText = err.message || 'Unknown error occurred.';
        resetExtBtn();
        showToast('Gagal memproses teks: ' + (err.message || 'Error occurred'), 'error');
    }
}

// Google Sheets Save Logic
saveSheetsBtn.addEventListener('click', async () => {
    const text = resultTextarea.value.trim();
    // Hardcoded URL as requested
    const sheetUrl = 'https://script.google.com/macros/s/AKfycbyUpXU7_PqLovjPTS_jJrNRfyuIrnbC2ta5SOJA7N90DvYEdKryvS0t6BsjG09uv_Zj4g/exec';
    const lang = 'Auto (ID+EN)';
    
    if (!text) {
        showToast('Tidak ada teks untuk disimpan', 'warning');
        return;
    }
    
    // UI Loading state
    const originalBtnHTML = saveSheetsBtn.innerHTML;
    saveSheetsBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-2.5"></i><span>Menyimpan...</span>';
    saveSheetsBtn.disabled = true;
    saveSheetsBtn.classList.add('opacity-80', 'cursor-wait');
    
    try {
        const payload = {
            text: text,
            lang: lang
        };
        
        // POST to Google Apps Script
        const response = await fetch(sheetUrl, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        
        if (response.ok || response.type === 'opaque') {
            showToast('Mantap! Data berhasil disimpan ke Google Sheets.', 'success');
            // Success animation on button
            saveSheetsBtn.innerHTML = '<i class="fa-solid fa-check mr-2.5"></i><span>Tersimpan</span>';
            saveSheetsBtn.classList.remove('bg-brand-500');
            saveSheetsBtn.classList.add('bg-green-500');
            setTimeout(() => {
                resetSaveButton(originalBtnHTML);
            }, 3000);
        } else {
            throw new Error('Server response not ok');
        }
    } catch (err) {
        console.error(err);
        showToast('Gagal mengirim data. Pastikan jaringan stabil.', 'error');
        resetSaveButton(originalBtnHTML);
    }
});

function resetSaveButton(originalHTML) {
    saveSheetsBtn.innerHTML = originalHTML;
    saveSheetsBtn.disabled = false;
    saveSheetsBtn.classList.remove('opacity-80', 'cursor-wait', 'bg-green-500');
    saveSheetsBtn.classList.add('bg-brand-500');
}

// Utilities
window.copyText = function() {
    const text = resultTextarea.value;
    if (!text) {
        showToast('Tidak ada teks untuk disalin', 'warning');
        return;
    }
    navigator.clipboard.writeText(text).then(() => {
        showToast('Teks berhasil disalin ke clipboard!', 'success');
    }).catch(err => {
        showToast('Gagal menyalin teks', 'error');
    });
}

window.clearText = function() {
    if (resultTextarea.value === '') return;
    
    if(confirm('Apakah Anda yakin ingin menghapus teks ini?')) {
        resultTextarea.value = '';
        showToast('Teks dibersihkan', 'info');
    }
}

// Toast Notification Logic
let toastTimeout;
window.showToast = function(message, type = 'info') {
    clearTimeout(toastTimeout);
    
    toastMessage.textContent = message;
    
    // Reset classes
    toast.className = 'fixed bottom-5 right-5 z-50 transform flex items-center space-x-3 px-5 py-3.5 rounded-xl shadow-2xl text-white font-medium transition-all duration-300';
    toastIcon.className = 'fa-solid text-lg';
    
    if (type === 'success') {
        toast.classList.add('bg-green-600', 'dark:bg-green-700');
        toastIcon.classList.add('fa-circle-check');
    } else if (type === 'error') {
        toast.classList.add('bg-red-600', 'dark:bg-red-700');
        toastIcon.classList.add('fa-circle-exclamation');
    } else if (type === 'warning') {
        toast.classList.add('bg-amber-600', 'dark:bg-amber-700');
        toastIcon.classList.add('fa-triangle-exclamation');
    } else {
        toast.classList.add('bg-gray-800', 'dark:bg-gray-700');
        toastIcon.classList.add('fa-circle-info');
    }
    
    // Show (trigger reflow)
    void toast.offsetWidth;
    
    toast.classList.remove('translate-y-20', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
    
    toastTimeout = setTimeout(() => {
        toast.classList.remove('translate-y-0', 'opacity-100');
        toast.classList.add('translate-y-20', 'opacity-0');
    }, 4000);
}

// Ensure cropper resets exactly size on window resize
window.addEventListener('resize', () => {
    if (cropper) {
        // slight delay
        setTimeout(() => {
            cropper.resize();
        }, 100);
    }
});

// Initialize application
initTheme();
initSettings();
