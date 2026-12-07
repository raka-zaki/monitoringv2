const LINES = {
  A: { name: 'Moccacino & Moccafrio', mixers: ['MD 01', 'MD 02', 'ME 03', 'ME 04', 'MPD', 'MPE', 'MF'] },
  B: { name: 'Cappucino', mixers: ['MB 02','MC 01', 'MC 02', 'MC 03', 'MPC 01', 'MPC 02'] },
};

const TUANG_MIKRO_MIXERS = ['MPD', 'MPE', 'MF', 'MPC 01', 'MPC 02'];
const OPERATOR_PIN = '1234';

function getLineParam() {
  const params = new URLSearchParams(window.location.search);
  const line = params.get('line');
  return LINES[line] ? line : 'A';
}

function startClock() {
  const el = document.getElementById('clockBadge');
  if (!el) return;
  function tick() {
    el.textContent = new Date().toLocaleTimeString('id-ID', { hour12: false });
  }
  tick();
  setInterval(tick, 1000);
}

// ===== role =====
function getRole() {
  const role = localStorage.getItem('deviceRole');
  if (role === 'qc') {
    localStorage.removeItem('deviceRole');
    return null;
  }
  return role;
}

function setRole(role) {
  if (role === 'operator') {
    document.getElementById('roleOverlay').classList.add('d-none');
    document.getElementById('operatorPinOverlay').classList.remove('d-none');
    document.getElementById('operatorPinInput').value = '';
    document.getElementById('operatorPinError').classList.add('d-none');
    return;
  }
  localStorage.setItem('deviceRole', role);
  document.getElementById('roleOverlay').classList.add('d-none');
  applyRoleUI();
  showShiftOverlayIfNeeded();
}

function changeRole() {
  localStorage.removeItem('deviceRole');
  showRoleOverlayIfNeeded();
}

function showRoleOverlayIfNeeded() {
  const overlay = document.getElementById('roleOverlay');
  const operatorPin = document.getElementById('operatorPinOverlay');

  if (!getRole()) {
    overlay.classList.remove('d-none');
    if (operatorPin) operatorPin.classList.add('d-none');
  } else {
    overlay.classList.add('d-none');
    if (operatorPin) operatorPin.classList.add('d-none');
  }
  applyRoleUI();
  showShiftOverlayIfNeeded();
}

function applyRoleUI() {
  const role = getRole();
  const badge = document.getElementById('roleBadge');
  if (badge) badge.textContent = role === 'operator' ? 'Operator' : '-';

  // ===== Reset Batch cuma buat Operator =====
  const resetBtn = document.getElementById('resetShiftBtn');
  if (resetBtn) {
    if (role === 'operator') {
      resetBtn.classList.remove('d-none');
    } else {
      resetBtn.classList.add('d-none');
    }
  }

  const grid = document.getElementById('mixerGrid');
  if (grid && grid.children.length > 0) {
    const lineKey = getLineParam();
    renderMixerGrid(lineKey);
  }

  // Chat cuma muncul buat operator
  const chatPanel = document.getElementById('chatPanel');
  if (chatPanel) {
    if (role === 'operator') {
      chatPanel.classList.remove('d-none');
    } else {
      chatPanel.classList.add('d-none');
    }
  }
}

// ===== SANDI =====
function checkOperatorPin() {
  const input = document.getElementById('operatorPinInput').value.trim();
  const errEl = document.getElementById('operatorPinError');

  if (input === OPERATOR_PIN) {
    localStorage.setItem('deviceRole', 'operator');
    document.getElementById('operatorPinOverlay').classList.add('d-none');
    errEl.classList.add('d-none');
    document.getElementById('operatorPinInput').value = '';
    applyRoleUI();
    showShiftOverlayIfNeeded();

    // Init chat untuk operator
    const lineKey = getLineParam();
    initChat('operator', lineKey);
  } else {
    errEl.classList.remove('d-none');
  }
}

function cancelOperatorPin() {
  document.getElementById('operatorPinOverlay').classList.add('d-none');
  document.getElementById('operatorPinInput').value = '';
  document.getElementById('operatorPinError').classList.add('d-none');
  document.getElementById('roleOverlay').classList.remove('d-none');
}

// ===== shift =====
function getShift() {
  return localStorage.getItem('deviceShift');
}

function setShift(shift) {
  localStorage.setItem('deviceShift', shift);
  document.getElementById('shiftOverlay').classList.add('d-none');
  applyShiftUI();
}

function changeShift() {
  localStorage.removeItem('deviceShift');
  showShiftOverlayIfNeeded();
}

function showShiftOverlayIfNeeded() {
  const overlay = document.getElementById('shiftOverlay');
  if (!overlay) return;
  if (!getRole()) {
    overlay.classList.add('d-none');
  } else if (!getShift()) {
    overlay.classList.remove('d-none');
  } else {
    overlay.classList.add('d-none');
  }
  applyShiftUI();
}

function applyShiftUI() {
  const shift = getShift();
  const badge = document.getElementById('shiftBadge');
  if (badge) badge.textContent = shift ? `Shift ${shift}` : '-';
}

// ===== CACHE =====
const mixerStatus = {};
const mixerBatchNumber = {};
const mixerActiveBatchLog = {};
const mixerLastKnownStatus = {};
const mixerLastKnownQcApproved = {};
const mixerQcApproved = {};
const mixerNeedsResample = {};
const mixerInfoTurun = {};
const mixerDiterimaLab = {};
const mixerLastKnownDiterimaLab = {};
const mixerJamTuangMikro = {};
const mixerJamSampling = {};
const mixerJamQcOk = {};
const mixerLastCompletedBatch = {};
let shiftStartAt = null;

// ===== SUARA =====
const HURUF_SPOKEN = {
  'A': 'a', 'B': 'be', 'C': 'ce', 'D': 'de', 'E': 'e',
  'F': 'ef', 'G': 'ge', 'H': 'ha', 'I': 'i', 'J': 'je',
  'K': 'ka', 'L': 'el', 'M': 'em', 'N': 'en', 'O': 'o',
  'P': 'p', 'Q': 'ki', 'R': 'er', 'S': 'es', 'T': 'te',
  'U': 'u', 'V': 've', 'W': 'we', 'X': 'eks', 'Y': 'ye', 'Z': 'zet',
  '0': 'nol', '1': 'satu', '2': 'dua', '3': 'tiga', '4': 'empat',
  '5': 'lima', '6': 'enam', '7': 'tujuh', '8': 'delapan', '9': 'sembilan',
};

function formatSpokenMixer(mixerName) {
  return mixerName.split('').map((c) => {
    if (c === ' ') return ' ';
    return HURUF_SPOKEN[c.toUpperCase()] || c;
  }).join(' ');
}

function joinNames(names) {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} dan ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, dan ${names[names.length - 1]}`;
}

function speakAlert(text) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'id-ID';
  speechSynthesis.speak(utterance);
}

let spokenAlertInterval = null;

function startSpokenAlert(text) {
  stopSpokenAlert();
  const say = () => speakAlert(text);
  say();
  spokenAlertInterval = setInterval(say, 5000);
}

function stopSpokenAlert() {
  clearInterval(spokenAlertInterval);
  spokenAlertInterval = null;
  speechSynthesis.cancel();
}

// ===== HELPERS =====
function formatJam(date) {
  return date.toLocaleTimeString('id-ID', { hour12: false, hour: '2-digit', minute: '2-digit' });
}

function formatTanggal(date) {
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function mixerDocRef(key) {
  return db.collection('mixers').doc(key);
}

function showOperatorToast(message) {
  document.getElementById('opToastBody').textContent = message;
  bootstrap.Toast.getOrCreateInstance(document.getElementById('opToast'), { delay: 5000 }).show();
}

// ===== MULTI SELECT =====
const selectedMixers = new Set();

function toggleMixerSelect(key) {
  const card = document.querySelector(`[data-mixer-select="${key}"]`);
  if (!card) return;

  if (selectedMixers.has(key)) {
    selectedMixers.delete(key);
    card.classList.remove('selected');
  } else {
    selectedMixers.add(key);
    card.classList.add('selected');
  }
  updateActionButtonsState();
}

function clearAllSelected() {
  selectedMixers.clear();
  document.querySelectorAll('.mixer-card-select.selected').forEach((el) => {
    el.classList.remove('selected');
  });
  updateActionButtonsState();
}

function updateActionButtonsState() {
  const role = getRole();
  if (role !== 'operator') return;

  const setBtnState = (selector, valid) => {
    const btn = document.querySelector(selector);
    if (!btn) return;
    if (valid) {
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.style.cursor = 'pointer';
    } else {
      btn.disabled = true;
      btn.style.opacity = '0.4';
      btn.style.cursor = 'not-allowed';
    }
  };

  const hasValid = (actionType) => Array.from(selectedMixers).some((key) => {
    const mixerName = key.split('-').slice(1).join('-');
    return validateBulkAction(key, mixerName, actionType).valid;
  });

  setBtnState('.btn-action-tuang', selectedMixers.size > 0 && hasValid('tuang-mikro'));
  setBtnState('.btn-action-sampling', selectedMixers.size > 0 && hasValid('sampling'));
  setBtnState('.btn-action-info-turun', selectedMixers.size > 0 && hasValid('campuran-turun'));
  setBtnState('.btn-action-discharge', getValidDischargeMixers().length > 0);
}

// ===== AUTO-DETECT DISCHARGE =====
function getValidDischargeMixers() {
  const lineKey = getLineParam();
  const mixers = LINES[lineKey].mixers;
  const valid = [];

  mixers.forEach((mixerName) => {
    const key = `${lineKey}-${mixerName}`;
    const result = validateBulkAction(key, mixerName, 'discharge');
    if (result.valid) {
      valid.push({ key, lineKey, mixerName });
    }
  });

  return valid;
}

// ===== RENDER CARD =====
function renderMixerGrid(lineKey) {
  const grid = document.getElementById('mixerGrid');
  const iconTpl = document.getElementById('mixerIconTpl').innerHTML;
  const mixers = LINES[lineKey].mixers;
  const role = getRole();
  grid.innerHTML = '';

  mixers.forEach((mixerName) => {
    const key = `${lineKey}-${mixerName}`;
    const col = document.createElement('div');
    col.className = 'col-4 col-md-3 col-lg-2';

    col.innerHTML = `
      <div class="mixer-card-wrap">
        <div class="mixer-card-select" data-mixer-select="${key}" onclick="toggleMixerSelect('${key}')">
          <span class="mixer-badge" data-mixer-badge="${key}"></span>
          <div class="mixer-icon-wrap">${iconTpl}</div>
          <p class="mixer-name">${mixerName}</p>
          <div class="mixer-divider"></div>
          <p class="mixer-batch-label">Batch</p>
          <p class="mixer-batch-value" data-mixer="${key}">-</p>
          <div class="mixer-divider"></div>
          <p class="mixer-note" data-mixer-note="${key}">-</p>
        </div>
      </div>
    `;
    grid.appendChild(col);
  });

  renderActionButtons(role);

  selectedMixers.forEach((key) => {
    const card = document.querySelector(`[data-mixer-select="${key}"]`);
    if (card) card.classList.add('selected');
  });

  mixers.forEach((mixerName) => {
    const k = `${lineKey}-${mixerName}`;
    refreshMixerBadge(k);
    refreshMixerNote(k);
  });

  updateActionButtonsState();
}

function renderActionButtons(role) {
  const container = document.getElementById('actionButtons');
  if (!container) return;
  container.innerHTML = '';

  if (role === 'operator') {
    container.innerHTML = `
      <button type="button" class="btn-action btn-action-tuang" onclick="handleBulkAction('tuang-mikro')">Tuang Mikro</button>
      <button type="button" class="btn-action btn-action-sampling" onclick="handleBulkAction('sampling')">Sampling</button>
      <button type="button" class="btn-action btn-info-turun-sent" onclick="handleBulkAction('campuran-turun')">Campuran Turun</button>
      <button type="button" class="btn-action btn-action-discharge" onclick="handleBulkAction('discharge')">Discharge</button>
    `;
  }
}

// ===== BULK ACTION =====
function handleBulkAction(actionType) {
  if (actionType === 'discharge') {
    let validItems = [];

    if (selectedMixers.size > 0) {
      const selectedArr = Array.from(selectedMixers);
      selectedArr.forEach((key) => {
        const lineKey = key.split('-')[0];
        const mixerName = key.split('-').slice(1).join('-');
        const result = validateBulkAction(key, mixerName, 'discharge');
        if (result.valid) validItems.push({ key, lineKey, mixerName });
      });
    } else {
      validItems = getValidDischargeMixers();
    }

    if (validItems.length === 0) {
      showOperatorToast('❌ Tidak ada mixer yang siap discharge.');
      return;
    }

    executeBulkAction('discharge', validItems);
    return;
  }

  const labelMap = {
    'tuang-mikro': 'tuang mikro',
    'sampling': 'sampling',
    'campuran-turun': 'campuran turun',
  };

  if (!labelMap[actionType]) return;

  if (selectedMixers.size === 0) {
    showOperatorToast('Pilih mixer dulu.');
    return;
  }

  const selectedArr = Array.from(selectedMixers);
  const valid = [];
  const invalid = [];

  selectedArr.forEach((key) => {
    const lineKey = key.split('-')[0];
    const mixerName = key.split('-').slice(1).join('-');
    const result = validateBulkAction(key, mixerName, actionType);
    if (result.valid) {
      valid.push({ key, lineKey, mixerName });
    } else {
      invalid.push({ key, mixerName, reason: result.reason });
    }
  });

  if (valid.length === 0) {
    const firstReason = invalid.length > 0 ? invalid[0].reason : 'tidak valid';
    showOperatorToast(`❌ Tidak bisa ${labelMap[actionType]}: ${firstReason}`);
    return;
  }

  executeBulkAction(actionType, valid);
}

function validateBulkAction(key, mixerName, actionType) {
  const activeId = mixerActiveBatchLog[key];
  const isTuangMixer = TUANG_MIKRO_MIXERS.includes(mixerName);

  if (actionType === 'tuang-mikro') {
    if (!isTuangMixer) return { valid: false, reason: 'tidak butuh tuang mikro' };
    if (activeId) return { valid: false, reason: 'masih ada batch jalan, discharge dulu' };
    return { valid: true };
  }

  if (actionType === 'sampling') {
    const isResample = mixerNeedsResample[key] === true;

    if (isResample) {
      if (!activeId) return { valid: false, reason: 'batch tidak ditemukan' };
      return { valid: true };
    }

    if (isTuangMixer && !activeId) return { valid: false, reason: 'belum tuang mikro' };
    if (mixerJamSampling[key]) return { valid: false, reason: 'sudah sampling' };
    return { valid: true };
  }

  if (actionType === 'campuran-turun') {
    if (!activeId) return { valid: false, reason: 'belum ada batch' };
    if (!mixerJamSampling[key]) return { valid: false, reason: 'belum sampling' };
    if (mixerNeedsResample[key]) return { valid: false, reason: 'sampling ulang belum selesai' };
    if (mixerQcApproved[key]) return { valid: false, reason: 'sudah QC OK' };
    if (mixerDiterimaLab[key]) return { valid: false, reason: 'sudah diterima lab' };
    if (mixerInfoTurun[key]) return { valid: false, reason: 'sudah campuran turun' };
    return { valid: true };
  }

  if (actionType === 'discharge') {
    if (!activeId) return { valid: false, reason: 'belum ada batch' };
    if (isTuangMixer && !mixerJamTuangMikro[key]) return { valid: false, reason: 'belum tuang mikro' };
    if (!mixerJamSampling[key]) return { valid: false, reason: 'belum sampling' };
    if (!mixerQcApproved[key]) return { valid: false, reason: 'bubuk belum OK dari lab' };
    return { valid: true };
  }

  return { valid: false, reason: 'aksi tidak dikenal' };
}

function executeBulkAction(actionType, validItems) {
  const now = new Date();
  const tanggal = formatTanggal(now);
  const jam = formatJam(now);
  const shift = getShift() || '-';

  if (actionType === 'tuang-mikro') {
    const lampSeq = Date.now();
    const promises = validItems.map(({ key, lineKey, mixerName }) => {
      const currentBatch = mixerBatchNumber[key] || 1;
      const newBatchRef = db.collection('batchLog').doc();

      return newBatchRef.set({
        line: lineKey,
        mixerName,
        batchNumber: currentBatch,
        tanggal,
        jamTuangMikro: jam,
        jamSampling: null,
        shift,
        qcApproved: false,
        needsResample: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      }).then(() => mixerDocRef(key).set({
        status: 'idle',
        activeBatchLogId: newBatchRef.id,
        qcApproved: false,
        needsResample: false,
        infoTurunRequested: false,
        diterimaLab: false,
        jamTuangMikro: jam,
        jamSampling: null,
        jamQcOk: null,
        lampSignal: { type: 'tuang-mikro', seq: lampSeq },
      }, { merge: true }));
    });

    Promise.all(promises).then(() => {
      const spokenNames = validItems.map((v) => formatSpokenMixer(v.mixerName));
      speakAlert(`Tuang mikro, ${joinNames(spokenNames)}`);
      showOperatorToast(`✅ Tuang mikro untuk ${validItems.length} mixer tercatat.`);
      clearAllSelected();
    }).catch((err) => {
      console.error('Gagal tuang mikro:', err);
      showOperatorToast('❌ Gagal sebagian. Cek console.');
    });
    return;
  }

  if (actionType === 'sampling') {
    const lampSeq = Date.now();
    const promises = validItems.map(({ key, lineKey, mixerName }) => {
      const activeId = mixerActiveBatchLog[key];
      const isResample = mixerNeedsResample[key] === true;

      if (isResample && activeId) {
        return db.collection('batchLog').doc(activeId).update({
          jamSamplingUlang: firebase.firestore.FieldValue.arrayUnion(jam),
        }).then(() => mixerDocRef(key).set({
          status: 'idle',
          needsResample: false,
          infoTurunRequested: false,
          diterimaLab: false,
          lampSignal: { type: 'sampling', seq: lampSeq },
        }, { merge: true }));
      }

      if (activeId) {
        return db.collection('batchLog').doc(activeId).update({
          jamSampling: jam,
        }).then(() => mixerDocRef(key).set({
          status: 'idle',
          jamSampling: jam,
          lampSignal: { type: 'sampling', seq: lampSeq },
        }, { merge: true }));
      }

      const currentBatch = mixerBatchNumber[key] || 1;
      const newBatchRef = db.collection('batchLog').doc();

      return newBatchRef.set({
        line: lineKey,
        mixerName,
        batchNumber: currentBatch,
        tanggal,
        jamTuangMikro: null,
        jamSampling: jam,
        shift,
        qcApproved: false,
        needsResample: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      }).then(() => mixerDocRef(key).set({
        status: 'idle',
        activeBatchLogId: newBatchRef.id,
        qcApproved: false,
        needsResample: false,
        infoTurunRequested: false,
        diterimaLab: false,
        jamTuangMikro: null,
        jamSampling: jam,
        jamQcOk: null,
        lampSignal: { type: 'sampling', seq: lampSeq },
      }, { merge: true }));
    });

    Promise.all(promises).then(() => {
      const spokenNames = validItems.map((v) => formatSpokenMixer(v.mixerName));
      speakAlert(`Sampling, ${joinNames(spokenNames)}`);
      showOperatorToast(`✅ Sampling untuk ${validItems.length} mixer tercatat.`);
      clearAllSelected();
    }).catch((err) => {
      console.error('Gagal sampling:', err);
      showOperatorToast('❌ Gagal sebagian. Cek console.');
    });
    return;
  }

  if (actionType === 'campuran-turun') {
    const promises = validItems.map(({ key }) =>
      mixerDocRef(key).set({
        infoTurunRequested: true,
        diterimaLab: false,
      }, { merge: true })
    );

    Promise.all(promises).then(() => {
      const spokenNames = validItems.map((v) => formatSpokenMixer(v.mixerName));
      speakAlert(`Campuran turun, ${joinNames(spokenNames)}`);
      showOperatorToast(`✅ Campuran turun untuk ${validItems.length} mixer terkirim.`);
      clearAllSelected();
    }).catch((err) => {
      console.error('Gagal campuran turun:', err);
      showOperatorToast('❌ Gagal sebagian. Cek console.');
    });
    return;
  }

  if (actionType === 'discharge') {
    const promises = validItems.map(({ key }) => {
      const activeId = mixerActiveBatchLog[key];
      if (!activeId) return Promise.resolve();
      const currentBatchNumber = mixerBatchNumber[key] || 1;
      const lastCompleted = {
        batchNumber: currentBatchNumber,
        jamTuangMikro: mixerJamTuangMikro[key] || null,
        jamSampling: mixerJamSampling[key] || null,
        jamQcOk: mixerJamQcOk[key] || null,
        jamDiscard: jam,
      };

      return db.collection('batchLog').doc(activeId).update({
        jamDiscard: jam,
        discarded: true,
      }).then(() => {
        return mixerDocRef(key).set({
          status: 'idle',
          batchNumberToday: currentBatchNumber + 1,
          alertType: firebase.firestore.FieldValue.delete(),
          activeBatchLogId: firebase.firestore.FieldValue.delete(),
          qcApproved: false,
          needsResample: false,
          infoTurunRequested: false,
          diterimaLab: false,
          jamTuangMikro: null,
          jamSampling: null,
          jamQcOk: null,
          lastCompletedBatch: lastCompleted,
        }, { merge: true });
      });
    });

    Promise.all(promises).then(() => {
      const spokenNames = validItems.map((v) => formatSpokenMixer(v.mixerName));
      speakAlert(`Discharge, ${joinNames(spokenNames)}`);
      showOperatorToast(`✅ Discharge untuk ${validItems.length} mixer terkirim.`);
      clearAllSelected();
    }).catch((err) => {
      console.error('Gagal discharge:', err);
      showOperatorToast('❌ Gagal sebagian. Cek console.');
    });
  }
}

// ===== SUBSCRIBE =====
function notifyOperatorQcOk(mixerName) {
  speakAlert(`campuran ${formatSpokenMixer(mixerName)} sudah oke`);
  showOperatorToast(`✅ Campuran ${mixerName} sudah di-OK Lab QC.`);
}

function subscribeToLine(lineKey) {
  db.collection('mixers').where('line', '==', lineKey).onSnapshot((snapshot) => {
    snapshot.docs.forEach((doc) => {
      const key = doc.id;
      const data = doc.data();
      mixerStatus[key] = data.status || 'idle';
      mixerBatchNumber[key] = data.batchNumberToday || 1;
      mixerActiveBatchLog[key] = data.activeBatchLogId || null;
      mixerQcApproved[key] = data.qcApproved || false;
      mixerNeedsResample[key] = data.needsResample || false;
      mixerInfoTurun[key] = data.infoTurunRequested || false;
      mixerDiterimaLab[key] = data.diterimaLab || false;
      mixerJamTuangMikro[key] = data.jamTuangMikro || null;
      mixerJamSampling[key] = data.jamSampling || null;
      mixerJamQcOk[key] = data.jamQcOk || null;
      mixerLastCompletedBatch[key] = data.lastCompletedBatch || null;

      const valueEl = document.querySelector(`[data-mixer="${key}"]`);
      if (valueEl) valueEl.textContent = mixerBatchNumber[key] || 1;

      refreshMixerNote(key);
      refreshMixerBadge(key);
    });

    renderBatchLogRows();
    updateActionButtonsState();

    snapshot.docChanges().forEach((change) => {
      const key = change.doc.id;
      const data = change.doc.data();
      const mixerName = data.mixerName;
      const newQcApproved = data.qcApproved || false;
      const prevQcApproved = mixerLastKnownQcApproved[key];

      if (prevQcApproved === false && newQcApproved === true && getRole() === 'operator') {
        notifyOperatorQcOk(mixerName);
      }

      mixerLastKnownQcApproved[key] = newQcApproved;
    });
  }, (err) => console.error('Gagal dengerin data mixer:', err));
}

// ===== NOTE & BADGE =====
function getMixerNote(key) {
  const activeId = mixerActiveBatchLog[key];
  const role = getRole();
  const mixerName = key.split('-').slice(1).join('-');
  const isTuangMixer = TUANG_MIKRO_MIXERS.includes(mixerName);

  if (!activeId) return '-';

  const sudahTuang = mixerJamTuangMikro[key];
  const sudahSampling = mixerJamSampling[key];
  const sudahQcOk = mixerQcApproved[key];

  if (role === 'operator') {
    if (mixerDiterimaLab[key]) return 'Campuran diterima lab';
    if (mixerInfoTurun[key]) return 'Campuran turun ke lab';
  }

  if (sudahQcOk) {
    if (isTuangMixer) return 'Tuang ✓ · Sampling ✓ · QC ✓';
    return 'Sampling ✓ · QC ✓';
  }
  if (sudahTuang && sudahSampling) return 'Tuang ✓ · Sampling ✓';
  if (sudahTuang) return 'Tuang ✓ · belum Sampling';
  if (sudahSampling) return 'Sampling ✓';
  return '-';
}

function refreshMixerNote(key) {
  const el = document.querySelector(`[data-mixer-note="${key}"]`);
  if (!el) return;
  const note = getMixerNote(key);
  el.textContent = note;

  if (note.includes('diterima lab')) el.style.color = '#16a34a';
  else if (note.includes('turun')) el.style.color = '#0ea5e9';
  else if (note.includes('QC ✓')) el.style.color = '#16a34a';
  else if (note.includes('Sampling ✓')) el.style.color = '#0ea5e9';
  else if (note.includes('Tuang ✓')) el.style.color = '#f59e0b';
  else el.style.color = '#64748b';
}

function refreshMixerBadge(key) {
  const badge = document.querySelector(`[data-mixer-badge="${key}"]`);
  if (!badge) return;

  if (mixerQcApproved[key]) {
    badge.textContent = '✓';
    badge.className = 'mixer-badge mixer-badge-ok';
  } else if (mixerNeedsResample[key]) {
    badge.textContent = '✗';
    badge.className = 'mixer-badge mixer-badge-ulang';
  } else {
    badge.textContent = '';
    badge.className = 'mixer-badge';
  }
}

// ===== TABEL DATA BATCH (1 batch terakhir per mixer) =====
function renderBatchLogRows() {
  const tbody = document.getElementById('rekapBody');
  if (!tbody) return;

  const lineKey = getLineParam();
  const mixerOrder = LINES[lineKey] ? LINES[lineKey].mixers : [];

  const html = [];

  mixerOrder.forEach((mixerName) => {
    const key = `${lineKey}-${mixerName}`;
    const r = mixerLastCompletedBatch[key];

    if (!r) return;

    html.push(`
      <tr>
        <td>${r.batchNumber}</td>
        <td>${mixerName}</td>
        <td>${r.jamTuangMikro || '-'}</td>
        <td>${r.jamSampling || '-'}</td>
        <td>${r.jamQcOk || '-'}</td>
        <td>${r.jamDiscard || '-'}</td>
      </tr>
    `);
  });

  if (html.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center empty-note">Belum ada data batch</td></tr>';
    return;
  }

  tbody.innerHTML = html.join('');
}

function subscribeLineMeta(lineKey) {
  db.collection('lineMeta').doc(lineKey).onSnapshot((doc) => {
    const data = doc.data();
    shiftStartAt = data && data.shiftStartAt ? data.shiftStartAt.toDate() : null;
    renderBatchLogRows();
  }, (err) => console.error('Gagal dengerin lineMeta:', err));
}

function setLineTitle(lineKey) {
  const title = document.getElementById('lineTitle');
  if (title) title.textContent = LINES[lineKey].name;
}

// ===== RESET =====
function resetShift() {
  const confirmed = confirm('Yakin reset batch? Nomor batch berjalan balik ke awal. Riwayat batch sebelumnya tetap tersimpan.');
  if (!confirmed) return;

  const lineKey = getLineParam();
  const batch = db.batch();

  LINES[lineKey].mixers.forEach((mixerName) => {
    const key = `${lineKey}-${mixerName}`;
    batch.set(mixerDocRef(key), {
      line: lineKey,
      mixerName,
      status: 'idle',
      batchNumberToday: 1,
      alertType: firebase.firestore.FieldValue.delete(),
      activeBatchLogId: firebase.firestore.FieldValue.delete(),
      qcApproved: false,
      needsResample: false,
      infoTurunRequested: false,
      diterimaLab: false,
      jamTuangMikro: firebase.firestore.FieldValue.delete(),
      jamSampling: firebase.firestore.FieldValue.delete(),
      jamQcOk: firebase.firestore.FieldValue.delete(),
      lastCompletedBatch: firebase.firestore.FieldValue.delete(),
    }, { merge: true });
  });

  batch.set(db.collection('lineMeta').doc(lineKey), {
    shiftStartAt: firebase.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  batch.commit().catch((err) => console.error('Gagal reset shift:', err));
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  const lineKey = getLineParam();
  setLineTitle(lineKey);
  renderMixerGrid(lineKey);
  startClock();
  showRoleOverlayIfNeeded();
  subscribeToLine(lineKey);
  subscribeLineMeta(lineKey);

  // Chat cuma buat operator
  if (getRole() === 'operator') {
    initChat('operator', lineKey);
  }
});