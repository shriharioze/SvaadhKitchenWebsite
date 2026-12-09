// Read claude.md and bump version number for pages with changes
/**
 * SVAADH CUSTOM MODALS
 * Replacement for alert() and confirm()
 */

const sAlert = (msg, title = "Svaadh Kitchen", icon = "ℹ️", subtitle = "") => {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 's-modal-overlay';
    overlay.innerHTML = `
      <div class="s-modal">
        <div class="s-modal-icon">${icon}</div>
        <div class="s-modal-title">${title}</div>
        <div class="s-modal-msg">${msg}</div>
        ${subtitle ? `<div class="s-modal-sub">${subtitle}</div>` : ''}
        <div class="s-modal-footer">
          <button class="s-btn s-btn-primary" id="sModalOk">OK</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const done = () => {
      document.removeEventListener('keydown', onEsc);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve(true);
    };
    const onEsc = (e) => { if (e.key === 'Escape') done(); };
    document.addEventListener('keydown', onEsc);
    overlay.querySelector('#sModalOk').addEventListener('click', done);
  });
};

const sConfirm = (msg, title = "Confirm Action", icon = "⚠️", subtitle = "", options = {}) => {
  const confirmLabel = options.confirmLabel || "Confirm";
  const cancelLabel = options.cancelLabel || "Cancel";
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 's-modal-overlay';
    overlay.innerHTML = `
      <div class="s-modal">
        <div class="s-modal-icon">${icon}</div>
        <div class="s-modal-title">${title}</div>
        <div class="s-modal-msg">${msg}</div>
        ${subtitle ? `<div class="s-modal-sub">${subtitle}</div>` : ''}
        <div class="s-modal-footer">
          <button class="s-btn s-btn-secondary" id="sModalCancel">${cancelLabel}</button>
          <button class="s-btn s-btn-primary" id="sModalConfirm">${confirmLabel}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const finish = (val) => {
      document.removeEventListener('keydown', onEsc);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve(val);
    };
    const onEsc = (e) => { if (e.key === 'Escape') finish(false); };
    document.addEventListener('keydown', onEsc);
    overlay.querySelector('#sModalCancel').addEventListener('click', () => finish(false));
    overlay.querySelector('#sModalConfirm').addEventListener('click', () => finish(true));
  });
};

/**
 * Global Loading Overlay
 * @param {boolean} show - Toggle visibility
 * @param {string} msg - Optional message to show
 */
const sLoading = (show, msg = "Processing...") => {
  const existing = document.getElementById('sLoadingOverlay');
  if (!show) {
    if (existing) document.body.removeChild(existing);
    return;
  }
  if (existing) {
    if (msg) existing.querySelector('.s-loading-msg').textContent = msg;
    return;
  }
  const overlay = document.createElement('div');
  overlay.id = 'sLoadingOverlay';
  overlay.className = 's-loading-overlay';
  overlay.innerHTML = `
    <div class="s-spinner"></div>
    <div class="s-loading-msg">${msg}</div>
  `;
  document.body.appendChild(overlay);
};

/**
 * Button-specific Loading State
 * @param {HTMLElement} btn - The button element
 * @param {boolean} isLoading - Toggle loading state
 * @param {string} loadingText - Text to show while loading
 */
const sBtnLoading = (btn, isLoading, loadingText = "") => {
  if (!btn) return;
  if (isLoading) {
    btn.disabled = true;
    btn.dataset.origHtml = btn.innerHTML;
    const txt = loadingText || btn.innerText;
    btn.innerHTML = `<div class="s-spinner"></div> <span>${txt}...</span>`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
      try { btn.removeAttribute('data-orig-html'); } catch(_) {}
    }
  }
};

/**
 * 3-Way Refund Confirmation Modal
 * @param {string} msg - Main message
 * @param {string} title - Modal title
 * @param {string} icon - Icon emoji
 * @param {string} subtitle - Marathi subtitle
 * @param {object} customLabels - Optional overrides {wallet, upi}
 */
const sPromptRefund = (msg, title = "Refund Method", icon = "💰", subtitle = "", customLabels = {}) => {
  const lblWallet = customLabels.wallet || "Svaadh Wallet";
  const lblUPI = customLabels.upi || "UPI (Upto 3 working days)";
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 's-modal-overlay';
    overlay.style.zIndex = "100001"; // Always above .s-modal-overlay & all secondary modals
    overlay.innerHTML = `
      <div class="s-modal">
        <div class="s-modal-icon">${icon}</div>
        <div class="s-modal-title">${title}</div>
        <div class="s-modal-msg">${msg}</div>
        ${subtitle ? `<div class="s-modal-sub">${subtitle}</div>` : ''}
        <div class="s-modal-footer" style="flex-direction: column; gap: 8px;">
          <button class="s-btn s-btn-primary" id="sRefundWallet" style="width: 100%; border-radius:14px; padding:14px;">${lblWallet}</button>
          <button class="s-btn s-btn-secondary" id="sRefundUPI" style="width: 100%; border-radius:14px; padding:14px;">${lblUPI}</button>
          <button class="s-btn s-btn-secondary s-btn-exit" id="sRefundExit" style="width: 100%; margin-top:4px; font-size:0.8rem;">Don't Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const finish = (choice) => {
      document.removeEventListener('keydown', onEsc);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve(choice);
    };
    const onEsc = (e) => { if (e.key === 'Escape') finish("exit"); };
    document.addEventListener('keydown', onEsc);
    overlay.querySelector('#sRefundWallet').onclick = () => finish("wallet");
    overlay.querySelector('#sRefundUPI').onclick = () => finish("upi");
    overlay.querySelector('#sRefundExit').onclick = () => finish("exit");
  });
};

// Also expose as window globals if needed immediately
window.sAlert = sAlert;
window.sConfirm = sConfirm;
window.sPromptRefund = sPromptRefund;
