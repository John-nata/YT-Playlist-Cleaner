// ==UserScript==
// @name YT Playlist Cleaner
// @version 3.0.0
// @description A handy tool to tidy up your YouTube playlists with custom settings and smart features
// @author John-nata
// @match https://www.youtube.com/*
// @match https://youtube.com/*
// @run-at document-idle
// @grant none
// @homepageURL https://github.com/John-nata/YT-Playlist-Cleaner
// @updateURL https://raw.githubusercontent.com/John-nata/YT-Playlist-Cleaner/main/YT-playlist-cleaner.user.js
// @downloadURL https://raw.githubusercontent.com/John-nata/YT-Playlist-Cleaner/main/YT-playlist-cleaner.user.js
// ==/UserScript==

// Main settings for the cleaner
let config = {
  threshold: 0,
  minDelay: 2,
  maxDelay: 12,
  maxDelete: 400,
  pauseAfter: 100,
  pauseDuration: 60,
  shuffleDelete: false,
  autoScrollEvery: 25,
  themeMode: 'auto', // 'auto' | 'dark' | 'light'
  onlyUnavailable: false,
  deleteOlderThanDays: 0,
  minimized: false,
  advancedExpanded: false
};

// Keeps track of what's happening during the clean-up
let state = {
  deletedCount: 0,
  totalVideos: 0,
  currentVideo: 0,
  skippedCount: 0,
  isPaused: false,
  isAutoPaused: false,
  isStopped: false,
  isInitializing: false,
  isMinimizedSession: false,
  pauseState: 'running',
  pauseNotificationId: null,
  startTime: null,
  consecutiveErrors: 0,
  lastErrorTime: null,
  statistics: {
    totalTimeSpent: 0,
    sessionsCount: 0,
    totalVideosDeleted: 0,
    averageDeleteTime: 0
  }
};

// Store original console methods to prevent recursion
const originalLog = console.log.bind(console);
const originalWarn = console.warn.bind(console);
const originalError = console.error.bind(console);

// Detect if current YouTube page is specifically a playlist
function isPlaylistPage() {
  return window.location.pathname.startsWith('/playlist');
}

// Detect YouTube native theme across all elements & configs
function isYouTubeDark() {
  const docEl = document.documentElement;
  const ytdApp = document.querySelector('ytd-app');

  // Check <html> attribute
  if (docEl && (docEl.hasAttribute('dark') || docEl.getAttribute('dark') === 'true')) return true;

  // Check <ytd-app> attribute
  if (ytdApp && (ytdApp.hasAttribute('dark') || ytdApp.getAttribute('dark') === 'true')) return true;

  // Check YouTube internal config object
  try {
    if (window.ytcfg && typeof window.ytcfg.get === 'function') {
      if (window.ytcfg.get('IS_DARK_THEME') === true) return true;
    }
  } catch (e) {}

  // Check system media query
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return true;

  return false;
}

// Resolve whether dark mode is currently active
function getEffectiveThemeIsDark() {
  if (config.themeMode === 'dark') return true;
  if (config.themeMode === 'light') return false;
  return isYouTubeDark();
}

// Trusted Types policy for innerHTML safety
let ttPolicy = null;
if (window.trustedTypes && window.trustedTypes.createPolicy) {
  try {
    ttPolicy = window.trustedTypes.createPolicy('ytPlaylistCleaner', {
      createHTML: (string) => string
    });
  } catch (e) {
    // Policy already exists
  }
}

function sanitizeHTML(htmlString) {
  return ttPolicy ? ttPolicy.createHTML(htmlString) : htmlString;
}

// Check first-time run
if (!localStorage.getItem('ytPlaylistCleanerFirstTime')) {
  window.addEventListener('load', () => {
    if (isPlaylistPage()) {
      setTimeout(showFirstTimeMessage, 2000);
    }
  });
}

function showFirstTimeMessage() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0, 0, 0, 0.75); display: flex; align-items: center; justify-content: center;
    z-index: 100000;
  `;

  const content = document.createElement('div');
  content.style.cssText = `
    background: white; padding: 32px; border-radius: 20px; max-width: 500px;
    text-align: center; font-family: 'YouTube Sans', Roboto, Arial, sans-serif;
    box-shadow: 0 12px 40px rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.2);
  `;
  content.innerHTML = sanitizeHTML(`
    <h2 style="margin: 0 0 18px 0; color: #0f0f0f; font-size: 28px; font-weight: 700;">G'day! 👋</h2>
    <p style="margin: 0 0 16px 0; color: #505050; line-height: 1.6; font-size: 16px;">
      Thanks for using <strong>YouTube Playlist Cleaner</strong>!
    </p>
    <p style="margin: 0 0 24px 0; color: #505050; line-height: 1.6; font-size: 15px;">
      <strong>Pro tip:</strong> Sort your playlist by <em>"Date added (oldest)"</em> before cleaning.
      If you can't see the sorting dropdown, remove Shorts from your Watch Later list.
    </p>
    <button id="welcome-close-btn" style="
      background: #ff0000; color: white; border: none; padding: 12px 32px;
      border-radius: 24px; font-size: 16px; font-weight: 600; cursor: pointer;
      box-shadow: 0 4px 14px rgba(255,0,0,0.3); transition: transform 0.2s, background 0.2s;
    ">Got it, let's clean!</button>
  `);

  modal.appendChild(content);
  document.body.appendChild(modal);

  const button = content.querySelector('#welcome-close-btn');
  button.onclick = () => {
    modal.remove();
    localStorage.setItem('ytPlaylistCleanerFirstTime', 'false');
  };
}

const sleep = (timeout) => new Promise((res) => setTimeout(res, timeout));

// Multi-language delete button dictionary
const deleteButtonTexts = {
  en: ["Delete", "Remove from Watch Later"],
  es: ["Eliminar", "Quitar de Ver más tarde"],
  fr: ["Supprimer", "Supprimer de À regarder plus tard"],
  de: ["Löschen", "Aus 'Später ansehen' entfernen"],
  it: ["Elimina", "Rimuovi da Guarda più tardi"],
  pt: ["Excluir", "Remover de Assistir mais tarde"],
  ru: ["Удалить", "Удалить из списка «Смотреть позже»"],
  ja: ["削除", "後で見るから削除"],
  ko: ["삭제", "나중에 볼 동영상에서 제거"],
  zh: ["删除", "从稍后观看中删除"],
  he: ["מחק", "מחק מהסט של צפייה בהמשך"],
  ar: ["إزالة", "إزالة من مشاهدة لاحقًا"],
  nl: ["Verwijderen", "Verwijderen van Later bekijken"],
  pl: ["Usuń", "Usuń z listy Do obejrzenia"],
  tr: ["Sil", "Daha sonra izle listesinden kaldır"],
  hu: ["Törlés", "Törlés a Később megnézéshez"],
  cs: ["Odstranit", "Odstranit z Přehrát později"],
  sv: ["Ta bort", "Ta bort från Titta senare"],
  da: ["Slet", "Fjern fra Se senere"],
  no: ["Slett", "Fjern fra Se senere"],
  fi: ["Poista", "Poista Katso myöhemmin -luettelosta"],
  uk: ["Видалити", "Видалити зі списку «Переглянути пізніше»"],
  ro: ["Șterge", "Elimină din Vizionează mai târziu"],
  sk: ["Odstrániť", "Odstrániť zo zoznamu Pozrieť neskôr"],
  bg: ["Изтриване", "Премахване от Гледай по-късно"],
  hr: ["Izbriši", "Ukloni s popisa Pogledaj kasnije"],
  el: ["Διαγραφή", "Κατάργηση από το Παρακολούθηση αργότερα"],
  ca: ["Suprimeix", "Suprimeix de Mira-ho més tard"],
  hi: ["हटाएं", "बाद में देखें से हटाएं"],
  th: ["ลบ", "นำออกจากดูภายหลัง"],
  vi: ["Xóa", "Xóa khỏi danh sách Xem sau"],
  id: ["Hapus", "Hapus dari Tonton nanti"],
  ms: ["Padam", "Alih keluar daripada Tonton kemudian"],
  tl: ["Tanggalin", "Alisin sa Panoorin sa ibang pagkakataon"],
};

function waitForElement(selector, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(selector);
    if (existing) return resolve(existing);

    const timeoutId = setTimeout(() => {
      observer.disconnect();
      reject(new Error(`waitForElement: "${selector}" not found within ${timeout}ms`));
    }, timeout);

    const observer = new MutationObserver(() => {
      const el = document.querySelector(selector);
      if (el) {
        clearTimeout(timeoutId);
        observer.disconnect();
        resolve(el);
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });
}

// Master Stylesheet for Modern UI
function ensureMasterStyles() {
  if (document.getElementById('yt-playlist-cleaner-master-styles')) return;

  const styleSheet = document.createElement('style');
  styleSheet.id = 'yt-playlist-cleaner-master-styles';
  styleSheet.textContent = `
    @keyframes ytpc-pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.6; transform: scale(0.92); }
    }
    @keyframes ytpc-slideIn {
      from { transform: translateY(10px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }
    @keyframes ytpc-pillIn {
      from { transform: translateY(-10px) scale(0.95); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }
    @keyframes ytpc-shimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }

    /* Container Shell with smooth width transitions */
    #yt-playlist-cleaner-ui {
      position: fixed;
      z-index: 2147483647;
      font-family: 'YouTube Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      border-radius: 18px;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      max-height: 90vh;
      resize: both;
      overflow: hidden;
      animation: ytpc-slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      transition: width 0.35s cubic-bezier(0.16, 1, 0.3, 1),
                  background 0.25s ease,
                  border-color 0.25s ease,
                  box-shadow 0.25s ease;
    }

    /* Compact mode sizing (Default) */
    #yt-playlist-cleaner-ui.ytpc-compact {
      width: 380px;
      min-width: 340px;
      max-width: 480px;
    }
    /* Expanded dashboard mode sizing */
    #yt-playlist-cleaner-ui.ytpc-expanded {
      width: 720px;
      min-width: 620px;
      max-width: 95vw;
    }

    /* Light Theme (Subtle satin gradients, no blur) */
    #yt-playlist-cleaner-ui.ytpc-light {
      background: linear-gradient(180deg, #ffffff 0%, #f6f7fa 100%);
      color: #0f0f0f;
      border: 1px solid #e1e3e8;
      box-shadow: 0 16px 44px rgba(0,0,0,0.12), 0 2px 10px rgba(0,0,0,0.06);
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-header {
      background: linear-gradient(180deg, #ffffff 0%, #f2f3f7 100%);
      border-bottom: 1px solid #e5e6ea;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-card {
      background: #ffffff;
      border: 1px solid #e6e7eb;
      box-shadow: 0 2px 8px rgba(0,0,0,0.03);
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-card-title {
      color: #1a1a1a;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-field-label {
      color: #555555;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-unit-badge {
      color: #777777;
      background: #f0f1f4;
      border: 1px solid #e2e3e8;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-stepper-box {
      background: linear-gradient(180deg, #f8f9fb 0%, #eff0f4 100%);
      border: 1px solid #dcdde2;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-stepper-input {
      color: #0f0f0f;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-step-btn {
      color: #333333;
      background: #ffffff;
      border: 1px solid #dcdde2;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-step-btn:hover {
      background: #f2f3f7;
      color: #000000;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-toggle-label {
      color: #2b2b2e;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-adv-toggle-bar {
      background: linear-gradient(180deg, #f9fafc 0%, #eef0f5 100%);
      border: 1px solid #dcdee4;
      color: #333338;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-adv-toggle-bar:hover {
      background: linear-gradient(180deg, #ffffff 0%, #f3f4f8 100%);
      border-color: #c9cbd2;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-dashboard {
      background: #ffffff;
      border: 1px solid #e6e7eb;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-log-console {
      background: #f6f7fa;
      color: #222225;
      border: 1px solid #e2e3e8;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-clear-btn {
      color: #666666;
      background: #eceef2;
    }
    #yt-playlist-cleaner-ui.ytpc-light .ytpc-clear-btn:hover {
      background: #e0e2e8;
      color: #000000;
    }

    /* Dark Theme (Subtle deep-slate gradients, no blur) */
    #yt-playlist-cleaner-ui.ytpc-dark {
      background: linear-gradient(180deg, #1b1b20 0%, #131316 100%);
      color: #f1f1f1;
      border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 20px 50px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.05);
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-header {
      background: linear-gradient(180deg, #24242a 0%, #1c1c22 100%);
      border-bottom: 1px solid rgba(255,255,255,0.07);
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-card {
      background: linear-gradient(180deg, #222228 0%, #1c1c21 100%);
      border: 1px solid rgba(255,255,255,0.06);
      box-shadow: 0 4px 14px rgba(0,0,0,0.3);
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-card-title {
      color: #ffffff;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-field-label {
      color: #a4a4af;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-unit-badge {
      color: #9b9ba6;
      background: #272730;
      border: 1px solid rgba(255,255,255,0.08);
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-stepper-box {
      background: linear-gradient(180deg, #17171b 0%, #111114 100%);
      border: 1px solid #33333c;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-stepper-input {
      color: #ffffff;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-step-btn {
      color: #cccccc;
      background: #27272f;
      border: 1px solid #3d3d48;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-step-btn:hover {
      background: #363642;
      color: #ffffff;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-toggle-label {
      color: #e2e2e8;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-adv-toggle-bar {
      background: linear-gradient(180deg, #282830 0%, #1f1f25 100%);
      border: 1px solid #3a3a46;
      color: #dedee4;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-adv-toggle-bar:hover {
      background: linear-gradient(180deg, #30303a 0%, #25252e 100%);
      border-color: #4a4a58;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-dashboard {
      background: linear-gradient(180deg, #212127 0%, #1b1b20 100%);
      border: 1px solid rgba(255,255,255,0.06);
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-log-console {
      background: #111114;
      color: #aaacb5;
      border: 1px solid #282830;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-clear-btn {
      color: #aaaaaa;
      background: #292932;
    }
    #yt-playlist-cleaner-ui.ytpc-dark .ytpc-clear-btn:hover {
      background: #363642;
      color: #ffffff;
    }

    /* Header Bar */
    .ytpc-header {
      display: flex;
      align-items: center;
      padding: 12px 18px;
      cursor: grab;
      user-select: none;
      flex-shrink: 0;
      gap: 12px;
    }
    .ytpc-header:active {
      cursor: grabbing;
    }
    .ytpc-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ytpc-logo-icon {
      width: 26px;
      height: 26px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 7px;
      background: linear-gradient(135deg, #ff0000 0%, #cc0000 100%);
      box-shadow: 0 2px 8px rgba(255,0,0,0.35);
      flex-shrink: 0;
    }
    .ytpc-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.2px;
      margin: 0;
    }

    /* Status Badge */
    .ytpc-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 9px;
      border-radius: 12px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      background: rgba(46, 204, 113, 0.15);
      color: #2ecc71;
    }
    .ytpc-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
    }
    .ytpc-status-badge.running .ytpc-status-dot {
      animation: ytpc-pulse 1.2s infinite ease-in-out;
    }

    /* Header Controls */
    .ytpc-header-controls {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .ytpc-icon-btn {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      transition: background 0.15s ease, transform 0.12s ease;
      opacity: 0.85;
    }
    .ytpc-icon-btn:hover {
      opacity: 1;
      background: rgba(128,128,128,0.18);
      transform: scale(1.05);
    }
    .ytpc-icon-btn:active {
      transform: scale(0.95);
    }

    /* Window action dots */
    .ytpc-window-dots {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: 6px;
    }
    .ytpc-dot-btn {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: none;
      padding: 0;
      cursor: pointer;
      transition: transform 0.1s;
    }
    .ytpc-dot-btn:hover {
      transform: scale(1.15);
    }
    .ytpc-dot-close { background: #ff5f56; }

    /* Content Area */
    .ytpc-body {
      padding: 16px;
      overflow-y: auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    /* Grid Layout */
    .ytpc-grid {
      display: grid;
      gap: 14px;
      transition: grid-template-columns 0.35s ease;
    }
    #yt-playlist-cleaner-ui.ytpc-compact .ytpc-grid {
      grid-template-columns: 1fr;
    }
    #yt-playlist-cleaner-ui.ytpc-expanded .ytpc-grid {
      grid-template-columns: 1fr 1fr;
    }

    /* Advanced card visibility toggle */
    #yt-playlist-cleaner-ui.ytpc-compact .ytpc-adv-card {
      display: none !important;
    }
    #yt-playlist-cleaner-ui.ytpc-expanded .ytpc-adv-card {
      display: flex !important;
      animation: ytpc-slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }

    /* Advanced Toggle Bar */
    .ytpc-adv-toggle-bar {
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      user-select: none;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .ytpc-adv-toggle-bar:active {
      transform: scale(0.98);
    }
    .ytpc-adv-chevron {
      font-size: 13px;
      transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }
    #yt-playlist-cleaner-ui.ytpc-expanded .ytpc-adv-chevron {
      transform: rotate(180deg);
    }

    /* Cards */
    .ytpc-card {
      border-radius: 14px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ytpc-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 2px;
    }
    .ytpc-card-title {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.1px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    /* Fields & Stepper */
    .ytpc-field {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .ytpc-field-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .ytpc-field-label {
      font-size: 12.5px;
      font-weight: 500;
    }
    .ytpc-unit-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 6px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .ytpc-stepper-box {
      display: flex;
      align-items: center;
      border-radius: 10px;
      padding: 3px;
      gap: 4px;
      transition: border-color 0.2s;
    }
    .ytpc-stepper-box:focus-within {
      border-color: #ff0000 !important;
      box-shadow: 0 0 0 2px rgba(255,0,0,0.18);
    }
    .ytpc-step-btn {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      user-select: none;
      transition: all 0.15s ease;
      flex-shrink: 0;
    }
    .ytpc-step-btn:active {
      transform: scale(0.92);
    }
    .ytpc-stepper-input {
      flex: 1;
      border: none;
      background: transparent;
      text-align: center;
      font-size: 14px;
      font-weight: 600;
      outline: none;
      -moz-appearance: textfield;
      min-width: 40px;
    }
    .ytpc-stepper-input::-webkit-outer-spin-button,
    .ytpc-stepper-input::-webkit-inner-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    /* Action Buttons Row */
    .ytpc-actions-row {
      display: flex;
      gap: 10px;
      margin-top: 6px;
      align-items: center;
    }
    .ytpc-btn-primary {
      flex: 1;
      padding: 11px 18px;
      background: linear-gradient(135deg, #ff1a1a 0%, #cc0000 100%);
      color: #ffffff;
      border: none;
      border-radius: 24px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.2), 0 4px 14px rgba(255,0,0,0.35);
      transition: transform 0.15s, box-shadow 0.15s, filter 0.15s, background 0.2s;
    }
    .ytpc-btn-primary:hover {
      filter: brightness(1.08);
      transform: translateY(-1px);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.25), 0 6px 18px rgba(255,0,0,0.45);
    }
    .ytpc-btn-primary:active {
      transform: translateY(0.5px) scale(0.98);
    }
    .ytpc-btn-primary.is-pause {
      background: linear-gradient(180deg, #3a3a44 0%, #292931 100%) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.1), 0 4px 12px rgba(0,0,0,0.2) !important;
    }
    .ytpc-btn-primary.is-resume {
      background: linear-gradient(135deg, #2ecc71 0%, #27ae60 100%) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.2), 0 4px 14px rgba(46,204,113,0.35) !important;
    }

    /* Stop Button */
    .ytpc-btn-stop {
      padding: 11px 18px;
      background: linear-gradient(180deg, #3d2828 0%, #2d1c1c 100%);
      color: #ff6b6b;
      border: 1px solid rgba(255, 107, 107, 0.3);
      border-radius: 24px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.15s ease;
      animation: ytpc-slideIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .ytpc-btn-stop:hover {
      background: linear-gradient(135deg, #c0392b 0%, #962d22 100%);
      color: #ffffff;
      border-color: transparent;
      transform: translateY(-1px);
      box-shadow: 0 4px 14px rgba(192, 57, 43, 0.4);
    }
    .ytpc-btn-stop:active {
      transform: scale(0.95);
    }

    /* Modern iOS/Material Toggle Switch */
    .ytpc-toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 0;
    }
    .ytpc-toggle-info {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    .ytpc-toggle-label {
      font-size: 13px;
      font-weight: 500;
      user-select: none;
    }
    .ytpc-tooltip-icon {
      font-size: 13px;
      opacity: 0.6;
      cursor: help;
      transition: opacity 0.15s;
    }
    .ytpc-tooltip-icon:hover {
      opacity: 1;
    }
    .ytpc-switch {
      position: relative;
      display: inline-block;
      width: 44px;
      height: 24px;
      flex-shrink: 0;
    }
    .ytpc-switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .ytpc-slider {
      position: absolute;
      cursor: pointer;
      top: 0; left: 0; right: 0; bottom: 0;
      background-color: #55555c;
      transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      border-radius: 24px;
    }
    .ytpc-slider:before {
      position: absolute;
      content: "";
      height: 18px;
      width: 18px;
      left: 3px;
      bottom: 3px;
      background-color: white;
      transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      border-radius: 50%;
      box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    }
    .ytpc-switch input:checked + .ytpc-slider {
      background: linear-gradient(135deg, #ff1a1a 0%, #cc0000 100%);
    }
    .ytpc-switch input:checked + .ytpc-slider:before {
      transform: translateX(20px);
    }

    /* Dashboard & Console */
    .ytpc-dashboard {
      border-radius: 14px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ytpc-dashboard-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .ytpc-dash-right {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ytpc-clear-btn {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 6px;
      border: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: background 0.15s;
    }
    .ytpc-progress-track {
      width: 100%;
      height: 9px;
      background: rgba(128,128,128,0.2);
      border-radius: 6px;
      overflow: hidden;
      position: relative;
    }
    .ytpc-progress-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #ff1a1a 0%, #ff4d4d 50%, #ff0000 100%);
      border-radius: 6px;
      transition: width 0.3s ease;
      position: relative;
    }
    .ytpc-progress-fill.active {
      background-image: linear-gradient(
        45deg,
        rgba(255, 255, 255, 0.2) 25%,
        transparent 25%,
        transparent 50%,
        rgba(255, 255, 255, 0.2) 50%,
        rgba(255, 255, 255, 0.2) 75%,
        transparent 75%,
        transparent
      );
      background-size: 24px 24px;
      animation: ytpc-shimmer 2s linear infinite;
    }
    .ytpc-stats-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      font-weight: 600;
      opacity: 0.9;
    }
    .ytpc-status-count {
      color: #ff0000;
    }
    .ytpc-status-state {
      font-weight: 500;
    }
    .ytpc-status-eta {
      font-weight: 600;
      letter-spacing: 0.2px;
    }
    .ytpc-log-console {
      height: 90px;
      min-height: 70px;
      border-radius: 10px;
      padding: 9px 12px;
      font-family: 'SF Mono', 'Consolas', 'Courier New', monospace;
      font-size: 11px;
      line-height: 1.55;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ytpc-log-console::-webkit-scrollbar {
      width: 6px;
    }
    .ytpc-log-console::-webkit-scrollbar-thumb {
      background: rgba(128,128,128,0.3);
      border-radius: 3px;
    }
    .ytpc-log-line {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      word-break: break-all;
    }
    .ytpc-log-time {
      opacity: 0.5;
      font-size: 10px;
      flex-shrink: 0;
    }
    .ytpc-log-icon {
      flex-shrink: 0;
    }
    .ytpc-log-msg {
      flex: 1;
    }

    /* Resize Handle */
    .ytpc-resize-handle {
      position: absolute;
      right: 4px;
      bottom: 4px;
      width: 14px;
      height: 14px;
      pointer-events: none;
      opacity: 0.4;
    }

    /* Minimized Floating Pill */
    #ytpc-minimized-pill {
      position: fixed;
      top: 60px;
      right: 24px;
      z-index: 2147483647;
      padding: 8px 14px;
      border-radius: 24px;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-family: 'YouTube Sans', Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      user-select: none;
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease;
      animation: ytpc-pillIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    #ytpc-minimized-pill.ytpc-dark {
      background: linear-gradient(180deg, #24242a 0%, #1c1c22 100%);
      color: #ffffff;
      border: 1px solid rgba(255,255,255,0.12);
      box-shadow: 0 6px 20px rgba(0,0,0,0.5);
    }
    #ytpc-minimized-pill.ytpc-light {
      background: linear-gradient(180deg, #ffffff 0%, #f4f5f8 100%);
      color: #0f0f0f;
      border: 1px solid rgba(0,0,0,0.1);
      box-shadow: 0 6px 20px rgba(0,0,0,0.12);
    }
    #ytpc-minimized-pill:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(255,0,0,0.35);
    }
    #ytpc-minimized-pill:active {
      transform: scale(0.97);
    }
  `;
  document.head.appendChild(styleSheet);
}

// Stepper input factory
function createStepperField(labelText, id, value, min, max, unitText, step = 1, onValueChange = null) {
  const field = document.createElement('div');
  field.className = 'ytpc-field';

  const header = document.createElement('div');
  header.className = 'ytpc-field-header';

  const label = document.createElement('span');
  label.className = 'ytpc-field-label';
  label.textContent = labelText;

  const unitBadge = document.createElement('span');
  unitBadge.className = 'ytpc-unit-badge';
  unitBadge.textContent = unitText;

  header.appendChild(label);
  header.appendChild(unitBadge);

  const box = document.createElement('div');
  box.className = 'ytpc-stepper-box';

  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'ytpc-step-btn';
  minusBtn.innerHTML = sanitizeHTML('&minus;');
  minusBtn.title = 'Decrease';

  const input = document.createElement('input');
  input.type = 'number';
  input.id = id;
  input.className = 'ytpc-stepper-input';
  input.value = value;
  input.min = min;
  input.max = max;
  input.step = step;

  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'ytpc-step-btn';
  plusBtn.innerHTML = sanitizeHTML('+');
  plusBtn.title = 'Increase';

  minusBtn.addEventListener('click', () => {
    let currentVal = parseInt(input.value, 10) || min;
    currentVal = Math.max(min, currentVal - step);
    input.value = currentVal;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    updateConfigFromInputs();
    if (onValueChange) onValueChange(currentVal);
  });

  plusBtn.addEventListener('click', () => {
    let currentVal = parseInt(input.value, 10) || min;
    currentVal = Math.min(max, currentVal + step);
    input.value = currentVal;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    updateConfigFromInputs();
    if (onValueChange) onValueChange(currentVal);
  });

  input.addEventListener('input', () => {
    updateConfigFromInputs();
    if (onValueChange) onValueChange(parseInt(input.value, 10) || min);
  });

  box.appendChild(minusBtn);
  box.appendChild(input);
  box.appendChild(plusBtn);

  field.appendChild(header);
  field.appendChild(box);
  return field;
}

// Modern Switch factory
function createToggleRow(labelText, id, checked, tooltipText = null) {
  const row = document.createElement('div');
  row.className = 'ytpc-toggle-row';

  const infoWrap = document.createElement('div');
  infoWrap.className = 'ytpc-toggle-info';

  const label = document.createElement('label');
  label.htmlFor = id;
  label.className = 'ytpc-toggle-label';
  label.textContent = labelText;
  infoWrap.appendChild(label);

  if (tooltipText) {
    const tip = document.createElement('span');
    tip.className = 'ytpc-tooltip-icon';
    tip.innerHTML = sanitizeHTML('ℹ️');
    tip.title = tooltipText;
    infoWrap.appendChild(tip);
  }

  const switchLabel = document.createElement('label');
  switchLabel.className = 'ytpc-switch';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.id = id;
  checkbox.checked = checked;

  const slider = document.createElement('span');
  slider.className = 'ytpc-slider';

  checkbox.addEventListener('change', () => {
    updateConfigFromInputs();
  });

  switchLabel.appendChild(checkbox);
  switchLabel.appendChild(slider);

  row.appendChild(infoWrap);
  row.appendChild(switchLabel);
  return row;
}

// Simplified ETA formatter (Without seconds, e.g. ~5 min or < 1 min)
function formatETA(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined || isNaN(totalSeconds) || !isFinite(totalSeconds) || totalSeconds < 0) {
    return '--';
  }
  const sec = Math.round(totalSeconds);
  if (sec < 60) {
    return '< 1 min';
  }
  const hours = Math.floor(sec / 3600);
  const minutes = Math.round((sec % 3600) / 60);

  if (hours > 0) {
    return `~${hours}h ${minutes > 0 ? minutes + ' min' : ''}`.trim();
  }
  return `~${minutes} min`;
}

// Dynamic ETA calculation
function calculateETA() {
  if (!state.startTime || state.deletedCount === 0) return 'Estimating...';

  const elapsedSec = (Date.now() - state.startTime) / 1000;
  const avgSecPerVideo = elapsedSec / state.deletedCount;
  const remainingVideos = Math.max(0, config.maxDelete - state.deletedCount);

  if (remainingVideos === 0) return '0 min';

  const remainingSeconds = remainingVideos * avgSecPerVideo;
  return formatETA(remainingSeconds);
}

// Overall duration formatter for session summary
function formatSessionDuration(totalSeconds) {
  const sec = Math.round(totalSeconds);
  const minutes = Math.floor(sec / 60);
  const seconds = sec % 60;
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

// Log line helper for the integrated dashboard console
function addLogLine(text, icon = 'ℹ️') {
  const consoleEl = document.getElementById('ytpc-active-log');
  if (!consoleEl) return;

  const line = document.createElement('div');
  line.className = 'ytpc-log-line';
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  line.innerHTML = sanitizeHTML(`
    <span class="ytpc-log-time">[${time}]</span>
    <span class="ytpc-log-icon">${icon}</span>
    <span class="ytpc-log-msg">${text}</span>
  `);

  consoleEl.appendChild(line);
  consoleEl.scrollTop = consoleEl.scrollHeight;

  // Keep max 100 lines to prevent DOM bloat
  while (consoleEl.children.length > 100) {
    consoleEl.removeChild(consoleEl.firstChild);
  }
}

function clearLogConsole() {
  const consoleEl = document.getElementById('ytpc-active-log');
  if (!consoleEl) return;
  consoleEl.innerHTML = '';
  addLogLine("Console cleared.", "🧹");
}

// Create Main Floating Window
function createFloatingUI() {
  const existingUI = document.getElementById("yt-playlist-cleaner-ui");
  if (existingUI) {
    return {
      progressBar: existingUI.querySelector(".ytpc-progress-fill"),
      statusCount: existingUI.querySelector(".ytpc-status-count"),
      statusState: existingUI.querySelector(".ytpc-status-state"),
      statusEta: existingUI.querySelector(".ytpc-status-eta")
    };
  }

  ensureMasterStyles();

  // Restore saved position clamped to current visible viewport
  let savedPos = { top: '60px', right: '24px' };
  try {
    const pos = JSON.parse(localStorage.getItem('ytPlaylistCleanerPos'));
    if (pos && typeof pos.top === 'number' && typeof pos.left === 'number') {
      const maxTop = Math.max(10, window.innerHeight - 120);
      const maxLeft = Math.max(10, window.innerWidth - 200);
      const clampedTop = Math.min(Math.max(10, pos.top), maxTop);
      const clampedLeft = Math.min(Math.max(10, pos.left), maxLeft);
      savedPos = { top: clampedTop + 'px', left: clampedLeft + 'px', right: 'auto' };
    }
  } catch (e) {}

  const isDark = getEffectiveThemeIsDark();
  const isExpanded = Boolean(config.advancedExpanded);

  const floatingUI = document.createElement("div");
  floatingUI.id = "yt-playlist-cleaner-ui";
  floatingUI.className = `${isDark ? "ytpc-dark" : "ytpc-light"} ${isExpanded ? "ytpc-expanded" : "ytpc-compact"}`;
  floatingUI.style.top = savedPos.top;
  if (savedPos.left) floatingUI.style.left = savedPos.left;
  if (savedPos.right) floatingUI.style.right = savedPos.right;

  // Header
  const header = document.createElement("div");
  header.className = "ytpc-header";

  const brand = document.createElement("div");
  brand.className = "ytpc-brand";

  const logo = document.createElement("div");
  logo.className = "ytpc-logo-icon";
  logo.innerHTML = sanitizeHTML(`
    <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
      <path d="M8 5v14l11-7z"/>
    </svg>
  `);

  const title = document.createElement("h3");
  title.className = "ytpc-title";
  title.textContent = "YT Playlist Cleaner";

  const statusBadge = document.createElement("div");
  statusBadge.id = "cleaner-status-badge";
  statusBadge.className = "ytpc-status-badge";
  statusBadge.innerHTML = sanitizeHTML(`<span class="ytpc-status-dot"></span><span class="ytpc-badge-text">READY</span>`);

  brand.appendChild(logo);
  brand.appendChild(title);
  brand.appendChild(statusBadge);

  const controls = document.createElement("div");
  controls.className = "ytpc-header-controls";

  const darkModeToggle = document.createElement("button");
  darkModeToggle.id = "dark-mode-toggle";
  darkModeToggle.className = "ytpc-icon-btn";
  darkModeToggle.innerHTML = sanitizeHTML(isDark ? '☀️' : '🌙');
  darkModeToggle.title = `Theme: ${config.themeMode} (Click to toggle)`;

  darkModeToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const currentlyDark = getEffectiveThemeIsDark();
    config.themeMode = currentlyDark ? 'light' : 'dark';
    updateTheme();
  });

  const minBtn = document.createElement("button");
  minBtn.className = "ytpc-icon-btn";
  minBtn.innerHTML = sanitizeHTML('—');
  minBtn.title = "Minimize to Floating Dock";
  minBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    minimizeUI();
  });

  const dotsWrap = document.createElement("div");
  dotsWrap.className = "ytpc-window-dots";

  const closeDot = document.createElement("button");
  closeDot.className = "ytpc-dot-btn ytpc-dot-close";
  closeDot.title = "Hide Cleaner";
  closeDot.addEventListener('click', (e) => {
    e.stopPropagation();
    floatingUI.style.display = 'none';
    state.isMinimizedSession = true;
    showMinimizedPill();
  });

  dotsWrap.appendChild(closeDot);

  controls.appendChild(darkModeToggle);
  controls.appendChild(minBtn);
  controls.appendChild(dotsWrap);

  header.appendChild(brand);
  header.appendChild(controls);
  floatingUI.appendChild(header);

  // Body container
  const body = document.createElement("div");
  body.className = "ytpc-body";

  // Grid container: holds Basic Controls + Advanced Filters
  const grid = document.createElement("div");
  grid.className = "ytpc-grid";

  // --- CARD 1: Basic Controls ---
  const basicCard = document.createElement("div");
  basicCard.className = "ytpc-card";

  const basicHeader = document.createElement("div");
  basicHeader.className = "ytpc-card-header";
  basicHeader.innerHTML = sanitizeHTML(`<div class="ytpc-card-title">⚡ Basic Controls</div>`);
  basicCard.appendChild(basicHeader);

  // Helper to update the target count "Deleted: 0 / X" live
  const updateTargetCountLive = (val) => {
    const countEl = document.querySelector(".ytpc-status-count");
    if (countEl) countEl.textContent = `Deleted: ${state.deletedCount} / ${val}`;
  };

  const minDelayField = createStepperField("Min Delay", "minDelay", config.minDelay, 1, 60, "sec");
  const maxDelayField = createStepperField("Max Delay", "maxDelay", config.maxDelay, 1, 60, "sec");
  const maxDeleteField = createStepperField("Max Videos to Delete", "maxDelete", config.maxDelete, 1, 1000, "qty", 10, updateTargetCountLive);
  const pauseAfterField = createStepperField("Pause After", "pauseAfter", config.pauseAfter, 1, 1000, "videos", 10);

  // Action Buttons Row (Start / Pause / Resume / Stop)
  const actionsRow = document.createElement("div");
  actionsRow.className = "ytpc-actions-row";

  const mainActionBtn = document.createElement("button");
  mainActionBtn.id = "main-action-btn";
  mainActionBtn.className = "ytpc-btn-primary";
  mainActionBtn.innerHTML = sanitizeHTML(`<span>▶</span> <span>Start Deleting</span>`);

  const stopBtn = document.createElement("button");
  stopBtn.id = "stop-action-btn";
  stopBtn.className = "ytpc-btn-stop";
  stopBtn.innerHTML = sanitizeHTML(`<span>■</span> <span>Stop</span>`);
  stopBtn.style.display = "none"; // Hidden initially

  actionsRow.appendChild(mainActionBtn);
  actionsRow.appendChild(stopBtn);

  basicCard.appendChild(minDelayField);
  basicCard.appendChild(maxDelayField);
  basicCard.appendChild(maxDeleteField);
  basicCard.appendChild(pauseAfterField);
  basicCard.appendChild(actionsRow);

  // --- CARD 2: Advanced Filters (Revealed in expanded mode) ---
  const advCard = document.createElement("div");
  advCard.className = "ytpc-card ytpc-adv-card";

  const advHeader = document.createElement("div");
  advHeader.className = "ytpc-card-header";
  advHeader.innerHTML = sanitizeHTML(`
    <div class="ytpc-card-title">⚙️ Advanced Filters</div>
    <span style="font-size: 11px; opacity: 0.6; cursor: pointer;" title="Collapse Advanced Filters">✕ Close</span>
  `);
  advCard.appendChild(advHeader);

  // Clicking "✕ Close" in the card header collapses back to compact mode
  advHeader.querySelector('span').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAdvancedExpansion(false);
  });

  const thresholdField = createStepperField("Threshold %", "threshold", config.threshold, 0, 100, "%", 5);
  const pauseDurationField = createStepperField("Pause Duration", "pauseDuration", config.pauseDuration, 1, 3600, "sec", 5);
  const autoScrollField = createStepperField("Auto-Scroll Every", "autoScrollEvery", config.autoScrollEvery, 1, 500, "videos", 5);
  const olderThanField = createStepperField("Delete Older Than (0 = Off)", "deleteOlderThanDays", config.deleteOlderThanDays, 0, 9999, "days", 10);

  const shuffleToggle = createToggleRow("Shuffle delete order", "shuffleDelete", config.shuffleDelete);
  const unavailableToggle = createToggleRow(
    "Delete only unavailable (private/deleted)",
    "onlyUnavailable",
    config.onlyUnavailable,
    'Ensure you clicked (⋮) in the playlist sidebar and selected "Show unavailable videos"!'
  );

  advCard.appendChild(thresholdField);
  advCard.appendChild(pauseDurationField);
  advCard.appendChild(autoScrollField);
  advCard.appendChild(olderThanField);
  advCard.appendChild(shuffleToggle);
  advCard.appendChild(unavailableToggle);

  grid.appendChild(basicCard);
  grid.appendChild(advCard);
  body.appendChild(grid);

  // --- Expand / Collapse Button Bar for Compact Mode ---
  const advToggleBar = document.createElement("div");
  advToggleBar.className = "ytpc-adv-toggle-bar";
  advToggleBar.innerHTML = sanitizeHTML(`
    <span>⚙️ Advanced Filters</span>
    <span class="ytpc-adv-chevron">▾</span>
  `);
  advToggleBar.title = "Click to toggle advanced filters & dashboard size";
  advToggleBar.addEventListener('click', () => {
    toggleAdvancedExpansion(!config.advancedExpanded);
  });
  body.appendChild(advToggleBar);

  // --- CARD 3: Active Log / Progress Dashboard ---
  const dashboardCard = document.createElement("div");
  dashboardCard.className = "ytpc-dashboard";

  const dashHeader = document.createElement("div");
  dashHeader.className = "ytpc-dashboard-header";

  const dashTitle = document.createElement("div");
  dashTitle.className = "ytpc-card-title";
  dashTitle.textContent = "📊 Active Dashboard";

  const dashRight = document.createElement("div");
  dashRight.className = "ytpc-dash-right";

  const clearBtn = document.createElement("button");
  clearBtn.className = "ytpc-clear-btn";
  clearBtn.innerHTML = sanitizeHTML(`<span>🧹</span> <span>Clear</span>`);
  clearBtn.title = "Clear log output";
  clearBtn.addEventListener('click', clearLogConsole);

  const progressPercent = document.createElement("div");
  progressPercent.id = "ytpc-progress-percent";
  progressPercent.style.cssText = "font-size: 12px; font-weight: 700; color: #ff0000;";
  progressPercent.textContent = "Progress: 0%";

  dashRight.appendChild(clearBtn);
  dashRight.appendChild(progressPercent);

  dashHeader.appendChild(dashTitle);
  dashHeader.appendChild(dashRight);

  const progressTrack = document.createElement("div");
  progressTrack.className = "ytpc-progress-track";

  const progressFill = document.createElement("div");
  progressFill.className = "ytpc-progress-fill";
  progressTrack.appendChild(progressFill);

  const statsRow = document.createElement("div");
  statsRow.className = "ytpc-stats-row";

  const statusCount = document.createElement("span");
  statusCount.className = "ytpc-status-count";
  statusCount.textContent = `Deleted: 0 / ${config.maxDelete}`;

  const statusState = document.createElement("span");
  statusState.className = "ytpc-status-state";
  statusState.textContent = "Ready to proceed";

  const statusEta = document.createElement("span");
  statusEta.className = "ytpc-status-eta";
  statusEta.textContent = "Estimated Time: --";

  statsRow.appendChild(statusCount);
  statsRow.appendChild(statusState);
  statsRow.appendChild(statusEta);

  const logConsole = document.createElement("div");
  logConsole.id = "ytpc-active-log";
  logConsole.className = "ytpc-log-console";

  dashboardCard.appendChild(dashHeader);
  dashboardCard.appendChild(progressTrack);
  dashboardCard.appendChild(statsRow);
  dashboardCard.appendChild(logConsole);

  body.appendChild(dashboardCard);
  floatingUI.appendChild(body);

  // Resize indicator in corner
  const resizeHandle = document.createElement("div");
  resizeHandle.className = "ytpc-resize-handle";
  resizeHandle.innerHTML = sanitizeHTML(`
    <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
      <circle cx="8" cy="8" r="1.5"/>
      <circle cx="4" cy="8" r="1.5"/>
      <circle cx="8" cy="4" r="1.5"/>
    </svg>
  `);
  floatingUI.appendChild(resizeHandle);

  document.body.appendChild(floatingUI);

  // Function to toggle between compact and expanded dashboard
  function toggleAdvancedExpansion(expand) {
    config.advancedExpanded = expand;
    saveConfig();

    if (expand) {
      floatingUI.classList.remove("ytpc-compact");
      floatingUI.classList.add("ytpc-expanded");
      advToggleBar.style.display = "none";
    } else {
      floatingUI.classList.remove("ytpc-expanded");
      floatingUI.classList.add("ytpc-compact");
      advToggleBar.style.display = "flex";
    }
  }

  // Set initial toggle bar visibility
  if (isExpanded) {
    advToggleBar.style.display = "none";
  }

  // Initial console greeting
  addLogLine("Ready for action. Set options and click 'Start Deleting'.", "🔍");
  addLogLine("Awaiting deletion sequence...", "⏳");

  // State machine helper for action buttons: 'ready' | 'running' | 'paused'
  function setActionButtonsState(mode) {
    if (mode === 'running') {
      mainActionBtn.innerHTML = sanitizeHTML(`<span>⏸</span> <span>Pause</span>`);
      mainActionBtn.className = "ytpc-btn-primary is-pause";
      stopBtn.style.display = "inline-flex";
    } else if (mode === 'paused') {
      mainActionBtn.innerHTML = sanitizeHTML(`<span>▶</span> <span>Resume</span>`);
      mainActionBtn.className = "ytpc-btn-primary is-resume";
      stopBtn.style.display = "inline-flex";
    } else {
      // 'ready'
      mainActionBtn.innerHTML = sanitizeHTML(`<span>▶</span> <span>Start Deleting</span>`);
      mainActionBtn.className = "ytpc-btn-primary";
      stopBtn.style.display = "none";
    }
  }

  // Main Action Button (Start -> Pause -> Resume)
  mainActionBtn.addEventListener("click", function () {
    if (state.pauseState === 'running' && !state.isPaused && !state.isStopped && state.startTime) {
      // Currently running -> pause
      state.isPaused = true;
      setActionButtonsState('paused');
      setUIStatus("paused", "PAUSED");
      progressFill.classList.remove('active');
      statusState.textContent = "Paused";
      addLogLine("Deletion paused by user.", "⏸");
      state.pauseNotificationId = showPersistentNotification('⏸ Deletion paused. Click Resume to continue.', 'warning');
    } else if (state.isPaused) {
      // Currently paused -> resume
      state.isPaused = false;
      setActionButtonsState('running');
      setUIStatus("running", "RUNNING");
      progressFill.classList.add('active');
      statusState.textContent = "Cleaning...";
      addLogLine("Deletion resumed.", "▶");
      removePersistentNotification(state.pauseNotificationId);
      state.pauseNotificationId = null;
    } else {
      // Currently idle / ready -> Start Deleting!
      updateConfigFromInputs();
      // Ensure target count "Deleted: 0 / X" is immediately updated with the current maxDelete value!
      statusCount.textContent = `Deleted: 0 / ${config.maxDelete}`;

      state.isStopped = false;
      state.isPaused = false;
      setActionButtonsState('running');
      setUIStatus("running", "RUNNING");
      progressFill.classList.add('active');

      cleanse(progressFill, statusCount, statusState, statusEta, setActionButtonsState);
    }
  });

  // Stop Button
  stopBtn.addEventListener("click", function () {
    state.isStopped = true;
    state.isPaused = false;
    state.pauseState = 'stopped';

    setActionButtonsState('ready');
    setUIStatus("ready", "READY");
    progressFill.classList.remove('active');
    statusState.textContent = "Stopped";
    statusEta.textContent = "Estimated Time: --";

    addLogLine("Deletion stopped by user.", "■");
    removePersistentNotification(state.pauseNotificationId);
    state.pauseNotificationId = null;
  });

  makeDraggable(floatingUI, header);
  observeSizeChanges(floatingUI);

  updateTheme();

  return { progressBar: progressFill, statusCount, statusState, statusEta };
}

// Observe resize and persist dimensions
function observeSizeChanges(element) {
  let resizeTimeout = null;
  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        const width = Math.round(entry.contentRect.width);
        const height = Math.round(entry.contentRect.height);
        if (width > 300) {
          localStorage.setItem('ytPlaylistCleanerSize', JSON.stringify({ width, height }));
        }
      }, 400);
    }
  });
  resizeObserver.observe(element);
}

// Minimize UI logic (session-scoped so fresh page loads always show the panel)
function minimizeUI() {
  const ui = document.getElementById("yt-playlist-cleaner-ui");
  if (ui) ui.style.display = "none";
  state.isMinimizedSession = true;
  showMinimizedPill();
}

function showMinimizedPill() {
  const existingPill = document.getElementById("ytpc-minimized-pill");
  if (existingPill) {
    existingPill.style.display = "flex";
    updateTheme();
    return;
  }

  const isDark = getEffectiveThemeIsDark();
  const pill = document.createElement("div");
  pill.id = "ytpc-minimized-pill";
  pill.className = isDark ? "ytpc-dark" : "ytpc-light";
  pill.style.top = "60px";
  pill.style.right = "24px";
  pill.innerHTML = sanitizeHTML(`
    <span style="color:#ff0000; font-size:15px; display:flex; align-items:center;">▶</span>
    <span>YT Cleaner</span>
    <span style="font-size:11px; opacity:0.75; font-weight:500;">[Ouvrir]</span>
  `);

  pill.addEventListener("click", () => {
    pill.remove();
    state.isMinimizedSession = false;
    const ui = document.getElementById("yt-playlist-cleaner-ui");
    if (ui) {
      ui.style.display = "flex";
      updateTheme();
    } else {
      createFloatingUI();
    }
  });

  document.body.appendChild(pill);
}

// Draggable window implementation
function makeDraggable(element, handle) {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  handle.addEventListener('mousedown', dragMouseDown);

  function dragMouseDown(e) {
    if (e.target.closest('button, input, select, a, .ytpc-switch, .ytpc-adv-toggle-bar')) return;
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;

    const maxTop = Math.max(10, window.innerHeight - 80);
    const maxLeft = Math.max(10, window.innerWidth - 160);
    const newTop = Math.min(Math.max(10, element.offsetTop - pos2), maxTop);
    const newLeft = Math.min(Math.max(10, element.offsetLeft - pos1), maxLeft);

    element.style.top = newTop + "px";
    element.style.left = newLeft + "px";
    element.style.right = 'auto';

    localStorage.setItem('ytPlaylistCleanerPos', JSON.stringify({ top: newTop, left: newLeft }));
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
  }
}

// Status badge helper
function setUIStatus(type, label) {
  const badge = document.getElementById("cleaner-status-badge");
  if (!badge) return;

  badge.className = `ytpc-status-badge ${type}`;
  const textEl = badge.querySelector('.ytpc-badge-text');
  if (textEl) textEl.textContent = label;

  if (type === 'running') {
    badge.style.color = '#ff4444';
    badge.style.background = 'rgba(255, 68, 68, 0.15)';
  } else if (type === 'paused') {
    badge.style.color = '#f39c12';
    badge.style.background = 'rgba(243, 156, 18, 0.15)';
  } else if (type === 'done') {
    badge.style.color = '#2ecc71';
    badge.style.background = 'rgba(46, 204, 113, 0.15)';
  } else {
    badge.style.color = '#2ecc71';
    badge.style.background = 'rgba(46, 204, 113, 0.15)';
  }
}

// Read inputs and save config
function updateConfigFromInputs() {
  const thresholdEl = document.getElementById("threshold");
  if (thresholdEl) config.threshold = parseInt(thresholdEl.value, 10) || 0;

  const minDelayEl = document.getElementById("minDelay");
  if (minDelayEl) config.minDelay = parseInt(minDelayEl.value, 10) || 2;

  const maxDelayEl = document.getElementById("maxDelay");
  if (maxDelayEl) config.maxDelay = parseInt(maxDelayEl.value, 10) || 12;

  const maxDeleteEl = document.getElementById("maxDelete");
  if (maxDeleteEl) config.maxDelete = parseInt(maxDeleteEl.value, 10) || 400;

  const pauseAfterEl = document.getElementById("pauseAfter");
  if (pauseAfterEl) config.pauseAfter = parseInt(pauseAfterEl.value, 10) || 100;

  const pauseDurationEl = document.getElementById("pauseDuration");
  if (pauseDurationEl) config.pauseDuration = parseInt(pauseDurationEl.value, 10) || 60;

  const autoScrollEveryEl = document.getElementById("autoScrollEvery");
  if (autoScrollEveryEl) config.autoScrollEvery = parseInt(autoScrollEveryEl.value, 10) || 25;

  const shuffleDeleteEl = document.getElementById("shuffleDelete");
  if (shuffleDeleteEl) config.shuffleDelete = shuffleDeleteEl.checked;

  const onlyUnavailableEl = document.getElementById("onlyUnavailable");
  if (onlyUnavailableEl) config.onlyUnavailable = onlyUnavailableEl.checked;

  const deleteOlderThanDaysEl = document.getElementById("deleteOlderThanDays");
  if (deleteOlderThanDaysEl) config.deleteOlderThanDays = parseInt(deleteOlderThanDaysEl.value, 10) || 0;

  saveConfig();
}

// Video retrieval iterator
function* getVideos() {
  const videoSelector = "ytd-playlist-video-renderer:not([data-ytpc-skipped='true'])";
  let videos = Array.from(document.querySelectorAll(videoSelector));
  if (config.shuffleDelete) {
    videos = shuffleArray(videos);
  }

  for (const video of videos) {
    const titleEl = video.querySelector("#video-title");
    const progressEl = video.querySelector("ytd-thumbnail-overlay-resume-playback-renderer");
    const menuEl = video.querySelector("ytd-menu-renderer");

    if (!titleEl || !menuEl) continue;

    const badgeEl = video.querySelector("yt-formatted-string.ytd-badge-supported-renderer");
    const badgeText = badgeEl?.textContent?.toLowerCase() || "";
    const titleText = titleEl.innerText || "";
    const isUnavailable = badgeText.includes("private") ||
                         badgeText.includes("deleted") ||
                         titleText.includes("[Private video]") ||
                         titleText.includes("[Deleted video]");

    const secondaryInfoEl = video.querySelector("#video-info yt-formatted-string");
    let dateAdded = null;
    if (secondaryInfoEl) {
      const infoText = secondaryInfoEl.textContent || "";
      dateAdded = parseRelativeDate(infoText);
    }

    const menuButton = menuEl.querySelector("yt-icon-button#button, button#button, #button-shape button, button");
    const rawProgress = progressEl?.data?.percentDurationWatched;
    const cssProgress = parseFloat(progressEl?.querySelector("#progress")?.style?.width);
    const progress = typeof rawProgress === 'number' ? rawProgress : (!isNaN(cssProgress) ? cssProgress : 0);

    yield {
      container: video,
      title: titleText,
      progress: progress,
      menu: menuEl,
      menuButton: menuButton,
      isUnavailable: isUnavailable,
      dateAdded: dateAdded
    };
  }
}

function parseRelativeDate(text) {
  if (!text) return null;
  const now = new Date();
  const lowerText = text.toLowerCase();
  const match = lowerText.match(/(\d+)\s*(second|minute|hour|day|week|month|year)s?\s*ago/i);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const date = new Date(now);

  switch (unit) {
    case 'second': date.setSeconds(date.getSeconds() - amount); break;
    case 'minute': date.setMinutes(date.getMinutes() - amount); break;
    case 'hour': date.setHours(date.getHours() - amount); break;
    case 'day': date.setDate(date.getDate() - amount); break;
    case 'week': date.setDate(date.getDate() - (amount * 7)); break;
    case 'month': date.setMonth(date.getMonth() - amount); break;
    case 'year': date.setFullYear(date.getFullYear() - amount); break;
    default: return null;
  }
  return date;
}

function isVideoOldEnough(video) {
  if (config.deleteOlderThanDays <= 0) return true;
  if (!video.dateAdded) return true;
  const now = new Date();
  const ageInDays = (now - video.dateAdded) / (1000 * 60 * 60 * 24);
  return ageInDays >= config.deleteOlderThanDays;
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// Cleanse process
async function cleanse(progressBar, statusCount, statusState, statusEta, setActionButtonsState) {
  originalLog("[YT Playlist Cleaner] Cleansing started...");
  addLogLine(`Starting pass: target limit = ${config.maxDelete} videos.`, "🚀");
  if (statusState) statusState.textContent = "Scanning...";

  document.querySelectorAll("ytd-playlist-video-renderer[data-ytpc-skipped='true']").forEach(el => {
    delete el.dataset.ytpcSkipped;
  });

  state.deletedCount = 0;
  state.skippedCount = 0;
  state.totalVideos = Array.from(getVideos()).length;
  state.currentVideo = 0;
  state.startTime = Date.now();
  state.pauseState = 'running';
  state.isAutoPaused = false;
  state.isStopped = false;

  progressBar.style.width = '0%';
  const percentEl = document.getElementById('ytpc-progress-percent');
  if (percentEl) percentEl.textContent = 'Progress: 0%';

  // Initial Auto-Scroll Optimization:
  // If "Delete only unavailable" is NOT checked, do only ONE single quick scroll!
  if (!config.onlyUnavailable) {
    addLogLine("Initial quick scroll...", "📜");
    await autoScroll(true);
  } else {
    addLogLine("Deep scan for unavailable videos...", "🔍");
    await autoScroll(false);
  }

  if (state.isStopped) {
    setActionButtonsState('ready');
    return;
  }

  addLogLine("Cooldown for 3 seconds before first action...", "⏳");
  await countdown(3, statusEta, "Cooldown");

  let emptyPasses = 0;
  const MAX_EMPTY_PASSES = 3;

  while (state.deletedCount < config.maxDelete && !state.isStopped) {
    let processedAny = false;
    let batchSize = 0;

    for (const video of getVideos()) {
      if (state.isStopped) break;

      if (state.deletedCount >= config.maxDelete) {
        addLogLine(`Target limit reached (${config.maxDelete} videos). Stopping pass.`, "🏁");
        break;
      }
      processedAny = true;

      if (++batchSize >= 10) {
        await new Promise(resolve => setTimeout(resolve, 50));
        batchSize = 0;
      }

      while (state.isPaused && !state.isStopped) {
        if (state.pauseState !== 'pausing') {
          state.pauseState = 'pausing';
        }
        await sleep(500);
      }

      if (state.isStopped) break;

      if (state.pauseState === 'pausing') {
        state.pauseState = 'running';
      }

      state.currentVideo++;
      if (statusState) statusState.textContent = "Processing...";

      const meetsThreshold = video.progress >= config.threshold;
      const meetsUnavailableFilter = !config.onlyUnavailable || video.isUnavailable;
      const meetsAgeFilter = isVideoOldEnough(video);

      if (meetsThreshold && meetsUnavailableFilter && meetsAgeFilter) {
        const deleteSuccess = await retry(() => deleteVideo(video, statusEta));
        if (state.isStopped) break;

        if (deleteSuccess) {
          state.deletedCount++;
          state.consecutiveErrors = 0;
          addLogLine(`Deleted: "${video.title.substring(0, 42)}..." (${video.progress}% watched)`, "✓");
        } else {
          video.container.dataset.ytpcSkipped = 'true';
          addLogLine(`Skipped (button error): "${video.title.substring(0, 35)}..."`, "✗");
        }

        // Live simplified ETA update
        if (statusEta) statusEta.textContent = `ETA: ${calculateETA()}`;

        // Auto-pause interval
        if (state.deletedCount % config.pauseAfter === 0 && state.deletedCount < config.maxDelete) {
          state.pauseState = 'waiting';
          if (statusState) statusState.textContent = "Auto-pause break";
          addLogLine(`Auto-pause: resting for ${config.pauseDuration}s after ${config.pauseAfter} videos...`, "☕");
          await countdown(config.pauseDuration, statusEta, "Auto-pause");
          if (state.isStopped) break;
          state.pauseState = 'running';
          if (statusState) statusState.textContent = "Resuming...";
          addLogLine("Resuming deletion queue...", "▶");
        }

        // Auto-scroll interval
        if (state.deletedCount % config.autoScrollEvery === 0) {
          addLogLine(`Auto-scrolling to fetch additional videos...`, "📜");
          await autoScroll(true);
        }
      } else {
        state.skippedCount++;
        video.container.dataset.ytpcSkipped = 'true';
        let skipReason = [];
        if (!meetsThreshold) skipReason.push(`<${config.threshold}% watched`);
        if (!meetsUnavailableFilter) skipReason.push('not unavailable');
        if (!meetsAgeFilter) skipReason.push(`too recent`);
        addLogLine(`Skipped: "${video.title.substring(0, 32)}..." (${skipReason.join(', ')})`, "⏭️");
      }

      // Update progress bar & counts
      const progressPercent = Math.min(Math.round((state.deletedCount / config.maxDelete) * 100), 100);
      progressBar.style.width = `${progressPercent}%`;
      if (percentEl) percentEl.textContent = `Progress: ${progressPercent}%`;
      if (statusCount) statusCount.textContent = `Deleted: ${state.deletedCount} / ${config.maxDelete}`;
    }

    if (state.isStopped || state.deletedCount >= config.maxDelete) break;

    if (!processedAny) {
      emptyPasses++;
      addLogLine(`No visible items left in current view (pass ${emptyPasses}/${MAX_EMPTY_PASSES}). Scrolling...`, "🔍");
      if (emptyPasses >= MAX_EMPTY_PASSES) {
        addLogLine("No additional videos available in playlist. Stopping.", "🏁");
        break;
      }
    } else {
      emptyPasses = 0;
    }

    await autoScroll(true);
    await sleep(2000);
  }

  progressBar.classList.remove('active');

  if (state.isStopped) {
    if (statusState) statusState.textContent = "Stopped";
    if (statusEta) statusEta.textContent = "Estimated Time: --";
    setActionButtonsState('ready');
    return;
  }

  setUIStatus("done", "DONE");
  setActionButtonsState('ready');
  const endTime = Date.now();
  const duration = Math.round((endTime - state.startTime) / 1000);

  if (statusState) statusState.textContent = "Finished!";
  if (statusEta) statusEta.textContent = `Total Time: ${formatSessionDuration(duration)}`;

  addLogLine(`Done! Deleted ${state.deletedCount} videos in ${formatSessionDuration(duration)}. (Skipped: ${state.skippedCount})`, "🎉");

  const avgSpeed = state.deletedCount > 0 ? (duration / state.deletedCount).toFixed(1) : 0;
  addLogLine(`Session stats: avg ${avgSpeed}s per deleted video.`, "📈");

  showSummaryNotification(state.totalVideos, state.deletedCount, state.skippedCount, duration);
  updateStatistics(state.deletedCount, duration);
}

// Delete video via YouTube menu
async function deleteVideo(video, countdownText) {
  let success = false;
  try {
    if (!video.menuButton) {
      state.consecutiveErrors++;
      return false;
    }

    video.menuButton.click();
    const popup = await waitForElement("ytd-menu-popup-renderer", 5000);
    await sleep(400);

    const menuItems = Array.from(popup.querySelectorAll("ytd-menu-service-item-renderer, tp-yt-paper-item, yt-list-item-view-model"));
    const deleteBtn = menuItems.find((item) => {
      const text = item.textContent.toLowerCase().trim();
      return Object.values(deleteButtonTexts).flat().some(buttonText =>
        text.includes(buttonText.toLowerCase())
      );
    });

    if (deleteBtn) {
      deleteBtn.click();
      state.consecutiveErrors = 0;
      success = true;
    } else {
      state.consecutiveErrors++;
      if (state.consecutiveErrors >= 3) {
        const waitTime = Math.min(30 * state.consecutiveErrors, 300);
        addLogLine(`Multiple errors encountered. Cooling down ${waitTime}s...`, "⚠️");
        await countdown(waitTime, countdownText, "Error cooldown");
      }
      throw new Error(`Delete button not found`);
    }
  } catch (error) {
    state.lastErrorTime = Date.now();
    state.consecutiveErrors++;
  }

  const randomDelay = Math.floor(Math.random() * (config.maxDelay - config.minDelay + 1)) + config.minDelay;
  await countdown(randomDelay, countdownText, "Next in");
  return success;
}

// Optimized autoScroll: singlePass = true performs a single smooth scroll down & back up
const autoScroll = async (singlePass = false) => {
  if (singlePass) {
    const scrollTarget = Math.min(window.innerHeight * 2, document.documentElement.scrollHeight);
    window.scrollTo({ top: scrollTarget, behavior: 'smooth' });
    await sleep(600);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await sleep(800);
    return;
  }

  let lastScroll = -1;
  let stableScrolls = 0;
  let attempts = 0;
  const maxAttempts = 8;

  while (stableScrolls < 2 && attempts < maxAttempts) {
    const maxScroll = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    if (lastScroll === maxScroll) {
      stableScrolls++;
    } else {
      stableScrolls = 0;
    }
    lastScroll = maxScroll;

    window.scrollTo({ top: maxScroll, behavior: 'smooth' });
    await sleep(800);
    attempts++;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  await sleep(1500);
};

async function countdown(seconds, countdownText, label = "Next in") {
  if (!countdownText) return;
  for (let i = seconds; i > 0; i--) {
    if (state.isStopped) break;
    const etaStr = calculateETA();
    countdownText.textContent = `${label}: ${i}s (ETA: ${etaStr})`;
    await sleep(1000);
  }
  if (!state.isStopped) {
    countdownText.textContent = `ETA: ${calculateETA()}`;
  }
}

function showSummaryNotification(totalProcessed, deleted, skipped, duration) {
  const message = `Done! Processed: ${totalProcessed} | Deleted: ${deleted} | Skipped: ${skipped} | Time: ${formatSessionDuration(duration)}`;
  showNotification(message, 'success', 8000);
}

function createNotificationContainer() {
  const container = document.getElementById('yt-cleanser-notifications');
  if (container) return container;

  const newContainer = document.createElement('div');
  newContainer.id = 'yt-cleanser-notifications';
  newContainer.style.cssText = `
    position: fixed; bottom: 20px; right: 20px; width: 340px; z-index: 10000;
    display: flex; flex-direction: column; gap: 8px; pointer-events: none;
  `;
  document.body.appendChild(newContainer);
  return newContainer;
}

let persistentNotificationCounter = 0;
function showPersistentNotification(message, type = 'info') {
  const container = document.getElementById('yt-cleanser-notifications') || createNotificationContainer();
  const id = `persistent-notification-${++persistentNotificationCounter}`;
  const notification = document.createElement('div');
  notification.id = id;
  notification.style.cssText = `
    padding: 14px 18px; border-radius: 12px; color: #fff; font-size: 13.5px;
    box-shadow: 0 6px 20px rgba(0,0,0,0.25); display: flex; align-items: center; gap: 10px;
    pointer-events: auto; font-family: 'YouTube Sans', Roboto, sans-serif;
  `;

  const colors = {
    info: 'rgba(6, 95, 212, 0.95)',
    warning: 'rgba(243, 156, 18, 0.95)',
    error: 'rgba(231, 76, 60, 0.95)',
    success: 'rgba(46, 204, 113, 0.95)'
  };
  notification.style.backgroundColor = colors[type];
  notification.innerHTML = sanitizeHTML(message);

  container.appendChild(notification);
  return id;
}

function removePersistentNotification(id) {
  if (!id) return;
  const notification = document.getElementById(id);
  if (notification) {
    notification.style.opacity = '0';
    setTimeout(() => notification.remove(), 250);
  }
}

let isShowingNotification = false;
function showNotification(message, type = 'info', duration = 5000) {
  if (isShowingNotification) return;

  const container = document.getElementById('yt-cleanser-notifications') || createNotificationContainer();
  const notification = document.createElement('div');
  notification.style.cssText = `
    padding: 14px 18px; border-radius: 12px; color: #fff; font-size: 13.5px;
    box-shadow: 0 6px 20px rgba(0,0,0,0.25); display: flex; align-items: center; gap: 10px;
    pointer-events: auto; font-family: 'YouTube Sans', Roboto, sans-serif;
    transition: opacity 0.3s;
  `;

  const colors = {
    info: 'rgba(6, 95, 212, 0.95)',
    warning: 'rgba(243, 156, 18, 0.95)',
    error: 'rgba(231, 76, 60, 0.95)',
    success: 'rgba(46, 204, 113, 0.95)'
  };
  notification.style.backgroundColor = colors[type];
  notification.innerHTML = sanitizeHTML(message);

  container.appendChild(notification);
  isShowingNotification = true;
  setTimeout(() => {
    notification.style.opacity = '0';
    setTimeout(() => {
      notification.remove();
      isShowingNotification = false;
    }, 300);
  }, duration);
}

// Synchronize Theme
function updateTheme() {
  const ui = document.getElementById("yt-playlist-cleaner-ui");
  const darkModeToggle = document.getElementById("dark-mode-toggle");
  const pill = document.getElementById("ytpc-minimized-pill");
  const isDark = getEffectiveThemeIsDark();

  if (ui) {
    ui.classList.toggle('ytpc-dark', isDark);
    ui.classList.toggle('ytpc-light', !isDark);
  }

  if (darkModeToggle) {
    darkModeToggle.innerHTML = sanitizeHTML(isDark ? '☀️' : '🌙');
    const label = config.themeMode === 'auto' ? 'Auto (YouTube)' : (isDark ? 'Dark' : 'Light');
    darkModeToggle.title = `Theme: ${label} (Click to toggle)`;
  }

  if (pill) {
    pill.classList.toggle('ytpc-dark', isDark);
    pill.classList.toggle('ytpc-light', !isDark);
  }

  saveConfig();
}

function saveConfig() {
  localStorage.setItem('ytPlaylistCleanerConfig', JSON.stringify(config));
}

function loadConfig() {
  const savedConfig = localStorage.getItem('ytPlaylistCleanerConfig');
  if (savedConfig) {
    try {
      const parsed = JSON.parse(savedConfig);
      config = { ...config, ...parsed };
      // Migration: Ensure themeMode is set to 'auto' if user only had legacy boolean darkMode
      if (!parsed.themeMode) {
        config.themeMode = 'auto';
      }
      // Never trap UI in minimized state across fresh page loads
      config.minimized = false;
    } catch (e) {
      originalError('Error parsing saved config:', e);
    }
  } else {
    config.themeMode = 'auto';
  }
}

async function retry(operation, maxAttempts = 3, delay = 1000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (state.isStopped) return false;
    try {
      return await operation();
    } catch (error) {
      if (attempt === maxAttempts) return false;
      await sleep(delay * attempt);
    }
  }
}

function updateStatistics(deletedCount, duration) {
  const stats = state.statistics;
  stats.sessionsCount++;
  stats.totalVideosDeleted += deletedCount;
  stats.totalTimeSpent += duration;
  if (stats.totalVideosDeleted > 0) {
    stats.averageDeleteTime = stats.totalTimeSpent / stats.totalVideosDeleted;
  }
  localStorage.setItem('ytPlaylistCleanerStats', JSON.stringify(stats));
}

// Handle YouTube SPA transitions robustly
function handlePageNavigation() {
  const onPlaylist = isPlaylistPage();
  const ui = document.getElementById("yt-playlist-cleaner-ui");
  const pill = document.getElementById("ytpc-minimized-pill");

  if (onPlaylist) {
    if (!ui && !state.isMinimizedSession) {
      initializeScript();
    } else if (state.isMinimizedSession) {
      showMinimizedPill();
    } else if (ui) {
      ui.style.display = "flex";
      clampUIToViewport(ui);
      updateTheme();
    }
  } else {
    // Left playlist page: IMMEDIATELY hide both main UI and minimized pill
    if (ui) {
      ui.style.display = "none";
      if (state.pauseState === 'running' && !state.isPaused && !state.isStopped) {
        state.isPaused = true;
        state.pauseState = 'pausing';
        originalLog('[YT Playlist Cleaner] Left playlist page. Deletion safely paused.');
        setUIStatus("paused", "PAUSED");
        const mainBtn = document.getElementById("main-action-btn");
        if (mainBtn) {
          mainBtn.innerHTML = sanitizeHTML(`<span>▶</span> <span>Resume</span>`);
          mainBtn.className = "ytpc-btn-primary is-resume";
        }
      }
    }
    if (pill) {
      pill.style.display = "none";
    }
  }
}

function clampUIToViewport(ui) {
  if (!ui) return;
  const rect = ui.getBoundingClientRect();
  if (ui.style.left && ui.style.left !== 'auto') {
    const maxLeft = Math.max(10, window.innerWidth - Math.min(rect.width || 380, 200));
    const maxTop = Math.max(10, window.innerHeight - 120);
    const currentLeft = parseInt(ui.style.left, 10);
    const currentTop = parseInt(ui.style.top, 10);
    if (!isNaN(currentLeft) && currentLeft > maxLeft) ui.style.left = maxLeft + 'px';
    if (!isNaN(currentTop) && currentTop > maxTop) ui.style.top = maxTop + 'px';
  }
}

window.addEventListener('resize', () => {
  clampUIToViewport(document.getElementById("yt-playlist-cleaner-ui"));
});

// Initial script initialization (with concurrency guard)
async function initializeScript() {
  if (!isPlaylistPage() || state.isInitializing) return;

  const existing = document.getElementById("yt-playlist-cleaner-ui");
  if (existing) {
    if (!state.isMinimizedSession) {
      existing.style.display = "flex";
      clampUIToViewport(existing);
    }
    updateTheme();
    return;
  }

  state.isInitializing = true;
  try {
    loadConfig();
    originalLog('Config loaded:', config);

    await new Promise((resolve) => {
      const checkYouTube = setInterval(() => {
        if (document.querySelector('ytd-app') && document.body) {
          clearInterval(checkYouTube);
          resolve();
        }
      }, 100);
    });

    await sleep(1000);
    if (!isPlaylistPage()) return;

    createFloatingUI();
    originalLog('Modern UI initialized');
  } catch (error) {
    originalError('Error during initialization:', error);
  } finally {
    state.isInitializing = false;
  }
}

// SPA listeners on document and window
document.addEventListener('yt-navigate-finish', handlePageNavigation);
document.addEventListener('yt-page-data-updated', handlePageNavigation);
window.addEventListener('popstate', handlePageNavigation);

// Active URL surveillance fallback (checking every 300ms)
let currentHref = window.location.href;
setInterval(() => {
  if (window.location.href !== currentHref) {
    currentHref = window.location.href;
    handlePageNavigation();
  }
}, 300);

// Observe YouTube native dark attribute changes on both documentElement and ytd-app
const themeObserver = new MutationObserver(() => {
  if (config.themeMode === 'auto') {
    updateTheme();
  }
});
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });

const observeYtdAppTheme = () => {
  const ytdApp = document.querySelector('ytd-app');
  if (ytdApp) {
    themeObserver.observe(ytdApp, { attributes: true, attributeFilter: ['dark'] });
  }
};
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', observeYtdAppTheme);
} else {
  observeYtdAppTheme();
}

// Boot script
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeScript);
} else {
  initializeScript();
}
