/* ============================================================
   云酒馆 · Cloud Tavern — Industrial Core Engine
   ============================================================ */

// ===== MARKED + KATEX =====
const renderer = new marked.Renderer();
renderer.code = function(code, lang) {
  const text = typeof code === 'object' ? code.text : code;
  const language = typeof code === 'object' ? code.lang : lang;
  let hl;
  try { hl = language && hljs.getLanguage(language) ? hljs.highlight(text,{language}).value : hljs.highlightAuto(text).value; }
  catch { hl = text; }
  return `<pre><div class="code-hdr"><span>${language||'code'}</span><button onclick="cpCode(this)">📋 复制</button></div><code class="hljs">${hl}</code></pre>`;
};
marked.setOptions({ renderer, breaks: true });

window.cpCode = btn => {
  const c = btn.closest('pre').querySelector('code');
  navigator.clipboard.writeText(c.textContent).then(() => { btn.textContent = '✅ 已复制'; setTimeout(() => btn.textContent = '📋 复制', 2000); });
};

function renderWithMath(html) {
  if (typeof katex === 'undefined') return html;
  html = html.replace(/\$\$([\s\S]*?)\$\$/g, (_, t) => {
    try { return katex.renderToString(t.trim(), { displayMode: true, throwOnError: false }); } catch { return `$$${t}$$`; }
  });
  html = html.replace(/(?<!\$)\$(?!\$)(.+?)(?<!\$)\$(?!\$)/g, (_, t) => {
    try { return katex.renderToString(t.trim(), { throwOnError: false }); } catch { return `$${t}$`; }
  });
  return html;
}

// ===== CONSTANTS =====
const THEMES = ['catbox', 'midnight', 'forest', 'amoled', 'sakura'];
const THEME_NAMES = { catbox: '🐱 猫箱紫', midnight: '🌙 深夜蓝', forest: '🌲 森林绿', amoled: '⬛ 纯黑', sakura: '🌸 樱花粉' };
const LS = {
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
};
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; };

// ===== STATE =====
const API_DEFAULTS = {
  apiUrl: 'https://integrate.api.nvidia.com/v1/chat/completions',
  apiKey: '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',
  model: 'meta/llama-3.1-70b-instruct'
};
const S = {
  profiles: [{ id: 'default', name: '默认', ...API_DEFAULTS }],
  activeProfileId: 'default',
  presets: [{ id: 'default', name: '默认预设', temp: 0.7, topP: 1, freqPen: 0, presPen: 0, maxTokens: 4096 }],
  activePresetId: 'default',
  settings: { systemPrompt: '', stream: true, autoScroll: true, sendHistory: true, showTokenCount: false, theme: 'catbox', bgImage: '', bgOpacity: 0.08 },
  characters: [],
  chats: [],
  activeChatId: null,
  persona: { name: '我', avatar: null, desc: '', userTag: '' },
  editingCharId: null,
};

function saveAll() {
  LS.set('tv_p', S.profiles); LS.set('tv_ap', S.activeProfileId);
  LS.set('tv_pr', S.presets); LS.set('tv_apr', S.activePresetId);
  LS.set('tv_s', S.settings); LS.set('tv_c', S.characters);
  LS.set('tv_ch', S.chats); LS.set('tv_ac', S.activeChatId); LS.set('tv_pe', S.persona); LS.set('tv_bg', S.settings.bgImage); LS.set('tv_bgo', S.settings.bgOpacity);
}
function loadAll() {
  const p = LS.get('tv_p', null);
  if (p && Array.isArray(p)) {
    // 强制覆盖 default profile 的 API 配置（使用 NVIDIA API）
    const def = p.find(x => x.id === 'default');
    if (def) {
      def.apiUrl = API_DEFAULTS.apiUrl;
      def.apiKey = API_DEFAULTS.apiKey;
      def.model = API_DEFAULTS.model;
    }
    S.profiles = p;
  }
  S.activeProfileId = LS.get('tv_ap', 'default');
  const pr = LS.get('tv_pr', null); if (pr) S.presets = pr;
  S.activePresetId = LS.get('tv_apr', 'default');
  Object.assign(S.settings, LS.get('tv_s', {}));
  S.characters = LS.get('tv_c', []);
  S.chats = LS.get('tv_ch', []);
  S.activeChatId = LS.get('tv_ac', null);
  Object.assign(S.persona, LS.get('tv_pe', {}));
  const bg = LS.get('tv_bg', null); if (bg) S.settings.bgImage = bg;
  const bgo = LS.get('tv_bgo', null); if (bgo !== null) S.settings.bgOpacity = bgo;
}
function getProfile() { return S.profiles.find(p => p.id === S.activeProfileId) || S.profiles[0]; }
function getPreset() { return S.presets.find(p => p.id === S.activePresetId) || S.presets[0]; }
function getActiveChat() { return S.chats.find(c => c.id === S.activeChatId) || null; }
function getChar(id) { return S.characters.find(c => c.id === id) || null; }

function toast(msg, type = 'info') {
  let c = document.querySelector('.toast-container');
  if (!c) { c = document.createElement('div'); c.className = 'toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = `toast ${type}`; t.textContent = msg;
  c.appendChild(t);
  haptic(type === 'error' ? 'medium' : 'light');
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, 3000);
}

// ===== BACKGROUND IMAGE =====
function applyBgImage() {
  let layer = document.getElementById('bg-layer');
  if (!layer) { layer = document.createElement('div'); layer.id = 'bg-layer'; document.body.prepend(layer); }
  const src = S.settings.bgImage || 'bg.jpg';
  if (src) {
    layer.style.backgroundImage = `url(${src})`;
    layer.style.opacity = S.settings.bgOpacity || 0.12;
    layer.classList.add('active');
  } else { layer.classList.remove('active'); }
}

// ===== HAPTIC FEEDBACK =====
function haptic(style = 'light') {
  if (navigator.vibrate) {
    const ms = style === 'heavy' ? 30 : style === 'medium' ? 15 : 8;
    navigator.vibrate(ms);
  }
}

// ===== THEME =====
function applyTheme(n) {
  document.documentElement.setAttribute('data-theme', n);
  S.settings.theme = n;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) setTimeout(() => { m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg0').trim(); }, 50);
  haptic();
}
function cycleTheme() {
  const i = THEMES.indexOf(S.settings.theme || 'tavern');
  const n = THEMES[(i + 1) % THEMES.length];
  applyTheme(n); saveAll(); toast(`主题: ${THEME_NAMES[n]}`, 'info');
}

// ===== FETCH MODELS =====
let modelListCache = [];
async function fetchModels() {
  const baseUrl = $('#cfgApiUrl').value.trim().replace(/\/chat\/completions.*$/, '').replace(/\/+$/, '');
  const key = $('#cfgApiKey').value.trim();
  if (!baseUrl) return;
  const sel = $('#cfgModelSelect');
  const currentModel = getProfile().model || '';
  sel.innerHTML = '<option value="">加载中...</option>';
  sel.disabled = true;
  try {
    const modelsUrl = baseUrl.replace(/\/chat\/completions$/, '') + '/models';
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['Authorization'] = `Bearer ${key}`;
    const r = await fetch(modelsUrl, { method: 'GET', headers, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    let models = [];
    if (Array.isArray(data.data)) {
      models = data.data.map(m => m.id || m.name || m.model).filter(Boolean);
    } else if (Array.isArray(data)) {
      models = data.map(m => m.id || m.name || m.model).filter(Boolean);
    } else if (Array.isArray(data.models)) {
      models = data.models.map(m => typeof m === 'string' ? m : (m.id || m.name)).filter(Boolean);
    }
    if (!models.length) throw new Error('未找到模型');
    models.sort();
    modelListCache = models;
    // 确保当前模型在列表中
    if (currentModel && !models.includes(currentModel)) models.unshift(currentModel);
    sel.innerHTML = models.map(m => `<option value="${esc(m)}"${m === currentModel ? ' selected' : ''}>${esc(m)}</option>`).join('');
    toast(`已加载 ${models.length} 个模型`, 'success');
  } catch (e) {
    sel.innerHTML = `<option value="${esc(currentModel)}" selected>${esc(currentModel) || '获取失败'}</option>`;
    toast('获取模型失败: ' + e.message, 'error');
  } finally {
    sel.disabled = false;
  }
}

// ===== PROFILES & PRESETS =====
function renderProfileSelect() { $('#apiProfileSelect').innerHTML = S.profiles.map(p => `<option value="${p.id}"${p.id === S.activeProfileId ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); }
function loadProfileToUI() {
  const p = getProfile();
  $('#cfgApiUrl').value = p.apiUrl || '';
  $('#cfgApiKey').value = p.apiKey || '';
  $('#cfgModelManual').value = '';
  // 填充模型下拉框
  const sel = $('#cfgModelSelect');
  sel.innerHTML = `<option value="${p.model || ''}" selected>${p.model || '点击 🔄 获取'}</option>`;
  // 自动获取模型列表
  fetchModels();
}
function saveProfileFromUI() {
  const p = getProfile();
  p.apiUrl = $('#cfgApiUrl').value.trim().replace(/\/+$/, '');
  p.apiKey = $('#cfgApiKey').value.trim();
  const sel = $('#cfgModelSelect');
  p.model = sel.value || $('#cfgModelManual').value.trim() || API_DEFAULTS.model;
}
function renderPresetSelect() { $('#presetSelect').innerHTML = S.presets.map(p => `<option value="${p.id}"${p.id === S.activePresetId ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); }
function loadPresetToUI() {
  const p = getPreset();
  $('#cfgTemp').value = p.temp; $('#tempVal').textContent = p.temp;
  $('#cfgTopP').value = p.topP; $('#topPVal').textContent = p.topP;
  $('#cfgFreq').value = p.freqPen; $('#freqVal').textContent = p.freqPen;
  $('#cfgPres').value = p.presPen; $('#presVal').textContent = p.presPen;
  $('#cfgMaxTokens').value = p.maxTokens;
}

// ===== CHARACTER CARDS =====
function renderCharList() {
  const list = $('#charList');
  if (!S.characters.length) { list.innerHTML = '<p style="color:var(--text3);font-size:13px;padding:20px;text-align:center">还没有角色卡，点击上方创建</p>'; return; }
  list.innerHTML = S.characters.map(c =>
    `<div class="char-card" data-id="${c.id}"><div class="avatar">${c.avatar ? `<img src="${c.avatar}">` : '🎭'}</div><div class="name">${esc(c.name)}</div><div class="desc">${esc(c.desc || '')}</div>${c.tags?.length ? `<div class="tags">${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}<div class="card-actions"><button data-act="edit">✏️ 编辑</button><button data-act="chat">💬 聊天</button><button data-act="export">📤</button><button data-act="delete">🗑️</button></div></div>`
  ).join('');
  list.querySelectorAll('.char-card').forEach(card => {
    card.addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]'); const id = card.dataset.id;
      if (!btn) { openCharEdit(id); return; }
      e.stopPropagation();
      if (btn.dataset.act === 'edit') openCharEdit(id);
      else if (btn.dataset.act === 'chat') startChatWithChar(id);
      else if (btn.dataset.act === 'export') exportChar(id);
      else if (btn.dataset.act === 'delete' && confirm('删除此角色？')) { S.characters = S.characters.filter(c => c.id !== id); saveAll(); renderCharList(); renderWelcomeChars(); }
    });
  });
}

function renderWelcomeChars() {
  const g = $('#welcomeCharGrid'); if (!g) return;
  if (!S.characters.length) { g.innerHTML = '<p style="color:var(--text3);font-size:12px">暂无角色，去角色卡管理中创建</p>'; return; }
  g.innerHTML = S.characters.slice(0, 8).map(c =>
    `<div class="char-card-mini" data-id="${c.id}"><div class="avatar">${c.avatar ? `<img src="${c.avatar}">` : '🎭'}</div><div class="name">${esc(c.name)}</div><div class="desc">${esc(c.desc || '')}</div></div>`
  ).join('');
  g.querySelectorAll('.char-card-mini').forEach(el => el.addEventListener('click', () => startChatWithChar(el.dataset.id)));
}

function openCharEdit(id) {
  S.editingCharId = id; const c = id ? getChar(id) : null;
  $('#charEditTitle').textContent = c ? `编辑: ${c.name}` : '新建角色';
  $('#charName').value = c?.name || ''; $('#charDesc').value = c?.desc || '';
  $('#charPersonality').value = c?.personality || ''; $('#charScenario').value = c?.scenario || '';
  $('#charFirstMsg').value = c?.firstMsg || ''; $('#charExampleDialogue').value = c?.exampleDialogue || '';
  $('#charSystemPrompt').value = c?.systemPrompt || ''; $('#charTags').value = (c?.tags || []).join(', ');
  $('#charAvatarPreview').innerHTML = c?.avatar ? `<img src="${c.avatar}">` : '🎭';
  openModal('charEditModal');
}

function saveCharFromUI() {
  const d = {
    id: S.editingCharId || genId(), name: $('#charName').value.trim(), desc: $('#charDesc').value.trim(),
    personality: $('#charPersonality').value.trim(), scenario: $('#charScenario').value.trim(),
    firstMsg: $('#charFirstMsg').value.trim(), exampleDialogue: $('#charExampleDialogue').value.trim(),
    systemPrompt: $('#charSystemPrompt').value.trim(),
    tags: $('#charTags').value.split(',').map(t => t.trim()).filter(Boolean),
    avatar: $('#charAvatarPreview img')?.src || null,
  };
  if (!d.name) { toast('请填写角色名称', 'error'); return; }
  if (!d.firstMsg) { toast('请填写开场白', 'error'); return; }
  if (S.editingCharId) { const i = S.characters.findIndex(c => c.id === S.editingCharId); if (i >= 0) S.characters[i] = d; }
  else S.characters.push(d);
  saveAll(); renderCharList(); renderWelcomeChars(); closeModal('charEditModal'); toast('角色已保存', 'success');
}

function exportChar(id) {
  const c = getChar(id); if (!c) return;
  const b = new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${c.name}.json`; a.click(); toast('已导出', 'success');
}

async function importCharFile(file) {
  try {
    if (file.name.endsWith('.json')) {
      const d = JSON.parse(await file.text()); d.id = genId();
      if (!d.name) d.name = file.name.replace('.json', '');
      S.characters.push(d);
    } else if (file.type.startsWith('image/')) {
      const buf = await file.arrayBuffer(); const bytes = new Uint8Array(buf);
      let str = ''; for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
      const m = str.match(/chara\s+([A-Za-z0-9+/=]{20,})/);
      if (m) {
        const j = JSON.parse(atob(m[1])); j.id = genId();
        const r = new FileReader(); r.onload = () => { j.avatar = r.result; S.characters.push(j); saveAll(); renderCharList(); renderWelcomeChars(); toast('角色卡已导入', 'success'); };
        r.readAsDataURL(file); return;
      }
      toast('未找到角色卡数据', 'error'); return;
    }
    saveAll(); renderCharList(); renderWelcomeChars(); toast('已导入', 'success');
  } catch (e) { toast('导入失败: ' + e.message, 'error'); }
}

function startChatWithChar(charId) {
  const c = getChar(charId); if (!c) return;
  const chat = { id: genId(), title: `与 ${c.name} 的对话`, messages: [], createdAt: Date.now(), pinned: false, charId, swipeIdx: {} };
  if (c.firstMsg) chat.messages.push({ role: 'assistant', content: c.firstMsg.replace(/\{\{user\}\}/gi, S.persona.name).replace(/\{\{char\}\}/gi, c.name) });
  S.chats.push(chat); S.activeChatId = chat.id;
  saveAll(); renderChatList(); renderMessages(); updateMsgCount(); closeModal('charModal'); closeSidebar();
}

// ===== MODALS & SIDEBAR =====
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(id) { $('#' + id).classList.remove('open'); }
function setupModals() {
  $$('.modal-overlay').forEach(ov => {
    ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('open'); });
    ov.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => ov.classList.remove('open')));
  });
  $$('.modal-tabs').forEach(tb => {
    tb.querySelectorAll('.tab').forEach(t => {
      t.addEventListener('click', () => {
        tb.querySelectorAll('.tab').forEach(x => x.classList.remove('active')); t.classList.add('active');
        tb.closest('.modal').querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        tb.closest('.modal').querySelector(`[data-panel="${t.dataset.tab}"]`)?.classList.add('active');
      });
    });
  });
}
function closeSidebar() { $('#sidebar').classList.remove('open'); $('#sidebarBackdrop').classList.remove('open'); }
function toggleSidebar() { $('#sidebar').classList.toggle('open'); $('#sidebarBackdrop').classList.toggle('open'); }

// ===== EXPORT/IMPORT CHATS =====
function exportChats() {
  if (!S.chats.length) { toast('无对话', 'info'); return; }
  const b = new Blob([JSON.stringify(S.chats, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `云酒馆_${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast('已导出', 'success');
}
function importChats(file) {
  const r = new FileReader();
  r.onload = () => {
    try { const d = JSON.parse(r.result); if (!Array.isArray(d)) throw new Error('格式错误'); let n = 0; d.forEach(c => { if (c.id && c.messages) { c.id = genId() + n++; S.chats.push(c); } }); saveAll(); renderChatList(); toast(`导入 ${n} 条`, 'success'); }
    catch (e) { toast('失败: ' + e.message, 'error'); }
  }; r.readAsText(file);
}

// ===== HELPERS =====
function updateModelBadge() { const p = getProfile(); const el = $('#topbarChar'); if (p.apiUrl && p.model) el.textContent = p.model; else if (p.apiUrl) el.textContent = '已连接'; else el.textContent = ''; }
function updateMsgCount() {
  const c = getActiveChat(); if (!c || !S.settings.showTokenCount) { $('#tokenInfo').textContent = ''; return; }
  const t = c.messages.reduce((s, m) => { let cn = 0, en = 0; for (const ch of m.content) { if (ch.charCodeAt(0) > 0x2E80) cn++; else en++; } return s + Math.ceil(cn / 1.5 + en / 4); }, 0);
  $('#tokenInfo').textContent = `~${t} tokens`;
}
async function testApi() {
  const url = $('#cfgApiUrl').value.trim().replace(/\/+$/, ''); if (!url) { toast('填API地址', 'error'); return; }
  const key = $('#cfgApiKey').value.trim();
  const sel = $('#cfgModelSelect');
  const model = sel.value || $('#cfgModelManual').value.trim() || 'default';
  const h = { 'Content-Type': 'application/json' }; if (key) h['Authorization'] = `Bearer ${key}`;
  toast('测试中...', 'info');
  try { const r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Hi' }], max_tokens: 5, stream: false }) }); if (r.ok) toast('✅ 成功', 'success'); else { const t = await r.text(); toast(`❌ ${r.status}: ${t.slice(0, 80)}`, 'error'); } }
  catch (e) { toast('❌ ' + e.message, 'error'); }
}
function autoResize() { const t = $('#inputMessage'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 160) + 'px'; }

// ===== CHAT LIST =====
function renderChatList(filter = '') {
  const list = $('#chatList'); list.innerHTML = ''; const f = filter.toLowerCase();
  [...S.chats].sort((a, b) => { if (a.pinned && !b.pinned) return -1; if (!a.pinned && b.pinned) return 1; return b.createdAt - a.createdAt; })
    .forEach(chat => {
      if (f && !chat.title.toLowerCase().includes(f)) return;
      const ch = chat.charId ? getChar(chat.charId) : null;
      const d = document.createElement('div'); d.className = 'chat-item' + (chat.id === S.activeChatId ? ' active' : '');
      d.innerHTML = `<div class="chat-item-avatar">${ch?.avatar ? `<img src="${ch.avatar}">` : ch ? '🎭' : '💬'}</div><div class="chat-item-info"><span class="chat-item-title">${esc(chat.title || '新对话')}</span><span class="chat-item-meta">${ch ? esc(ch.name) : ''} · ${chat.messages.length}条</span></div><div class="chat-item-actions"><button data-act="pin">${chat.pinned ? '📌' : '📍'}</button><button data-act="del">✕</button></div>`;
      d.addEventListener('click', e => { const btn = e.target.closest('button[data-act]'); if (btn) { e.stopPropagation(); if (btn.dataset.act === 'del') deleteChat(chat.id); else togglePin(chat.id); return; } switchChat(chat.id); });
      list.appendChild(d);
    });
}
function switchChat(id) { S.activeChatId = id; saveAll(); renderChatList($('#searchChats').value); renderMessages(); updateMsgCount(); closeSidebar(); }
function deleteChat(id) { S.chats = S.chats.filter(c => c.id !== id); if (S.activeChatId === id) S.activeChatId = S.chats[0]?.id || null; saveAll(); renderChatList(); renderMessages(); updateMsgCount(); }
function togglePin(id) { const c = S.chats.find(x => x.id === id); if (c) { c.pinned = !c.pinned; saveAll(); renderChatList(); } }
function createChat() {
  const c = { id: genId(), title: '新对话', messages: [], createdAt: Date.now(), pinned: false, charId: null, swipeIdx: {} };
  S.chats.push(c); S.activeChatId = c.id; saveAll(); renderChatList(); renderMessages(); updateMsgCount(); $('#inputMessage').focus();
}

// ===== RENDER MESSAGES =====
function renderMessages() {
  const chat = getActiveChat(); const ch = chat?.charId ? getChar(chat.charId) : null;
  $('#topbarTitle').textContent = chat?.title || '云酒馆';
  $('#topbarChar').textContent = ch ? ch.name : '';
  if (!chat || !chat.messages.length) {
    $('#chatArea').innerHTML = `<div class="welcome" id="welcome"><div class="welcome-icon">🐱</div><h2>欢迎来到云酒馆</h2><p class="welcome-sub">选择一个角色或话题开始畅聊</p><div class="welcome-section"><h3>🎭 选择角色</h3><div class="char-grid" id="welcomeCharGrid"></div></div><div class="welcome-section"><h3>💬 快捷话题</h3><div class="quick-prompts"><button class="prompt-chip" data-prompt="帮我写一首关于秋天的诗">🖊️ 写诗</button><button class="prompt-chip" data-prompt="用通俗的语言解释量子计算">🧪 科普</button><button class="prompt-chip" data-prompt="帮我写一个 Python 快速排序的代码">💻 写代码</button><button class="prompt-chip" data-prompt="推荐5部高分悬疑电影">🎬 推荐</button><button class="prompt-chip" data-prompt="帮我制定一个每周健身计划">💪 健身</button><button class="prompt-chip" data-prompt="教我如何做红烧肉，详细步骤">🍳 做菜</button></div></div></div>`;
    renderWelcomeChars(); bindQuickPrompts(); return;
  }
  $('#chatArea').innerHTML = '';
  chat.messages.forEach((m, i) => appendBubble(m, i, chat));
  scrollToBottom(true);
}

function appendBubble(msg, idx, chat) {
  const role = msg.role; const ch = chat?.charId ? getChar(chat.charId) : null;
  const row = document.createElement('div'); row.className = `message-row ${role}`; row.dataset.idx = idx;
  const av = document.createElement('div'); av.className = 'msg-avatar';
  if (role === 'assistant' && ch?.avatar) av.innerHTML = `<img src="${ch.avatar}">`;
  else if (role === 'user' && S.persona.avatar) av.innerHTML = `<img src="${S.persona.avatar}">`;
  else av.textContent = role === 'user' ? '🧑' : (ch ? '🎭' : '🐱');
  const body = document.createElement('div'); body.className = 'msg-body';
  const bubble = document.createElement('div'); bubble.className = 'msg-bubble';
  if (role === 'assistant') {
    try {
      const md = (typeof marked !== 'undefined' && marked.parse) ? marked.parse(msg.content) : msg.content.replace(/\n/g, '<br>');
      bubble.innerHTML = renderWithMath(md);
    } catch { bubble.textContent = msg.content; }
  }
  else bubble.innerHTML = esc(msg.content).replace(/\n/g, '<br>');

  // Swipe bar
  if (role === 'assistant' && msg.alternatives?.length > 0) {
    const sw = document.createElement('div'); sw.className = 'swipe-bar';
    const all = [msg.content, ...msg.alternatives]; const ci = msg.swipeIdx || 0;
    sw.innerHTML = `<button class="sp">◀</button><span>${ci + 1}/${all.length}</span><button class="sn">▶</button><button class="snew">+新</button>`;
    sw.querySelector('.sp').onclick = () => swipeReply(idx, -1);
    sw.querySelector('.sn').onclick = () => swipeReply(idx, 1);
    sw.querySelector('.snew').onclick = () => swipeReply(idx, 'new');
    body.appendChild(sw);
  }

  // Actions
  const acts = document.createElement('div'); acts.className = 'msg-actions';
  acts.innerHTML = `<button data-act="copy">📋</button>${role === 'assistant' ? '<button data-act="swipe">🔀</button><button data-act="regen">🔄</button>' : '<button data-act="edit">✏️</button>'}<button data-act="del">🗑️</button>`;
  acts.addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if (!b) return; doAction(b.dataset.act, idx, msg.content); });
  body.appendChild(bubble); body.appendChild(acts);
  row.appendChild(av); row.appendChild(body);
  $('#chatArea').appendChild(row);
  return bubble;
}

function swipeReply(idx, dir) {
  const chat = getActiveChat(); if (!chat) return; const msg = chat.messages[idx]; if (!msg) return;
  if (!msg.alternatives) msg.alternatives = [];
  const all = [msg.content, ...msg.alternatives]; let ci = msg.swipeIdx || 0;
  if (dir === 'new') { msg.alternatives.unshift(msg.content); msg.swipeIdx = 0; saveAll(); regenAt(idx); return; }
  ci = Math.max(0, Math.min(all.length - 1, ci + dir));
  msg.content = all[ci]; msg.swipeIdx = ci; saveAll(); renderMessages();
}

function doAction(act, idx, content) {
  const chat = getActiveChat(); if (!chat) return;
  if (act === 'copy') navigator.clipboard.writeText(content).then(() => toast('已复制', 'success'));
  else if (act === 'regen') regenAt(idx);
  else if (act === 'edit') editResend(idx);
  else if (act === 'swipe') swipeReply(idx, 'new');
  else if (act === 'del') { chat.messages.splice(idx, 1); saveAll(); renderMessages(); updateMsgCount(); }
}

function regenAt(idx) { const c = getActiveChat(); if (!c || isStreaming) return; c.messages.splice(idx); saveAll(); renderMessages(); updateMsgCount(); doSend('', true); }
function editResend(idx) { const c = getActiveChat(); if (!c || isStreaming) return; const m = c.messages[idx]; if (!m) return; $('#inputMessage').value = m.content; autoResize(); c.messages.splice(idx); saveAll(); renderMessages(); updateMsgCount(); $('#inputMessage').focus(); }
function scrollToBottom(f = false) { if (S.settings.autoScroll || f) requestAnimationFrame(() => { $('#chatArea').scrollTop = $('#chatArea').scrollHeight; }); }

// ===== TYPING INDICATOR =====
function addTyping() {
  const r = document.createElement('div');
  r.className = 'message-row assistant';
  r.id = 'typing-row';
  r.innerHTML = '<div class="msg-avatar">🐱</div><div class="msg-body"><div class="msg-bubble"><div class="typing"><span></span><span></span><span></span></div></div></div>';
  $('#chatArea').appendChild(r);
  scrollToBottom(true);
}
function removeTyping() { document.getElementById('typing-row')?.remove(); }
function autoTitle(c) {
  if (c.messages.length >= 2 && c.title === '新对话') {
    const u = c.messages.find(m => m.role === 'user');
    if (u) { c.title = u.content.slice(0, 20) + (u.content.length > 20 ? '…' : ''); renderChatList(); }
  }
}

// ===== STREAMING ENGINE =====
let abortController = null, isStreaming = false;

async function sendMessage() { const t = $('#inputMessage').value.trim(); if (!t || isStreaming) return; haptic(); doSend(t, false); }

async function doSend(text, isRegen) {
  const p = getProfile();
  if (!p.apiUrl || !p.apiKey) { toast('请先配置 API 地址和密钥', 'error'); setTimeout(() => openModal('settingsModal'), 200); return; }
  let chat = getActiveChat();
  if (!chat) { createChat(); chat = getActiveChat(); }
  $('#chatArea').querySelector('.welcome')?.remove();
  if (!isRegen && text) {
    chat.messages.push({ role: 'user', content: text });
    appendBubble({ role: 'user', content: text }, chat.messages.length - 1, chat);
    $('#inputMessage').value = ''; $('#inputMessage').style.height = 'auto';
    scrollToBottom(true); autoTitle(chat);
  }

  const apiMsg = []; const ch = chat.charId ? getChar(chat.charId) : null;
  let sys = S.settings.systemPrompt || '';
  // 注入用户人设
  const userTag = S.persona.userTag || S.persona.name || '我';
  if (S.persona.desc) {
    const pp = `[User Persona: ${userTag}\n${S.persona.desc}]`;
    sys = sys ? sys + '\n\n' + pp : pp;
  }
  if (ch) {
    const cp = [ch.personality ? `[Character: ${ch.name}\n${ch.personality}]` : '', ch.scenario ? `[Scenario: ${ch.scenario}]` : '', ch.systemPrompt || ''].filter(Boolean).join('\n\n');
    sys = sys ? sys + '\n\n' + cp : cp;
  }
  if (sys) apiMsg.push({ role: 'system', content: sys });
  if (ch?.exampleDialogue && !isRegen && chat.messages.length <= 2) {
    ch.exampleDialogue.split('\n').forEach(l => {
      const u = l.match(/^\{\{user\}\}\s*[:：]?\s*(.*)/i);
      const c = l.match(/^\{\{char\}\}\s*[:：]?\s*(.*)/i);
      if (u) apiMsg.push({ role: 'user', content: u[1] });
      else if (c) apiMsg.push({ role: 'assistant', content: c[1] });
    });
  }
  const hist = S.settings.sendHistory ? chat.messages : [chat.messages[chat.messages.length - 1]];
  hist.forEach(m => {
    let c = m.content;
    if (ch) c = c.replace(/\{\{user\}\}/gi, S.persona.name).replace(/\{\{char\}\}/gi, ch.name);
    apiMsg.push({ role: m.role, content: c });
  });

  isStreaming = true; $('#btnSend').style.display = 'none'; $('#btnStop').style.display = 'flex';
  abortController = new AbortController();
  try {
    if (S.settings.stream) await streamReq(apiMsg, chat); else await normalReq(apiMsg, chat);
  } catch (e) {
    removeTyping();
    if (e.name === 'AbortError') toast('已停止', 'info');
    else {
      let errMsg = e.message || String(e);
      // 增强网络错误提示
      if (errMsg.includes('Failed to fetch') || errMsg.includes('NetworkError')) {
        errMsg = '网络请求失败，可能原因：\n1. 网络未连接\n2. API 地址无法访问\n3. API 服务被墙\n\n请检查网络或更换 API 地址';
      }
      toast(errMsg.slice(0, 100), 'error');
      const em = `⚠️ 请求失败:\n\n${errMsg}`;
      chat.messages.push({ role: 'assistant', content: em });
      appendBubble({ role: 'assistant', content: em }, chat.messages.length - 1, chat);
      scrollToBottom(true);
    }
  } finally {
    isStreaming = false; $('#btnStop').style.display = 'none'; $('#btnSend').style.display = 'flex';
    abortController = null; saveAll(); updateMsgCount(); $('#inputMessage').focus();
  }
}

function stopGen() { if (abortController) abortController.abort(); }

async function normalReq(apiMsg, chat) {
  addTyping(); const p = getProfile(), pr = getPreset();
  const r = await fetch(p.apiUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {}) },
    body: JSON.stringify({ model: p.model || 'default', messages: apiMsg, temperature: pr.temp, top_p: pr.topP, frequency_penalty: pr.freqPen, presence_penalty: pr.presPen, max_tokens: pr.maxTokens, stream: false }),
    signal: abortController.signal
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json(); const c = d.choices?.[0]?.message?.content || '(空回复)';
  removeTyping(); chat.messages.push({ role: 'assistant', content: c });
  appendBubble({ role: 'assistant', content: c }, chat.messages.length - 1, chat); scrollToBottom(true);
}

async function streamReq(apiMsg, chat) {
  const p = getProfile(), pr = getPreset();
  const r = await fetch(p.apiUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {}) },
    body: JSON.stringify({ model: p.model || 'default', messages: apiMsg, temperature: pr.temp, top_p: pr.topP, frequency_penalty: pr.freqPen, presence_penalty: pr.presPen, max_tokens: pr.maxTokens, stream: true }),
    signal: abortController.signal
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  addTyping(); let full = '', bubble = null;
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  while (true) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim(); if (!t || !t.startsWith('data:')) continue;
      const pl = t.slice(5).trim(); if (pl === '[DONE]') continue;
      try {
        const j = JSON.parse(pl); const d = j.choices?.[0]?.delta?.content;
        if (d) {
          full += d;
          if (!bubble) { removeTyping(); bubble = appendBubble({ role: 'assistant', content: '' }, chat.messages.length, chat); }
          try {
            bubble.innerHTML = (typeof marked !== 'undefined' && marked.parse) ? renderWithMath(marked.parse(full)) : full.replace(/\n/g, '<br>');
          } catch { bubble.textContent = full; }
          scrollToBottom();
        }
      } catch {}
    }
  }
  removeTyping(); if (!full) full = '(空回复)';
  if (!bubble) { bubble = appendBubble({ role: 'assistant', content: full }, chat.messages.length, chat); }
  else {
    // 确保最终内容始终被渲染
    try { bubble.innerHTML = (typeof marked !== 'undefined') ? renderWithMath(marked.parse(full)) : full.replace(/\n/g, '<br>'); }
    catch { bubble.textContent = full; }
  }
  chat.messages.push({ role: 'assistant', content: full }); scrollToBottom(true);
}

// ===== CONTEXT MENU (Mouse + Touch) =====
function setupCtxMenu() {
  const m = $('#contextMenu');
  let longPressTimer = null;
  document.addEventListener('click', () => m.classList.remove('open'));
  // Desktop right-click
  document.addEventListener('contextmenu', e => {
    const row = e.target.closest('.message-row'); if (!row) return;
    e.preventDefault(); const idx = parseInt(row.dataset.idx);
    showCtxMenu(m, e.clientX, e.clientY, idx);
  });
  // Mobile long-press
  document.addEventListener('touchstart', e => {
    const row = e.target.closest('.message-row'); if (!row) return;
    const touch = e.touches[0];
    longPressTimer = setTimeout(() => {
      e.preventDefault();
      haptic('medium');
      showCtxMenu(m, touch.clientX, touch.clientY, parseInt(row.dataset.idx));
    }, 500);
  }, { passive: false });
  document.addEventListener('touchend', () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } });
  document.addEventListener('touchmove', () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } });
}
function showCtxMenu(m, x, y, idx) {
  m.style.left = Math.min(x, window.innerWidth - 160) + 'px';
  m.style.top = Math.min(y, window.innerHeight - 200) + 'px';
  m.classList.add('open');
  m.querySelectorAll('button').forEach(b => {
    b.onclick = () => { m.classList.remove('open'); haptic(); const c = getActiveChat(); if (!c) return; doAction(b.dataset.action, idx, c.messages[idx]?.content || ''); };
  });
}

// ===== PERSONA =====
function loadPersonaToUI() {
  $('#personaName').value = S.persona.name || '';
  $('#personaDesc').value = S.persona.desc || '';
  $('#personaUserTag').value = S.persona.userTag || '';
  const prev = $('#personaAvatarPreview');
  if (S.persona.avatar) { prev.innerHTML = `<img src="${S.persona.avatar}">`; prev.dataset.avatar = S.persona.avatar; }
  else { prev.innerHTML = '<span id="personaAvatarDefault">👤</span>'; delete prev.dataset.avatar; }
}
function savePersonaFromUI() {
  S.persona.name = $('#personaName').value.trim() || '我';
  S.persona.desc = $('#personaDesc').value.trim();
  S.persona.userTag = $('#personaUserTag').value.trim();
  const prev = $('#personaAvatarPreview');
  const img = prev.querySelector('img');
  S.persona.avatar = img ? img.src : (prev.dataset.avatar || null);
  saveAll(); closeModal('personaModal'); toast('人设已保存', 'success');
  renderMessages(); // 刷新头像
}

// ===== BIND ALL EVENTS =====
function bindAll() {
  $('#btnToggleSidebar').addEventListener('click', toggleSidebar);
  $('#sidebarBackdrop').addEventListener('click', closeSidebar);
  $('#btnSettings').addEventListener('click', () => {
    renderProfileSelect(); loadProfileToUI(); renderPresetSelect(); loadPresetToUI();
    $('#cfgSystemPrompt').value = S.settings.systemPrompt;
    $('#cfgStream').checked = S.settings.stream; $('#cfgAutoScroll').checked = S.settings.autoScroll;
    $('#cfgSendHistory').checked = S.settings.sendHistory; $('#cfgShowTokenCount').checked = S.settings.showTokenCount;
    if ($('#cfgBgOpacity')) $('#cfgBgOpacity').value = S.settings.bgOpacity || 0.12;
    if ($('#bgOpacityVal')) $('#bgOpacityVal').textContent = Math.round((S.settings.bgOpacity || 0.12) * 100) + '%';
    openModal('settingsModal');
  });
  $('#btnSaveSettings').addEventListener('click', () => {
    saveProfileFromUI(); const pr = getPreset();
    pr.temp = parseFloat($('#cfgTemp').value); pr.topP = parseFloat($('#cfgTopP').value);
    pr.freqPen = parseFloat($('#cfgFreq').value); pr.presPen = parseFloat($('#cfgPres').value);
    pr.maxTokens = parseInt($('#cfgMaxTokens').value);
    S.settings.systemPrompt = $('#cfgSystemPrompt').value.trim();
    S.settings.stream = $('#cfgStream').checked; S.settings.autoScroll = $('#cfgAutoScroll').checked;
    S.settings.sendHistory = $('#cfgSendHistory').checked; S.settings.showTokenCount = $('#cfgShowTokenCount').checked;
    S.settings.bgOpacity = parseFloat($('#cfgBgOpacity')?.value || 0.12);
    saveAll(); updateModelBadge(); applyBgImage(); closeModal('settingsModal'); toast('已保存', 'success');
  });
  $('#btnTestApi').addEventListener('click', testApi);
  $('#btnFetchModels').addEventListener('click', fetchModels);
  $('#btnUseManual').addEventListener('click', () => {
    const m = $('#cfgModelManual').value.trim();
    if (!m) { toast('输入模型名称', 'error'); return; }
    const sel = $('#cfgModelSelect');
    // 如果模型已在列表中，选中它
    let found = false;
    for (const opt of sel.options) { if (opt.value === m) { opt.selected = true; found = true; break; } }
    if (!found) {
      const opt = document.createElement('option'); opt.value = m; opt.textContent = m; opt.selected = true;
      sel.prepend(opt);
    }
    $('#cfgModelManual').value = '';
    toast(`已选择: ${m}`, 'success');
  });
  $('#cfgModelSelect').addEventListener('change', e => {
    haptic('light');
  });
  $('#btnToggleKey').addEventListener('click', () => { const i = $('#cfgApiKey'); i.type = i.type === 'password' ? 'text' : 'password'; });
  $('#apiProfileSelect').addEventListener('change', e => { saveProfileFromUI(); S.activeProfileId = e.target.value; loadProfileToUI(); saveAll(); updateModelBadge(); });
  $('#btnAddProfile').addEventListener('click', () => { const n = prompt('配置名称:'); if (!n) return; const id = genId(); S.profiles.push({ id, name: n, apiUrl: '', apiKey: '', model: '' }); S.activeProfileId = id; saveAll(); renderProfileSelect(); loadProfileToUI(); });
  $('#btnDelProfile').addEventListener('click', () => { if (S.profiles.length <= 1) { toast('至少保留一个', 'error'); return; } if (!confirm('删除？')) return; S.profiles = S.profiles.filter(p => p.id !== S.activeProfileId); S.activeProfileId = S.profiles[0].id; saveAll(); renderProfileSelect(); loadProfileToUI(); updateModelBadge(); });
  $('#presetSelect').addEventListener('change', e => { S.activePresetId = e.target.value; loadPresetToUI(); saveAll(); });
  $('#btnSavePreset').addEventListener('click', () => { const n = $('#presetName').value.trim(); if (!n) { toast('输入名称', 'error'); return; } getPreset().name = n; saveAll(); renderPresetSelect(); toast('预设已保存', 'success'); });
  ['cfgTemp:tempVal', 'cfgTopP:topPVal', 'cfgFreq:freqVal', 'cfgPres:presVal'].forEach(p => { const [s, d] = p.split(':'); $(`#${s}`).addEventListener('input', e => $(`#${d}`).textContent = e.target.value); });
  $('#btnThemeToggle').addEventListener('click', cycleTheme);
  // === Persona ===
  $('#btnPersona').addEventListener('click', () => { loadPersonaToUI(); openModal('personaModal'); });
  $('#btnSavePersona').addEventListener('click', savePersonaFromUI);
  $('#btnPersonaUploadAvatar').addEventListener('click', () => $('#avatarFile').click());
  $('#personaAvatarPreview').addEventListener('click', () => $('#avatarFile').click());
  $('#avatarFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { $('#personaAvatarPreview').innerHTML = `<img src="${r.result}">`; $('#personaAvatarPreview').dataset.avatar = r.result; };
    r.readAsDataURL(f);
  });
  $('#btnRemoveAvatar').addEventListener('click', () => { $('#personaAvatarPreview').innerHTML = '<span id="personaAvatarDefault">👤</span>'; delete $('#personaAvatarPreview').dataset.avatar; });
  $('#btnCharacters').addEventListener('click', () => { renderCharList(); openModal('charModal'); });
  $('#btnNewChar').addEventListener('click', () => openCharEdit(null));
  $('#btnImportChar').addEventListener('click', () => $('#importCharFile').click());
  $('#importCharFile').addEventListener('change', e => { if (e.target.files[0]) importCharFile(e.target.files[0]); e.target.value = ''; });
  $('#btnSaveChar').addEventListener('click', saveCharFromUI);
  $('#btnExportChar').addEventListener('click', () => { if (S.editingCharId) exportChar(S.editingCharId); });
  $('#btnCharUploadAvatar').addEventListener('click', () => $('#charAvatarFile').click());
  $('#charAvatarFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#charAvatarPreview').innerHTML = `<img src="${r.result}">`; }; r.readAsDataURL(f); });
  $('#charAvatarPreview').addEventListener('click', () => $('#charAvatarFile').click());
  $('#btnCharRemoveAvatar').addEventListener('click', () => { $('#charAvatarPreview').innerHTML = '🎭'; });
  $('#btnExportAll').addEventListener('click', exportChats);
  $('#btnImport').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', e => { if (e.target.files[0]) importChats(e.target.files[0]); e.target.value = ''; });
  $('#btnNewChat').addEventListener('click', () => { createChat(); closeSidebar(); });
  $('#searchChats').addEventListener('input', e => renderChatList(e.target.value));
  $('#btnAttach').addEventListener('click', () => $('#attachFile').click());
  $('#attachFile').addEventListener('change', e => { if (e.target.files[0]) importCharFile(e.target.files[0]); e.target.value = ''; });
  // Background image
  $('#btnUploadBg')?.addEventListener('click', () => $('#bgFile')?.click());
  $('#bgFile')?.addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { S.settings.bgImage = r.result; saveAll(); applyBgImage(); toast('背景图已设置', 'success'); };
    r.readAsDataURL(f);
  });
  $('#btnRemoveBg')?.addEventListener('click', () => { S.settings.bgImage = ''; saveAll(); applyBgImage(); toast('背景图已移除', 'info'); });
  $('#cfgBgOpacity')?.addEventListener('input', e => { if ($('#bgOpacityVal')) $('#bgOpacityVal').textContent = Math.round(e.target.value * 100) + '%'; });
}
function bindQuickPrompts() { $$('.prompt-chip').forEach(b => b.addEventListener('click', () => { $('#inputMessage').value = b.dataset.prompt; autoResize(); sendMessage(); })); }

// ===== INIT =====
function init() {
  loadAll(); applyTheme(S.settings.theme || 'catbox'); applyBgImage();
  setupModals(); bindAll(); setupCtxMenu();
  renderChatList(); renderMessages(); updateModelBadge(); updateMsgCount(); renderWelcomeChars();
  const inp = $('#inputMessage');
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
  inp.addEventListener('input', autoResize);
  $('#btnSend').addEventListener('click', sendMessage);
  $('#btnStop').addEventListener('click', stopGen);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
