const { invoke } = window.__TAURI__.core;
const Database = window.__TAURI__.sql;

const BG_THEMES = {
  black: "#07080a",
  royal: "radial-gradient(circle at 25% 25%, #6d28d9 0%, #312e81 45%, #111827 100%)",
  navy: "radial-gradient(circle at 50% 20%, #1d4ed8 0%, #0f172a 75%)",
  emerald: "radial-gradient(circle at 30% 30%, #047857 0%, #022c22 80%)",
  sunset: "radial-gradient(circle at 70% 25%, #b91c1c 0%, #450a0a 55%, #09090b 100%)",
};

const DEFAULT_STYLE = {
  font: "Segoe UI, system-ui, sans-serif",
  size: 60,
  color: "#ffffff",
  bold: true,
  italic: false,
  underline: false,
  shadow: true,
  align: "center",
  bg: "black",
  bgImage: "",
  bgFit: "contain",
  bgSize: 100,
};

let db = null;
let activeTab = "bibles";
let projectorOpen = false;
let currentSlides = [];
let currentSlideIndex = -1;
let activeTitle = "";
let previewStyle = { ...DEFAULT_STYLE };
let liveStyle = { ...DEFAULT_STYLE };
let liveSizeOverride = null;
let bibleAlignOverride = "center";

// Editor state
let modalState = { type: "schedule", id: null };
let edSlides = [""];
let edSlideIdx = 0;
let edStyle = { ...DEFAULT_STYLE };

const channel = new BroadcastChannel("KestGrid-live");

// --- DOM Elements ---
const libraryList = document.getElementById("library-list");
const librarySearch = document.getElementById("library-search");
const scheduleList = document.getElementById("schedule-list");
const previewMonitor = document.getElementById("preview-monitor");
const previewSub = document.getElementById("preview-sub");
const previewText = document.getElementById("preview-text");
const liveMonitor = document.getElementById("live-monitor");
const liveSub = document.getElementById("live-sub");
const liveText = document.getElementById("live-text");
const confCurrent = document.getElementById("conf-current");
const confNext = document.getElementById("conf-next");
const btnProjector = document.getElementById("btn-toggle-projector");
const transitionSelect = document.getElementById("transition-select");
const btnLogo = document.getElementById("btn-logo");
const btnClear = document.getElementById("btn-clear");
const btnBlack = document.getElementById("btn-black");
const btnTakeLive = document.getElementById("btn-take-live");
const btnLiveFontDown = document.getElementById("btn-live-font-down");
const btnLiveFontUp = document.getElementById("btn-live-font-up");
const liveFontSizeInput = document.getElementById("live-font-size");
const btnImportBible = document.getElementById("btn-import-bible");
const bibleFileInput = document.getElementById("bible-file-input");
const btnImportHymn = document.getElementById("btn-import-hymn");
const hymnFileInput = document.getElementById("hymn-file-input");
const importStatus = document.getElementById("import-status");
const versionSelect = document.getElementById("bible-version-select");
const bibleNav = document.getElementById("bible-nav");
const bookSelect = document.getElementById("bible-book-select");
const chapterSelect = document.getElementById("bible-chapter-select");
const verseSelect = document.getElementById("bible-verse-select");
const bookSuggestions = document.getElementById("book-suggestions");
const chapterSuggestions = document.getElementById("chapter-suggestions");
const verseSuggestions = document.getElementById("verse-suggestions");

let bibleBooks = [];
let bibleChapters = [];
let bibleVerses = [];
const hymnNav = document.getElementById("hymn-nav");
const hymnalSelect = document.getElementById("hymnal-select");
const btnNewHymn = document.getElementById("btn-new-hymn");
const btnDeleteHymnal = document.getElementById("btn-delete-hymnal");
const btnOpenBiblesFolder = document.getElementById("btn-open-bibles-folder");
const btnDeleteBible = document.getElementById("btn-delete-bible");
const slidesHeader = document.getElementById("slides-header");
const slidesGrid = document.getElementById("slides-grid");

// Editor Modal DOM
const btnAddItem = document.getElementById("btn-add-item");
const scheduleModal = document.getElementById("schedule-modal");
const modalHeading = document.getElementById("modal-heading");
const btnCloseModal = document.getElementById("btn-close-modal");
const btnCancelModal = document.getElementById("btn-cancel-modal");
const btnSaveSched = document.getElementById("btn-save-sched");
const schedTitleInput = document.getElementById("sched-title");
const schedSubInput = document.getElementById("sched-sub");
const schedTextInput = document.getElementById("sched-text");
const edSlidesList = document.getElementById("ed-slides-list");
const edAddSlide = document.getElementById("ed-add-slide");
const edCanvas = document.getElementById("ed-canvas");
const edCanvasSub = document.getElementById("ed-canvas-sub");
const edCanvasText = document.getElementById("ed-canvas-text");
const edFont = document.getElementById("ed-font");
const edSize = document.getElementById("ed-size");
const edColor = document.getElementById("ed-color");
const edBold = document.getElementById("ed-bold");
const edItalic = document.getElementById("ed-italic");
const edUnderline = document.getElementById("ed-underline");
const edShadow = document.getElementById("ed-shadow");
const edBg = document.getElementById("ed-bg");
const edBgImgBtn = document.getElementById("ed-bg-img-btn");
const edBgImgInput = document.getElementById("ed-bg-img-input");
const edBgFit = document.getElementById("ed-bg-fit");
const edBgSize = document.getElementById("ed-bg-size");

// --- Style Helpers ---
function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderRichText(el, raw) {
  if (!el) return;
  const val = String(raw || "");
  if (/<(span|font|b|strong|i|em|u|div|p|br)\b/i.test(val)) {
    el.innerHTML = val;
  } else {
    el.textContent = val;
  }
}

function hasTextSelectionInEditor() {
  const sel = window.getSelection();
  return sel && !sel.isCollapsed && schedTextInput.contains(sel.anchorNode);
}

let savedEditorRange = null;

function saveEditorSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  if (schedTextInput.contains(sel.anchorNode) && schedTextInput.contains(sel.focusNode)) {
    savedEditorRange = !sel.isCollapsed ? sel.getRangeAt(0).cloneRange() : null;
  }
}

function restoreEditorSelection() {
  if (hasTextSelectionInEditor()) return true;
  if (!savedEditorRange) return false;
  schedTextInput.focus();
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(savedEditorRange);
  return true;
}

function syncEditorContent() {
  edSlides[edSlideIdx] = schedTextInput.innerHTML;
  renderEditorSlides();
  renderEditorCanvas();
}

function parseStyle(raw) {
  if (!raw) return { ...DEFAULT_STYLE };
  try {
    return { ...DEFAULT_STYLE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STYLE };
  }
}

function scaleInlineSizes(container, factor) {
  if (!container) return;
  container.querySelectorAll("[data-fs]").forEach((el) => {
    const px = parseFloat(el.dataset.fs);
    if (!Number.isNaN(px)) {
      el.style.fontSize = `${Math.max(10, Math.round(px * factor))}px`;
    }
  });
}

function applyBoxStyle(boxEl, textEl, style, previewScale = false) {
  if (!boxEl || !textEl) return;
  const s = style || DEFAULT_STYLE;
  if (s.bg === "image" && s.bgImage) {
    const sizeVal =
      s.bgFit === "cover"
        ? "cover"
        : s.bgFit === "scale"
        ? `${s.bgSize || 100}% auto`
        : "contain";
    boxEl.style.background = `linear-gradient(rgba(0,0,0,0.35), rgba(0,0,0,0.35)), url("${s.bgImage}") center/${sizeVal} no-repeat #000`;
  } else {
    boxEl.style.background = BG_THEMES[s.bg] || "#07080a";
  }
  textEl.style.fontFamily = s.font || DEFAULT_STYLE.font;
  textEl.style.color = s.color || "#ffffff";
  textEl.style.fontWeight = s.bold === false ? "400" : "700";
  textEl.style.fontStyle = s.italic ? "italic" : "normal";
  textEl.style.textDecoration = s.underline ? "underline" : "none";
  textEl.style.textShadow =
    s.shadow === false ? "none" : "0 2px 6px rgba(0,0,0,0.9), 0 0 2px #000";
  boxEl.style.textAlign = s.align || "center";
  boxEl.style.alignItems =
    s.align === "left" ? "flex-start" : s.align === "right" ? "flex-end" : "center";
  if (previewScale) {
    const scale = 0.34;
    const px = Math.max(14, Math.round((s.size || 60) * scale));
    textEl.style.fontSize = `${px}px`;
    scaleInlineSizes(textEl, scale);
  }
}

function getTransition() {
  return transitionSelect ? transitionSelect.value : "fade";
}

function setPreview(sub, text, style = null) {
  previewStyle = style ? { ...DEFAULT_STYLE, ...style } : { ...DEFAULT_STYLE };
  previewSub.textContent = sub;
  renderRichText(previewText, text);
  applyBoxStyle(previewMonitor, previewText, previewStyle, true);
}

function sendToLive(overrideTransition = null) {
  const transition = overrideTransition || getTransition();
  liveStyle = { ...previewStyle };
  if (liveSizeOverride !== null) {
  liveStyle.size = liveSizeOverride;
}
  const isBibleVerse = activeTab === "bibles" && /\d+:\d+/.test(previewSub.textContent);
if (isBibleVerse) {
  liveStyle.align = bibleAlignOverride;
}
  if (liveFontSizeInput) liveFontSizeInput.value = String(liveStyle.size || 60);
  const payload = {
    action: "show",
    sub: previewSub.textContent,
    text: previewText.innerHTML,
    transition,
    style: liveStyle,
    isFreePlan: true, // set to false when upgraded to Pro
  };
  liveSub.textContent = payload.sub;
  renderRichText(liveText, payload.text);
  applyBoxStyle(liveMonitor, liveText, liveStyle, true);
  const plain = previewText.textContent;
  confCurrent.textContent = plain ? `${payload.sub}: ${plain}` : "—";
  channel.postMessage(payload);

  if (slidesGrid && !slidesGrid.hidden) {
    slidesGrid.querySelectorAll(".slide-card").forEach((card, idx) => {
      card.classList.toggle("live", idx === currentSlideIndex);
    });
  }
}
function setBibleAlign(align) {
  bibleAlignOverride = align;
  ["left", "center", "right"].forEach((a) => {
    const btn = document.getElementById(`btn-bible-align-${a}`);
    if (btn) btn.classList.toggle("active", a === align);
  });
  if (/\d+:\d+/.test(liveSub.textContent) && liveText.innerHTML.trim()) {
    liveStyle.align = align;
    applyBoxStyle(liveMonitor, liveText, liveStyle, true);
    channel.postMessage({
      action: "show",
      sub: liveSub.textContent,
      text: liveText.innerHTML,
      transition: "cut",
      style: liveStyle,
      isFreePlan: true,
    });
  }
}

const btnBibleLeft = document.getElementById("btn-bible-align-left");
const btnBibleCenter = document.getElementById("btn-bible-align-center");
const btnBibleRight = document.getElementById("btn-bible-align-right");
if (btnBibleLeft) btnBibleLeft.onclick = () => setBibleAlign("left");
if (btnBibleCenter) btnBibleCenter.onclick = () => setBibleAlign("center");
if (btnBibleRight) btnBibleRight.onclick = () => setBibleAlign("right");

function setLiveFontSize(newSize) {
  const sizeVal = Math.max(20, Math.min(160, Math.round(newSize)));
  liveStyle.size = sizeVal;
  liveSizeOverride = sizeVal;
  if (liveFontSizeInput) liveFontSizeInput.value = String(sizeVal);

  // Update the Live monitor preview immediately
  applyBoxStyle(liveMonitor, liveText, liveStyle, true);

  // Push straight to the TV projector with no fade blink
  if (liveText.innerHTML.trim()) {
    channel.postMessage({
      action: "show",
      sub: liveSub.textContent,
      text: liveText.innerHTML,
      transition: "cut",
      style: liveStyle,
      isFreePlan: true,
    });
  }
}

if (btnLiveFontDown) {
  btnLiveFontDown.onclick = () => setLiveFontSize((liveStyle.size || 60) - 4);
}
if (btnLiveFontUp) {
  btnLiveFontUp.onclick = () => setLiveFontSize((liveStyle.size || 60) + 4);
}
if (liveFontSizeInput) {
  liveFontSizeInput.onchange = () => {
    const val = parseInt(liveFontSizeInput.value, 10);
    if (!Number.isNaN(val)) setLiveFontSize(val);
  };
}

function showLogoLive() {
  liveSub.textContent = "LOGO";
  liveText.textContent = "[Logo Displayed]";
  liveMonitor.style.background = "#000";
  confCurrent.textContent = "LOGO";
  channel.postMessage({ action: "logo" });
}

function clearLiveText() {
  liveSub.textContent = "CLEARED";
  liveText.textContent = "";
  confCurrent.textContent = "—";
  channel.postMessage({ action: "clear", sub: "", text: "", transition: getTransition() });
  if (slidesGrid && !slidesGrid.hidden) {
    slidesGrid.querySelectorAll(".slide-card").forEach((card) => card.classList.remove("live"));
  }
}

function blackoutLive() {
  liveSub.textContent = "BLACKOUT";
  liveText.textContent = "";
  liveMonitor.style.background = "#000";
  confCurrent.textContent = "BLACKOUT";
  channel.postMessage({ action: "black", sub: "", text: "", transition: "cut" });
  if (slidesGrid && !slidesGrid.hidden) {
    slidesGrid.querySelectorAll(".slide-card").forEach((card) => card.classList.remove("live"));
  }
}

function showImportStatus(msg, isError = false) {
  if (!importStatus) return;
  importStatus.hidden = false;
  importStatus.textContent = msg;
  importStatus.classList.toggle("error", isError);
}

// --- Slides Engine (Split on Blank Lines) ---
function splitIntoSlides(rawText) {
  return String(rawText || "")
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

function clearSlides() {
  currentSlides = [];
  currentSlideIndex = -1;
  activeTitle = "";
  if (slidesHeader) slidesHeader.hidden = true;
  if (slidesGrid) {
    slidesGrid.hidden = true;
    slidesGrid.innerHTML = "";
  }
}

function selectSlideAt(idx, goLive = false) {
  if (!currentSlides.length || idx < 0 || idx >= currentSlides.length) return;
  currentSlideIndex = idx;
  setPreview("", currentSlides[idx], previewStyle);

  if (slidesGrid) {
    slidesGrid.querySelectorAll(".slide-card").forEach((c, i) => {
      c.classList.toggle("active", i === idx);
    });
    const activeCard = slidesGrid.children[idx];
    if (activeCard) activeCard.scrollIntoView({ block: "nearest" });
  }

  const next = currentSlides[idx + 1];
  if (confNext) {
    confNext.textContent = next
      ? `Next (Slide ${idx + 2}/${currentSlides.length}): ${next.replace(/\r?\n/g, " / ")}`
      : "Next: End of Item";
  }

  if (goLive) sendToLive();
}

function showSlides(title, rawText, style = null, autoLive = false) {
  previewStyle = style ? { ...DEFAULT_STYLE, ...style } : { ...DEFAULT_STYLE };
  const slides = splitIntoSlides(rawText);
  if (slides.length <= 1) {
    clearSlides();
    setPreview("", slides[0] || rawText, previewStyle);
    if (autoLive) sendToLive();
    return;
  }

  currentSlides = slides;
  activeTitle = title;
  currentSlideIndex = 0;

  slidesHeader.hidden = false;
  slidesGrid.hidden = false;
  slidesGrid.innerHTML = "";

  slides.forEach((stanza, idx) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "slide-card" + (idx === 0 ? " active" : "");

    const firstLine = stanza.split(/\r?\n/)[0].trim();
    const tagMatch = firstLine.match(/^(verse\s*\d+|v\s*\d+|chorus|refrain|bridge|intro|outro|tag|pre-chorus)\b[:\-.]?/i);
    const labelEl = document.createElement("span");
    labelEl.className = "slide-card-label";
    labelEl.textContent = tagMatch ? tagMatch[1].toUpperCase() : `Slide ${idx + 1}`;

    const snippetEl = document.createElement("span");
    snippetEl.className = "slide-card-snippet";
    const tmp = document.createElement("div");
    tmp.innerHTML = stanza;
    snippetEl.textContent = tmp.textContent.trim();

    card.appendChild(labelEl);
    card.appendChild(snippetEl);

    card.onclick = () => selectSlideAt(idx, false);
    card.ondblclick = () => selectSlideAt(idx, true);

    slidesGrid.appendChild(card);
  });

  selectSlideAt(0, autoLive);
}

// --- Visual Slide Editor ---
function renderEditorCanvas() {
  edCanvasSub.textContent = "";
  renderRichText(edCanvasText, edSlides[edSlideIdx] || "");
  applyBoxStyle(edCanvas, edCanvasText, edStyle, true);
  const scale = 0.42;
  edCanvasText.style.fontSize = `${Math.max(15, Math.round((edStyle.size || 60) * scale))}px`;
  scaleInlineSizes(edCanvasText, scale);
}

function renderEditorSlides() {
  edSlidesList.innerHTML = "";
  edSlides.forEach((text, idx) => {
    const item = document.createElement("div");
    item.className = "ed-slide-item" + (idx === edSlideIdx ? " active" : "");

    const content = document.createElement("div");
    content.style.flex = "1";
    const num = document.createElement("span");
    num.className = "ed-slide-num";
    num.textContent = `${idx + 1}`;
    const prev = document.createElement("span");
    prev.className = "ed-slide-preview";
    const tmp = document.createElement("div");
    tmp.innerHTML = text || "";
    prev.textContent = tmp.textContent.trim() || "(Empty slide)";
    content.appendChild(num);
    content.appendChild(prev);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "sched-del";
    del.textContent = "×";
    del.onclick = (e) => {
      e.stopPropagation();
      if (edSlides.length <= 1) return;
      edSlides.splice(idx, 1);
      edSlideIdx = Math.max(0, Math.min(edSlideIdx, edSlides.length - 1));
      savedEditorRange = null;
      schedTextInput.innerHTML = edSlides[edSlideIdx];
      renderEditorSlides();
      renderEditorCanvas();
    };

    item.appendChild(content);
    item.appendChild(del);
    item.onclick = () => {
      edSlideIdx = idx;
      savedEditorRange = null;
      schedTextInput.innerHTML = edSlides[idx];
      renderEditorSlides();
      renderEditorCanvas();
    };
    edSlidesList.appendChild(item);
  });
}

function syncToolbarToStyle() {
  edFont.value = edStyle.font || DEFAULT_STYLE.font;
  edSize.value = String(edStyle.size || 60);
  edColor.value = edStyle.color || "#ffffff";
  edBold.classList.toggle("active", edStyle.bold !== false);
  edItalic.classList.toggle("active", Boolean(edStyle.italic));
  edUnderline.classList.toggle("active", Boolean(edStyle.underline));
  edShadow.classList.toggle("active", edStyle.shadow !== false);
  edBg.value = edStyle.bg || "black";
  document.querySelectorAll("[data-align]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.align === (edStyle.align || "center"));
  });

  const isImg = edStyle.bg === "image" && Boolean(edStyle.bgImage);
  if (edBgFit) {
    edBgFit.style.display = isImg ? "" : "none";
    edBgFit.value = edStyle.bgFit || "contain";
  }
  if (edBgSize) {
    edBgSize.style.display = isImg && edStyle.bgFit === "scale" ? "" : "none";
    edBgSize.value = String(edStyle.bgSize || 100);
  }
}

function syncToolbarToSelection() {
  const sel = window.getSelection();
  if (!sel || !schedTextInput.contains(sel.anchorNode)) return;
  try {
    edBold.classList.toggle("active", document.queryCommandState("bold"));
    edItalic.classList.toggle("active", document.queryCommandState("italic"));
    edUnderline.classList.toggle("active", document.queryCommandState("underline"));
    const isLeft = document.queryCommandState("justifyLeft");
    const isRight = document.queryCommandState("justifyRight");
    const isCenter = document.queryCommandState("justifyCenter") || (!isLeft && !isRight);
    document.querySelectorAll("[data-align]").forEach((btn) => {
      btn.classList.toggle(
        "active",
        (btn.dataset.align === "left" && isLeft) ||
          (btn.dataset.align === "right" && isRight) ||
          (btn.dataset.align === "center" && isCenter)
      );
    });
    const node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    const sizedEl = node?.closest?.("[data-fs]");
    if (sizedEl) {
      edSize.value = sizedEl.dataset.fs;
    } else {
      edSize.value = String(edStyle.size || 60);
    }
  } catch (_) {}
}

function openModal({ type, id = null, heading, title = "", sub = "", text = "", style = null, subPlaceholder = "" }) {
  modalState = { type, id };
  modalHeading.textContent = heading;
  schedTitleInput.value = title;
  schedSubInput.value = sub;
  schedSubInput.placeholder = subPlaceholder || "Subtitle / Label";

  const parsedSlides = splitIntoSlides(text);
  edSlides = parsedSlides.length ? parsedSlides : [""];
  edSlideIdx = 0;
  savedEditorRange = null;
  edStyle = style ? { ...DEFAULT_STYLE, ...style } : { ...DEFAULT_STYLE };
  schedTextInput.innerHTML = edSlides[0];

  syncToolbarToStyle();
  renderEditorSlides();
  renderEditorCanvas();
  scheduleModal.hidden = false;
  schedTitleInput.focus();
}

function closeSchedModal() {
  savedEditorRange = null;
  scheduleModal.hidden = true;
}

// Toolbar event listeners
edFont.onchange = () => {
  if (restoreEditorSelection()) {
    document.execCommand("fontName", false, edFont.value);
    saveEditorSelection();
    syncEditorContent();
  } else {
    edStyle.font = edFont.value;
    renderEditorCanvas();
  }
};

function applyEditorFontSize() {
  const raw = parseInt(edSize.value, 10);
  if (Number.isNaN(raw)) return;
  const sizeVal = Math.max(12, Math.min(200, raw));

  if (restoreEditorSelection()) {
    const sel = window.getSelection();
    const range = sel.getRangeAt(0);
    const span = document.createElement("span");
    span.dataset.fs = String(sizeVal);
    span.style.fontSize = `${sizeVal}px`;
    try {
      range.surroundContents(span);
    } catch {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.addRange(newRange);
    savedEditorRange = newRange.cloneRange();
    syncEditorContent();
  } else {
    edStyle.size = sizeVal;
    renderEditorCanvas();
  }
}

edSize.onchange = applyEditorFontSize;
edSize.oninput = () => {
  if (!hasTextSelectionInEditor() && !savedEditorRange) {
    const raw = parseInt(edSize.value, 10);
    if (!Number.isNaN(raw) && raw >= 12 && raw <= 200) {
      edStyle.size = raw;
      renderEditorCanvas();
    }
  }
};

edColor.oninput = () => {
  if (restoreEditorSelection()) {
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("foreColor", false, edColor.value);
    saveEditorSelection();
    syncEditorContent();
  } else {
    edStyle.color = edColor.value;
    renderEditorCanvas();
  }
};

edBold.onclick = () => {
  if (restoreEditorSelection()) {
    const isBold = document.queryCommandState("bold");
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("bold");

    // If unbolding on a bold-default slide, explicitly force normal weight so Preview & TV update
    if (isBold && edStyle.bold !== false) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const span = document.createElement("span");
        span.style.fontWeight = "400";
        try {
          range.surroundContents(span);
        } catch {
          span.appendChild(range.extractContents());
          range.insertNode(span);
        }
        sel.removeAllRanges();
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.addRange(newRange);
      }
    }

    saveEditorSelection();
    syncEditorContent();
  } else {
    edStyle.bold = !edStyle.bold;
    syncToolbarToStyle();
    renderEditorCanvas();
  }
  syncToolbarToSelection();
};

edItalic.onclick = () => {
  if (restoreEditorSelection()) {
    document.execCommand("italic");
    saveEditorSelection();
    syncEditorContent();
  } else {
    edStyle.italic = !edStyle.italic;
    syncToolbarToStyle();
    renderEditorCanvas();
  }
  syncToolbarToSelection();
};

edUnderline.onclick = () => {
  if (restoreEditorSelection()) {
    document.execCommand("underline");
    saveEditorSelection();
    syncEditorContent();
  } else {
    edStyle.underline = !edStyle.underline;
    syncToolbarToStyle();
    renderEditorCanvas();
  }
  syncToolbarToSelection();
};

edShadow.onclick = () => {
  edStyle.shadow = !edStyle.shadow;
  syncToolbarToStyle();
  renderEditorCanvas();
};

edBg.onchange = () => {
  edStyle.bg = edBg.value;
  syncToolbarToStyle();
  renderEditorCanvas();
};

if (edBgFit) {
  edBgFit.onchange = () => {
    edStyle.bgFit = edBgFit.value;
    syncToolbarToStyle();
    renderEditorCanvas();
  };
}

if (edBgSize) {
  edBgSize.oninput = () => {
    edStyle.bgSize = parseInt(edBgSize.value, 10);
    renderEditorCanvas();
  };
}

document.addEventListener("selectionchange", () => {
  if (!scheduleModal.hidden) {
    saveEditorSelection();
    syncToolbarToSelection();
  }
});

document.querySelectorAll("[data-align]").forEach((btn) => {
  btn.onclick = () => {
    const align = btn.dataset.align;
    schedTextInput.focus();
    const cmd =
      align === "left"
        ? "justifyLeft"
        : align === "right"
        ? "justifyRight"
        : "justifyCenter";
    document.execCommand(cmd);
    syncEditorContent();
    syncToolbarToSelection();
  };
});

edBgImgBtn.onclick = () => edBgImgInput.click();
edBgImgInput.onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    edStyle.bg = "image";
    edStyle.bgImage = reader.result;
    syncToolbarToStyle();
    renderEditorCanvas();
  };
  reader.readAsDataURL(file);
  edBgImgInput.value = "";
};

edAddSlide.onclick = () => {
  edSlides.push("");
  edSlideIdx = edSlides.length - 1;
  savedEditorRange = null;
  schedTextInput.innerHTML = "";
  renderEditorSlides();
  renderEditorCanvas();
  schedTextInput.focus();
};

schedTextInput.oninput = syncEditorContent;
schedTitleInput.oninput = renderEditorCanvas;
schedSubInput.oninput = renderEditorCanvas;

btnAddItem.onclick = () =>
  openModal({
    type: "schedule",
    id: null,
    heading: "ADD SCHEDULE ITEM",
    subPlaceholder: "Label / Subtitle (e.g. WELCOME, SCRIPTURE)",
  });
btnCloseModal.onclick = closeSchedModal;
btnCancelModal.onclick = closeSchedModal;

btnSaveSched.onclick = async () => {
  if (!db) return;
  const title = schedTitleInput.value.trim();
  const sub = schedSubInput.value.trim();
  const combinedText = edSlides.map((s) => s.trim()).filter(Boolean).join("\n\n");
  if (!title || !combinedText) return;
  const styleJson = JSON.stringify(edStyle);

  if (modalState.type === "schedule") {
    const label = sub || title.toUpperCase();
    if (modalState.id === null) {
      const countRow = await db.select("SELECT COALESCE(MAX(sort_order), 0) AS max_ord FROM schedule");
      const nextOrder = (countRow[0]?.max_ord || 0) + 1;
      await db.execute(
        "INSERT INTO schedule (title, subtitle, text, sort_order, style) VALUES ($1, $2, $3, $4, $5)",
        [title, label, combinedText, nextOrder, styleJson]
      );
    } else {
      await db.execute(
        "UPDATE schedule SET title = $1, subtitle = $2, text = $3, style = $4 WHERE id = $5",
        [title, label, combinedText, styleJson, modalState.id]
      );
    }
    await renderSchedule();
  } else if (modalState.type === "hymns") {
    const parts = sub.split("#");
    const hymnal = (parts[0] || "CUSTOM").trim();
    const num = parts[1] ? parseInt(parts[1].trim(), 10) : null;
    const safeNum = Number.isNaN(num) ? null : num;
    if (modalState.id === null) {
      await db.execute(
        "INSERT INTO hymns (hymnal, number, title, lyrics, style) VALUES ($1, $2, $3, $4, $5)",
        [hymnal, safeNum, title, combinedText, styleJson]
      );
    } else {
      await db.execute(
        "UPDATE hymns SET hymnal = $1, number = $2, title = $3, lyrics = $4, style = $5 WHERE id = $6",
        [hymnal, safeNum, title, combinedText, styleJson, modalState.id]
      );
    }
    await populateHymnals();
    await renderLibrary();
  } else if (modalState.type === "songs") {
    await db.execute(
      "UPDATE songs SET title = $1, artist = $2, lyrics = $3, style = $4 WHERE id = $5",
      [title, sub, combinedText, styleJson, modalState.id]
    );
    await renderLibrary();
  }

  closeSchedModal();
};

// --- Projector Window Toggle ---
btnProjector.onclick = async () => {
  try {
    if (!projectorOpen) {
      await invoke("open_projector");
      projectorOpen = true;
      btnProjector.textContent = "Projector: Live";
      btnProjector.classList.add("btn-danger");
      btnProjector.classList.remove("btn-emerald");
      setTimeout(() => sendToLive("cut"), 350);
    } else {
      await invoke("close_projector");
      projectorOpen = false;
      btnProjector.textContent = "Projector: Off";
      btnProjector.classList.add("btn-emerald");
      btnProjector.classList.remove("btn-danger");
    }
  } catch (err) {
    console.error("Projector toggle error:", err);
  }
};

// Sync button state when TV / HDMI is disconnected
if (window.__TAURI__?.event?.listen) {
  window.__TAURI__.event.listen("projector-disconnected", () => {
    projectorOpen = false;
    btnProjector.textContent = "Projector: Off";
    btnProjector.classList.add("btn-emerald");
    btnProjector.classList.remove("btn-danger");
  });
}

// --- SQLite Initialization ---
async function initDatabase() {
  db = await Database.load("sqlite:KestGrid.db");

  await db.execute(`CREATE TABLE IF NOT EXISTS bibles (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, language TEXT DEFAULT 'English');`);
  await db.execute(`CREATE TABLE IF NOT EXISTS verses (id INTEGER PRIMARY KEY AUTOINCREMENT, bible_code TEXT NOT NULL, book TEXT NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL);`);
  await db.execute(`CREATE TABLE IF NOT EXISTS hymns (id INTEGER PRIMARY KEY AUTOINCREMENT, hymnal TEXT NOT NULL, number INTEGER, title TEXT NOT NULL, lyrics TEXT NOT NULL, style TEXT DEFAULT '');`);
  await db.execute(`CREATE TABLE IF NOT EXISTS songs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, artist TEXT DEFAULT '', lyrics TEXT NOT NULL, style TEXT DEFAULT '');`);
  await db.execute(`CREATE TABLE IF NOT EXISTS schedule (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, subtitle TEXT DEFAULT '', text TEXT NOT NULL, sort_order INTEGER DEFAULT 0, style TEXT DEFAULT '');`);

  // Safe migration for existing databases created before the Slide Editor
  try { await db.execute("ALTER TABLE schedule ADD COLUMN style TEXT DEFAULT ''"); } catch (_) {}
  try { await db.execute("ALTER TABLE hymns ADD COLUMN style TEXT DEFAULT ''"); } catch (_) {}
  try { await db.execute("ALTER TABLE songs ADD COLUMN style TEXT DEFAULT ''"); } catch (_) {}

  const bibleCount = await db.select("SELECT COUNT(*) as count FROM bibles");
  if (bibleCount[0].count === 0) {
    await db.execute("INSERT INTO bibles (code, name) VALUES ($1, $2)", ["KJV", "King James Version"]);
    const seedVerses = [
      ["KJV", "Psalms", 23, 1, "The Lord is my shepherd; I shall not want."],
      ["KJV", "John", 3, 16, "For God so loved the world, that he gave his only begotten Son."],
      ["KJV", "Romans", 8, 28, "And we know that all things work together for good to them that love God."],
    ];
    for (const v of seedVerses) {
      await db.execute("INSERT INTO verses (bible_code, book, chapter, verse, text) VALUES ($1, $2, $3, $4, $5)", v);
    }
  }

  const hymnCount = await db.select("SELECT COUNT(*) as count FROM hymns");
  if (hymnCount[0].count === 0) {
    const seedHymns = [
      ["A&M", 135, "Amazing Grace", "Amazing grace, how sweet the sound,\nThat saved a wretch like me.\n\n'Twas grace that taught my heart to fear,\nAnd grace my fears relieved."],
      ["SS&S", 22, "Great Is Thy Faithfulness", "Great is Thy faithfulness, O God my Father!\nThere is no shadow of turning with Thee.\n\nMorning by morning new mercies I see;\nAll I have needed Thy hand hath provided."],
    ];
    for (const h of seedHymns) {
      await db.execute("INSERT INTO hymns (hymnal, number, title, lyrics) VALUES ($1, $2, $3, $4)", h);
    }
  }

  const songCount = await db.select("SELECT COUNT(*) as count FROM songs");
  if (songCount[0].count === 0) {
    await db.execute("INSERT INTO songs (title, artist, lyrics) VALUES ($1, $2, $3)", [
      "Worship Chorus 1",
      "Congregation",
      "Here we are in Your presence,\nLifting up Your holy name.\n\nWe give You all the glory,\nForever You will reign.",
    ]);
  }

  const schedCount = await db.select("SELECT COUNT(*) as count FROM schedule");
  if (schedCount[0].count === 0) {
    const seedSched = [
      ["01. Welcome Countdown", "WELCOME", "Welcome to Today's Program", 1, JSON.stringify({ ...DEFAULT_STYLE, bg: "royal", color: "#fde047" })],
      ["02. Opening Hymn: Amazing Grace", "HYMN", "Amazing grace, how sweet the sound,\nThat saved a wretch like me.\n\n'Twas grace that taught my heart to fear,\nAnd grace my fears relieved.", 2, ""],
      ["03. Scripture Reading: Psalm 23", "PSALM 23:1 (KJV)", "The Lord is my shepherd; I shall not want.", 3, ""],
      ["04. Main Presentation / Sermon", "MAIN SESSION", "WALKING IN FAITH", 4, ""],
    ];
    for (const s of seedSched) {
      await db.execute("INSERT INTO schedule (title, subtitle, text, sort_order, style) VALUES ($1, $2, $3, $4, $5)", s);
    }
  }

  await populateBibleVersions();
  await populateBibleBooks();
  await populateHymnals();
  await renderSchedule();
  await renderLibrary();
  await scanLocalBiblesFolder();
}

// --- Schedule (SQLite-backed with Edit + Delete) ---
async function renderSchedule() {
  if (!db || !scheduleList) return;
  const rows = await db.select("SELECT id, title, subtitle, text, style FROM schedule ORDER BY sort_order ASC, id ASC");
  scheduleList.innerHTML = "";

  rows.forEach((item, idx) => {
    const itemStyle = parseStyle(item.style);
    const li = document.createElement("li");

    const titleSpan = document.createElement("span");
    titleSpan.textContent = item.title;
    titleSpan.style.flex = "1";

    const actions = document.createElement("span");
    actions.className = "row-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "sched-edit";
    editBtn.title = "Edit slide";
    editBtn.textContent = "✎";
    editBtn.onclick = (e) => {
      e.stopPropagation();
      openModal({
        type: "schedule",
        id: item.id,
        heading: "EDIT SCHEDULE ITEM",
        title: item.title,
        sub: item.subtitle || "",
        text: item.text,
        style: itemStyle,
        subPlaceholder: "Label / Subtitle",
      });
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "sched-del";
    delBtn.title = "Remove item";
    delBtn.textContent = "×";
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      await db.execute("DELETE FROM schedule WHERE id = $1", [item.id]);
      await renderSchedule();
    };

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    li.appendChild(titleSpan);
    li.appendChild(actions);

    li.onclick = () => {
      scheduleList.querySelectorAll("li").forEach((el) => el.classList.remove("active"));
      li.classList.add("active");
      showSlides(item.subtitle || item.title, item.text, itemStyle, false);
      const next = rows[idx + 1];
      if (confNext && currentSlides.length <= 1) {
        confNext.textContent = next ? `Next: ${next.title}` : "Next: End of Program";
      }
    };

    li.ondblclick = () => {
      showSlides(item.subtitle || item.title, item.text, itemStyle, true);
    };

    scheduleList.appendChild(li);
  });
}

// --- Bible Versions & Book / Chapter / Verse Comboboxes ---
async function populateBibleVersions() {
  if (!db || !versionSelect) return;
  const current = versionSelect.value || "ALL";
  const bibles = await db.select("SELECT code, name FROM bibles ORDER BY code ASC");
  versionSelect.innerHTML = `<option value="ALL">All Versions</option>`;
  bibles.forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b.code;
    opt.textContent = `${b.code} — ${b.name}`;
    versionSelect.appendChild(opt);
  });
  versionSelect.value = bibles.some((b) => b.code === current) ? current : "ALL";
}

async function populateHymnals() {
  if (!db || !hymnalSelect) return;
  const current = hymnalSelect.value || "ALL";
  const rows = await db.select("SELECT DISTINCT hymnal FROM hymns ORDER BY hymnal ASC");
  hymnalSelect.innerHTML = `<option value="ALL">All Hymnals</option>`;
  rows.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r.hymnal;
    opt.textContent = r.hymnal;
    hymnalSelect.appendChild(opt);
  });
  hymnalSelect.value = rows.some((r) => r.hymnal === current) ? current : "ALL";
}

function hideAllCombos() {
  if (bookSuggestions) bookSuggestions.hidden = true;
  if (chapterSuggestions) chapterSuggestions.hidden = true;
  if (verseSuggestions) verseSuggestions.hidden = true;
}

function renderComboList(listEl, items, query, onPick, activeIdx = 0) {
  if (!listEl) return -1;
  const q = String(query || "").trim().toLowerCase();
  const matches = q
    ? items.filter((item) => String(item).toLowerCase().startsWith(q))
    : items;

  listEl.innerHTML = "";
  if (!matches.length) {
    listEl.hidden = true;
    return -1;
  }

  const safeIdx = Math.max(0, Math.min(activeIdx, matches.length - 1));
  matches.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = "combo-item" + (idx === safeIdx ? " active" : "");
    div.textContent = String(item);
    div.onmousedown = (e) => {
      e.preventDefault();
      onPick(String(item));
    };
    listEl.appendChild(div);
  });
  listEl.hidden = false;
  const activeEl = listEl.children[safeIdx];
  if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  return safeIdx;
}

function getHighlightedComboValue(listEl, fallbackList, query) {
  const active = listEl?.querySelector(".combo-item.active");
  if (active) return active.textContent;
  const q = String(query || "").trim().toLowerCase();
  const match = fallbackList.find((item) => String(item).toLowerCase().startsWith(q));
  return match !== undefined ? String(match) : "";
}

async function populateBibleBooks() {
  if (!db || !bookSelect) return;
  const version = versionSelect ? versionSelect.value : "ALL";
  const rows =
    version !== "ALL"
      ? await db.select("SELECT DISTINCT book FROM verses WHERE bible_code = $1 ORDER BY id ASC", [version])
      : await db.select("SELECT DISTINCT book FROM verses ORDER BY id ASC");

  bibleBooks = rows.map((r) => r.book);
  if (!bibleBooks.includes(bookSelect.value)) {
    bookSelect.value = bibleBooks[0] || "";
  }
  await populateBibleChapters();
}

async function populateBibleChapters() {
  if (!db || !chapterSelect || !bookSelect?.value) {
    bibleChapters = [];
    bibleVerses = [];
    if (chapterSelect) chapterSelect.value = "";
    if (verseSelect) verseSelect.value = "";
    return;
  }
  const version = versionSelect ? versionSelect.value : "ALL";
  const book = bookSelect.value;
  const rows =
    version !== "ALL"
      ? await db.select(
          "SELECT DISTINCT chapter FROM verses WHERE bible_code = $1 AND book = $2 ORDER BY chapter ASC",
          [version, book]
        )
      : await db.select(
          "SELECT DISTINCT chapter FROM verses WHERE book = $1 ORDER BY chapter ASC",
          [book]
        );

  bibleChapters = rows.map((r) => String(r.chapter));
  if (!bibleChapters.includes(chapterSelect.value)) {
    chapterSelect.value = bibleChapters[0] || "";
  }
  await populateBibleVerses();
}

async function populateBibleVerses() {
  if (!db || !verseSelect || !bookSelect?.value || !chapterSelect?.value) {
    bibleVerses = [];
    if (verseSelect) verseSelect.value = "";
    return;
  }
  const version = versionSelect ? versionSelect.value : "ALL";
  const book = bookSelect.value;
  const chapter = parseInt(chapterSelect.value, 10);
  if (Number.isNaN(chapter)) return;

  const rows =
    version !== "ALL"
      ? await db.select(
          "SELECT DISTINCT verse FROM verses WHERE bible_code = $1 AND book = $2 AND chapter = $3 ORDER BY verse ASC",
          [version, book, chapter]
        )
      : await db.select(
          "SELECT DISTINCT verse FROM verses WHERE book = $1 AND chapter = $2 ORDER BY verse ASC",
          [book, chapter]
        );

  bibleVerses = rows.map((r) => String(r.verse));
  if (!bibleVerses.includes(verseSelect.value)) {
    verseSelect.value = bibleVerses[0] || "";
  }
}

function highlightSelectedVerse(verseNum) {
  if (!libraryList) return;
  libraryList.querySelectorAll("li").forEach((el) => {
    const isMatch = el.dataset.verse === String(verseNum);
    el.classList.toggle("active", isMatch);
    if (isMatch) el.scrollIntoView({ block: "nearest" });
  });
}

async function goLiveSelectedVerse() {
  if (!db || !bookSelect?.value || !chapterSelect?.value || !verseSelect?.value) return;
  const version = versionSelect ? versionSelect.value : "ALL";
  const book = bookSelect.value;
  const chapter = parseInt(chapterSelect.value, 10);
  const verse = parseInt(verseSelect.value, 10);

  const rows =
    version !== "ALL"
      ? await db.select(
          "SELECT (book || ' ' || chapter || ':' || verse || ' (' || bible_code || ')') AS display_title, text FROM verses WHERE bible_code = $1 AND book = $2 AND chapter = $3 AND verse = $4 LIMIT 1",
          [version, book, chapter, verse]
        )
      : await db.select(
          "SELECT (book || ' ' || chapter || ':' || verse || ' (' || bible_code || ')') AS display_title, text FROM verses WHERE book = $1 AND chapter = $2 AND verse = $3 LIMIT 1",
          [book, chapter, verse]
        );

  if (rows.length > 0) {
    clearSlides();
    setPreview(rows[0].display_title, rows[0].text, DEFAULT_STYLE);
    sendToLive();
    highlightSelectedVerse(verse);
  }
}

// --- Render Library (Bibles / Hymns / Songs) ---
async function renderLibrary() {
  if (!db) return;
  const rawQuery = librarySearch.value.trim();
  const q = `%${rawQuery}%`;
  const qStart = `${rawQuery}%`;
  const version = versionSelect ? versionSelect.value : "ALL";
  libraryList.innerHTML = "";

  let rows = [];
  if (activeTab === "bibles") {
    if (versionSelect) versionSelect.hidden = false;
    if (bibleNav) bibleNav.hidden = false;
    if (hymnNav) hymnNav.hidden = true;
    if (librarySearch) librarySearch.hidden = true;

    if (bookSelect?.value && chapterSelect?.value) {
      const book = bookSelect.value;
      const chapter = parseInt(chapterSelect.value, 10);
      if (!Number.isNaN(chapter)) {
        rows =
          version !== "ALL"
            ? await db.select(
                "SELECT id, verse, (book || ' ' || chapter || ':' || verse || ' (' || bible_code || ')') AS display_title, text, '' AS style FROM verses WHERE bible_code = $1 AND book = $2 AND chapter = $3 ORDER BY verse ASC",
                [version, book, chapter]
              )
            : await db.select(
                "SELECT id, verse, (book || ' ' || chapter || ':' || verse || ' (' || bible_code || ')') AS display_title, text, '' AS style FROM verses WHERE book = $1 AND chapter = $2 ORDER BY verse ASC",
                [book, chapter]
              );
      }
    }
  } else if (activeTab === "hymns") {
    if (versionSelect) versionSelect.hidden = true;
    if (bibleNav) bibleNav.hidden = true;
    if (hymnNav) hymnNav.hidden = false;
    if (librarySearch) librarySearch.hidden = false;
    const selectedHymnal = hymnalSelect ? hymnalSelect.value : "ALL";

    if (selectedHymnal !== "ALL") {
      rows = await db.select(
        `SELECT id, hymnal, number, title,
          (title || ' (' || hymnal || CASE WHEN number IS NOT NULL THEN ' #' || number ELSE '' END || ')') AS display_title,
          lyrics AS text, style
         FROM hymns
         WHERE hymnal = $1 AND (title LIKE $2 OR lyrics LIKE $2 OR CAST(number AS TEXT) LIKE $2)
         ORDER BY
           CASE
             WHEN $3 = '' THEN 0
             WHEN LOWER(title) = LOWER($3) THEN 0
             WHEN CAST(number AS TEXT) = $3 THEN 0
             WHEN LOWER(title) LIKE LOWER($4) THEN 1
             WHEN LOWER(title) LIKE LOWER($2) THEN 2
             ELSE 3
           END,
           number ASC, title ASC
         LIMIT 200`,
        [selectedHymnal, q, rawQuery, qStart]
      );
    } else {
      rows = await db.select(
        `SELECT id, hymnal, number, title,
          (title || ' (' || hymnal || CASE WHEN number IS NOT NULL THEN ' #' || number ELSE '' END || ')') AS display_title,
          lyrics AS text, style
         FROM hymns
         WHERE title LIKE $1 OR lyrics LIKE $1 OR hymnal LIKE $1 OR CAST(number AS TEXT) LIKE $1
         ORDER BY
           CASE
             WHEN $2 = '' THEN 0
             WHEN LOWER(title) = LOWER($2) THEN 0
             WHEN CAST(number AS TEXT) = $2 THEN 0
             WHEN LOWER(title) LIKE LOWER($3) THEN 1
             WHEN LOWER(title) LIKE LOWER($1) THEN 2
             ELSE 3
           END,
           hymnal ASC, number ASC, title ASC
         LIMIT 200`,
        [q, rawQuery, qStart]
      );
    }
  } else {
    if (versionSelect) versionSelect.hidden = true;
    if (bibleNav) bibleNav.hidden = true;
    if (hymnNav) hymnNav.hidden = true;
    if (librarySearch) librarySearch.hidden = false;
    rows = await db.select(
      `SELECT id, title, artist, title AS display_title, lyrics AS text, style
       FROM songs
       WHERE title LIKE $1 OR lyrics LIKE $1 OR artist LIKE $1
       ORDER BY
         CASE
           WHEN $2 = '' THEN 0
           WHEN LOWER(title) = LOWER($2) THEN 0
           WHEN LOWER(title) LIKE LOWER($3) THEN 1
           WHEN LOWER(title) LIKE LOWER($1) THEN 2
           WHEN LOWER(artist) LIKE LOWER($1) THEN 3
           ELSE 4
         END,
         title ASC
       LIMIT 50`,
      [q, rawQuery, qStart]
    );
  }

  rows.forEach((item) => {
    const itemStyle = parseStyle(item.style);
    const li = document.createElement("li");
    if (item.verse !== undefined) li.dataset.verse = String(item.verse);

    const titleSpan = document.createElement("span");
    titleSpan.textContent = item.display_title;
    titleSpan.style.flex = "1";
    li.appendChild(titleSpan);

    if (activeTab === "hymns" || activeTab === "songs") {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "sched-edit";
      editBtn.title = activeTab === "hymns" ? "Edit hymn" : "Edit song";
      editBtn.textContent = "✎";
      editBtn.onclick = (e) => {
        e.stopPropagation();
        if (activeTab === "hymns") {
          const hymnalLabel =
            item.number !== null && item.number !== undefined
              ? `${item.hymnal} #${item.number}`
              : item.hymnal;
          openModal({
            type: "hymns",
            id: item.id,
            heading: "EDIT HYMN",
            title: item.title,
            sub: hymnalLabel,
            text: item.text,
            style: itemStyle,
            subPlaceholder: "Hymnal & Number (e.g. A&M #135)",
          });
        } else {
          openModal({
            type: "songs",
            id: item.id,
            heading: "EDIT SONG",
            title: item.title,
            sub: item.artist || "",
            text: item.text,
            style: itemStyle,
            subPlaceholder: "Artist / Group",
          });
        }
      };
      li.appendChild(editBtn);
    }

    li.onclick = () => {
      document.querySelectorAll("#library-list li").forEach((el) => el.classList.remove("active"));
      li.classList.add("active");
      if (activeTab === "hymns" || activeTab === "songs") {
        showSlides(item.display_title, item.text, itemStyle, false);
      } else {
        clearSlides();
        setPreview(item.display_title, item.text, DEFAULT_STYLE);
        if (verseSelect && item.verse !== undefined) verseSelect.value = String(item.verse);
      }
    };
    li.ondblclick = () => {
      if (activeTab === "hymns" || activeTab === "songs") {
        showSlides(item.display_title, item.text, itemStyle, true);
      } else {
        clearSlides();
        setPreview(item.display_title, item.text, DEFAULT_STYLE);
        sendToLive();
      }
    };
    libraryList.appendChild(li);
  });
}

// --- Bible Importer (XML / JSON) ---
function parseBibleXML(xmlText, fallbackCode) {
  const cleanXML = String(xmlText || "").replace(/^\uFEFF/, "").trim();
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanXML, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Invalid XML file format.");

  const root = doc.documentElement;
  const code =
    (root.getAttribute("biblename") || root.getAttribute("code") || fallbackCode)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 12) || fallbackCode;
  const name = root.getAttribute("name") || root.getAttribute("biblename") || code;

  const verses = [];
  doc.querySelectorAll("BIBLEBOOK, book, b").forEach((bookNode) => {
    const bookName =
      bookNode.getAttribute("bname") ||
      bookNode.getAttribute("name") ||
      bookNode.getAttribute("n") ||
      bookNode.getAttribute("id") ||
      `Book ${bookNode.getAttribute("bnumber") || "?"}`;
    bookNode.querySelectorAll("CHAPTER, chapter, c").forEach((chapNode) => {
      const chapNum = parseInt(
        chapNode.getAttribute("cnumber") ||
          chapNode.getAttribute("number") ||
          chapNode.getAttribute("n") ||
          "1",
        10
      );
      chapNode.querySelectorAll("VERS, verse, v").forEach((vNode) => {
        const vNum = parseInt(
          vNode.getAttribute("vnumber") ||
            vNode.getAttribute("number") ||
            vNode.getAttribute("n") ||
            "1",
          10
        );
        const text = (vNode.textContent || "").trim();
        if (text) verses.push([code, bookName, chapNum, vNum, text]);
      });
    });
  });

  if (verses.length === 0) throw new Error("No verses found in XML.");
  return { code, name, verses };
}

function parseBibleJSON(jsonText, fallbackCode) {
  const cleanText = String(jsonText || "").replace(/^\uFEFF/, "");
  const data = JSON.parse(cleanText);
  const code = (data.code || fallbackCode).toUpperCase().slice(0, 12);
  const name = data.name || code;
  let verses = [];

  // Format 1: [{ abbrev, name, chapters: [[verse1, verse2, ...]] }]
  if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0]?.chapters)) {
    for (const book of data) {
      const bookName = String(book.name || book.abbrev || "Unknown").trim();
      if (!Array.isArray(book.chapters)) continue;
      book.chapters.forEach((chapter, cIdx) => {
        if (!Array.isArray(chapter)) return;
        chapter.forEach((text, vIdx) => {
          const cleanVerse = String(text || "").trim();
          if (cleanVerse.length > 0) {
            verses.push([code, bookName, cIdx + 1, vIdx + 1, cleanVerse]);
          }
        });
      });
    }
  } else {
    // Format 2: Flat array or { verses: [{ book, chapter, verse, text }] }
    const list = Array.isArray(data) ? data : data.verses || [];
    verses = list
      .map((v) => [
        code,
        v.book || v.book_name || "Unknown",
        parseInt(v.chapter || 1, 10),
        parseInt(v.verse || 1, 10),
        String(v.text || "").trim(),
      ])
      .filter((row) => row[4].length > 0);
  }

  if (verses.length === 0) throw new Error("No verses found in JSON.");
  return { code, name, verses };
}

async function importBibleIntoDB({ code, name, verses }) {
  await db.execute("INSERT OR IGNORE INTO bibles (code, name) VALUES ($1, $2)", [code, name]);
  const BATCH = 100;
  for (let i = 0; i < verses.length; i += BATCH) {
    const chunk = verses.slice(i, i + BATCH);
    const placeholders = chunk.map((_, idx) => { const b = idx * 5; return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`; }).join(", ");
    await db.execute(`INSERT INTO verses (bible_code, book, chapter, verse, text) VALUES ${placeholders}`, chunk.flat());
    showImportStatus(`Importing ${code}... ${Math.min(i + BATCH, verses.length)} / ${verses.length}`);
  }
}

async function importBibleFromRaw(raw, filename, skipIfExists = false) {
  const fallbackCode = filename.replace(/\.(xml|json)$/i, "").toUpperCase().slice(0, 12) || "CUSTOM";
  const parsed = filename.toLowerCase().endsWith(".xml")
    ? parseBibleXML(raw, fallbackCode)
    : parseBibleJSON(raw, fallbackCode);

  if (skipIfExists) {
    const existing = await db.select("SELECT COUNT(*) as count FROM verses WHERE bible_code = $1", [parsed.code]);
    if (existing[0].count > 0) return null;
  }

  await importBibleIntoDB(parsed);
  return parsed;
}

async function scanLocalBiblesFolder() {
  if (!db) return;
  try {
    const files = await invoke("list_bible_files");
    if (!files || files.length === 0) return;

    let importedCount = 0;
    for (const filename of files) {
      const raw = await invoke("read_bible_file", { filename });
      const res = await importBibleFromRaw(raw, filename, true);
      if (res) {
        importedCount++;
        showImportStatus(`Auto-indexed ${res.code} (${res.verses.length} verses) from Bibles folder.`);
      }
    }
    if (importedCount > 0) {
      await populateBibleVersions();
      await populateBibleBooks();
      await renderLibrary();
    }
  } catch (err) {
    console.error("Local Bibles folder scan error:", err);
  }
}

btnImportBible.onclick = () => bibleFileInput.click();
bibleFileInput.onchange = async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length || !db) return;
  try {
    let lastCode = null;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      showImportStatus(`(${i + 1}/${files.length}) Reading ${file.name}...`);
      const raw = await file.text();
      const parsed = await importBibleFromRaw(raw, file.name, false);
      if (parsed) {
        lastCode = parsed.code;
        showImportStatus(`Imported ${parsed.verses.length} verses into ${parsed.code}.`);
      }
    }
    await populateBibleVersions();
    if (lastCode) versionSelect.value = lastCode;
    await populateBibleBooks();
    activeTab = "bibles";
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === "bibles"));
    await renderLibrary();
  } catch (err) {
    showImportStatus(err.message || "Failed to import Bible file.", true);
  } finally {
    bibleFileInput.value = "";
  }
};

if (btnOpenBiblesFolder) {
  btnOpenBiblesFolder.onclick = async () => {
    try {
      const dir = await invoke("open_bibles_folder");
      showImportStatus(`Opened ${dir}`);
    } catch (err) {
      showImportStatus(err.message || "Could not open Bibles folder.", true);
    }
  };
}

if (btnDeleteBible) {
  btnDeleteBible.onclick = async () => {
    if (!db) return;
    const code = versionSelect.value;
    if (!code || code === "ALL") {
      showImportStatus("Select a specific Bible version to delete.", true);
      return;
    }
    if (!confirm(`Delete "${code}" and all its verses from KestGrid?`)) return;
    await db.execute("DELETE FROM verses WHERE bible_code = $1", [code]);
    await db.execute("DELETE FROM bibles WHERE code = $1", [code]);
    await populateBibleVersions();
    versionSelect.value = "ALL";
    await populateBibleBooks();
    await renderLibrary();
    showImportStatus(`Deleted Bible version ${code}.`);
  };
}

// --- Hymn Importer (JSON / TXT / OpenSong XML / Multi-Hymn XML) ---
function parseHymnsJSON(jsonText) {
  const data = JSON.parse(jsonText);
  const list = Array.isArray(data) ? data : data.hymns || [];
  const defaultHymnal = data.hymnal || "CUSTOM";
  const hymns = list
    .map((h) => [String(h.hymnal || defaultHymnal).trim(), h.number !== undefined && h.number !== null && h.number !== "" ? parseInt(h.number, 10) : null, String(h.title || "Untitled Hymn").trim(), String(h.lyrics || "").trim()])
    .filter((row) => row[3].length > 0);
  if (hymns.length === 0) throw new Error("No hymns found in JSON.");
  return hymns;
}

function parseHymnTXT(txtText, filename) {
  const title = filename.replace(/\.txt$/i, "").trim() || "Untitled Hymn";
  const lyrics = txtText.trim();
  if (!lyrics) throw new Error("Text file is empty.");
  return [["CUSTOM", null, title, lyrics]];
}

function parseHymnOpenSongXML(xmlText, filename) {
  const clean = String(xmlText || "").replace(/^\uFEFF/, "").trim();
  const doc = new DOMParser().parseFromString(clean, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error(`Invalid XML in ${filename}.`);

  const defaultHymnal = filename.replace(/\.xml$/i, "").replace(/[-_]+/g, " ").trim() || "CUSTOM";

  // Format 1: Bulk multi-hymn XML (<hymns><hymn>...<content>...</content></hymn></hymns>)
  const hymnNodes = Array.from(doc.querySelectorAll("hymn"));
  if (hymnNodes.length > 0) {
    const hymns = [];
    hymnNodes.forEach((node, idx) => {
      const rawContent = (
        node.querySelector("content, lyrics, text, body")?.textContent || ""
      )
        .replace(/\r\n/g, "\n")
        .trim();
      if (!rawContent) return;

      const titleTag = node.querySelector("title, name, heading, header")?.textContent?.trim();
      const firstLine = rawContent.split("\n").find((l) => l.trim().length > 0)?.trim() || "";
      const title = titleTag || firstLine.slice(0, 60) || `Hymn ${idx + 1}`;

      const numRaw = (
        node.querySelector("number, no, num, hymn_number, id")?.textContent ||
        node.getAttribute("number") ||
        node.getAttribute("id") ||
        ""
      ).trim();
      const numParsed = parseInt(numRaw, 10);
      const num = Number.isNaN(numParsed) ? null : numParsed;

      const hymnal =
        node.querySelector("hymnal, category, collection, book")?.textContent?.trim() ||
        defaultHymnal;

      hymns.push([hymnal, num, title, rawContent]);
    });

    if (hymns.length === 0) throw new Error(`No hymn content found in ${filename}.`);
    return hymns;
  }

  // Format 2: Single OpenSong XML (<song><title>...</title><lyrics>...</lyrics></song>)
  const title = (doc.querySelector("title")?.textContent || defaultHymnal).trim();
  const hymnal = (
    doc.querySelector("user1")?.textContent ||
    (doc.querySelector("hymn_number")?.textContent ? "HYMNAL" : "OPENSONG")
  ).trim();
  const numRaw = doc.querySelector("hymn_number")?.textContent?.trim();
  const num = numRaw ? parseInt(numRaw, 10) : null;
  const rawLyrics = (doc.querySelector("lyrics")?.textContent || "").trim();
  // Convert OpenSong [V1], [C], [B] section headers into blank-line separated stanzas
  const lyrics = rawLyrics
    .replace(/\[(V\d*|C\d*|B\d*|P\d*|T\d*)\]/gi, (_, tag) => {
      const label = tag.toUpperCase().startsWith("C")
        ? "Chorus"
        : tag.toUpperCase().startsWith("B")
        ? "Bridge"
        : `Verse ${tag.slice(1) || "1"}`;
      return `\n\n${label}\n`;
    })
    .replace(/^\n+/, "")
    .trim();
  if (!lyrics) throw new Error(`No lyrics found in ${filename}.`);
  return [[hymnal, Number.isNaN(num) ? null : num, title, lyrics]];
}

async function importHymnsIntoDB(hymns) {
  const BATCH = 100;
  for (let i = 0; i < hymns.length; i += BATCH) {
    const chunk = hymns.slice(i, i + BATCH);
    const placeholders = chunk.map((_, idx) => { const b = idx * 4; return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4})`; }).join(", ");
    await db.execute(`INSERT INTO hymns (hymnal, number, title, lyrics) VALUES ${placeholders}`, chunk.flat());
    showImportStatus(`Importing hymns... ${Math.min(i + BATCH, hymns.length)} / ${hymns.length}`);
  }
}

btnImportHymn.onclick = () => hymnFileInput.click();
hymnFileInput.onchange = async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length || !db) return;
  try {
    let totalImported = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      showImportStatus(`(${i + 1}/${files.length}) Reading ${file.name}...`);
      const raw = await file.text();
      const lower = file.name.toLowerCase();
      const parsed = lower.endsWith(".json")
        ? parseHymnsJSON(raw)
        : lower.endsWith(".xml")
        ? parseHymnOpenSongXML(raw, file.name)
        : parseHymnTXT(raw, file.name);
      await importHymnsIntoDB(parsed);
      totalImported += parsed.length;
    }
    await populateHymnals();
    activeTab = "hymns";
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === "hymns"));
    await renderLibrary();
    showImportStatus(`Imported ${totalImported} hymn(s).`);
  } catch (err) {
    showImportStatus(err.message || "Failed to import hymn file.", true);
  } finally {
    hymnFileInput.value = "";
  }
};

if (hymnalSelect) hymnalSelect.onchange = () => renderLibrary();

if (btnNewHymn) {
  btnNewHymn.onclick = () =>
    openModal({
      type: "hymns",
      id: null,
      heading: "NEW HYMN",
      title: "",
      sub: hymnalSelect && hymnalSelect.value !== "ALL" ? `${hymnalSelect.value} #` : "A&M #",
      text: "",
      style: DEFAULT_STYLE,
      subPlaceholder: "Hymnal & Number (e.g. A&M #135, Catholic #42)",
    });
}

if (btnDeleteHymnal) {
  btnDeleteHymnal.onclick = async () => {
    if (!db || !hymnalSelect) return;
    const h = hymnalSelect.value;
    if (!h || h === "ALL") {
      showImportStatus("Select a specific hymnal to delete.", true);
      return;
    }
    if (!confirm(`Delete all hymns in "${h}" from KestGrid?`)) return;
    await db.execute("DELETE FROM hymns WHERE hymnal = $1", [h]);
    await populateHymnals();
    hymnalSelect.value = "ALL";
    await renderLibrary();
    showImportStatus(`Deleted hymnal ${h}.`);
  };
}

// --- Bible Combobox Listeners (Type + Dropdown + Tab Flow + Enter Live) ---
versionSelect.onchange = async () => {
  await populateBibleBooks();
  await renderLibrary();
};

async function selectBook(val, moveToChapter = true) {
  bookSelect.value = val;
  bookSuggestions.hidden = true;
  await populateBibleChapters();
  await renderLibrary();
  if (moveToChapter) {
    chapterSelect.focus();
    chapterSelect.select();
  }
}

async function selectChapter(val, moveToVerse = true) {
  chapterSelect.value = val;
  chapterSuggestions.hidden = true;
  await populateBibleVerses();
  await renderLibrary();
  if (moveToVerse) {
    verseSelect.focus();
    verseSelect.select();
  }
}

function selectVerse(val, goLive = false) {
  verseSelect.value = val;
  verseSuggestions.hidden = true;
  highlightSelectedVerse(val);
  if (goLive) goLiveSelectedVerse();
}

function bindComboKeys(inputEl, listEl, getItems, onSelect, onEnter) {
  let activeIdx = 0;

  inputEl.addEventListener("focus", () => {
    inputEl.select();
    activeIdx = renderComboList(listEl, getItems(), "", (v) => onSelect(v, true), 0);
  });

  inputEl.addEventListener("input", () => {
    activeIdx = renderComboList(listEl, getItems(), inputEl.value, (v) => onSelect(v, true), 0);
  });

  inputEl.addEventListener("keydown", async (e) => {
    const items = Array.from(listEl.querySelectorAll(".combo-item"));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (listEl.hidden) {
        activeIdx = renderComboList(listEl, getItems(), inputEl.value, (v) => onSelect(v, true), 0);
      } else if (items.length) {
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
        items[activeIdx].scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) {
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
        items[activeIdx].scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "Tab" && !e.shiftKey) {
      const picked = getHighlightedComboValue(listEl, getItems(), inputEl.value);
      if (picked) {
        e.preventDefault();
        await onSelect(picked, true);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = getHighlightedComboValue(listEl, getItems(), inputEl.value) || inputEl.value.trim();
      if (picked) await onEnter(picked);
    } else if (e.key === "Escape") {
      listEl.hidden = true;
    }
  });
}

bindComboKeys(
  bookSelect,
  bookSuggestions,
  () => bibleBooks,
  (val) => selectBook(val, true),
  (val) => selectBook(val, true)
);

bindComboKeys(
  chapterSelect,
  chapterSuggestions,
  () => bibleChapters,
  (val) => selectChapter(val, true),
  (val) => selectChapter(val, true)
);

bindComboKeys(
  verseSelect,
  verseSuggestions,
  () => bibleVerses,
  (val) => selectVerse(val, false),
  (val) => selectVerse(val, true)
);

document.querySelectorAll(".combo-arrow").forEach((btn) => {
  btn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const target = document.getElementById(btn.dataset.for);
    if (!target) return;
    target.focus();
    const listMap = {
      "bible-book-select": [bookSuggestions, bibleBooks, (v) => selectBook(v, true)],
      "bible-chapter-select": [chapterSuggestions, bibleChapters, (v) => selectChapter(v, true)],
      "bible-verse-select": [verseSuggestions, bibleVerses, (v) => selectVerse(v, true)],
    };
    const [listEl, items, onPick] = listMap[btn.dataset.for];
    if (listEl.hidden) {
      renderComboList(listEl, items, "", onPick, 0);
    } else {
      listEl.hidden = true;
    }
  });
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".combo-wrap")) hideAllCombos();
});

// --- Tabs & Search ---
document.querySelectorAll(".tab").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeTab = btn.dataset.tab;
    hideAllCombos();
    renderLibrary();
  };
});

librarySearch.addEventListener("input", renderLibrary);

// --- Live Controls ---
btnTakeLive.onclick = () => sendToLive();
btnLogo.onclick = showLogoLive;
btnClear.onclick = clearLiveText;
btnBlack.onclick = blackoutLive;

document.addEventListener("keydown", (e) => {
  const tag = e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable) return;
  if (!scheduleModal.hidden) {
    if (e.key === "Escape") closeSchedModal();
    return;
  }

  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
    if (currentSlides.length > 0 && currentSlideIndex < currentSlides.length - 1) {
      e.preventDefault();
      selectSlideAt(currentSlideIndex + 1, true);
    }
  } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
    if (currentSlides.length > 0 && currentSlideIndex > 0) {
      e.preventDefault();
      selectSlideAt(currentSlideIndex - 1, true);
    }
  } else if (e.key === " ") {
    e.preventDefault();
    sendToLive();
  } else if (e.key.toLowerCase() === "c") {
    clearLiveText();
  } else if (e.key.toLowerCase() === "b") {
    blackoutLive();
  }
});

// --- Local Files & Scenes ---
document.getElementById("btn-open-file").onclick = () => document.getElementById("file-input").click();
document.getElementById("file-input").onchange = (e) => {
  const localList = document.getElementById("local-files-list");
  Array.from(e.target.files).forEach((file) => {
    const li = document.createElement("li");
    li.textContent = file.name;
    li.onclick = () => {
      document.querySelectorAll("#local-files-list li").forEach((el) => el.classList.remove("active"));
      li.classList.add("active");
      clearSlides();
      setPreview("LOCAL FILE", file.name, DEFAULT_STYLE);
    };
    li.ondblclick = () => {
      clearSlides();
      setPreview("LOCAL FILE", file.name, DEFAULT_STYLE);
      sendToLive();
    };
    localList.appendChild(li);
  });
};

document.querySelectorAll(".scene").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".scene").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  };
});

// --- Resizable Columns & Rows ---
function initResizers() {
  document.querySelectorAll(".resizer-v, .resizer-h").forEach((handle) => {
    const isVertical = handle.classList.contains("resizer-v");
    const prevEl = document.getElementById(handle.dataset.prev);
    const nextEl = document.getElementById(handle.dataset.next);
    if (!prevEl || !nextEl) return;

    handle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      handle.classList.add("dragging");
      const startPos = isVertical ? e.clientX : e.clientY;
      const prevStart = isVertical
        ? prevEl.getBoundingClientRect().width
        : prevEl.getBoundingClientRect().height;
      const nextStart = isVertical
        ? nextEl.getBoundingClientRect().width
        : nextEl.getBoundingClientRect().height;
      const minSize = isVertical ? 200 : 75;

      const onMove = (ev) => {
        const delta = (isVertical ? ev.clientX : ev.clientY) - startPos;
        const newPrev = Math.max(minSize, prevStart + delta);
        const newNext = Math.max(minSize, nextStart - delta);
        if (newPrev >= minSize && newNext >= minSize) {
          prevEl.style.flex = `0 0 ${newPrev}px`;
          nextEl.style.flex = `0 0 ${newNext}px`;
        }
      };

      const onUp = () => {
        handle.classList.remove("dragging");
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  });
}
initResizers();

// --- Boot ---
initDatabase().catch((err) => console.error("SQLite init failed:", err));