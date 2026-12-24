// 一键立绘生成器 · Sprite Studio v1.2.0 前端核心逻辑（兼容安卓/华为旧版 Chrome 内核）
(() => {
  const $ = (id) => document.getElementById(id);

  function safeStorageGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) || '' : '';
    } catch (e) {
      return '';
    }
  }
  function safeStorageSet(key, val) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, val);
    } catch (e) {}
  }
  function safeStorageRemove(key) {
    try {
      if (window.localStorage) window.localStorage.removeItem(key);
    } catch (e) {}
  }

  // ========= 全局状态 =========
  const state = {
    presets: [],
    styleMode: 'preset', // 'preset' | 'custom' | 'same'
    selectedPresetId: 'watercolor',
    charImageOriginal: null,
    charImageDataUrl: null,
    styleImageDataUrl: null,
    detectedItems: [], // [{ label, type, keep }]
    unlockEyeForExpression: false,
    currentResultDataUrl: null,
    currentResultMeta: null,
    currentBgMode: 'checker',
    assetTab: 'outputs',
    // 场景拖拽预览状态
    spriteOffset: { x: 0, y: 0 },
    spriteScale: 85,
    draggingSprite: false,
    dragStart: { x: 0, y: 0 },
    // 绑定的本地保存目录句柄（File System Access API）
    boundDirHandle: null,
    // 认证设置（绝不在前端硬编码真实口令，防外人白嫖！）
    inviteCode: safeStorageGet('sprite_invite_code'),
    userApiKey: safeStorageGet('sprite_user_api_key'),
    requiresInviteCode: false,
    // 标记动作是否刚被 AI 扩写（防止点「并行解析」误覆盖已扩写的动作！）
    actionWasExpanded: false,
    // 镜头朝向快选（v1.2.2）
    cameraAngle: 'auto'
  };

  // ========= IndexedDB 本地工作台资产库（含持久化保存目录句柄，零服务器开销） =========
  const DB_NAME = 'SpriteStudioDB_v1';
  const STORES = ['outputs', 'characters', 'styles', 'meta'];
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        STORES.forEach((s) => {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function dbGet(storeName, id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(storeName, record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbGetAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => {
        const rows = req.result || [];
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function dbDelete(storeName, id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ========= 通用工具 =========
  let toastTimer = null;
  function showToast(msg, duration = 3000) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  let loadingInterval = null;
  let activeBtnRestore = null;
  function setLoading(show, text = '正在处理…', withTimer = false, targetBtn = null) {
    clearInterval(loadingInterval);
    if (activeBtnRestore) {
      activeBtnRestore();
      activeBtnRestore = null;
    }

    $('loadingText').textContent = text;
    if (show && targetBtn) {
      const origText = targetBtn.textContent;
      activeBtnRestore = () => {
        targetBtn.textContent = origText;
      };
      targetBtn.textContent = `⏳ ${text}`;
    }

    if (show && withTimer) {
      const start = Date.now();
      loadingInterval = setInterval(() => {
        const sec = Math.floor((Date.now() - start) / 1000);
        const timed = `${text}（已耗时 ${sec}s）`;
        $('loadingText').textContent = timed;
        if (targetBtn) targetBtn.textContent = `⏳ ${timed}`;
      }, 1000);
    }
    $('stageLoading').classList.toggle('hidden', !show);
    $('analyzeBtn').disabled = show;
    $('generateBtn').disabled = show;
    $('expandActionBtn').disabled = show;
    $('rerollBtn').disabled = show || !state.currentResultDataUrl;
  }

  function showInlineError(elId, msg) {
    const el = $(elId);
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = `❌ ${msg}`;
    el.classList.remove('hidden');
  }

  function formatFriendlyError(err) {
    const raw = (err && err.message) || String(err || '未知错误');
    if (/524/.test(raw)) {
      return '云端响应超时 (524)：多图上传或大模型高峰排队耗时偏长，请直接重试一次（生成期间请保持手机屏幕在前台）。';
    }
    if (/Failed to fetch|Load failed|NetworkError/i.test(raw)) {
      return '网络连接中断：可能是手机切屏/锁屏或网络波动导致连接被系统中断，请保持页面在前台后重试。';
    }
    if (/401|口令/.test(raw)) {
      return `${raw}（请点击右上角「🔑 口令 / API 设置」输入试用口令）`;
    }
    return raw;
  }

  function ensureAuthReady() {
    if (state.requiresInviteCode && !state.inviteCode && !state.userApiKey) {
      $('inviteCodeInput').value = '';
      $('userApiKeyInput').value = '';
      $('settingsModal').classList.remove('hidden');
      showToast('🔒 首次使用请先输入试用口令（或填自己的 API Key）', 4000);
      return false;
    }
    return true;
  }

  // 将上传图片规范压缩（最长边 <= 1080px，大幅加速移动端上传、降低 524 超时率）
  function fileToResizedDataUrl(file, maxEdge = 1080) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片格式无法解析'));
        img.onload = () => {
          let { width, height } = img;
          const scale = Math.min(1, maxEdge / Math.max(width, height));
          const w = Math.round(width * scale);
          const h = Math.round(height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = file.type === 'image/png';
          resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function dataUrlToBlob(dataUrl) {
    const [header, b64] = dataUrl.split(',');
    const mime = (header.match(/data:(.*?);/) || [])[1] || 'image/png';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function makeFilename() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    return `sprite_${stamp}.png`;
  }

  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...body,
        inviteCode: state.inviteCode,
        userApiKey: state.userApiKey
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  // ========= 初始化健康检查与画风库 =========
  async function initHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      state.presets = data.presets || [];
      renderPresets();
      applyPresetToEditor(state.selectedPresetId);

      const badge = $('statusBadge');
      state.requiresInviteCode = Boolean(data.requiresInviteCode);
      badge.classList.remove('ok');
      if (state.userApiKey) {
        badge.textContent = '🟢 已连接（自定义 API Key）';
        badge.classList.add('ok');
      } else if (data.hasServerKey && (!data.requiresInviteCode || state.inviteCode)) {
        badge.textContent = `🟢 服务就绪 · ${data.seedreamModel}`;
        badge.classList.add('ok');
      } else if (data.hasServerKey && data.requiresInviteCode) {
        badge.textContent = '🔒 请输入试用口令解锁';
      } else {
        badge.textContent = '⚠️ 请在设置填入 API Key';
      }
    } catch (e) {
      $('statusBadge').textContent = '🔴 服务未连接（点此或右上角设置重试）';
    }
  }

  function renderPresets() {
    const wrap = $('presetStylePane');
    wrap.innerHTML = '';
    state.presets.forEach((p) => {
      const card = document.createElement('div');
      card.className = `preset-card ${p.id === state.selectedPresetId ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="preset-head">
          <span class="preset-name">${p.name}</span>
          <span class="preset-badge">${p.badge}</span>
        </div>
        <div class="preset-desc">${p.desc}</div>
      `;
      card.addEventListener('click', () => {
        state.selectedPresetId = p.id;
        renderPresets();
        applyPresetToEditor(p.id);
      });
      wrap.appendChild(card);
    });
  }

  function applyPresetToEditor(presetId) {
    const p = state.presets.find((x) => x.id === presetId);
    if (!p) return;
    $('stylePromptInput').value = p.style_prompt;
    $('negStyleInput').value = p.negative_style;
  }

  // ========= 图片上传与粘贴 =========
  function setCharImage(dataUrl, keepOriginal = true) {
    if (keepOriginal) state.charImageOriginal = dataUrl;
    state.charImageDataUrl = dataUrl;
    $('charPreview').src = dataUrl;
    $('charPreview').classList.remove('hidden');
    $('charPlaceholder').classList.add('hidden');
    $('cropCharBtn').disabled = false;
    $('clearCharBtn').disabled = false;
  }

  function clearCharImage() {
    state.charImageOriginal = null;
    state.charImageDataUrl = null;
    $('charPreview').classList.add('hidden');
    $('charPlaceholder').classList.remove('hidden');
    $('cropCharBtn').disabled = true;
    $('clearCharBtn').disabled = true;
    $('charFileInput').value = '';
  }

  function setStyleImage(dataUrl) {
    state.styleImageDataUrl = dataUrl;
    $('stylePreview').src = dataUrl;
    $('stylePreview').classList.remove('hidden');
    $('stylePlaceholder').classList.add('hidden');
  }

  function setupDropzone(zoneEl, inputEl, onFile) {
    zoneEl.addEventListener('click', () => inputEl.click());
    inputEl.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) await onFile(f);
    });
    zoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      zoneEl.classList.add('dragover');
    });
    zoneEl.addEventListener('dragleave', () => zoneEl.classList.remove('dragover'));
    zoneEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      zoneEl.classList.remove('dragover');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && f.type.startsWith('image/')) await onFile(f);
    });
  }

  // 全局粘贴图片自动填进角色原图（若当前不在输入框里）
  window.addEventListener('paste', async (e) => {
    const items = (e.clipboardData && e.clipboardData.items) || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) {
          const dataUrl = await fileToResizedDataUrl(f);
          setCharImage(dataUrl, true);
          showToast('✅ 已粘贴角色原图！');
          break;
        }
      }
    }
  });

  // ========= 前端单人裁剪框（0 算力解决双人合影） =========
  let cropImgObj = null;
  let cropRect = null;
  let cropDragging = false;
  let cropStart = { x: 0, y: 0 };

  function openCropModal() {
    if (!state.charImageOriginal) return;
    $('cropModal').classList.remove('hidden');
    const canvas = $('cropCanvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      cropImgObj = img;
      const maxW = 580;
      const maxH = 440;
      const scale = Math.min(1, maxW / img.width, maxH / img.height);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      cropRect = null;
      drawCropCanvas();
    };
    img.src = state.charImageOriginal;
  }

  function drawCropCanvas() {
    const canvas = $('cropCanvas');
    const ctx = canvas.getContext('2d');
    if (!cropImgObj) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(cropImgObj, 0, 0, canvas.width, canvas.height);
    if (cropRect && cropRect.w > 10 && cropRect.h > 10) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.clip();
      ctx.drawImage(cropImgObj, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
    }
  }

  function bindCropEvents() {
    const canvas = $('cropCanvas');
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height
      };
    };
    canvas.addEventListener('mousedown', (e) => {
      cropDragging = true;
      cropStart = getPos(e);
      cropRect = { x: cropStart.x, y: cropStart.y, w: 0, h: 0 };
    });
    window.addEventListener('mousemove', (e) => {
      if (!cropDragging) return;
      const p = getPos(e);
      cropRect = {
        x: Math.min(cropStart.x, p.x),
        y: Math.min(cropStart.y, p.y),
        w: Math.abs(p.x - cropStart.x),
        h: Math.abs(p.y - cropStart.y)
      };
      drawCropCanvas();
    });
    window.addEventListener('mouseup', () => {
      cropDragging = false;
    });

    $('resetCropBtn').addEventListener('click', () => {
      cropRect = null;
      drawCropCanvas();
      setCharImage(state.charImageOriginal, false);
      showToast('已恢复原始角色图');
    });

    $('confirmCropBtn').addEventListener('click', () => {
      if (!cropImgObj) return;
      if (!cropRect || cropRect.w < 16 || cropRect.h < 16) {
        $('cropModal').classList.add('hidden');
        return;
      }
      const scaleX = cropImgObj.width / canvas.width;
      const scaleY = cropImgObj.height / canvas.height;
      const sx = Math.round(cropRect.x * scaleX);
      const sy = Math.round(cropRect.y * scaleY);
      const sw = Math.round(cropRect.w * scaleX);
      const sh = Math.round(cropRect.h * scaleY);

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(cropImgObj, sx, sy, sw, sh, 0, 0, sw, sh);
      setCharImage(out.toDataURL('image/png'), false);
      $('cropModal').classList.add('hidden');
      showToast('✂️ 单人主体裁剪完成！');
    });
  }

  // ========= 非阻断式软冲突检测：瞳色锚点 vs 夸张眼部颜艺（v1.1） =========
  const EYE_EXPR_REGEX = /(半月眼|趣眼|白眼|翻白眼|豆豆眼|星星眼|蚊香眼|爱心眼|死鱼眼|闭眼|紧闭双眼|眯眼|眯成缝|瞪眼|漫画眼|颜艺|><|＞＜|T_T|QwQ)/;
  const EYE_LOCK_REGEX = /(蓝|红|紫|金|绿|粉|黄|棕|黑|白|银|灰|琥珀|宝石|异色)[^，,；;。]{0,6}(眼|瞳|双眸|眼眸)/;

  function checkEyePromptConflict() {
    const anchor = $('charAnchorInput').value || '';
    const action = ($('actionPromptInput').value || '') + ' ' + ($('extraPromptInput').value || '');
    const exprMatch = action.match(EYE_EXPR_REGEX);
    const lockMatch = anchor.match(EYE_LOCK_REGEX);
    const banner = $('eyeConflictBanner');
    const textEl = $('eyeConflictText');
    const btn = $('toggleEyeUnlockBtn');

    if (exprMatch && lockMatch) {
      banner.classList.remove('hidden');
      banner.classList.toggle('unlocked', state.unlockEyeForExpression);
      if (state.unlockEyeForExpression) {
        textEl.textContent = `✅ 已为本次生图临时解除瞳色锁（「${lockMatch[0]}」），优先大胆呈现「${exprMatch[0]}」颜艺（不修改原角色卡）`;
        btn.textContent = '↩ 恢复锁定原瞳色';
      } else {
        textEl.textContent = `💡 检测到软冲突：动作要求夸张颜艺「${exprMatch[0]}」，但角色锚点锁死了「${lockMatch[0]}」，可能压弱表情幅度。（不解绑也可直接生图）`;
        btn.textContent = '✨ 一键临时解绑瞳色';
      }
    } else {
      banner.classList.add('hidden');
      state.unlockEyeForExpression = false;
    }
  }

  // ========= 渲染附加物 Chips =========
  function renderDetectedItems() {
    const sec = $('itemsSection');
    const wrap = $('itemsChips');
    if (!state.detectedItems.length) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');
    wrap.innerHTML = '';
    state.detectedItems.forEach((item, idx) => {
      const chip = document.createElement('span');
      chip.className = `item-chip ${item.keep ? 'keep' : 'remove'}`;
      chip.textContent = `${item.keep ? '✓ 保留' : '× 去掉'}：${item.label}`;
      chip.title = '点击切换保留或去除';
      chip.addEventListener('click', () => {
        state.detectedItems[idx].keep = !state.detectedItems[idx].keep;
        renderDetectedItems();
      });
      wrap.appendChild(chip);
    });
  }

  // ========= 核心 AI 动作调用 =========
  async function handleExpandAction() {
    if (!ensureAuthReady()) return;
    const raw = $('rawActionInput').value.trim();
    if (!raw) {
      showToast('请先输入一句歌词、情绪或简单动作想法');
      return;
    }
    showInlineError('leftErrorBar', '');
    try {
      setLoading(true, '正在扩写动作', true, $('expandActionBtn'));
      const data = await apiPost('/api/expand-action', {
        rawInput: raw,
        cameraAngle: state.cameraAngle
      });
      $('actionPromptInput').value = data.action_prompt || raw;
      state.actionWasExpanded = true;
      checkEyePromptConflict();
      showToast(`✨ 动作扩写完成（${(data.elapsedMs / 1000).toFixed(1)}s），已写入中栏！`);
    } catch (err) {
      const msg = formatFriendlyError(err);
      showInlineError('leftErrorBar', `动作扩写失败：${msg}`);
      showToast(`❌ ${msg}`, 5000);
    } finally {
      setLoading(false);
    }
  }

  async function handleAnalyze() {
    if (!ensureAuthReady()) return;
    if (!state.charImageDataUrl) {
      showToast('请先在左上角上传角色原图');
      return;
    }
    if (state.styleMode === 'custom' && !state.styleImageDataUrl) {
      showToast('当前为自定义画风模式，请先上传画风参考图');
      return;
    }

    showInlineError('leftErrorBar', '');
    try {
      setLoading(true, '正在并行解析画风与锚点', true, $('analyzeBtn'));
      const data = await apiPost('/api/analyze', {
        characterImage: state.charImageDataUrl,
        styleMode: state.styleMode,
        presetId: state.selectedPresetId,
        styleImage: state.styleMode === 'custom' ? state.styleImageDataUrl : null
      });

      $('charAnchorInput').value = data.character_anchor || '';
      $('stylePromptInput').value = data.style_prompt || '';
      $('negStyleInput').value = data.negative_style || '';
      state.detectedItems = data.detected_items || [];
      renderDetectedItems();

      // 若刚刚刚做过 AI 扩写，则保护中栏扩写结果不被左栏原文冲掉；否则同步左栏最新动作
      const rawAct = $('rawActionInput').value.trim();
      if (rawAct && !state.actionWasExpanded) {
        $('actionPromptInput').value = rawAct;
      }
      checkEyePromptConflict();

      showToast(`✅ 并行解析完成（${(data.elapsedMs / 1000).toFixed(1)}s），向下滑动即可生图！`);
    } catch (err) {
      const msg = formatFriendlyError(err);
      showInlineError('leftErrorBar', `解析失败：${msg}`);
      showToast(`❌ ${msg}`, 5500);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!ensureAuthReady()) return;
    if (!state.charImageDataUrl) {
      showToast('请先上传角色原图');
      return;
    }

    // 如果中栏动作空但左栏有字，自动兜底带入
    const actionPrompt =
      $('actionPromptInput').value.trim() || $('rawActionInput').value.trim();
    if (!actionPrompt) {
      showToast('请先输入动作描述（或输一句歌词点 AI 扩写）');
      return;
    }
    $('actionPromptInput').value = actionPrompt;

    const keepItems = state.detectedItems.filter((x) => x.keep).map((x) => x.label);
    const removeItems = state.detectedItems.filter((x) => !x.keep).map((x) => x.label);

    showInlineError('genErrorBar', '');
    try {
      setLoading(true, '正在生成 2K 透明立绘（约 20–55s，请勿切屏）', true, $('generateBtn'));
      const data = await apiPost('/api/generate', {
        characterImage: state.charImageDataUrl,
        styleImage: state.styleMode === 'custom' ? state.styleImageDataUrl : null,
        useDualRef: $('dualRefToggle').checked,
        sameStyleDiff: state.styleMode === 'same',
        unlockEyeForExpression: state.unlockEyeForExpression,
        cameraAngle: state.cameraAngle,
        character_anchor: $('charAnchorInput').value.trim(),
        action_prompt: actionPrompt,
        style_prompt: $('stylePromptInput').value.trim(),
        negative_style: $('negStyleInput').value.trim(),
        extra_instructions: $('extraPromptInput').value.trim(),
        keep_items: keepItems,
        remove_items: removeItems,
        size: $('sizeSelect').value,
        transparent: $('transparentToggle').checked
      });

      state.currentResultDataUrl = data.imageDataUrl;
      state.currentResultMeta = data;
      renderResultStage(data);
      $('finalPromptPreview').textContent = data.finalPrompt || '';
      $('saveAsBtn').disabled = false;
      $('quickSaveDirBtn').disabled = false;
      $('sharePhotoBtn').disabled = false;
      $('rerollBtn').disabled = false;
      $('zoomBtn').disabled = false;

      // 移动端自动平滑滚到成品预览区
      if (window.innerWidth <= 800) {
        $('stageCanvas').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      // 自动归档进本地 IndexedDB 资产库
      await dbPut('outputs', {
        id: `out_${Date.now()}`,
        createdAt: Date.now(),
        name: actionPrompt.slice(0, 14),
        sub: `${data.width || '?'}×${data.height || '?'} · ${data.hasAlpha ? 'RGBA透明' : 'RGB'}`,
        imageDataUrl: data.imageDataUrl,
        character_anchor: $('charAnchorInput').value.trim(),
        style_prompt: $('stylePromptInput').value.trim(),
        negative_style: $('negStyleInput').value.trim(),
        action_prompt: actionPrompt
      });
      await renderAssets();

      const quotaTip =
        typeof data.remainingQuota === 'number'
          ? `（演示剩余 ${data.remainingQuota} 张）`
          : '';
      showToast(`🎉 生成成功！耗时 ${(data.elapsedMs / 1000).toFixed(1)}s ${quotaTip}`, 3500);
    } catch (err) {
      const msg = formatFriendlyError(err);
      showInlineError('genErrorBar', `生成失败：${msg}`);
      showToast(`❌ ${msg}`, 5500);
    } finally {
      setLoading(false);
    }
  }

  function renderResultStage(data) {
    $('stageEmpty').classList.add('hidden');
    const img = $('resultImg');
    img.src = data.imageDataUrl;
    img.classList.remove('hidden');
    state.spriteOffset = { x: 0, y: 0 };
    updateSpriteTransform();

    const metaWrap = $('resultMeta');
    const kb = data.sizeBytes ? `${(data.sizeBytes / 1024 / 1024).toFixed(2)}MB` : '';
    const dim = data.width && data.height ? `${data.width}×${data.height}` : $('sizeSelect').value;
    metaWrap.innerHTML = `
      <span class="meta-pill">${dim}</span>
      <span class="meta-pill ${data.hasAlpha ? 'good' : 'warn'}">${data.hasAlpha ? '✅ 原生 RGBA 真透明' : '⚠️ 非透明底'}</span>
      <span class="meta-pill">${(data.elapsedMs / 1000).toFixed(1)}s ${kb}</span>
    `;
  }

  // ========= 验收背景切换 & 场景拖拽试站位 =========
  function switchBgMode(mode) {
    state.currentBgMode = mode;
    document.querySelectorAll('.bg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.bg === mode);
    });
    const stage = $('stageCanvas');
    stage.classList.remove('bg-checker', 'bg-black', 'bg-white', 'bg-scene');
    stage.classList.add(`bg-${mode}`);
    $('sceneControls').classList.toggle('hidden', mode !== 'scene');
    $('sceneBgImg').classList.toggle('hidden', mode !== 'scene' || !$('sceneBgImg').src);
    if (mode !== 'scene') {
      state.spriteOffset = { x: 0, y: 0 };
      $('resultImg').style.transform = '';
    } else {
      updateSpriteTransform();
    }
  }

  function updateSpriteTransform() {
    if (state.currentBgMode !== 'scene') {
      $('resultImg').style.transform = '';
      return;
    }
    const s = state.spriteScale / 100;
    $('resultImg').style.transform = `translate(${state.spriteOffset.x}px, ${state.spriteOffset.y}px) scale(${s})`;
  }

  function bindSceneDragEvents() {
    const img = $('resultImg');
    img.addEventListener('mousedown', (e) => {
      if (state.currentBgMode !== 'scene') return;
      state.draggingSprite = true;
      state.dragStart = {
        x: e.clientX - state.spriteOffset.x,
        y: e.clientY - state.spriteOffset.y
      };
    });
    window.addEventListener('mousemove', (e) => {
      if (!state.draggingSprite) return;
      state.spriteOffset = {
        x: e.clientX - state.dragStart.x,
        y: e.clientY - state.dragStart.y
      };
      updateSpriteTransform();
    });
    window.addEventListener('mouseup', () => {
      state.draggingSprite = false;
    });

    $('spriteScaleRange').addEventListener('input', (e) => {
      state.spriteScale = Number(e.target.value);
      $('spriteScaleVal').textContent = `${state.spriteScale}%`;
      updateSpriteTransform();
    });

    $('resetScenePosBtn').addEventListener('click', () => {
      state.spriteOffset = { x: 0, y: 0 };
      state.spriteScale = 85;
      $('spriteScaleRange').value = 85;
      $('spriteScaleVal').textContent = '85%';
      updateSpriteTransform();
    });

    $('uploadSceneBtn').addEventListener('click', () => $('sceneFileInput').click());
    $('sceneFileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      $('sceneBgImg').src = url;
      $('sceneBgImg').classList.remove('hidden');
      showToast('🖼️ 场景底图已载入，直接拖动立绘试站位吧！');
    });
  }

  // ========= 指定路径下载 & 绑定目录静默保存（File System Access API） =========
  async function handleSaveAs() {
    if (!state.currentResultDataUrl) return;
    const blob = dataUrlToBlob(state.currentResultDataUrl);
    const filename = makeFilename();

    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'PNG 透明立绘', accept: { 'image/png': ['.png'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        showToast(`💾 已保存到指定位置：${handle.name}`);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    // 兼容降级：普通浏览器下载
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(`💾 已下载：${filename}`);
  }

  async function restoreBoundDir() {
    try {
      const rec = await dbGet('meta', 'bound_dir');
      if (rec && rec.handle) {
        state.boundDirHandle = rec.handle;
        $('bindDirBtn').textContent = `📂 已记住：${rec.handle.name}`;
        $('quickSaveDirBtn').textContent = `⚡ 存进「${rec.handle.name}」`;
      }
    } catch (e) {
      // 忽略不支持持久化的旧浏览器
    }
  }

  async function handleBindDir() {
    if (typeof window.showDirectoryPicker !== 'function') {
      showToast('当前浏览器不支持绑定本地目录，请使用 Chrome / Edge 桌面版，或直接点「另存为」', 4000);
      return;
    }
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      state.boundDirHandle = dirHandle;
      await dbPut('meta', { id: 'bound_dir', handle: dirHandle, updatedAt: Date.now() });
      $('bindDirBtn').textContent = `📂 已记住：${dirHandle.name}`;
      $('quickSaveDirBtn').textContent = `⚡ 存进「${dirHandle.name}」`;
      showToast(`📂 已永久记住保存目录：${dirHandle.name}（下次重开网页直接一键存！）`);
    } catch (err) {
      if (err.name !== 'AbortError') showToast('绑定目录失败，请重试');
    }
  }

  async function handleQuickSaveToDir() {
    if (!state.currentResultDataUrl) return;
    if (!state.boundDirHandle) {
      await handleBindDir();
      if (!state.boundDirHandle) return;
    }
    try {
      // 若是重开网页后首次写入，向浏览器申请一次免选文件夹的快速授权
      if (typeof state.boundDirHandle.queryPermission === 'function') {
        let perm = await state.boundDirHandle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          perm = await state.boundDirHandle.requestPermission({ mode: 'readwrite' });
          if (perm !== 'granted') {
            showToast('未获得文件夹写入权限，请点「允许」或重新绑定目录');
            return;
          }
        }
      }
      const filename = makeFilename();
      const fileHandle = await state.boundDirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(dataUrlToBlob(state.currentResultDataUrl));
      await writable.close();
      showToast(`⚡ 已直接存入「${state.boundDirHandle.name}/${filename}」！`);
    } catch (err) {
      showToast(`保存失败：${err.message}，可尝试重新绑定目录或使用「另存为」`, 4000);
    }
  }

  // 手机端：调用系统原生分享面板以直接“存储图像到相册”
  async function handleShareToAlbum() {
    if (!state.currentResultDataUrl) return;
    try {
      const blob = dataUrlToBlob(state.currentResultDataUrl);
      const file = new File([blob], makeFilename(), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '2K 透明立绘 PNG' });
        showToast('✅ 请在系统菜单点「存储图像」直接进相册！');
        return;
      }
      showToast('可直接长按上方立绘图片 → 选择「存储到照片」', 4000);
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast('可直接长按上方立绘图片 → 选择「存储到照片」', 4000);
      }
    }
  }

  function initMobileUIHints() {
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile) {
      $('sharePhotoBtn').classList.remove('hidden');
      $('mobileSaveHint').classList.remove('hidden');
      $('quickSaveDirBtn').classList.add('hidden');
      $('bindDirBtn').classList.add('hidden');
    }
  }

  // ========= 本地资产库渲染与复用 =========
  async function renderAssets() {
    const wrap = $('assetList');
    const items = await dbGetAll(state.assetTab);
    if (!items.length) {
      wrap.innerHTML = '<div class="asset-empty">暂无本地资产，生成立绘或点击「⭐ 存入」即可随时复用</div>';
      return;
    }
    wrap.innerHTML = '';
    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'asset-item';
      const thumbHtml = item.imageDataUrl
        ? `<img class="asset-thumb" src="${item.imageDataUrl}" alt="${item.name}" />`
        : `<div class="asset-thumb" style="display:grid;place-items:center;font-size:24px;">🎨</div>`;
      card.innerHTML = `
        ${thumbHtml}
        <div class="asset-name">${item.name || '未命名'}</div>
        <div class="asset-item-foot">
          <span class="asset-sub">${item.sub || ''}</span>
          <button class="asset-del" title="删除">🗑</button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('asset-del')) return;
        if (state.assetTab === 'outputs') {
          state.currentResultDataUrl = item.imageDataUrl;
          renderResultStage({
            imageDataUrl: item.imageDataUrl,
            width: null,
            height: null,
            hasAlpha: true,
            elapsedMs: 0
          });
          if (item.character_anchor) $('charAnchorInput').value = item.character_anchor;
          if (item.style_prompt) $('stylePromptInput').value = item.style_prompt;
          if (item.negative_style) $('negStyleInput').value = item.negative_style;
          if (item.action_prompt) $('actionPromptInput').value = item.action_prompt;
          $('saveAsBtn').disabled = false;
          $('quickSaveDirBtn').disabled = false;
          $('sharePhotoBtn').disabled = false;
          $('zoomBtn').disabled = false;
          showToast('✅ 已回填该成品立绘与对应参数！');
        } else if (state.assetTab === 'characters') {
          if (item.imageDataUrl) setCharImage(item.imageDataUrl, true);
          $('charAnchorInput').value = item.character_anchor || '';
          showToast(`✅ 已载入角色卡「${item.name}」`);
        } else if (state.assetTab === 'styles') {
          $('stylePromptInput').value = item.style_prompt || '';
          $('negStyleInput').value = item.negative_style || '';
          if (item.imageDataUrl) {
            switchStyleMode('custom');
            setStyleImage(item.imageDataUrl);
          }
          showToast(`✅ 已套用画风配方「${item.name}」`);
        }
      });

      card.querySelector('.asset-del').addEventListener('click', async (e) => {
        e.stopPropagation();
        await dbDelete(state.assetTab, item.id);
        await renderAssets();
      });

      wrap.appendChild(card);
    });
  }

  function switchStyleMode(mode) {
    state.styleMode = mode;
    $('tabPreset').classList.toggle('active', mode === 'preset');
    $('tabCustom').classList.toggle('active', mode === 'custom');
    $('tabSame').classList.toggle('active', mode === 'same');
    $('presetStylePane').classList.toggle('hidden', mode !== 'preset');
    if ($('presetStyleTip')) $('presetStyleTip').classList.toggle('hidden', mode !== 'preset');
    $('customStylePane').classList.toggle('hidden', mode !== 'custom');
    $('sameStylePane').classList.toggle('hidden', mode !== 'same');
  }

  // ========= 全屏高清放大看细节（滚轮 50%-500% + 拖拽平移） =========
  const zoomState = { scale: 1, x: 0, y: 0, dragging: false, sx: 0, sy: 0 };

  function updateZoomTransform() {
    $('zoomImg').style.transform = `translate(${zoomState.x}px, ${zoomState.y}px) scale(${zoomState.scale})`;
    $('zoomPctLabel').textContent = `${Math.round(zoomState.scale * 100)}%`;
  }

  function openZoomModal() {
    if (!state.currentResultDataUrl) return;
    $('zoomImg').src = state.currentResultDataUrl;
    zoomState.scale = 1;
    zoomState.x = 0;
    zoomState.y = 0;
    updateZoomTransform();
    $('zoomModal').classList.remove('hidden');
  }

  function bindZoomEvents() {
    $('zoomBtn').addEventListener('click', openZoomModal);
    $('resultImg').addEventListener('dblclick', openZoomModal);
    $('closeZoomModal').addEventListener('click', () => $('zoomModal').classList.add('hidden'));
    $('zoomInBtn').addEventListener('click', () => {
      zoomState.scale = Math.min(5, zoomState.scale + 0.35);
      updateZoomTransform();
    });
    $('zoomOutBtn').addEventListener('click', () => {
      zoomState.scale = Math.max(0.5, zoomState.scale - 0.35);
      updateZoomTransform();
    });
    $('zoomResetBtn').addEventListener('click', () => {
      zoomState.scale = 1;
      zoomState.x = 0;
      zoomState.y = 0;
      updateZoomTransform();
    });

    const stage = $('zoomStage');
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      zoomState.scale = Math.min(5, Math.max(0.5, zoomState.scale + delta));
      updateZoomTransform();
    }, { passive: false });

    stage.addEventListener('mousedown', (e) => {
      zoomState.dragging = true;
      zoomState.sx = e.clientX - zoomState.x;
      zoomState.sy = e.clientY - zoomState.y;
    });
    window.addEventListener('mousemove', (e) => {
      if (!zoomState.dragging) return;
      zoomState.x = e.clientX - zoomState.sx;
      zoomState.y = e.clientY - zoomState.sy;
      updateZoomTransform();
    });
    window.addEventListener('mouseup', () => {
      zoomState.dragging = false;
    });

    document.querySelectorAll('.zoom-bg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.zoom-bg-btn').forEach((x) => x.classList.toggle('active', x === b));
        stage.classList.remove('bg-black', 'bg-checker', 'bg-white');
        stage.classList.add(`bg-${b.dataset.zbg}`);
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') $('zoomModal').classList.add('hidden');
    });
  }

  // ========= 绑定全部事件 =========
  function bindEvents() {
    setupDropzone($('charDropzone'), $('charFileInput'), async (f) => {
      const url = await fileToResizedDataUrl(f);
      setCharImage(url, true);
      showToast('✅ 角色原图已载入');
    });

    setupDropzone($('styleDropzone'), $('styleFileInput'), async (f) => {
      const url = await fileToResizedDataUrl(f);
      setStyleImage(url);
      showToast('🎨 画风参考图已载入，点「① 并行解析」自动反推画风词');
    });

    $('clearCharBtn').addEventListener('click', clearCharImage);
    $('cropCharBtn').addEventListener('click', openCropModal);
    $('closeCropModal').addEventListener('click', () => $('cropModal').classList.add('hidden'));
    bindCropEvents();

    $('tabPreset').addEventListener('click', () => switchStyleMode('preset'));
    $('tabCustom').addEventListener('click', () => switchStyleMode('custom'));
    $('tabSame').addEventListener('click', () => switchStyleMode('same'));

    $('expandActionBtn').addEventListener('click', handleExpandAction);
    $('analyzeBtn').addEventListener('click', handleAnalyze);
    $('generateBtn').addEventListener('click', handleGenerate);
    $('rerollBtn').addEventListener('click', handleGenerate);

    // 实时软冲突监听
    ['charAnchorInput', 'actionPromptInput', 'extraPromptInput'].forEach((id) => {
      $(id).addEventListener('input', checkEyePromptConflict);
    });
    $('toggleEyeUnlockBtn').addEventListener('click', () => {
      state.unlockEyeForExpression = !state.unlockEyeForExpression;
      checkEyePromptConflict();
      showToast(
        state.unlockEyeForExpression
          ? '✨ 已临时解绑瞳色锁，大胆释放漫画颜艺！'
          : '已恢复锁定角色原瞳色'
      );
    });

    document.querySelectorAll('.bg-btn').forEach((b) => {
      b.addEventListener('click', () => switchBgMode(b.dataset.bg));
    });
    bindSceneDragEvents();
    bindZoomEvents();

    $('saveAsBtn').addEventListener('click', handleSaveAs);
    $('sharePhotoBtn').addEventListener('click', handleShareToAlbum);
    $('bindDirBtn').addEventListener('click', handleBindDir);
    $('quickSaveDirBtn').addEventListener('click', handleQuickSaveToDir);
    $('rawActionInput').addEventListener('input', () => {
      state.actionWasExpanded = false;
    });

    document.querySelectorAll('.angle-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.cameraAngle = chip.dataset.angle || 'auto';
        document.querySelectorAll('.angle-chip').forEach((c) => {
          c.classList.toggle('active', c === chip);
        });
      });
    });

    // 存入角色卡 / 画风配方
    $('saveCharAssetBtn').addEventListener('click', async () => {
      const anchor = $('charAnchorInput').value.trim();
      if (!anchor && !state.charImageDataUrl) {
        showToast('请先上传角色图或解析出角色锚点');
        return;
      }
      const name = prompt('给这张角色卡起个名字（如：新春鲸宝 / Gemini娘）：', '我的角色');
      if (!name) return;
      await dbPut('characters', {
        id: `char_${Date.now()}`,
        createdAt: Date.now(),
        name: name.trim(),
        sub: '角色锚点卡',
        imageDataUrl: state.charImageDataUrl,
        character_anchor: anchor
      });
      state.assetTab = 'characters';
      document.querySelectorAll('[data-asset-tab]').forEach((b) =>
        b.classList.toggle('active', b.dataset.assetTab === 'characters')
      );
      await renderAssets();
      showToast(`⭐ 已存入角色库：${name}`);
    });

    $('saveStyleAssetBtn').addEventListener('click', async () => {
      const sp = $('stylePromptInput').value.trim();
      if (!sp) {
        showToast('画风描述为空，请先选择或反推画风');
        return;
      }
      const name = prompt('给这套画风配方起个名字（如：清透水彩 / 果冻透光）：', '我的画风');
      if (!name) return;
      await dbPut('styles', {
        id: `style_${Date.now()}`,
        createdAt: Date.now(),
        name: name.trim(),
        sub: state.styleImageDataUrl ? '含参考图' : '纯文字配方',
        imageDataUrl: state.styleMode === 'custom' ? state.styleImageDataUrl : null,
        style_prompt: sp,
        negative_style: $('negStyleInput').value.trim()
      });
      state.assetTab = 'styles';
      document.querySelectorAll('[data-asset-tab]').forEach((b) =>
        b.classList.toggle('active', b.dataset.assetTab === 'styles')
      );
      await renderAssets();
      showToast(`⭐ 已存入画风库：${name}`);
    });

    document.querySelectorAll('[data-asset-tab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.assetTab = btn.dataset.assetTab;
        document.querySelectorAll('[data-asset-tab]').forEach((b) =>
          b.classList.toggle('active', b.dataset.assetTab === state.assetTab)
        );
        await renderAssets();
      });
    });

    // 设置弹窗（点击状态胶囊或设置按钮均可打开）
    const openSettingsModal = () => {
      $('inviteCodeInput').value = state.inviteCode;
      $('userApiKeyInput').value = state.userApiKey;
      $('settingsModal').classList.remove('hidden');
    };
    $('settingsBtn').addEventListener('click', openSettingsModal);
    $('statusBadge').addEventListener('click', openSettingsModal);
    $('closeSettingsModal').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
    $('saveSettingsBtn').addEventListener('click', () => {
      state.inviteCode = $('inviteCodeInput').value.trim();
      state.userApiKey = $('userApiKeyInput').value.trim();
      safeStorageSet('sprite_invite_code', state.inviteCode);
      safeStorageSet('sprite_user_api_key', state.userApiKey);
      $('settingsModal').classList.add('hidden');
      initHealth();
      showToast('✅ 设置已保存');
    });
    $('clearSettingsBtn').addEventListener('click', () => {
      state.userApiKey = '';
      safeStorageRemove('sprite_user_api_key');
      $('userApiKeyInput').value = '';
      initHealth();
      showToast('已清空自定义 API Key');
    });

    const updateGenBtnLabel = () => {
      const sz = $('sizeSelect').value;
      const price = sz === '1K' ? '约 ¥0.15' : '约 ¥0.29';
      $('generateBtn').textContent = `🚀 ② 生成 ${sz} 透明 PNG 立绘（${price}）`;
    };
    $('sizeSelect').addEventListener('change', updateGenBtnLabel);
    updateGenBtnLabel();
  }

  bindEvents();
  initMobileUIHints();
  initHealth();
  renderAssets();
  restoreBoundDir();
})();
