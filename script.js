const LOW_STOCK_THRESHOLD = 5;
const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

const defaultWeeklyStats = [
    { day: 'Sen', total: 0 },
    { day: 'Sel', total: 0 },
    { day: 'Rab', total: 0 },
    { day: 'Kam', total: 0 },
    { day: 'Jum', total: 0 },
    { day: 'Sab', total: 0 },
    { day: 'Min', total: 0 }
];

const defaultProfile = {
    storeName: 'TokoKu',
    ownerName: 'Toko',
    address: 'Cabang'
};

const defaultReceiptSettings = {
    footer: 'Terima kasih!'
};

const defaultAuthConfig = {
    username: 'admin',
    password: '1234'
};

function getTodayIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getCurrentMonthKey() {
    return getTodayIsoDate().slice(0, 7);
}

function getWeekOfMonthFromIso(isoDate) {
    const parts = String(isoDate || '').split('-');
    const dayNum = parseInt(parts[2], 10) || 1;
    return Math.min(5, Math.max(1, Math.ceil(dayNum / 7)));
}

function safeLoad(key, fallback) {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    try {
        const parsed = JSON.parse(raw);
        return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function normalizeItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    return rawItems.map((item, idx) => ({
        ...item,
        code: (item.code && String(item.code).trim()) || `PRD-${String(idx + 1).padStart(3, '0')}`,
        barcode: (item.barcode && String(item.barcode).trim()) || (item.code && String(item.code).trim()) || '',
        image: typeof item.image === 'string' ? item.image : '',
        stockToko: Number(item.stockToko || 0),
        stockGudang: Number(item.stockGudang || 0),
        buyPrice: Number(item.buyPrice || 0),
        price: Number(item.price || 0)
    }));
}

function normalizeEmployees(rawEmps) {
    if (!Array.isArray(rawEmps)) return [];
    return rawEmps.map(emp => ({
        ...emp,
        role: emp.role || 'Karyawan',
        dailyRate: Number(emp.dailyRate || 0),
        izinDeduction: emp.izinDeduction !== undefined ? Number(emp.izinDeduction) : 0
    }));
}

function generateNextProductCode() {
    const num = items.length + 1;
    let candidate = `PRD-${String(num).padStart(3, '0')}`;
    let counter = num;
    while (items.some(i => String(i.code).toUpperCase() === candidate.toUpperCase())) {
        counter += 1;
        candidate = `PRD-${String(counter).padStart(3, '0')}`;
    }
    return candidate;
}

let items = normalizeItems(safeLoad('tk_items', []));
let orderItems = safeLoad('tk_cart', []);
let transactions = safeLoad('tk_transactions', []);
let receiptHistory = safeLoad('tk_receipt_history', []);
let weeklyStats = safeLoad('tk_weekly', defaultWeeklyStats);
let salesVisits = safeLoad('tk_sales_visits', []);
let debts = safeLoad('tk_debts', []);
let profileData = safeLoad('tk_profile', defaultProfile);
let receiptSettings = safeLoad('tk_receipt_settings', defaultReceiptSettings);
let authConfig = safeLoad('tk_auth_config', defaultAuthConfig);
let activeSessionUser = safeLoad('tk_session_user', null);
let employees = normalizeEmployees(safeLoad('tk_employees', []));
let attendanceLogs = safeLoad('tk_attendance', []);
let payrollDeductions = safeLoad('tk_payroll_deductions', []);
let salesDb = safeLoad('tk_sales_db', []);
let purchasesDb = safeLoad('tk_purchases_db', []);
let stockOpnames = safeLoad('tk_stock_opnames', []);
let wasteReturList = safeLoad('tk_waste_retur', []);
let dailyArchives = safeLoad('tk_daily_archives', []);
let viewMode = localStorage.getItem('tk_view_mode') || 'grid';

let currentPage = 'beranda';
let pageHistory = ['beranda'];
let currentEmployeeSubpage = 'daftar';
let cashierActiveTab = 'product';
let currentCheckoutTotal = 0;
let selectedHistoryReceiptId = null;
let pendingProductImageData = '';
let barcodeStream = null;
let zxingReader = null;
let barcodeScanRafId = null;
let barcodeTargetInputId = null;
let activeDbDataset = 'sales';

function saveAll() {
    try {
        localStorage.setItem('tk_items', JSON.stringify(items));
        localStorage.setItem('tk_cart', JSON.stringify(orderItems));
        localStorage.setItem('tk_transactions', JSON.stringify(transactions));
        localStorage.setItem('tk_receipt_history', JSON.stringify(receiptHistory));
        localStorage.setItem('tk_weekly', JSON.stringify(weeklyStats));
        localStorage.setItem('tk_sales_visits', JSON.stringify(salesVisits));
        localStorage.setItem('tk_debts', JSON.stringify(debts));
        localStorage.setItem('tk_profile', JSON.stringify(profileData));
        localStorage.setItem('tk_receipt_settings', JSON.stringify(receiptSettings));
        localStorage.setItem('tk_auth_config', JSON.stringify(authConfig));
        localStorage.setItem('tk_session_user', JSON.stringify(activeSessionUser));
        localStorage.setItem('tk_employees', JSON.stringify(employees));
        localStorage.setItem('tk_attendance', JSON.stringify(attendanceLogs));
        localStorage.setItem('tk_payroll_deductions', JSON.stringify(payrollDeductions));
        localStorage.setItem('tk_sales_db', JSON.stringify(salesDb));
        localStorage.setItem('tk_purchases_db', JSON.stringify(purchasesDb));
        localStorage.setItem('tk_stock_opnames', JSON.stringify(stockOpnames));
        localStorage.setItem('tk_waste_retur', JSON.stringify(wasteReturList));
        localStorage.setItem('tk_daily_archives', JSON.stringify(dailyArchives));
        localStorage.setItem('tk_view_mode', viewMode);
    } catch (_) {
        alert('Penyimpanan browser penuh! Kurangi ukuran gambar produk atau backup data terlebih dahulu.');
    }
}

function formatRp(num) {
    return 'Rp ' + Number(num || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatShortRp(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'jt';
    if (num >= 1000) return Math.round(num / 1000) + 'rb';
    return Number(num || 0);
}

// ==================== LOGIN & LOGOUT VERIFIKASI ====================

function syncAuthUI() {
    const loginEl = document.getElementById('loginScreen');
    const appEl = document.getElementById('appShell');
    const userBadge = document.getElementById('navActiveUserBadge');
    const histBadge = document.getElementById('topReceiptHistoryBadge');

    if (histBadge) histBadge.innerText = receiptHistory.length;

    if (activeSessionUser) {
        if (loginEl) loginEl.classList.add('hidden-app');
        if (appEl) appEl.classList.remove('hidden-app');
        if (userBadge) userBadge.innerText = `👤 ${activeSessionUser}`;
    } else {
        closeSidebar();
        if (loginEl) loginEl.classList.remove('hidden-app');
        if (appEl) appEl.classList.add('hidden-app');
    }

    const todaySummary = getDailySummaryForDate(getTodayIsoDate());
    const dotEl = document.getElementById('navSaveReminderDot');
    if (dotEl) {
        const needsSave = todaySummary.txCount > 0 && (!todaySummary.archive || todaySummary.archive.txCount !== todaySummary.txCount);
        dotEl.className = needsSave ? 'save-dot save-dot-warn' : 'save-dot save-dot-ok';
        dotEl.title = needsSave ? 'Ada transaksi hari ini yang belum disimpan' : 'Data harian sudah tersimpan';
    }
}

document.getElementById('loginForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const userVal = (document.getElementById('loginUsername')?.value || '').trim();
    const passVal = (document.getElementById('loginPassword')?.value || '').trim();

    if (userVal === (authConfig.username || 'admin') && passVal === (authConfig.password || '1234')) {
        activeSessionUser = userVal;
        saveAll();
        syncAuthUI();
        this.reset();
        renderAll();
    } else {
        alert('Username atau password salah! Default: admin / 1234');
    }
});

function openLogoutVerifyModal() {
    refreshLogoutVerifyModal();
    const modal = document.getElementById('logoutVerifyModal');
    if (modal) modal.style.display = 'flex';
}

function closeLogoutVerifyModal() {
    const modal = document.getElementById('logoutVerifyModal');
    if (modal) modal.style.display = 'none';
}

function getDailySummaryForDate(dateStr) {
    const targetDate = dateStr || getTodayIsoDate();
    const daySales = salesDb.filter(r => r.date === targetDate);
    const dayPurchases = purchasesDb.filter(r => r.date === targetDate);
    const salesTotal = daySales.reduce((s, r) => s + Number(r.amount || 0), 0);
    const purchaseTotal = dayPurchases.reduce((s, r) => s + Number(r.amount || 0), 0);
    const txCount = daySales.length + dayPurchases.length;
    const netCash = salesTotal - purchaseTotal;
    const archive = dailyArchives.find(a => a.date === targetDate) || null;
    return { date: targetDate, daySales, dayPurchases, salesTotal, purchaseTotal, txCount, netCash, archive };
}

function saveDailyArchive(showNotice = true) {
    const inputEl = document.getElementById('dailySaveDateInput');
    const targetDate = (inputEl && inputEl.value) ? inputEl.value : getTodayIsoDate();
    const summary = getDailySummaryForDate(targetDate);
    const savedAt = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

    const entry = {
        id: summary.archive ? summary.archive.id : Date.now(),
        date: targetDate,
        savedAt,
        savedBy: activeSessionUser || 'admin',
        txCount: summary.txCount,
        salesTotal: summary.salesTotal,
        purchaseTotal: summary.purchaseTotal,
        netCash: summary.netCash,
        salesRecords: summary.daySales.map(r => ({ ...r })),
        purchaseRecords: summary.dayPurchases.map(r => ({ ...r }))
    };

    const existingIdx = dailyArchives.findIndex(a => a.date === targetDate);
    if (existingIdx !== -1) dailyArchives[existingIdx] = entry;
    else dailyArchives.unshift(entry);

    dailyArchives.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    saveAll();
    syncAuthUI();
    refreshDailySavePreview();
    refreshLogoutVerifyModal();
    renderDailyArchiveList();

    if (showNotice) {
        alert(`Data transaksi tanggal ${targetDate} berhasil disimpan (${entry.txCount} transaksi).`);
    }
    return entry;
}

function downloadDailyArchiveJson() {
    const entry = saveDailyArchive(false);
    const blob = new Blob([JSON.stringify(entry, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokoku-transaksi-${entry.date}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function printDailyReportForSelectedDate() {
    const inputEl = document.getElementById('dailySaveDateInput');
    const targetDate = (inputEl && inputEl.value) ? inputEl.value : getTodayIsoDate();
    const s = getDailySummaryForDate(targetDate);
    const printArea = document.getElementById('dailyReportPrintArea');
    if (!printArea) return window.print();

    const rows = [
        ...s.daySales.map(r => ({ ...r, kind: 'Penjualan / PPOB (+)' })),
        ...s.dayPurchases.map(r => ({ ...r, kind: 'Pembelian / Keluar (-)' }))
    ];

    printArea.innerHTML = `
        <div class="print-sheet-header">
            <h2>${profileData.storeName || 'TokoKu'} — Rekap Transaksi Harian</h2>
            <p class="text-muted">${profileData.ownerName || ''} • ${profileData.address || ''} • Tanggal: ${targetDate}</p>
        </div>
        <hr class="receipt-line">
        <div class="print-summary-grid">
            <div>Total Transaksi: <strong>${s.txCount} trx</strong></div>
            <div>Penjualan: <strong>${formatRp(s.salesTotal)}</strong></div>
            <div>Pembelian: <strong>${formatRp(s.purchaseTotal)}</strong></div>
            <div>Arus Kas Bersih: <strong>${formatRp(s.netCash)}</strong></div>
        </div>
        <hr class="receipt-line">
        ${rows.length === 0
            ? '<p>Tidak ada transaksi pada tanggal ini.</p>'
            : rows.map(r => `
                <div class="receipt-row">
                    <span><strong>${r.kind}</strong> — ${r.title} (${r.time || '-'})</span>
                    <strong>${formatRp(r.amount)}</strong>
                </div>
            `).join('')
        }
        <hr class="receipt-line">
        <p class="receipt-thanks">${receiptSettings.footer || 'Terima kasih!'}</p>
    `;

    document.body.classList.add('printing-daily-report');
    printArea.style.display = 'block';
    window.print();
    setTimeout(() => {
        printArea.style.display = 'none';
        document.body.classList.remove('printing-daily-report');
    }, 300);
}

function printCurrentReceipt() {
    const payModal = document.getElementById('payModal');
    if (payModal) payModal.classList.add('printing-receipt');
    window.print();
    setTimeout(() => {
        if (payModal) payModal.classList.remove('printing-receipt');
    }, 300);
}

// ==================== RIWAYAT STRUK & CETAK ULANG ====================

function buildReceiptMarkup(rec) {
    const lines = Array.isArray(rec.items) ? rec.items : [];
    return `
        <div class="receipt-header">
            <strong>${rec.storeName || profileData.storeName || 'TokoKu'}</strong>
            <div class="text-muted" style="font-size:0.78rem;">${rec.ownerName || profileData.ownerName || ''} • ${rec.address || profileData.address || ''}</div>
            <div class="text-muted" style="font-size:0.75rem;">No. Struk: <strong>${rec.receiptNo}</strong> • ${rec.date} • ${rec.time} • ${rec.method}</div>
            ${rec.note ? `<div class="text-muted" style="font-size:0.76rem;">Catatan: ${rec.note}</div>` : ''}
        </div>
        <hr class="receipt-line">
        ${lines.map(i => `
            <div class="receipt-row">
                <span>${i.name} x${i.qty}</span>
                <strong>${formatRp(Number(i.price || 0) * Number(i.qty || 1))}</strong>
            </div>
        `).join('')}
        <hr class="receipt-line">
        <div class="receipt-row"><strong>Total Bayar</strong><strong>${formatRp(rec.total)}</strong></div>
        <div class="receipt-row"><span>Bayar (${rec.method})</span><span>${formatRp(rec.cash)}</span></div>
        <div class="receipt-row"><span>Kembalian</span><strong>${formatRp(rec.change)}</strong></div>
        <p class="receipt-thanks">${rec.footer || receiptSettings.footer || 'Terima kasih!'}</p>
    `;
}

function openReceiptHistoryModal(preselectId = null) {
    if (preselectId) {
        selectedHistoryReceiptId = preselectId;
    } else if (!selectedHistoryReceiptId && receiptHistory.length > 0) {
        selectedHistoryReceiptId = receiptHistory[0].id;
    }
    renderReceiptHistoryModal();
    const modal = document.getElementById('receiptHistoryModal');
    if (modal) modal.style.display = 'flex';
}

function closeReceiptHistoryModal() {
    const modal = document.getElementById('receiptHistoryModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('printing-receipt');
    }
}

function selectHistoryReceipt(id) {
    selectedHistoryReceiptId = id;
    renderReceiptHistoryModal();
}

function renderReceiptHistoryModal() {
    const query = (document.getElementById('receiptSearchInput')?.value || '').trim().toLowerCase();
    const methodFilter = document.getElementById('receiptMethodFilter')?.value || 'all';

    const filtered = receiptHistory.filter(rec => {
        const matchMethod = methodFilter === 'all' || rec.method === methodFilter;
        const itemText = (rec.items || []).map(i => i.name).join(' ');
        const matchText = !query ||
            String(rec.receiptNo || '').toLowerCase().includes(query) ||
            String(rec.note || '').toLowerCase().includes(query) ||
            String(rec.method || '').toLowerCase().includes(query) ||
            String(rec.date || '').toLowerCase().includes(query) ||
            itemText.toLowerCase().includes(query);
        return matchMethod && matchText;
    });

    if (document.getElementById('receiptHistoryCountBadge')) {
        document.getElementById('receiptHistoryCountBadge').innerText = `${filtered.length} Struk`;
    }
    if (document.getElementById('topReceiptHistoryBadge')) {
        document.getElementById('topReceiptHistoryBadge').innerText = receiptHistory.length;
    }

    const listEl = document.getElementById('receiptHistoryList');
    const previewBox = document.getElementById('historyReceiptPreviewBox');
    const actionsBox = document.getElementById('historyReceiptPrintActions');

    if (listEl) {
        if (filtered.length === 0) {
            listEl.innerHTML = '<p class="text-muted">Belum ada struk tersimpan yang sesuai.</p>';
        } else {
            listEl.innerHTML = filtered.map(rec => {
                const isSelected = String(rec.id) === String(selectedHistoryReceiptId);
                const firstItems = (rec.items || []).map(i => `${i.name} x${i.qty}`).join(', ');
                return `
                    <div class="list-item" style="${isSelected ? 'border-color: var(--primary); background: rgba(224,242,254,0.45);' : ''}">
                        <div>
                            <strong>${rec.receiptNo}</strong> <span class="count-pill">${rec.method}</span>
                            <div class="text-muted" style="font-size:0.78rem;">${rec.date} • ${rec.time} • ${firstItems}</div>
                            ${rec.note ? `<div class="text-muted" style="font-size:0.75rem;">Catatan: ${rec.note}</div>` : ''}
                        </div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <strong>${formatRp(rec.total)}</strong>
                            <button type="button" class="btn-outline btn-mini bubble-btn" onclick="selectHistoryReceipt('${rec.id}')">Lihat</button>
                            <button type="button" class="btn-accent btn-mini bubble-btn" onclick="printReceiptById('${rec.id}')">🖨️</button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    const activeRec = filtered.find(r => String(r.id) === String(selectedHistoryReceiptId))
        || receiptHistory.find(r => String(r.id) === String(selectedHistoryReceiptId))
        || filtered[0]
        || null;

    if (previewBox && actionsBox) {
        if (activeRec) {
            selectedHistoryReceiptId = activeRec.id;
            previewBox.style.display = 'block';
            previewBox.innerHTML = buildReceiptMarkup(activeRec);
            actionsBox.style.display = 'flex';
        } else {
            previewBox.style.display = 'none';
            previewBox.innerHTML = '';
            actionsBox.style.display = 'none';
        }
    }
}

function printReceiptById(id) {
    selectedHistoryReceiptId = id;
    renderReceiptHistoryModal();
    printSelectedHistoryReceipt();
}

function printSelectedHistoryReceipt() {
    const rec = receiptHistory.find(r => String(r.id) === String(selectedHistoryReceiptId));
    if (!rec) return;
    const previewBox = document.getElementById('historyReceiptPreviewBox');
    if (previewBox) {
        previewBox.style.display = 'block';
        previewBox.innerHTML = buildReceiptMarkup(rec);
    }
    const modal = document.getElementById('receiptHistoryModal');
    if (modal) modal.classList.add('printing-receipt');
    window.print();
    setTimeout(() => {
        if (modal) modal.classList.remove('printing-receipt');
    }, 300);
}

// ==================== SIMPAN HARIAN & LOGOUT ====================

function openDailySaveModal(presetDate = null) {
    const inputEl = document.getElementById('dailySaveDateInput');
    if (inputEl) inputEl.value = presetDate || getTodayIsoDate();
    refreshDailySavePreview();
    const modal = document.getElementById('dailySaveModal');
    if (modal) modal.style.display = 'flex';
}

function closeDailySaveModal() {
    const modal = document.getElementById('dailySaveModal');
    if (modal) modal.style.display = 'none';
}

function refreshDailySavePreview() {
    const inputEl = document.getElementById('dailySaveDateInput');
    const targetDate = (inputEl && inputEl.value) ? inputEl.value : getTodayIsoDate();
    const s = getDailySummaryForDate(targetDate);

    if (document.getElementById('dsTodayTxCount')) document.getElementById('dsTodayTxCount').innerText = `${s.txCount} trx`;
    if (document.getElementById('dsTodaySalesText')) document.getElementById('dsTodaySalesText').innerText = formatRp(s.salesTotal);
    if (document.getElementById('dsTodayPurchaseText')) document.getElementById('dsTodayPurchaseText').innerText = `Pembelian: ${formatRp(s.purchaseTotal)}`;
    if (document.getElementById('dsTodayNetText')) document.getElementById('dsTodayNetText').innerText = formatRp(s.netCash);

    const statusEl = document.getElementById('dsSaveStatusText');
    const lastSavedEl = document.getElementById('dsLastSavedAtText');
    if (statusEl && lastSavedEl) {
        if (s.archive) {
            statusEl.innerText = `Sudah disimpan (${s.archive.txCount} trx)`;
            lastSavedEl.innerText = `Terakhir simpan: ${s.archive.savedAt}`;
        } else {
            statusEl.innerText = 'Belum disimpan pada tanggal ini';
            lastSavedEl.innerText = 'Terakhir simpan: -';
        }
    }

    const combined = [
        ...s.daySales.map(r => ({ ...r, kind: 'Penjualan', sign: '+' })),
        ...s.dayPurchases.map(r => ({ ...r, kind: 'Pembelian', sign: '-' }))
    ];

    if (document.getElementById('dsPreviewListBadge')) document.getElementById('dsPreviewListBadge').innerText = `${combined.length} Item`;
    const listEl = document.getElementById('dsPreviewTxList');
    if (!listEl) return;

    if (combined.length === 0) {
        listEl.innerHTML = '<p style="text-align:center; color:#64748b; padding:12px 0;">Tidak ada transaksi pada tanggal ini (0).</p>';
        return;
    }

    listEl.innerHTML = combined.map(item => `
        <div class="list-item">
            <div>
                <strong>${item.title}</strong>
                <div class="text-muted" style="font-size:0.78rem;">${item.kind} • ${item.date} • ${item.time || '-'}</div>
            </div>
            <strong>${item.sign} ${formatRp(item.amount)}</strong>
        </div>
    `).join('');
}

function refreshLogoutVerifyModal() {
    const today = getTodayIsoDate();
    const s = getDailySummaryForDate(today);

    if (document.getElementById('loDateLabel')) document.getElementById('loDateLabel').innerText = today;
    if (document.getElementById('loTxCount')) document.getElementById('loTxCount').innerText = `${s.txCount} trx`;
    if (document.getElementById('loSalesTotal')) document.getElementById('loSalesTotal').innerText = formatRp(s.salesTotal);
    if (document.getElementById('loPurchaseTotal')) document.getElementById('loPurchaseTotal').innerText = formatRp(s.purchaseTotal);

    const isUpToDate = Boolean(s.archive && s.archive.txCount === s.txCount);
    const bannerEl = document.getElementById('logoutReminderBanner');
    const bannerTextEl = document.getElementById('logoutReminderText');
    if (bannerEl && bannerTextEl) {
        if (s.txCount > 0 && !isUpToDate) {
            bannerEl.style.display = 'block';
            bannerTextEl.innerText = s.archive
                ? 'Ada transaksi baru hari ini yang belum masuk ke arsip tersimpan.'
                : `Terdapat ${s.txCount} transaksi hari ini yang belum disimpan ke arsip harian.`;
        } else {
            bannerEl.style.display = 'none';
        }
    }

    const badge = document.getElementById('loSavedBadge');
    const lastTimeEl = document.getElementById('loLastSavedTime');
    if (badge && lastTimeEl) {
        if (isUpToDate && s.archive) {
            badge.className = 'visit-status-done';
            badge.innerText = 'Sudah Tersimpan';
            lastTimeEl.innerText = s.archive.savedAt;
        } else if (s.archive) {
            badge.className = 'visit-status-pending';
            badge.innerText = 'Ada Perubahan Belum Disimpan';
            lastTimeEl.innerText = `${s.archive.savedAt} (lama)`;
        } else {
            badge.className = 'visit-status-pending';
            badge.innerText = 'Belum Tersimpan';
            lastTimeEl.innerText = '-';
        }
    }
}

function saveAndVerifyLogout() {
    saveDailyArchive(false);
    refreshLogoutVerifyModal();
    alert('Data transaksi hari ini sudah disimpan! Silakan klik "Lanjutkan Keluar" jika sudah siap keluar.');
}

function saveAndLogoutImmediately() {
    saveDailyArchive(false);
    confirmLogoutNow();
}

function confirmLogoutNow() {
    stopBarcodeScanner();
    closeLogoutVerifyModal();
    activeSessionUser = null;
    saveAll();
    syncAuthUI();
}

function renderDailyArchiveList() {
    if (document.getElementById('dailyArchiveCountBadge')) {
        document.getElementById('dailyArchiveCountBadge').innerText = `${dailyArchives.length} Hari Tersimpan`;
    }
    const listEl = document.getElementById('dailyArchiveList');
    if (!listEl) return;

    if (dailyArchives.length === 0) {
        listEl.innerHTML = '<p class="text-muted">Belum ada arsip data harian tersimpan (0). Klik "Simpan" di atas atau saat logout.</p>';
        return;
    }

    listEl.innerHTML = dailyArchives.map(arc => `
        <div class="panel-item bubble-col">
            <div>
                <strong>Tanggal ${arc.date}</strong>
                <div class="text-muted" style="font-size:0.78rem;">
                    ${arc.txCount} trx • Jual: ${formatRp(arc.salesTotal)} • Beli: ${formatRp(arc.purchaseTotal)} • Disimpan: ${arc.savedAt}
                </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn-outline btn-mini bubble-btn" onclick="openDailySaveModal('${arc.date}')">Lihat</button>
            </div>
        </div>
    `).join('');
}

// ==================== BACKUP & RESTORE JSON + RESET DATA ====================

function exportFullStoreBackup() {
    const payload = {
        exportedAt: new Date().toISOString(),
        app: 'TokoKu',
        data: {
            items, transactions, receiptHistory, weeklyStats, salesVisits, debts,
            profileData, receiptSettings, authConfig, employees,
            attendanceLogs, payrollDeductions, salesDb, purchasesDb,
            stockOpnames, wasteReturList, dailyArchives, viewMode
        }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokoku-backup-${getTodayIsoDate()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function triggerRestoreBackupFile() {
    document.getElementById('restoreBackupFileInput')?.click();
}

function handleRestoreBackupFile(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
        try {
            const parsed = JSON.parse(String(ev.target?.result || '{}'));
            const d = parsed.data || parsed;
            if (!d || typeof d !== 'object') throw new Error('Format tidak valid');

            items = normalizeItems(d.items || []);
            orderItems = [];
            transactions = Array.isArray(d.transactions) ? d.transactions : [];
            receiptHistory = Array.isArray(d.receiptHistory) ? d.receiptHistory : [];
            selectedHistoryReceiptId = receiptHistory[0]?.id || null;
            weeklyStats = Array.isArray(d.weeklyStats) && d.weeklyStats.length === 7
                ? d.weeklyStats : defaultWeeklyStats.map(x => ({ ...x }));
            salesVisits = Array.isArray(d.salesVisits) ? d.salesVisits : [];
            debts = Array.isArray(d.debts) ? d.debts : [];
            profileData = d.profileData || { ...defaultProfile };
            receiptSettings = d.receiptSettings || { ...defaultReceiptSettings };
            if (d.authConfig && d.authConfig.username && d.authConfig.password) authConfig = d.authConfig;
            employees = normalizeEmployees(d.employees || []);
            attendanceLogs = Array.isArray(d.attendanceLogs) ? d.attendanceLogs : [];
            payrollDeductions = Array.isArray(d.payrollDeductions) ? d.payrollDeductions : [];
            salesDb = Array.isArray(d.salesDb) ? d.salesDb : [];
            purchasesDb = Array.isArray(d.purchasesDb) ? d.purchasesDb : [];
            stockOpnames = Array.isArray(d.stockOpnames) ? d.stockOpnames : [];
            wasteReturList = Array.isArray(d.wasteReturList) ? d.wasteReturList : [];
            dailyArchives = Array.isArray(d.dailyArchives) ? d.dailyArchives : [];
            if (d.viewMode === 'grid' || d.viewMode === 'list') viewMode = d.viewMode;

            saveAll();
            renderPayBadgeAndList();
            renderAll();
            alert('Backup data TokoKu berhasil dipulihkan!');
        } catch (_) {
            alert('File backup JSON tidak valid atau rusak.');
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsText(file);
}

function resetStoreData() {
    if (!confirm('Reset semua data ke nol?')) return;
    const keys = [
        'tk_items', 'tk_cart', 'tk_transactions', 'tk_receipt_history', 'tk_weekly',
        'tk_sales_visits', 'tk_debts', 'tk_profile', 'tk_receipt_settings',
        'tk_employees', 'tk_attendance', 'tk_payroll_deductions',
        'tk_sales_db', 'tk_purchases_db', 'tk_stock_opnames',
        'tk_waste_retur', 'tk_daily_archives'
    ];
    keys.forEach(k => localStorage.removeItem(k));

    items = [];
    orderItems = [];
    transactions = [];
    receiptHistory = [];
    selectedHistoryReceiptId = null;
    weeklyStats = defaultWeeklyStats.map(d => ({ ...d, total: 0 }));
    salesVisits = [];
    debts = [];
    profileData = { ...defaultProfile };
    receiptSettings = { ...defaultReceiptSettings };
    employees = [];
    attendanceLogs = [];
    payrollDeductions = [];
    salesDb = [];
    purchasesDb = [];
    stockOpnames = [];
    wasteReturList = [];
    dailyArchives = [];

    if (document.getElementById('orderNoteInput')) document.getElementById('orderNoteInput').value = '';

    saveAll();
    renderPayBadgeAndList();
    renderAll();
}

// ==================== SIDEBAR & NAVIGASI TOKO, BAYAR & TOMBOL ESC ====================

function openSidebar() {
    document.getElementById('sideNav')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.add('open');
}

function closeSidebar() {
    document.getElementById('sideNav')?.classList.remove('open');
    document.getElementById('sidebarBackdrop')?.classList.remove('open');
}

function toggleSidebar() {
    const sideNav = document.getElementById('sideNav');
    if (sideNav?.classList.contains('open')) closeSidebar();
    else openSidebar();
}

function navigateFromSidebar(page) {
    switchPage(page);
    closeSidebar();
}

function setViewMode(mode) {
    viewMode = mode;
    saveAll();
    applyViewModeUI();
}

function toggleViewModeShortcut() {
    setViewMode(viewMode === 'grid' ? 'list' : 'grid');
}

function applyViewModeUI() {
    document.querySelectorAll('.view-btn').forEach(btn => {
        if (btn.dataset.view) btn.classList.toggle('active', btn.dataset.view === viewMode);
    });
    const kasirGrid = document.getElementById('kasirGrid');
    if (kasirGrid) kasirGrid.classList.toggle('list-view', viewMode === 'list');
    const settingLabel = document.getElementById('settingViewModeLabel');
    if (settingLabel) settingLabel.innerText = viewMode === 'list' ? 'List' : 'Grid';
}

function switchPage(page, pushHistory = true) {
    if (pushHistory && page !== currentPage) {
        pageHistory.push(currentPage);
        if (pageHistory.length > 25) pageHistory.shift();
    }
    currentPage = page;
    document.querySelectorAll('.page-view').forEach(sec => sec.classList.remove('active'));
    const targetSec = document.getElementById(`page-${page}`);
    if (targetSec) targetSec.classList.add('active');

    document.querySelectorAll('.side-nav-item[data-page]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === page);
    });

    renderAll();
    window.scrollTo(0, 0);
}

function openTokoCatalog() {
    switchPage('toko');
}

function handleBayarNavClick(initialTab = 'product') {
    if (currentPage !== 'toko') {
        switchPage('toko');
    }
    openPayModal('cashier', initialTab);
}

function goBackPageWithEsc() {
    if (currentPage === 'beranda') return;
    let prev = pageHistory.pop() || 'beranda';
    while (prev === currentPage && pageHistory.length > 0) {
        prev = pageHistory.pop();
    }
    switchPage(prev || 'beranda', false);
}

function closeTopVisibleModal() {
    const visibleModals = Array.from(document.querySelectorAll('.modal')).filter(
        el => window.getComputedStyle(el).display !== 'none'
    );
    if (visibleModals.length === 0) return false;
    const topModal = visibleModals[visibleModals.length - 1];
    stopBarcodeScanner();
    topModal.style.display = 'none';
    topModal.classList.remove('printing-receipt');
    return true;
}

document.addEventListener('keydown', function(event) {
    if (event.key !== 'Escape') return;
    if (!activeSessionUser) return;

    const sideNav = document.getElementById('sideNav');
    if (sideNav?.classList.contains('open')) {
        event.preventDefault();
        closeSidebar();
        return;
    }

    if (closeTopVisibleModal()) {
        event.preventDefault();
        return;
    }

    const activeTag = document.activeElement?.tagName?.toLowerCase();
    if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
        event.preventDefault();
        goBackPageWithEsc();
    }
});

function openEmployeeAbsensiShortcut() {
    switchPage('karyawan');
    switchEmployeeSubpage('absensi');
}

// ==================== DIAGRAM BULAT & RINGKASAN BERANDA ====================

function updateDonutWidget(ringId, centerId, pillId, pctValue, pillPrefix, colorHex) {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pctValue) || 0)));
    const ringEl = document.getElementById(ringId);
    const centerEl = document.getElementById(centerId);
    const pillEl = document.getElementById(pillId);

    if (ringEl) {
        ringEl.style.setProperty('--pct', `${clamped}%`);
        if (colorHex) ringEl.style.setProperty('--ring-color', colorHex);
    }
    if (centerEl) centerEl.innerText = `${clamped}%`;
    if (pillEl) pillEl.innerText = `${clamped}% ${pillPrefix}`;
}

function renderBerandaSummary() {
    const totalToko = items.reduce((s, i) => s + Number(i.stockToko || 0), 0);
    const totalGudang = items.reduce((s, i) => s + Number(i.stockGudang || 0), 0);
    const totalStok = totalToko + totalGudang;

    const totalPembelian = purchasesDb.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalPenjualan = salesDb.reduce((s, r) => s + Number(r.amount || 0), 0);
    const selisih = totalPenjualan - totalPembelian;

    if (document.getElementById('dashStok')) document.getElementById('dashStok').innerText = `${totalStok} pcs`;
    if (document.getElementById('dashStokDetail')) document.getElementById('dashStokDetail').innerText = `Toko: ${totalToko} • Gudang: ${totalGudang}`;
    if (document.getElementById('dashPembelian')) document.getElementById('dashPembelian').innerText = formatRp(totalPembelian);
    if (document.getElementById('dashPenjualan')) document.getElementById('dashPenjualan').innerText = formatRp(totalPenjualan);
    if (document.getElementById('dashTransaksiCount')) document.getElementById('dashTransaksiCount').innerText = `${salesDb.length} transaksi penjualan`;

    const lrLabel = document.getElementById('dashLabaRugiLabel');
    const lrVal = document.getElementById('dashLabaRugiValue');
    const lrDesc = document.getElementById('dashLabaRugiDesc');
    const lrCard = document.getElementById('profitLossCard');

    if (lrLabel) lrLabel.innerText = selisih >= 0 ? '📈 Laba Kas' : '📉 Rugi Kas';
    if (lrVal) lrVal.innerText = formatRp(Math.abs(selisih));
    if (lrDesc) lrDesc.innerText = selisih >= 0 ? 'Selisih penjualan & restock' : 'Restock melebihi penjualan';
    if (lrCard) {
        lrCard.classList.toggle('profit-positive', selisih >= 0);
        lrCard.classList.toggle('profit-negative', selisih < 0);
    }

    const stokPct = totalStok > 0 ? (totalToko / totalStok) * 100 : 0;
    const cashFlowSum = Math.max(1, totalPenjualan + totalPembelian);
    const restockPct = (totalPenjualan + totalPembelian) > 0 ? (totalPembelian / cashFlowSum) * 100 : 0;
    const salesPct = (totalPenjualan + totalPembelian) > 0 ? (totalPenjualan / cashFlowSum) * 100 : 0;
    const profitPct = totalPenjualan > 0 ? Math.max(0, (Math.max(0, selisih) / totalPenjualan) * 100) : 0;

    updateDonutWidget('donutStok', 'donutStokCenter', 'donutStokPct', stokPct, 'stok di toko', '#0284c7');
    updateDonutWidget('donutRestock', 'donutRestockCenter', 'donutRestockPct', restockPct, 'porsi restock', '#ea580c');
    updateDonutWidget('donutSales', 'donutSalesCenter', 'donutSalesPct', salesPct, 'porsi omzet', '#059669');
    updateDonutWidget('donutProfit', 'donutProfitCenter', 'donutProfitPct', profitPct, selisih >= 0 ? 'margin laba' : 'rasio rugi', selisih >= 0 ? '#7c3aed' : '#e11d48');

    const todayStr = getTodayIsoDate();
    const todayLogs = attendanceLogs.filter(a => a.date === todayStr);
    const hCount = todayLogs.filter(a => a.status === 'Hadir').length;
    const iCount = todayLogs.filter(a => a.status === 'Izin').length;
    const lCount = todayLogs.filter(a => a.status === 'Libur').length;
    const aCount = todayLogs.filter(a => a.status === 'Absen').length;
    const cCount = todayLogs.filter(a => a.status === 'Cuti').length;

    if (document.getElementById('dashAttendanceSummary')) {
        document.getElementById('dashAttendanceSummary').innerText = `H:${hCount} • I:${iCount} • L:${lCount} • A:${aCount} • C:${cCount}`;
    }
    if (document.getElementById('todayAttendanceCount')) document.getElementById('todayAttendanceCount').innerText = todayLogs.length;
    if (document.getElementById('salesVisitCount')) document.getElementById('salesVisitCount').innerText = salesVisits.length;
    if (document.getElementById('unpaidDebtCount')) document.getElementById('unpaidDebtCount').innerText = debts.filter(d => !d.paid).length;
    if (document.getElementById('opnameCountBadge')) document.getElementById('opnameCountBadge').innerText = stockOpnames.length;
    if (document.getElementById('wasteReturCountBadge')) document.getElementById('wasteReturCountBadge').innerText = wasteReturList.length;
}

function renderSalesChart() {
    const chartEl = document.getElementById('salesChart');
    const peakLabel = document.getElementById('chartPeakLabel');
    if (!chartEl) return;

    const maxVal = Math.max(1, ...weeklyStats.map(d => Number(d.total || 0)));
    const peakVal = Math.max(0, ...weeklyStats.map(d => Number(d.total || 0)));
    if (peakLabel) peakLabel.innerText = `Puncak: ${formatRp(peakVal)}`;

    chartEl.innerHTML = weeklyStats.map(d => {
        const val = Number(d.total || 0);
        const pct = Math.round((val / maxVal) * 100);
        return `
            <div class="bar-col">
                <span class="bar-val">${formatShortRp(val)}</span>
                <div class="bar-fill" style="height:${val > 0 ? Math.max(8, pct) : 4}%;"></div>
                <span class="bar-label">${d.day}</span>
            </div>
        `;
    }).join('');
}

function renderLowStockAlerts() {
    const lowItems = items.filter(i => (Number(i.stockToko || 0) + Number(i.stockGudang || 0)) <= LOW_STOCK_THRESHOLD);
    const html = lowItems.length === 0 ? '' : `
        <div class="low-stock-head">
            <strong>⚠️ Peringatan Stok Menipis (≤ ${LOW_STOCK_THRESHOLD} pcs)</strong>
            <span class="count-pill">${lowItems.length} Produk</span>
        </div>
        <div class="low-stock-list">
            ${lowItems.map(i => `<span class="low-stock-chip">${i.name}: Toko ${i.stockToko} • Gudang ${i.stockGudang}</span>`).join('')}
        </div>
    `;

    ['berandaLowStockAlert', 'gudangLowStockAlert'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (lowItems.length > 0) {
            el.innerHTML = html;
            el.style.display = 'block';
        } else {
            el.style.display = 'none';
        }
    });
}

// ==================== GUDANG, TOKO & PRODUK ====================

function renderGudangAndKasir() {
    const totalAll = items.reduce((s, i) => s + Number(i.stockToko || 0) + Number(i.stockGudang || 0), 0);
    if (document.getElementById('gudangTotalStockText')) document.getElementById('gudangTotalStockText').innerText = `${totalAll} pcs`;
    if (document.getElementById('gudangTotalJenisText')) document.getElementById('gudangTotalJenisText').innerText = `${items.length} Jenis Produk`;

    const gQuery = (document.getElementById('gudangSearchInput')?.value || '').trim().toLowerCase();
    const gFilter = document.getElementById('gudangFilterSelect')?.value || 'all';

    const filteredGudang = items.filter(item => {
        const tot = Number(item.stockToko || 0) + Number(item.stockGudang || 0);
        const matchText = !gQuery ||
            String(item.name).toLowerCase().includes(gQuery) ||
            String(item.code).toLowerCase().includes(gQuery) ||
            String(item.barcode || '').toLowerCase().includes(gQuery);
        const matchFilter = gFilter === 'all' ||
            (gFilter === 'low' && tot <= LOW_STOCK_THRESHOLD) ||
            (gFilter === 'empty' && tot === 0);
        return matchText && matchFilter;
    });

    const gudangGrid = document.getElementById('gudangGrid');
    if (gudangGrid) {
        gudangGrid.innerHTML = filteredGudang.length === 0
            ? '<p class="text-muted">Belum ada produk di gudang yang cocok.</p>'
            : filteredGudang.map(item => {
                const tot = Number(item.stockToko || 0) + Number(item.stockGudang || 0);
                return `
                    <div class="product-card bubble-col ${tot <= LOW_STOCK_THRESHOLD ? 'card-low-stock' : ''}">
                        <div>
                            ${item.image ? `<img src="${item.image}" alt="${item.name}" class="product-thumb">` : ''}
                            <span class="product-code-badge">${item.code}${item.barcode ? ` • ${item.barcode}` : ''}</span>
                            <div class="product-title">${item.name}</div>
                            <div class="stock-tags">
                                <span class="tag-toko ${item.stockToko <= 0 ? 'tag-empty' : ''}">Toko: ${item.stockToko}</span>
                                <span class="tag-gudang ${item.stockGudang <= 0 ? 'tag-empty' : ''}">Gudang: ${item.stockGudang}</span>
                            </div>
                        </div>
                        <div class="product-foot">
                            <span class="price-text">${formatRp(item.price)}</span>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="btn-outline btn-mini bubble-btn" onclick="openEditModal(${item.id})">Edit</button>
                                <button type="button" class="btn-danger-soft btn-mini bubble-btn" onclick="deleteProduct(${item.id})">Hapus</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
    }

    const kQuery = (document.getElementById('kasirSearchInput')?.value || '').trim().toLowerCase();
    const kFilter = document.getElementById('kasirFilterSelect')?.value || 'all';

    const filteredKasir = items.filter(item => {
        const matchText = !kQuery ||
            String(item.name).toLowerCase().includes(kQuery) ||
            String(item.code).toLowerCase().includes(kQuery) ||
            String(item.barcode || '').toLowerCase().includes(kQuery);
        const matchFilter = kFilter === 'all' ||
            (kFilter === 'ready' && Number(item.stockToko || 0) > 0) ||
            (kFilter === 'empty' && Number(item.stockToko || 0) <= 0);
        return matchText && matchFilter;
    });

    const kasirGrid = document.getElementById('kasirGrid');
    if (kasirGrid) {
        kasirGrid.classList.toggle('list-view', viewMode === 'list');
        kasirGrid.innerHTML = filteredKasir.length === 0
            ? '<p class="text-muted">Belum ada produk toko yang cocok. Restok produk dari Gudang terlebih dahulu.</p>'
            : filteredKasir.map(item => `
                <div class="product-card bubble-col">
                    <div>
                        ${item.image ? `<img src="${item.image}" alt="${item.name}" class="product-thumb">` : ''}
                        <span class="product-code-badge">${item.code}${item.barcode ? ` • ${item.barcode}` : ''}</span>
                        <div class="product-title">${item.name}</div>
                        <div class="stock-tags">
                            <span class="tag-toko ${item.stockToko <= 0 ? 'tag-empty' : ''}">Stok Toko: ${item.stockToko}</span>
                        </div>
                    </div>
                    <div class="product-foot">
                        <span class="price-text">${formatRp(item.price)}</span>
                        <button type="button" class="btn-accent btn-mini bubble-btn" ${item.stockToko <= 0 ? 'disabled' : ''} onclick="buyProductQuick(${item.id})">
                            🧾 Bayar
                        </button>
                    </div>
                </div>
            `).join('');
    }
}

function openAddModal() {
    document.getElementById('modalTitle').innerText = 'Tambah Produk Baru';
    document.getElementById('editId').value = '';
    document.getElementById('prodCode').value = generateNextProductCode();
    document.getElementById('prodBarcode').value = '';
    document.getElementById('prodName').value = '';
    document.getElementById('prodStockToko').value = 0;
    document.getElementById('prodStockGudang').value = 0;
    document.getElementById('prodBuyPrice').value = 0;
    document.getElementById('prodPrice').value = 0;
    const fileInp = document.getElementById('prodImageFile');
    if (fileInp) fileInp.value = '';
    pendingProductImageData = '';
    renderProductImagePreview('');
    document.getElementById('productModal').style.display = 'flex';
}

function openEditModal(id) {
    const prod = items.find(i => Number(i.id) === Number(id));
    if (!prod) return;
    document.getElementById('modalTitle').innerText = 'Edit Produk';
    document.getElementById('editId').value = prod.id;
    document.getElementById('prodCode').value = prod.code || '';
    document.getElementById('prodBarcode').value = prod.barcode || '';
    document.getElementById('prodName').value = prod.name;
    document.getElementById('prodStockToko').value = prod.stockToko;
    document.getElementById('prodStockGudang').value = prod.stockGudang;
    document.getElementById('prodBuyPrice').value = prod.buyPrice || 0;
    document.getElementById('prodPrice').value = prod.price;
    const fileInp = document.getElementById('prodImageFile');
    if (fileInp) fileInp.value = '';
    pendingProductImageData = prod.image || '';
    renderProductImagePreview(pendingProductImageData);
    document.getElementById('productModal').style.display = 'flex';
}

function closeProductModal() {
    stopBarcodeScanner();
    document.getElementById('productModal').style.display = 'none';
}

function renderProductImagePreview(dataUrl) {
    const box = document.getElementById('prodImagePreviewBox');
    if (!box) return;
    box.innerHTML = dataUrl
        ? `<img src="${dataUrl}" alt="Preview Produk">`
        : `<span class="text-muted" style="font-size:0.7rem;">No Foto</span>`;
}

function handleProductImageChange(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
        alert('Ukuran gambar melebihi 1.5 MB.');
        event.target.value = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = function(ev) {
        pendingProductImageData = String(ev.target?.result || '');
        renderProductImagePreview(pendingProductImageData);
    };
    reader.readAsDataURL(file);
}

function clearProductImage() {
    pendingProductImageData = '';
    const inp = document.getElementById('prodImageFile');
    if (inp) inp.value = '';
    renderProductImagePreview('');
}

function deleteProduct(id) {
    if (!confirm('Hapus produk ini?')) return;
    items = items.filter(i => Number(i.id) !== Number(id));
    saveAll();
    renderAll();
}

document.getElementById('productForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const editId = document.getElementById('editId').value;
    const code = (document.getElementById('prodCode').value || '').trim() || generateNextProductCode();
    const barcode = (document.getElementById('prodBarcode').value || '').trim() || code;
    const name = (document.getElementById('prodName').value || '').trim();
    const stockToko = Math.max(0, parseInt(document.getElementById('prodStockToko').value, 10) || 0);
    const stockGudang = Math.max(0, parseInt(document.getElementById('prodStockGudang').value, 10) || 0);
    const buyPrice = Math.max(0, Number(document.getElementById('prodBuyPrice').value || 0));
    const price = Math.max(0, Number(document.getElementById('prodPrice').value || 0));

    if (!name) return;

    if (editId) {
        const idx = items.findIndex(i => String(i.id) === String(editId));
        if (idx !== -1) {
            items[idx] = { ...items[idx], code, barcode, name, stockToko, stockGudang, buyPrice, price, image: pendingProductImageData };
        }
    } else {
        items.push({
            id: Date.now(),
            code, barcode, name, stockToko, stockGudang, buyPrice, price,
            image: pendingProductImageData
        });
    }

    saveAll();
    closeProductModal();
    renderAll();
});

// ==================== RESTOK TOKO, STOCK OPNAME & WASTE RETUR ====================

function openTransferToStoreModal() {
    const sel = document.getElementById('transferProductSelect');
    if (!sel) return;
    if (items.length === 0) {
        sel.innerHTML = '<option value="">Belum ada produk</option>';
    } else {
        sel.innerHTML = items.map(i => `<option value="${i.id}">[${i.code}] ${i.name} (Gudang: ${i.stockGudang})</option>`).join('');
    }
    document.getElementById('transferQtyInput').value = 1;
    updateTransferPreview();
    document.getElementById('transferModal').style.display = 'flex';
}

function closeTransferModal() {
    document.getElementById('transferModal').style.display = 'none';
}

function updateTransferPreview() {
    const id = document.getElementById('transferProductSelect')?.value;
    const qty = Math.max(1, parseInt(document.getElementById('transferQtyInput')?.value, 10) || 1);
    const prod = items.find(i => String(i.id) === String(id));
    const g = prod ? Number(prod.stockGudang || 0) : 0;
    const t = prod ? Number(prod.stockToko || 0) : 0;

    if (document.getElementById('previewGudang')) document.getElementById('previewGudang').innerText = g;
    if (document.getElementById('previewToko')) document.getElementById('previewToko').innerText = t;
    const move = Math.min(g, qty);
    if (document.getElementById('transferAfterPreview')) {
        document.getElementById('transferAfterPreview').innerHTML =
            `Setelah restok: Gudang <strong>${g - move}</strong> • Toko <strong>${t + move}</strong>`;
    }
}

document.getElementById('transferForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const id = document.getElementById('transferProductSelect').value;
    const qty = Math.max(1, parseInt(document.getElementById('transferQtyInput').value, 10) || 1);
    const prod = items.find(i => String(i.id) === String(id));
    if (!prod) return;
    if (Number(prod.stockGudang || 0) < qty) {
        alert('Stok gudang tidak mencukupi!');
        return;
    }
    prod.stockGudang = Number(prod.stockGudang) - qty;
    prod.stockToko = Number(prod.stockToko) + qty;
    saveAll();
    closeTransferModal();
    renderAll();
});

function openStockOpnameModal(preselectId = null) {
    const sel = document.getElementById('opnameProductSelect');
    if (sel) {
        sel.innerHTML = items.length === 0
            ? '<option value="">Belum ada produk</option>'
            : items.map(i => `<option value="${i.id}">[${i.code}] ${i.name} (Toko: ${i.stockToko} • Gudang: ${i.stockGudang})</option>`).join('');
        if (preselectId) sel.value = preselectId;
    }
    updateOpnameSystemPreview();
    renderStockOpnameHistory();
    document.getElementById('stockOpnameModal').style.display = 'flex';
}

function closeStockOpnameModal() {
    document.getElementById('stockOpnameModal').style.display = 'none';
}

function updateOpnameSystemPreview() {
    const id = document.getElementById('opnameProductSelect')?.value;
    const loc = document.getElementById('opnameLocationSelect')?.value || 'gudang';
    const phys = Math.max(0, parseInt(document.getElementById('opnamePhysicalQtyInput')?.value, 10) || 0);
    const prod = items.find(i => String(i.id) === String(id));
    const sysQty = prod ? Number(loc === 'toko' ? prod.stockToko : prod.stockGudang) : 0;
    const diff = phys - sysQty;

    if (document.getElementById('opnameSystemQtyText')) document.getElementById('opnameSystemQtyText').innerText = `${sysQty} pcs`;
    if (document.getElementById('opnameDiffText')) {
        document.getElementById('opnameDiffText').innerText = `${diff > 0 ? '+' : ''}${diff} pcs`;
    }
}

document.getElementById('stockOpnameForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const id = document.getElementById('opnameProductSelect').value;
    const loc = document.getElementById('opnameLocationSelect').value;
    const phys = Math.max(0, parseInt(document.getElementById('opnamePhysicalQtyInput').value, 10) || 0);
    const note = (document.getElementById('opnameNoteInput').value || '').trim();
    const prod = items.find(i => String(i.id) === String(id));
    if (!prod) return;

    const sysQty = Number(loc === 'toko' ? prod.stockToko : prod.stockGudang);
    const diff = phys - sysQty;
    if (loc === 'toko') prod.stockToko = phys;
    else prod.stockGudang = phys;

    stockOpnames.unshift({
        id: Date.now(),
        date: getTodayIsoDate(),
        productName: prod.name,
        location: loc === 'toko' ? 'Toko' : 'Gudang',
        systemQty: sysQty,
        physicalQty: phys,
        diff,
        note
    });

    document.getElementById('opnameNoteInput').value = '';
    saveAll();
    updateOpnameSystemPreview();
    renderStockOpnameHistory();
    renderAll();
});

function renderStockOpnameHistory() {
    if (document.getElementById('opnameHistoryCountBadge')) {
        document.getElementById('opnameHistoryCountBadge').innerText = `${stockOpnames.length} Riwayat`;
    }
    const list = document.getElementById('opnameHistoryList');
    if (!list) return;
    if (stockOpnames.length === 0) {
        list.innerHTML = '<p class="text-muted">Belum ada riwayat stock opname.</p>';
        return;
    }
    list.innerHTML = stockOpnames.map(r => `
        <div class="list-item">
            <div>
                <strong>${r.productName} (${r.location})</strong>
                <div class="text-muted" style="font-size:0.78rem;">${r.date} • Sistem: ${r.systemQty} → Fisik: ${r.physicalQty} ${r.note ? `• ${r.note}` : ''}</div>
            </div>
            <strong>${r.diff > 0 ? '+' : ''}${r.diff} pcs</strong>
        </div>
    `).join('');
}

function openWasteReturModal() {
    const sel = document.getElementById('wrProductSelect');
    if (sel) {
        sel.innerHTML = items.length === 0
            ? '<option value="">Belum ada produk</option>'
            : items.map(i => `<option value="${i.id}">[${i.code}] ${i.name} (Toko: ${i.stockToko} • Gudang: ${i.stockGudang})</option>`).join('');
    }
    updateWasteReturPreview();
    renderWasteReturHistory();
    document.getElementById('wasteReturModal').style.display = 'flex';
}

function closeWasteReturModal() {
    document.getElementById('wasteReturModal').style.display = 'none';
}

function updateWasteReturPreview() {
    const id = document.getElementById('wrProductSelect')?.value;
    const loc = document.getElementById('wrLocationSelect')?.value || 'gudang';
    const qty = Math.max(1, parseInt(document.getElementById('wrQtyInput')?.value, 10) || 1);
    const prod = items.find(i => String(i.id) === String(id));
    const avail = prod ? Number(loc === 'toko' ? prod.stockToko : prod.stockGudang) : 0;
    const unitVal = prod ? Number(prod.buyPrice || prod.price || 0) : 0;
    if (document.getElementById('wrStockPreview')) {
        document.getElementById('wrStockPreview').innerHTML =
            `Stok tersedia: <strong>${avail} pcs</strong> • Estimasi nilai: <strong>${formatRp(qty * unitVal)}</strong>`;
    }
}

document.getElementById('wasteReturForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const type = document.getElementById('wrTypeSelect').value;
    const loc = document.getElementById('wrLocationSelect').value;
    const id = document.getElementById('wrProductSelect').value;
    const qty = Math.max(1, parseInt(document.getElementById('wrQtyInput').value, 10) || 1);
    const reason = (document.getElementById('wrReasonInput').value || '').trim();
    const prod = items.find(i => String(i.id) === String(id));
    if (!prod) return;

    const avail = Number(loc === 'toko' ? prod.stockToko : prod.stockGudang);
    if (avail < qty) {
        alert('Stok tidak mencukupi untuk dicatat sebagai Waste/Retur.');
        return;
    }

    if (loc === 'toko') prod.stockToko -= qty;
    else prod.stockGudang -= qty;

    wasteReturList.unshift({
        id: Date.now(),
        date: getTodayIsoDate(),
        type,
        location: loc === 'toko' ? 'Toko' : 'Gudang',
        productName: prod.name,
        qty,
        reason
    });

    document.getElementById('wrReasonInput').value = '';
    saveAll();
    updateWasteReturPreview();
    renderWasteReturHistory();
    renderAll();
});

function renderWasteReturHistory() {
    if (document.getElementById('wrHistoryCountBadge')) {
        document.getElementById('wrHistoryCountBadge').innerText = `${wasteReturList.length} Data`;
    }
    const list = document.getElementById('wrHistoryList');
    if (!list) return;
    if (wasteReturList.length === 0) {
        list.innerHTML = '<p class="text-muted">Belum ada catatan waste & retur.</p>';
        return;
    }
    list.innerHTML = wasteReturList.map(r => `
        <div class="list-item">
            <div>
                <strong>[${r.type}] ${r.productName} (${r.location})</strong>
                <div class="text-muted" style="font-size:0.78rem;">${r.date} • ${r.reason}</div>
            </div>
            <strong>-${r.qty} pcs</strong>
        </div>
    `).join('');
}

// ==================== KASIR, PPOB, QRIS & SCANNER ====================

function openPayModal(mode = 'cashier', initialTab = 'product') {
    setCashierMode(initialTab);
    filterQuickProductSelect();
    renderPayBadgeAndList();
    updatePpobPresets();
    togglePaymentMethodUI();
    document.getElementById('payModal').style.display = 'flex';
    if (mode === 'cashier' && initialTab === 'product') {
        document.getElementById('quickSearchInput')?.focus();
    }
}

function closePayModal() {
    stopBarcodeScanner();
    const modal = document.getElementById('payModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('printing-receipt');
    }
}

function setCashierMode(mode) {
    cashierActiveTab = mode === 'ppob' ? 'ppob' : 'product';
    document.getElementById('modeTabProduct')?.classList.toggle('active', cashierActiveTab === 'product');
    document.getElementById('modeTabPpob')?.classList.toggle('active', cashierActiveTab === 'ppob');
    document.getElementById('cashierProductBox')?.classList.toggle('hidden-app', cashierActiveTab === 'ppob');
    document.getElementById('ppobPanel')?.classList.toggle('hidden-app', cashierActiveTab !== 'ppob');
}

function applyPpobPreset(amount, admin) {
    if (document.getElementById('ppobAmountInput')) document.getElementById('ppobAmountInput').value = amount;
    if (document.getElementById('ppobAdminInput')) document.getElementById('ppobAdminInput').value = admin;
}

function updatePpobPresets() {
    const cat = document.getElementById('ppobCategorySelect')?.value || 'Pulsa';
    const presetRow = document.getElementById('ppobPresetRow');
    if (!presetRow) return;
    const map = {
        'Pulsa': [[10000, 1500], [20000, 2000], [50000, 2500], [100000, 3000]],
        'Paket Data': [[25000, 2000], [50000, 2500], [75000, 2500], [100000, 3000]],
        'Token PLN': [[20000, 2500], [50000, 2500], [100000, 3000], [200000, 3500]],
        'E-Wallet': [[20000, 1500], [50000, 2000], [100000, 2500], [250000, 3000]],
        'Tagihan': [[50000, 2500], [100000, 3000], [150000, 3000], [250000, 3500]]
    };
    const presets = map[cat] || map['Pulsa'];
    presetRow.innerHTML = presets.map(([amt, adm]) =>
        `<button type="button" class="btn-outline btn-mini bubble-btn" onclick="applyPpobPreset(${amt}, ${adm})">${Math.round(amt / 1000)}rb</button>`
    ).join('');
}

function addPpobToOrder() {
    const cat = document.getElementById('ppobCategorySelect')?.value || 'PPOB';
    const custId = (document.getElementById('ppobCustomerId')?.value || '').trim();
    const amount = Number(document.getElementById('ppobAmountInput')?.value || 0);
    const adminFee = Math.max(0, Number(document.getElementById('ppobAdminInput')?.value || 0));

    if (!custId) {
        alert('Masukkan nomor HP atau ID pelanggan PPOB.');
        document.getElementById('ppobCustomerId')?.focus();
        return;
    }
    if (amount <= 0) {
        alert('Nominal PPOB harus lebih dari Rp 0.');
        document.getElementById('ppobAmountInput')?.focus();
        return;
    }

    orderItems.push({
        id: `PPOB-${Date.now()}`,
        isPpob: true,
        ppobCategory: cat,
        customerId: custId,
        nominal: amount,
        adminFee,
        name: `PPOB ${cat} • ${custId}`,
        price: amount + adminFee,
        qty: 1
    });

    if (document.getElementById('ppobCustomerId')) document.getElementById('ppobCustomerId').value = '';
    if (document.getElementById('ppobAmountInput')) document.getElementById('ppobAmountInput').value = '';

    saveAll();
    renderPayBadgeAndList();
}

function filterQuickProductSelect() {
    const query = (document.getElementById('quickSearchInput')?.value || '').trim().toLowerCase();
    const sel = document.getElementById('quickProductSelect');
    if (!sel) return;

    const matches = items.filter(i =>
        Number(i.stockToko || 0) > 0 && (
            !query ||
            String(i.name).toLowerCase().includes(query) ||
            String(i.code).toLowerCase().includes(query) ||
            String(i.barcode || '').toLowerCase().includes(query)
        )
    );

    if (matches.length === 0) {
        sel.innerHTML = '<option value="">Tidak ada produk tersedia di toko</option>';
        return;
    }
    sel.innerHTML = matches.map(i =>
        `<option value="${i.id}">${i.name} — ${formatRp(i.price)} (Stok: ${i.stockToko})</option>`
    ).join('');
}

function resetQuickSearch() {
    const inp = document.getElementById('quickSearchInput');
    if (inp) inp.value = '';
    filterQuickProductSelect();
}

function handleQuickBarcodeEnter(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = (e.target.value || '').trim().toLowerCase();
    if (!code) return;
    const found = items.find(i =>
        String(i.barcode || '').toLowerCase() === code ||
        String(i.code || '').toLowerCase() === code
    );
    if (found) {
        addProductToCart(found.id);
        e.target.value = '';
        filterQuickProductSelect();
    } else {
        addSelectedProductToOrder();
    }
}

function addSelectedProductToOrder() {
    const id = document.getElementById('quickProductSelect')?.value;
    if (!id) return;
    addProductToCart(Number(id));
}

function buyProductQuick(id) {
    addProductToCart(id);
    openPayModal('cashier', 'product');
}

function addProductToCart(prodId) {
    const prod = items.find(i => Number(i.id) === Number(prodId));
    if (!prod || Number(prod.stockToko || 0) <= 0) {
        alert('Stok produk di toko habis!');
        return;
    }

    const existing = orderItems.find(c => !c.isPpob && Number(c.id) === Number(prod.id));
    if (existing) {
        if (existing.qty + 1 > Number(prod.stockToko)) {
            alert('Jumlah melebihi stok toko!');
            return;
        }
        existing.qty += 1;
    } else {
        orderItems.push({
            id: prod.id,
            isPpob: false,
            name: prod.name,
            price: Number(prod.price || 0),
            qty: 1
        });
    }
    saveAll();
    renderPayBadgeAndList();
}

function changeCartQty(idx, delta) {
    const entry = orderItems[idx];
    if (!entry) return;
    if (entry.isPpob) {
        if (delta < 0) orderItems.splice(idx, 1);
    } else {
        const prod = items.find(i => Number(i.id) === Number(entry.id));
        const maxStock = prod ? Number(prod.stockToko || 0) : 9999;
        const nextQty = entry.qty + delta;
        if (nextQty <= 0) orderItems.splice(idx, 1);
        else if (nextQty > maxStock) {
            alert('Melebihi stok toko!');
            return;
        } else entry.qty = nextQty;
    }
    saveAll();
    renderPayBadgeAndList();
}

function clearOrderItems() {
    orderItems = [];
    if (document.getElementById('orderNoteInput')) document.getElementById('orderNoteInput').value = '';
    saveAll();
    renderPayBadgeAndList();
}

function renderPayBadgeAndList() {
    const totalQty = orderItems.reduce((s, i) => s + Number(i.qty || 1), 0);
    if (document.getElementById('topPayBadge')) document.getElementById('topPayBadge').innerText = totalQty;

    const listEl = document.getElementById('orderItemsList');
    if (!listEl) return;

    currentCheckoutTotal = orderItems.reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 1), 0);

    if (orderItems.length === 0) {
        listEl.innerHTML = '<p class="text-muted" style="text-align:center; padding:10px 0;">Keranjang kasir masih kosong.</p>';
    } else {
        listEl.innerHTML = orderItems.map((item, idx) => `
            <div class="list-item">
                <div>
                    <strong>${item.name}</strong>
                    <div class="text-muted" style="font-size:0.78rem;">
                        ${item.isPpob ? `Layanan PPOB • Admin ${formatRp(item.adminFee || 0)}` : `${formatRp(item.price)} / pcs`}
                    </div>
                </div>
                <div class="qty-controls">
                    ${item.isPpob ? '' : `
                        <button type="button" class="btn-outline btn-mini bubble-btn" onclick="changeCartQty(${idx}, -1)">-</button>
                        <span class="qty-val">${item.qty}</span>
                        <button type="button" class="btn-outline btn-mini bubble-btn" onclick="changeCartQty(${idx}, 1)">+</button>
                    `}
                    <strong style="min-width:78px; text-align:right;">${formatRp(item.price * item.qty)}</strong>
                    <button type="button" class="btn-danger-soft btn-mini bubble-btn" onclick="changeCartQty(${idx}, -999)">✕</button>
                </div>
            </div>
        `).join('');
    }

    if (document.getElementById('payTotalText')) document.getElementById('payTotalText').innerText = formatRp(currentCheckoutTotal);
    if (document.getElementById('qrisMerchantText')) {
        document.getElementById('qrisMerchantText').innerText = `Merchant: ${profileData.storeName || 'TokoKu'} • Total: ${formatRp(currentCheckoutTotal)}`;
    }
    renderQrisCanvas();
    updateChangePreview();
}

function togglePaymentMethodUI() {
    const method = document.getElementById('paymentMethodSelect')?.value || 'Tunai';
    const cashField = document.getElementById('cashInputField');
    const quickCash = document.getElementById('quickCashButtons');
    const changeBox = document.getElementById('changeBox');
    const qrisBox = document.getElementById('qrisPaymentBox');

    const isCash = method === 'Tunai';
    if (cashField) cashField.style.display = isCash ? 'block' : 'none';
    if (quickCash) quickCash.style.display = isCash ? 'flex' : 'none';
    if (changeBox) changeBox.style.display = isCash ? 'flex' : 'none';
    if (qrisBox) qrisBox.style.display = method === 'QRIS' ? 'flex' : 'none';
    if (!isCash && document.getElementById('cashReceivedInput')) {
        document.getElementById('cashReceivedInput').value = currentCheckoutTotal;
    }
    updateChangePreview();
}

function setExactCash() {
    if (document.getElementById('cashReceivedInput')) {
        document.getElementById('cashReceivedInput').value = currentCheckoutTotal;
    }
    updateChangePreview();
}

function addQuickCash(addVal) {
    const inp = document.getElementById('cashReceivedInput');
    if (!inp) return;
    inp.value = (Number(inp.value || 0) || 0) + addVal;
    updateChangePreview();
}

function updateChangePreview() {
    const method = document.getElementById('paymentMethodSelect')?.value || 'Tunai';
    const cash = method === 'Tunai' ? Number(document.getElementById('cashReceivedInput')?.value || 0) : currentCheckoutTotal;
    const diff = cash - currentCheckoutTotal;
    const box = document.getElementById('changeBox');
    const txt = document.getElementById('changeAmountText');
    if (!box || !txt) return;

    if (cash < currentCheckoutTotal && currentCheckoutTotal > 0 && method === 'Tunai') {
        box.classList.add('kurang');
        txt.innerText = `Kurang ${formatRp(Math.abs(diff))}`;
    } else {
        box.classList.remove('kurang');
        txt.innerText = formatRp(Math.max(0, diff));
    }
}

function renderQrisCanvas() {
    const canvas = document.getElementById('qrisCanvas');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const seedStr = `${profileData.storeName}|${currentCheckoutTotal}`;
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);

    const cells = 11;
    const cellSize = Math.floor(size / cells);
    const offset = Math.floor((size - cells * cellSize) / 2);

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
            const isCorner = (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
            const bit = isCorner
                ? ((r === 1 && c === 1) || (r === 1 && c === cells - 2) || (r === cells - 2 && c === 1) ? 0 : 1)
                : (Math.abs((hash + r * 17 + c * 31) % 3) === 0 ? 1 : 0);
            if (bit) {
                ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize - 1, cellSize - 1);
            }
        }
    }
}

function processPayment() {
    if (orderItems.length === 0) {
        alert('Keranjang kasir masih kosong!');
        return;
    }

    const method = document.getElementById('paymentMethodSelect')?.value || 'Tunai';
    const cash = method === 'Tunai' ? Number(document.getElementById('cashReceivedInput')?.value || 0) : currentCheckoutTotal;
    const orderNote = (document.getElementById('orderNoteInput')?.value || '').trim();

    if (method === 'Tunai' && cash < currentCheckoutTotal) {
        alert('Uang tunai kurang dari total tagihan!');
        return;
    }

    for (const entry of orderItems) {
        if (entry.isPpob) continue;
        const prod = items.find(i => Number(i.id) === Number(entry.id));
        if (!prod || Number(prod.stockToko || 0) < Number(entry.qty || 1)) {
            alert(`Stok toko untuk ${entry.name} tidak mencukupi!`);
            return;
        }
    }

    for (const entry of orderItems) {
        if (entry.isPpob) continue;
        const prod = items.find(i => Number(i.id) === Number(entry.id));
        if (prod) prod.stockToko = Number(prod.stockToko) - Number(entry.qty || 1);
    }

    const now = new Date();
    const todayIso = getTodayIsoDate();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const dayIdx = (now.getDay() + 6) % 7;

    if (weeklyStats[dayIdx]) {
        weeklyStats[dayIdx].total = Number(weeklyStats[dayIdx].total || 0) + currentCheckoutTotal;
    }

    const receiptNo = `STR-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(receiptHistory.length + 1).padStart(3, '0')}`;
    const change = Math.max(0, cash - currentCheckoutTotal);
    const itemsSnapshot = orderItems.map(i => ({ name: i.name, price: Number(i.price || 0), qty: Number(i.qty || 1) }));

    const receiptEntry = {
        id: Date.now(),
        receiptNo,
        storeName: profileData.storeName || 'TokoKu',
        ownerName: profileData.ownerName || '',
        address: profileData.address || '',
        date: todayIso,
        time: timeStr,
        method,
        note: orderNote,
        items: itemsSnapshot,
        total: currentCheckoutTotal,
        cash,
        change,
        footer: receiptSettings.footer || 'Terima kasih!'
    };
    receiptHistory.unshift(receiptEntry);
    selectedHistoryReceiptId = receiptEntry.id;

    const summaryLabel = orderItems.map(i => `${i.name} (x${i.qty})`).join(', ');
    const fullTitle = `Kasir (${method} • ${receiptNo}): ${summaryLabel}${orderNote ? ` [${orderNote}]` : ''}`;
    const trxRecord = {
        id: receiptEntry.id + 1,
        type: 'in',
        title: fullTitle,
        amount: currentCheckoutTotal,
        date: todayIso,
        time: timeStr
    };

    transactions.unshift(trxRecord);
    salesDb.unshift({
        id: trxRecord.id,
        receiptNo,
        title: fullTitle,
        amount: currentCheckoutTotal,
        method,
        note: orderNote,
        date: todayIso,
        time: timeStr
    });

    const receiptBox = document.getElementById('receiptBox');
    if (receiptBox) {
        receiptBox.style.display = 'block';
        receiptBox.innerHTML = buildReceiptMarkup(receiptEntry);
    }

    orderItems = [];
    if (document.getElementById('orderNoteInput')) document.getElementById('orderNoteInput').value = '';
    if (document.getElementById('cashReceivedInput')) document.getElementById('cashReceivedInput').value = '';

    saveAll();
    renderPayBadgeAndList();
    renderAll();
}

// ==================== BARCODE SCANNER (ZXING + BARCODE DETECTOR) ====================

function startBarcodeScanner(targetInputId) {
    barcodeTargetInputId = targetInputId;
    const box = document.getElementById('barcodeScannerBox');
    const video = document.getElementById('barcodeVideo');
    const statusEl = document.getElementById('barcodeScannerStatus');
    if (!box || !video) return;

    stopBarcodeScanner();
    box.style.display = 'block';
    if (statusEl) statusEl.innerText = 'Mengaktifkan kamera...';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (statusEl) statusEl.innerText = 'Kamera tidak didukung di browser ini. Ketik barcode secara manual.';
        return;
    }

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(stream => {
            barcodeStream = stream;
            video.srcObject = stream;
            video.play();

            if (window.ZXing && window.ZXing.BrowserMultiFormatReader) {
                zxingReader = new window.ZXing.BrowserMultiFormatReader();
                if (statusEl) statusEl.innerText = 'Arahkan barcode ke kamera...';
                zxingReader.decodeFromVideoElement(video, (result) => {
                    if (result && result.getText) {
                        handleScannedBarcodeValue(result.getText().trim());
                    }
                }).catch(() => {});
            } else if ('BarcodeDetector' in window) {
                const detector = new window.BarcodeDetector();
                if (statusEl) statusEl.innerText = 'Arahkan barcode ke kamera...';
                const scanLoop = async () => {
                    if (!barcodeStream) return;
                    try {
                        const codes = await detector.detect(video);
                        if (codes && codes.length > 0 && codes[0].rawValue) {
                            handleScannedBarcodeValue(String(codes[0].rawValue).trim());
                            return;
                        }
                    } catch (_) {}
                    barcodeScanRafId = requestAnimationFrame(scanLoop);
                };
                barcodeScanRafId = requestAnimationFrame(scanLoop);
            } else {
                if (statusEl) statusEl.innerText = 'Scanner otomatis tidak tersedia offline, ketik barcode secara manual.';
            }
        })
        .catch(() => {
            if (statusEl) statusEl.innerText = 'Izin kamera ditolak atau tidak tersedia.';
        });
}

function handleScannedBarcodeValue(codeVal) {
    if (!codeVal) return;
    if (barcodeTargetInputId && document.getElementById(barcodeTargetInputId)) {
        const inp = document.getElementById(barcodeTargetInputId);
        inp.value = codeVal;
        if (barcodeTargetInputId === 'quickSearchInput') {
            filterQuickProductSelect();
            const found = items.find(i =>
                String(i.barcode || '').toLowerCase() === codeVal.toLowerCase() ||
                String(i.code || '').toLowerCase() === codeVal.toLowerCase()
            );
            if (found) addProductToCart(found.id);
        }
    }
    stopBarcodeScanner();
}

function stopBarcodeScanner() {
    if (barcodeScanRafId) {
        cancelAnimationFrame(barcodeScanRafId);
        barcodeScanRafId = null;
    }
    if (zxingReader && typeof zxingReader.reset === 'function') {
        try { zxingReader.reset(); } catch (_) {}
        zxingReader = null;
    }
    if (barcodeStream) {
        barcodeStream.getTracks().forEach(t => t.stop());
        barcodeStream = null;
    }
    const video = document.getElementById('barcodeVideo');
    if (video) video.srcObject = null;
    const box = document.getElementById('barcodeScannerBox');
    if (box) box.style.display = 'none';
}

// ==================== KUNJUNGAN SALES & HUTANG ====================

function openSalesVisitModal() {
    const sel = document.getElementById('visitProductSelect');
    if (sel) {
        sel.innerHTML = items.length === 0
            ? '<option value="">Belum ada produk</option>'
            : items.map(i => `<option value="${i.id}">[${i.code}] ${i.name} (Gudang: ${i.stockGudang})</option>`).join('');
    }
    renderSalesVisits();
    document.getElementById('salesVisitModal').style.display = 'flex';
}

function closeSalesVisitModal() {
    document.getElementById('salesVisitModal').style.display = 'none';
}

document.getElementById('salesVisitForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const salesName = (document.getElementById('visitSalesName').value || '').trim();
    const prodId = document.getElementById('visitProductSelect').value;
    const qty = Math.max(1, parseInt(document.getElementById('visitQtyInput').value, 10) || 1);
    const cost = Math.max(0, Number(document.getElementById('visitCostInput').value || 0));
    const note = (document.getElementById('visitNoteInput').value || '').trim();
    const prod = items.find(i => String(i.id) === String(prodId));
    if (!prod) return;

    prod.stockGudang = Number(prod.stockGudang || 0) + qty;
    const today = getTodayIsoDate();
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    salesVisits.unshift({
        id: Date.now(),
        salesName,
        productName: prod.name,
        qty,
        cost,
        note,
        date: today,
        done: true
    });

    if (cost > 0) {
        const title = `Restok Sales (${salesName}): ${prod.name} x${qty}`;
        purchasesDb.unshift({ id: Date.now() + 1, title, amount: cost, date: today, time: timeStr });
        transactions.unshift({ id: Date.now() + 2, type: 'out', title, amount: cost, date: today, time: timeStr });
    }

    this.reset();
    document.getElementById('visitQtyInput').value = 10;
    document.getElementById('visitCostInput').value = 0;
    saveAll();
    renderSalesVisits();
    renderAll();
});

function renderSalesVisits() {
    if (document.getElementById('visitListCountBadge')) {
        document.getElementById('visitListCountBadge').innerText = `${salesVisits.length} Kunjungan`;
    }
    const list = document.getElementById('salesVisitList');
    if (!list) return;
    if (salesVisits.length === 0) {
        list.innerHTML = '<p class="text-muted">Belum ada catatan kunjungan sales.</p>';
        return;
    }
    list.innerHTML = salesVisits.map(v => `
        <div class="visit-card">
            <div>
                <strong>${v.salesName}</strong> <span class="visit-status-done">Tercatat</span>
                <div class="text-muted" style="font-size:0.78rem;">${v.date} • ${v.productName} (+${v.qty} pcs) • ${formatRp(v.cost)}${v.note ? ` • ${v.note}` : ''}</div>
            </div>
        </div>
    `).join('');
}

function openDebtModal() {
    renderDebts();
    document.getElementById('debtModal').style.display = 'flex';
}

function closeDebtModal() {
    document.getElementById('debtModal').style.display = 'none';
}

document.getElementById('debtForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const name = (document.getElementById('debtNameInput').value || '').trim();
    const amount = Math.max(1, Number(document.getElementById('debtAmountInput').value || 0));
    const note = (document.getElementById('debtNoteInput').value || '').trim();
    if (!name || amount <= 0) return;

    debts.unshift({ id: Date.now(), name, amount, note, date: getTodayIsoDate(), paid: false });
    this.reset();
    saveAll();
    renderDebts();
    renderAll();
});

function markDebtPaid(debtId) {
    const d = debts.find(x => Number(x.id) === Number(debtId));
    if (!d || d.paid) return;
    d.paid = true;
    const today = getTodayIsoDate();
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const title = `Pelunasan Hutang: ${d.name}`;
    salesDb.unshift({ id: Date.now(), title, amount: d.amount, method: 'Pelunasan', date: today, time: timeStr });
    transactions.unshift({ id: Date.now() + 1, type: 'in', title, amount: d.amount, date: today, time: timeStr });
    saveAll();
    renderDebts();
    renderAll();
}

function renderDebts() {
    if (document.getElementById('debtListCountBadge')) {
        document.getElementById('debtListCountBadge').innerText = `${debts.length} Catatan`;
    }
    const list = document.getElementById('debtList');
    if (!list) return;
    if (debts.length === 0) {
        list.innerHTML = '<p class="text-muted">Belum ada catatan hutang.</p>';
        return;
    }
    list.innerHTML = debts.map(d => `
        <div class="list-item">
            <div>
                <strong>${d.name}</strong> ${d.paid ? '<span class="visit-status-done">Lunas</span>' : '<span class="visit-status-pending">Belum Lunas</span>'}
                <div class="text-muted" style="font-size:0.78rem;">${d.date}${d.note ? ` • ${d.note}` : ''}</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                <strong>${formatRp(d.amount)}</strong>
                ${d.paid ? '' : `<button type="button" class="btn-success-soft btn-mini bubble-btn" onclick="markDebtPaid(${d.id})">Lunas</button>`}
            </div>
        </div>
    `).join('');
}

// ==================== KARYAWAN, ABSENSI & GAJI ====================

function switchEmployeeSubpage(sub) {
    currentEmployeeSubpage = sub;
    document.querySelectorAll('.subnav-btn[data-subpage]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subpage === sub);
    });
    document.querySelectorAll('.emp-subview').forEach(view => {
        view.classList.toggle('active', view.id === `emp-sub-${sub}`);
    });
    renderEmployeeSection();
}

document.getElementById('registerEmployeeForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const name = (document.getElementById('regEmpName').value || '').trim();
    const role = (document.getElementById('regEmpRole').value || '').trim();
    const dailyRate = Math.max(0, Number(document.getElementById('regEmpDailyRate').value || 0));
    const izinDeduction = Math.max(0, Number(document.getElementById('regEmpIzinCut').value || 0));
    if (!name || !role) return;

    employees.push({ id: Date.now(), name, role, dailyRate, izinDeduction });
    this.reset();
    document.getElementById('regEmpDailyRate').value = 0;
    document.getElementById('regEmpIzinCut').value = 0;
    saveAll();
    renderEmployeeSection();
});

document.getElementById('pageAttendanceForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const empId = document.getElementById('pageAttEmpSelect')?.value;
    const date = document.getElementById('pageAttDateInput')?.value || getTodayIsoDate();
    const status = document.getElementById('pageAttStatusSelect')?.value || 'Hadir';
    const note = (document.getElementById('pageAttNoteInput')?.value || '').trim();
    const emp = employees.find(x => String(x.id) === String(empId));
    if (!emp) {
        alert('Daftarkan karyawan terlebih dahulu.');
        return;
    }

    attendanceLogs.unshift({
        id: Date.now(),
        empId: emp.id,
        empName: emp.name,
        date,
        status,
        note
    });
    if (document.getElementById('pageAttNoteInput')) document.getElementById('pageAttNoteInput').value = '';
    saveAll();
    renderEmployeeAttendanceSubpage();
    renderEmployeeSalarySubpage();
    renderPayrollCalculator();
    renderBerandaSummary();
});

function deleteAttendanceLog(logId) {
    attendanceLogs = attendanceLogs.filter(a => Number(a.id) !== Number(logId));
    saveAll();
    renderEmployeeAttendanceSubpage();
    renderEmployeeSalarySubpage();
    renderPayrollCalculator();
    renderBerandaSummary();
}

function renderEmployeeSection() {
    if (document.getElementById('empTotalBadge')) {
        document.getElementById('empTotalBadge').innerText = `${employees.length} Karyawan`;
    }

    const dataList = document.getElementById('employeeDataList');
    if (dataList) {
        dataList.innerHTML = employees.length === 0
            ? '<p class="text-muted">Belum ada karyawan terdaftar.</p>'
            : employees.map(emp => `
                <div class="list-item">
                    <div>
                        <strong>${emp.name}</strong> <span class="count-pill">${emp.role}</span>
                        <div class="text-muted" style="font-size:0.78rem;">
                            Gaji Harian: ${formatRp(emp.dailyRate)} • Potongan Izin: ${formatRp(emp.izinDeduction)}/hari • Cuti: Rp 0
                        </div>
                    </div>
                </div>
            `).join('');
    }

    const attSel = document.getElementById('pageAttEmpSelect');
    if (attSel) {
        const prevAtt = attSel.value;
        attSel.innerHTML = employees.length === 0
            ? '<option value="">Belum ada karyawan</option>'
            : employees.map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');
        if (prevAtt && employees.some(e => String(e.id) === String(prevAtt))) attSel.value = prevAtt;
    }
    const attDateInp = document.getElementById('pageAttDateInput');
    if (attDateInp && !attDateInp.value) attDateInp.value = getTodayIsoDate();

    const salSel = document.getElementById('empSalSelect');
    if (salSel) {
        const prev = salSel.value;
        salSel.innerHTML = employees.length === 0
            ? '<option value="">Belum ada karyawan</option>'
            : employees.map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');
        if (prev && employees.some(e => String(e.id) === String(prev))) salSel.value = prev;
    }
    const salMonthInp = document.getElementById('empSalMonthInput');
    if (salMonthInp && !salMonthInp.value) salMonthInp.value = getCurrentMonthKey();

    renderEmployeeAttendanceSubpage();
    renderEmployeeSalarySubpage();
    renderPayrollCalculator();
}

function renderEmployeeAttendanceSubpage() {
    const targetDate = document.getElementById('pageAttDateInput')?.value || getTodayIsoDate();
    const monthKey = targetDate.slice(0, 7);
    if (document.getElementById('empAttDateBadge')) document.getElementById('empAttDateBadge').innerText = targetDate;
    if (document.getElementById('empAttTotalsScopeLabel')) document.getElementById('empAttTotalsScopeLabel').innerText = `Periode ${monthKey}`;

    const dayLogs = attendanceLogs.filter(a => a.date === targetDate);
    if (document.getElementById('empAttDailyCountBadge')) document.getElementById('empAttDailyCountBadge').innerText = `${dayLogs.length} Data`;

    const dailyList = document.getElementById('empAttDailyList');
    if (dailyList) {
        dailyList.innerHTML = dayLogs.length === 0
            ? '<p class="text-muted">Belum ada absensi pada tanggal ini.</p>'
            : dayLogs.map(log => {
                const badgeClass = `att-badge-${String(log.status).toLowerCase()}`;
                return `
                    <div class="list-item">
                        <div>
                            <strong>${log.empName}</strong> <span class="${badgeClass}">${log.status}</span>
                            ${log.note ? `<div class="text-muted" style="font-size:0.78rem;">${log.note}</div>` : ''}
                        </div>
                        <button type="button" class="btn-danger-soft btn-mini bubble-btn" onclick="deleteAttendanceLog(${log.id})">Hapus</button>
                    </div>
                `;
            }).join('');
    }

    const monthLogs = attendanceLogs.filter(a => String(a.date).startsWith(monthKey));
    if (document.getElementById('totalStatKehadiran')) document.getElementById('totalStatKehadiran').innerText = monthLogs.filter(a => a.status === 'Hadir').length;
    if (document.getElementById('totalStatLibur')) document.getElementById('totalStatLibur').innerText = monthLogs.filter(a => a.status === 'Libur').length;
    if (document.getElementById('totalStatAbsen')) document.getElementById('totalStatAbsen').innerText = monthLogs.filter(a => a.status === 'Absen').length;
    if (document.getElementById('totalStatCuti')) document.getElementById('totalStatCuti').innerText = monthLogs.filter(a => a.status === 'Cuti').length;
    if (document.getElementById('totalStatIzin')) document.getElementById('totalStatIzin').innerText = monthLogs.filter(a => a.status === 'Izin').length;
}

function addDeductionEntry(empId, monthKey, reason, amount) {
    if (!empId || !reason || amount <= 0) return;
    payrollDeductions.push({ id: Date.now(), empId: String(empId), month: monthKey, reason, amount });
    saveAll();
    renderEmployeeSalarySubpage();
    renderPayrollCalculator();
}

document.getElementById('empSalDeductionForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const empId = document.getElementById('empSalSelect')?.value;
    const monthKey = document.getElementById('empSalMonthInput')?.value || getCurrentMonthKey();
    const reason = (document.getElementById('empSalDedReason')?.value || '').trim();
    const amount = Math.max(0, Number(document.getElementById('empSalDedAmount')?.value || 0));
    if (!empId || !reason || amount <= 0) return;

    addDeductionEntry(empId, monthKey, reason, amount);
    if (document.getElementById('empSalDedReason')) document.getElementById('empSalDedReason').value = '';
    if (document.getElementById('empSalDedAmount')) document.getElementById('empSalDedAmount').value = '';
});

document.getElementById('payrollDeductionForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const empId = document.getElementById('payEmpSelect')?.value;
    const monthKey = document.getElementById('payMonthInput')?.value || getCurrentMonthKey();
    const reason = (document.getElementById('payDedReasonInput')?.value || '').trim();
    const amount = Math.max(0, Number(document.getElementById('payDedAmountInput')?.value || 0));
    if (!empId || !reason || amount <= 0) return;

    addDeductionEntry(empId, monthKey, reason, amount);
    if (document.getElementById('payDedReasonInput')) document.getElementById('payDedReasonInput').value = '';
    if (document.getElementById('payDedAmountInput')) document.getElementById('payDedAmountInput').value = '';
});

function deletePayrollDeduction(dedId) {
    payrollDeductions = payrollDeductions.filter(d => Number(d.id) !== Number(dedId));
    saveAll();
    renderEmployeeSalarySubpage();
    renderPayrollCalculator();
}

function computeEmployeeSalaryDetail(emp, monthKey) {
    if (!emp) {
        return {
            workDays: 0, baseSalary: 0, izinCut: 0, extraCut: 0, totalCut: 0, netSalary: 0,
            counts: { Hadir: 0, Izin: 0, Libur: 0, Absen: 0, Cuti: 0 },
            deds: []
        };
    }
    const logs = attendanceLogs.filter(a => String(a.empId) === String(emp.id) && String(a.date).startsWith(monthKey));
    const counts = {
        Hadir: logs.filter(a => a.status === 'Hadir').length,
        Izin: logs.filter(a => a.status === 'Izin').length,
        Libur: logs.filter(a => a.status === 'Libur').length,
        Absen: logs.filter(a => a.status === 'Absen').length,
        Cuti: logs.filter(a => a.status === 'Cuti').length
    };
    const workDays = counts.Hadir + counts.Cuti;
    const baseSalary = workDays * Number(emp.dailyRate || 0);
    const izinCut = counts.Izin * Number(emp.izinDeduction || 0);
    const deds = payrollDeductions.filter(d => String(d.empId) === String(emp.id) && d.month === monthKey);
    const extraCut = deds.reduce((s, d) => s + Number(d.amount || 0), 0);
    const totalCut = izinCut + extraCut;
    const netSalary = Math.max(0, baseSalary - totalCut);
    return { workDays, baseSalary, izinCut, extraCut, totalCut, netSalary, counts, deds };
}

function renderEmployeeSalarySubpage() {
    const empId = document.getElementById('empSalSelect')?.value;
    const monthKey = document.getElementById('empSalMonthInput')?.value || getCurrentMonthKey();
    if (document.getElementById('empSalaryMonthBadge')) document.getElementById('empSalaryMonthBadge').innerText = monthKey;

    const emp = employees.find(e => String(e.id) === String(empId));
    const det = computeEmployeeSalaryDetail(emp, monthKey);

    if (document.getElementById('empSalNameText')) document.getElementById('empSalNameText').innerText = emp ? `${emp.name} (${emp.role})` : '-';
    if (document.getElementById('empSalBreakdownText')) {
        document.getElementById('empSalBreakdownText').innerText =
            `Hadir:${det.counts.Hadir} • Izin:${det.counts.Izin} • Libur:${det.counts.Libur} • Absen:${det.counts.Absen} • Cuti:${det.counts.Cuti}`;
    }
    if (document.getElementById('empSalWorkDaysText')) document.getElementById('empSalWorkDaysText').innerText = `${det.workDays} hari`;
    if (document.getElementById('empSalDailyRateText')) document.getElementById('empSalDailyRateText').innerText = `Gaji Harian: ${formatRp(emp?.dailyRate || 0)}`;
    if (document.getElementById('empSalIzinCutText')) document.getElementById('empSalIzinCutText').innerText = formatRp(det.izinCut);
    if (document.getElementById('empSalNetText')) document.getElementById('empSalNetText').innerText = formatRp(det.netSalary);
    if (document.getElementById('empSalAllCutText')) document.getElementById('empSalAllCutText').innerText = `Total Potongan: ${formatRp(det.totalCut)}`;

    const dedListEl = document.getElementById('empSalDeductionsList');
    if (dedListEl) {
        if (!det.deds || det.deds.length === 0) {
            dedListEl.innerHTML = '<small class="text-muted">Belum ada potongan tambahan pada bulan ini.</small>';
        } else {
            dedListEl.innerHTML = det.deds.map(d => `
                <div class="list-item">
                    <span>${d.reason}</span>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <strong>-${formatRp(d.amount)}</strong>
                        <button type="button" class="btn-danger-soft btn-mini bubble-btn" onclick="deletePayrollDeduction(${d.id})">✕</button>
                    </div>
                </div>
            `).join('');
        }
    }
}

function renderPayrollCalculator() {
    const paySel = document.getElementById('payEmpSelect');
    if (paySel) {
        const prev = paySel.value;
        paySel.innerHTML = employees.length === 0
            ? '<option value="">Belum ada karyawan</option>'
            : employees.map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');
        if (prev && employees.some(e => String(e.id) === String(prev))) paySel.value = prev;
    }

    const payMonthInp = document.getElementById('payMonthInput');
    if (payMonthInp && !payMonthInp.value) payMonthInp.value = getCurrentMonthKey();

    const empId = paySel?.value;
    const monthKey = payMonthInp?.value || getCurrentMonthKey();
    if (document.getElementById('payrollMonthBadge')) document.getElementById('payrollMonthBadge').innerText = monthKey;

    const emp = employees.find(e => String(e.id) === String(empId));
    const det = computeEmployeeSalaryDetail(emp, monthKey);

    if (document.getElementById('payEmpNameText')) document.getElementById('payEmpNameText').innerText = emp ? `${emp.name} (${emp.role})` : '-';
    if (document.getElementById('payAttSummaryText')) {
        document.getElementById('payAttSummaryText').innerText =
            `Hadir:${det.counts.Hadir} • Izin:${det.counts.Izin} • Libur:${det.counts.Libur} • Absen:${det.counts.Absen} • Cuti:${det.counts.Cuti}`;
    }
    if (document.getElementById('payBaseSalaryText')) document.getElementById('payBaseSalaryText').innerText = formatRp(det.baseSalary);
    if (document.getElementById('payDailyRateInfo')) document.getElementById('payDailyRateInfo').innerText = `Upah/hari: ${formatRp(emp?.dailyRate || 0)} • ${det.workDays} hari`;
    if (document.getElementById('payDeductionText')) document.getElementById('payDeductionText').innerText = formatRp(det.totalCut);
    if (document.getElementById('payIzinCutInfo')) document.getElementById('payIzinCutInfo').innerText = `Izin: ${formatRp(det.izinCut)} • Cuti: Rp 0`;
    if (document.getElementById('payNetSalaryText')) document.getElementById('payNetSalaryText').innerText = formatRp(det.netSalary);

    const listEl = document.getElementById('payrollDeductionsList');
    if (listEl) {
        if (!det.deds || det.deds.length === 0) {
            listEl.innerHTML = '<small class="text-muted">Belum ada potongan tambahan pada periode ini.</small>';
        } else {
            listEl.innerHTML = det.deds.map(d => `
                <div class="list-item">
                    <span>${d.reason}</span>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <strong>-${formatRp(d.amount)}</strong>
                        <button type="button" class="btn-danger-soft btn-mini bubble-btn" onclick="deletePayrollDeduction(${d.id})">✕</button>
                    </div>
                </div>
            `).join('');
        }
    }
}

function recordSalaryFinanceEntry(emp, monthKey) {
    if (!emp) {
        alert('Pilih karyawan terlebih dahulu.');
        return;
    }
    const det = computeEmployeeSalaryDetail(emp, monthKey);
    if (det.netSalary <= 0) {
        alert('Total gaji bersih Rp 0.');
        return;
    }
    const today = getTodayIsoDate();
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const title = `Gaji Karyawan (${emp.name} • ${monthKey})`;
    purchasesDb.unshift({ id: Date.now(), title, amount: det.netSalary, date: today, time: timeStr });
    transactions.unshift({ id: Date.now() + 1, type: 'out', title, amount: det.netSalary, date: today, time: timeStr });
    saveAll();
    renderAll();
    alert(`Gaji ${emp.name} sebesar ${formatRp(det.netSalary)} dicatat ke Kas Keluar.`);
}

function recordEmployeeSalaryToFinance() {
    const empId = document.getElementById('empSalSelect')?.value;
    const monthKey = document.getElementById('empSalMonthInput')?.value || getCurrentMonthKey();
    const emp = employees.find(e => String(e.id) === String(empId));
    recordSalaryFinanceEntry(emp, monthKey);
}

function recordPayrollFinanceFromCalculator() {
    const empId = document.getElementById('payEmpSelect')?.value;
    const monthKey = document.getElementById('payMonthInput')?.value || getCurrentMonthKey();
    const emp = employees.find(e => String(e.id) === String(empId));
    recordSalaryFinanceEntry(emp, monthKey);
}

// ==================== KEUANGAN, DATABASE & PENGATURAN ====================

function switchFinanceDbTab(dataset) {
    activeDbDataset = dataset === 'purchases' ? 'purchases' : 'sales';
    document.getElementById('dbTabSales')?.classList.toggle('btn-primary', activeDbDataset === 'sales');
    document.getElementById('dbTabSales')?.classList.toggle('btn-outline', activeDbDataset !== 'sales');
    document.getElementById('dbTabPurchases')?.classList.toggle('btn-primary', activeDbDataset === 'purchases');
    document.getElementById('dbTabPurchases')?.classList.toggle('btn-outline', activeDbDataset !== 'purchases');

    if (document.getElementById('finDbSubmitBtn')) {
        document.getElementById('finDbSubmitBtn').innerText = activeDbDataset === 'sales'
            ? '+ Simpan ke Database Penjualan'
            : '+ Simpan ke Database Pembelian';
    }
    renderFinanceDatabaseSection();
}

document.getElementById('financeDbForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const title = (document.getElementById('finDbTitleInput')?.value || '').trim();
    const amount = Math.max(1, Number(document.getElementById('finDbAmountInput')?.value || 0));
    const date = document.getElementById('finDbDateInput')?.value || getTodayIsoDate();
    if (!title || amount <= 0) return;

    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const rec = { id: Date.now(), title, amount, date, time: timeStr };

    if (activeDbDataset === 'sales') {
        salesDb.unshift(rec);
        transactions.unshift({ id: rec.id + 1, type: 'in', title, amount, date, time: timeStr });
    } else {
        purchasesDb.unshift(rec);
        transactions.unshift({ id: rec.id + 1, type: 'out', title, amount, date, time: timeStr });
    }

    if (document.getElementById('finDbTitleInput')) document.getElementById('finDbTitleInput').value = '';
    if (document.getElementById('finDbAmountInput')) document.getElementById('finDbAmountInput').value = '';
    saveAll();
    renderAll();
});

function renderFinanceDatabaseSection() {
    const finDbDateInp = document.getElementById('finDbDateInput');
    if (finDbDateInp && !finDbDateInp.value) finDbDateInp.value = getTodayIsoDate();

    const finDbRefDateInp = document.getElementById('finDbRefDate');
    if (finDbRefDateInp && !finDbRefDateInp.value) finDbRefDateInp.value = getTodayIsoDate();

    const finDbRefMonthInp = document.getElementById('finDbRefMonth');
    if (finDbRefMonthInp && !finDbRefMonthInp.value) finDbRefMonthInp.value = getCurrentMonthKey();

    const period = document.getElementById('finDbPeriodFilter')?.value || 'all';
    const refDate = finDbRefDateInp?.value || getTodayIsoDate();
    const refMonth = finDbRefMonthInp?.value || getCurrentMonthKey();
    const refWeek = getWeekOfMonthFromIso(refDate);
    const refWeekMonth = refDate.slice(0, 7);

    const sourceList = activeDbDataset === 'sales' ? salesDb : purchasesDb;
    const filtered = sourceList.filter(r => {
        if (period === 'daily') return r.date === refDate;
        if (period === 'weekly') return String(r.date).startsWith(refWeekMonth) && getWeekOfMonthFromIso(r.date) === refWeek;
        if (period === 'monthly') return String(r.date).startsWith(refMonth);
        return true;
    });

    const sumAmount = filtered.reduce((s, r) => s + Number(r.amount || 0), 0);
    if (document.getElementById('finDbCountText')) document.getElementById('finDbCountText').innerText = `${filtered.length} Data`;
    if (document.getElementById('finDbTotalLabel')) {
        document.getElementById('finDbTotalLabel').innerText = activeDbDataset === 'sales' ? 'Total Penjualan' : 'Total Pembelian';
    }
    if (document.getElementById('finDbTotalAmountText')) document.getElementById('finDbTotalAmountText').innerText = formatRp(sumAmount);

    const listEl = document.getElementById('finDbList');
    if (!listEl) return;
    listEl.innerHTML = filtered.length === 0
        ? '<p class="text-muted">Belum ada catatan pada filter ini.</p>'
        : filtered.map(r => `
            <div class="list-item">
                <div>
                    <strong>${r.title}</strong>
                    <div class="text-muted" style="font-size:0.78rem;">${r.date} • ${r.time || '-'}</div>
                </div>
                <strong>${formatRp(r.amount)}</strong>
            </div>
        `).join('');
}

function renderFinanceSection() {
    const cashIn = salesDb.reduce((s, r) => s + Number(r.amount || 0), 0);
    const cashOut = purchasesDb.reduce((s, r) => s + Number(r.amount || 0), 0);
    const unpaidDebt = debts.filter(d => !d.paid).reduce((s, d) => s + Number(d.amount || 0), 0);
    const net = cashIn - cashOut;

    if (document.getElementById('finCashIn')) document.getElementById('finCashIn').innerText = formatRp(cashIn);
    if (document.getElementById('finCashOut')) document.getElementById('finCashOut').innerText = formatRp(cashOut);
    if (document.getElementById('finUnpaidDebt')) document.getElementById('finUnpaidDebt').innerText = formatRp(unpaidDebt);
    if (document.getElementById('finNetBalance')) document.getElementById('finNetBalance').innerText = formatRp(net);
    if (document.getElementById('financeSummaryBadge')) document.getElementById('financeSummaryBadge').innerText = `Saldo Bersih: ${formatRp(net)}`;

    const finNetCard = document.getElementById('finNetCard');
    if (finNetCard) {
        finNetCard.classList.toggle('profit-positive', net >= 0);
        finNetCard.classList.toggle('profit-negative', net < 0);
    }

    renderFinanceDatabaseSection();
    renderPayrollCalculator();

    const listEl = document.getElementById('financeList');
    if (!listEl) return;
    listEl.innerHTML = transactions.length === 0
        ? '<p class="text-muted">Belum ada riwayat arus kas.</p>'
        : transactions.slice(0, 25).map(t => `
            <div class="panel-item bubble-col">
                <div>
                    <strong>${t.title}</strong>
                    <div class="text-muted" style="font-size:0.78rem;">${t.date} • ${t.time || '-'}</div>
                </div>
                <strong style="color:${t.type === 'in' ? 'var(--success)' : 'var(--danger)'};">
                    ${t.type === 'in' ? '+' : '-'}${formatRp(t.amount)}
                </strong>
            </div>
        `).join('');
}

function renderSettingsSection() {
    if (document.getElementById('settingProfileSummary')) {
        document.getElementById('settingProfileSummary').innerText =
            `${profileData.storeName || 'TokoKu'} • ${profileData.ownerName || ''} • ${profileData.address || ''}`;
    }
    if (document.getElementById('settingAuthSummary')) {
        document.getElementById('settingAuthSummary').innerText = `User aktif: ${authConfig.username || 'admin'}`;
    }
    if (document.getElementById('settingReceiptSummary')) {
        document.getElementById('settingReceiptSummary').innerText = `Footer: "${receiptSettings.footer || 'Terima kasih!'}"`;
    }
    renderDailyArchiveList();
    applyViewModeUI();
}

function openProfileModal() {
    document.getElementById('profileStoreName').value = profileData.storeName || '';
    document.getElementById('profileOwnerName').value = profileData.ownerName || '';
    document.getElementById('profileAddress').value = profileData.address || '';
    document.getElementById('profileModal').style.display = 'flex';
}
function closeProfileModal() { document.getElementById('profileModal').style.display = 'none'; }

document.getElementById('profileForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    profileData = {
        storeName: (document.getElementById('profileStoreName').value || '').trim() || 'TokoKu',
        ownerName: (document.getElementById('profileOwnerName').value || '').trim() || 'Toko',
        address: (document.getElementById('profileAddress').value || '').trim() || 'Cabang'
    };
    saveAll();
    closeProfileModal();
    renderAll();
});

function openReceiptSettingsModal() {
    document.getElementById('receiptFooterInput').value = receiptSettings.footer || 'Terima kasih!';
    document.getElementById('receiptSettingsModal').style.display = 'flex';
}
function closeReceiptSettingsModal() { document.getElementById('receiptSettingsModal').style.display = 'none'; }

document.getElementById('receiptSettingsForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    receiptSettings.footer = (document.getElementById('receiptFooterInput').value || '').trim() || 'Terima kasih!';
    saveAll();
    closeReceiptSettingsModal();
    renderSettingsSection();
});

function openAuthSettingsModal() {
    document.getElementById('newAuthUsername').value = authConfig.username || 'admin';
    document.getElementById('newAuthPassword').value = '';
    document.getElementById('authSettingsModal').style.display = 'flex';
}
function closeAuthSettingsModal() { document.getElementById('authSettingsModal').style.display = 'none'; }

document.getElementById('authSettingsForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const u = (document.getElementById('newAuthUsername').value || '').trim();
    const p = (document.getElementById('newAuthPassword').value || '').trim();
    if (!u || !p) return;
    authConfig = { username: u, password: p };
    if (activeSessionUser) activeSessionUser = u;
    saveAll();
    syncAuthUI();
    closeAuthSettingsModal();
    renderSettingsSection();
    alert('Username dan password berhasil diperbarui.');
});

// ==================== PWA SERVICE WORKER & INISIALISASI ====================

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
}

function renderAll() {
    syncAuthUI();
    renderBerandaSummary();
    renderSalesChart();
    renderLowStockAlerts();
    renderGudangAndKasir();
    renderEmployeeSection();
    renderFinanceSection();
    renderSettingsSection();
    applyViewModeUI();
}

renderPayBadgeAndList();
renderAll();