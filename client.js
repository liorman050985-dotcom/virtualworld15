// Simple text wrap and speech bubble drawing
function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3); // cap lines
}

function drawSpeechBubble(x, y, text, zoom) {
  const pad = 6 / zoom;
  const maxWidth = 180 / zoom;
  ctx.font = `${13/zoom}px system-ui, Arial`;
  const lines = wrapText(ctx, text, maxWidth);
  const lineHeight = 16 / zoom;
  const width = Math.min(maxWidth, Math.max(...lines.map(l => ctx.measureText(l).width), 40/zoom));
  const height = lines.length * lineHeight + pad*2;
  const rx = x - width/2 - pad;
  const ry = y - height - 12/zoom;

  // Bubble box
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1.5 / zoom;
  roundedRect(ctx, rx, ry, width + pad*2, height, 8/zoom);
  ctx.fill();
  ctx.stroke();
  // Tail
  ctx.beginPath();
  ctx.moveTo(x - 6/zoom, y - 12/zoom);
  ctx.lineTo(x + 0, y - 4/zoom);
  ctx.lineTo(x + 6/zoom, y - 12/zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Text
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x, ry + pad + lineHeight/2 + i*lineHeight);
  }
  ctx.restore();
}

// התחברות ל‑Socket.IO בנתיב המותאם אישית שתואם לשרת
const socket = io({ path: '/game-io' });

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimapContainer = document.getElementById('minimapContainer');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap ? minimap.getContext('2d') : null;
const minimapToggleBtn = document.getElementById('minimapToggle');
const soundToggleBtn = document.getElementById('soundToggle');
// Login elements
const loginOverlay = document.getElementById('loginOverlay');
const loginUsernameInput = document.getElementById('loginUsername');
const loginPasswordInput = document.getElementById('loginPassword');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const loginErrorEl = document.getElementById('loginError');
const statusEl = document.getElementById('status');
const onlineEl = document.getElementById('online');
const nameInput = document.getElementById('name');
const saveNameBtn = document.getElementById('saveName');
const logoutBtn = document.getElementById('logoutBtn');
const chatEl = document.getElementById('chat');
const chatToggleBtn = document.getElementById('chatToggle');
const messagesEl = document.getElementById('messages');
const emojiBtn = document.getElementById('emojiBtn');
const emojiPanel = document.getElementById('emojiPanel');
const bagBtn = document.getElementById('bagBtn');
const bagPanel = document.getElementById('bagPanel');
const shopBtn = document.getElementById('shopBtn');
const shopPanel = document.getElementById('shopPanel');
const scoreDisplay = document.getElementById('scoreDisplay');
const leaderboardBtn = document.getElementById('leaderboardBtn');
const leaderboardPanel = document.getElementById('leaderboardPanel');
const leaderboardList = document.getElementById('leaderboardList');
const closeLeaderboard = document.getElementById('closeLeaderboard');
const adminBtn = document.getElementById('adminBtn');
const adminPanel = document.getElementById('adminPanel');
const closeAdmin = document.getElementById('closeAdmin');
const adminStats = document.getElementById('adminStats');
const adminPlayers = document.getElementById('adminPlayers');

let myId = null;
let world = { width: 2000, height: 2000 };
const players = {}; // id -> { id, x, y, name, color, score, coins }
const collectibles = {}; // id -> { id, x, y, type, value }
let collectibleTypes = {};
let leaderboard = [];
let isAdmin = false;

function updateAdminUi() {
  if (!adminBtn) return;
  // כפתור פאנל מנהלים יופיע רק למנהלים אמיתיים
  adminBtn.style.display = isAdmin ? 'inline-block' : 'none';
}

// Audio: צלילי חיבור / שיר רקע
let audioCtx = null;
let masterGain = null;
let bgInterval = null;
// הפעלת סאונד כברירת מחדל – הסאונד יתחיל אוטומטית כשנכנסים למשחק (אם הדפדפן מרשה)
let soundEnabled = true;

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.6;
  masterGain.connect(audioCtx.destination);
}

function playJoinSound() {
  if (!soundEnabled) return;
  if (!audioCtx) initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 880;
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.3, now + 0.02);
  gain.gain.linearRampToValueAtTime(0, now + 0.25);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.3);
}

function startBackgroundMusic() {
  if (!soundEnabled) return;
  if (!audioCtx) initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (bgInterval) return;

  // מוזיקת רקע מרגיעה – גל סינוס נמוך + לופ רך, בלי "פסנתר"
  bgInterval = setInterval(() => {
    if (!soundEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;

    // צליל בסיסי איטי (פד רך)
    const baseOsc = audioCtx.createOscillator();
    const baseGain = audioCtx.createGain();
    baseOsc.type = 'sine';
    // נבחר אחת מכמה תדרים נמוכים ליצירת אווירה רגועה
    const freqs = [140, 176, 196]; // תווים נמוכים ונעימים
    const f = freqs[Math.floor(Math.random() * freqs.length)];
    baseOsc.frequency.value = f;
    baseGain.gain.setValueAtTime(0, now);
    baseGain.gain.linearRampToValueAtTime(0.04, now + 0.3);
    baseGain.gain.linearRampToValueAtTime(0.0, now + 3.0);

    baseOsc.connect(baseGain);
    baseGain.connect(masterGain);
    baseOsc.start(now);
    baseOsc.stop(now + 3.2);

    // "אויר" שקט ברקע (noise עדין מסונן)
    const noise = audioCtx.createBufferSource();
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 1.5, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }
    noise.buffer = buffer;
    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 800;
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(0, now);
    noiseGain.gain.linearRampToValueAtTime(0.015, now + 0.4);
    noiseGain.gain.linearRampToValueAtTime(0, now + 1.5);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noise.start(now);
    noise.stop(now + 1.6);
  }, 3200);
}

function stopBackgroundMusic() {
  if (bgInterval) {
    clearInterval(bgInterval);
    bgInterval = null;
  }
}

// Camera & player visuals
// zoom - הערך הנוכחי על המסך
// targetZoom - הערך שאליו מתקרבים בהדרגה (לזום חלק בלי קפיצות)
const CAMERA = { zoom: 1, targetZoom: 1 };
const PLAYER_SCALE = 1.35; // make player a bit bigger
const SMOOTHING = 14; // higher = snappier

// For orientation and smoother visuals
const lastPos = {}; // id -> {x,y}
const lastAngle = {}; // id -> rad
const walkPhase = {}; // id -> phase for walk cycle
let lastTime = performance.now();
// Click-to-move target (world coords)
let currentTarget = null;
// Chat bubbles per player
const bubbles = {}; // id -> { text, ts }
// Smoothed render positions
const renderPos = {}; // id -> {x,y}

function updateMinimapSize() {
  if (!minimap) return;
  const expanded = minimapContainer && minimapContainer.classList.contains('expanded');
  const size = expanded ? 320 : 180;
  minimap.width = size;
  minimap.height = size;
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  updateMinimapSize();
}
window.addEventListener('resize', resize);
resize();

// Click-to-move: set a destination on click, keep moving until arrival
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const me = players[myId];
  if (!me) return;
  // Screen -> world with zoomed camera centered on me
  const wx = (me.x) + (sx - canvas.width/2) / CAMERA.zoom;
  const wy = (me.y) + (sy - canvas.height/2) / CAMERA.zoom;
  currentTarget = {
    x: Math.max(0, Math.min(world.width, wx)),
    y: Math.max(0, Math.min(world.height, wy))
  };
});
// Right-click cancels target
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); currentTarget = null; });

// Send movement toward target at 30fps while a target exists
setInterval(() => {
  const me = players[myId];
  if (!me || !currentTarget) return;
  const dx = currentTarget.x - me.x;
  const dy = currentTarget.y - me.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 3) { currentTarget = null; return; }
  socket.emit('player:moveTo', currentTarget);
}, 33);

// Chat UI
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');

// --- Simple login helpers + hashing סיסמה בצד הלקוח ---

async function hashPasswordClient(password) {
  const enc = new TextEncoder().encode(String(password));
  const buf = await crypto.subtle.digest('SHA-256', enc);
  const view = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function emitLogin(username, password, cb) {
  const passHash = await hashPasswordClient(password);
  socket.emit('auth:login', { username, passHash }, cb);
}

async function emitRegister(username, password, cb) {
  const passHash = await hashPasswordClient(password);
  socket.emit('auth:register', { username, passHash }, cb);
}
function hideLoginOverlay() {
  if (loginOverlay) {
    loginOverlay.style.display = 'none';
  }
}

function showLoginError(msg) {
  if (loginErrorEl) {
    loginErrorEl.textContent = msg || '';
  }
}

function tryAutoLogin() {
  if (!loginUsernameInput || !loginPasswordInput) return;
  const raw = window.localStorage.getItem('gameUserCreds');
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (!data || !data.username || !data.password) return;
    loginUsernameInput.value = data.username;
    loginPasswordInput.value = data.password;
    emitLogin(data.username, data.password, (res) => {
      if (res && res.ok) {
        hideLoginOverlay();
        showLoginError('');
        if (nameInput) {
          nameInput.value = data.username;
          nameInput.disabled = true;
        }
        if (saveNameBtn) {
          saveNameBtn.disabled = true;
        }

        // עדכן הרשאת מנהל גם בהתחברות אוטומטית
        isAdmin = !!res.isAdmin;
        updateAdminUi();
      } else if (res && res.error) {
        showLoginError(res.error);
      }
    });
  } catch (_e) {
    // ignore broken localStorage
  }
}

// Logout: clear saved user and חזרה למסך התחברות
if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    try {
      window.localStorage.removeItem('gameUserCreds');
    } catch (_e) {}

    // ננקה את השם המוצג למעלה
    if (nameInput) {
      nameInput.value = '';
      nameInput.disabled = false;
    }
    if (saveNameBtn) saveNameBtn.disabled = false;

    // יציאה מחשבון – ודא שהלקוח מפסיק להתנהג כמנהל
    isAdmin = false;
    updateAdminUi();

    // נציג שוב את חלון ההתחברות / הרשמה
    if (loginOverlay) {
      loginOverlay.style.display = 'flex';
    }
    if (loginUsernameInput) loginUsernameInput.value = '';
    if (loginPasswordInput) loginPasswordInput.value = '';
    showLoginError('');
  });
}

if (loginBtn && loginUsernameInput && loginPasswordInput) {
  loginBtn.addEventListener('click', async () => {
    const username = loginUsernameInput.value.trim();
    const password = loginPasswordInput.value;
    if (!username || !password) {
      showLoginError('נא למלא שם משתמש וסיסמה');
      return;
    }
    emitLogin(username, password, (res) => {
      if (res && res.ok) {
        window.localStorage.setItem('gameUserCreds', JSON.stringify({ username, password }));
        hideLoginOverlay();
        showLoginError('');
        if (nameInput) {
          nameInput.value = username;
          // עדכן גם שם בשרת (ליתר ביטחון)
          socket.emit('player:updateName', username);
          nameInput.disabled = true;
        }
        if (saveNameBtn) {
          saveNameBtn.disabled = true;
        }

        // עדכן הרשאת מנהל לפי מה שהשרת החזיר
        isAdmin = !!res.isAdmin;
        updateAdminUi();
      } else if (res && res.error) {
        showLoginError(res.error);
      } else {
        showLoginError('שגיאה בהתחברות');
      }
    });
  });
}

if (registerBtn && loginUsernameInput && loginPasswordInput) {
  registerBtn.addEventListener('click', async () => {
    const username = loginUsernameInput.value.trim();
    const password = loginPasswordInput.value;
    if (!username || !password) {
      showLoginError('נא למלא שם משתמש וסיסמה');
      return;
    }
    emitRegister(username, password, (res) => {
      if (res && res.ok) {
        window.localStorage.setItem('gameUserCreds', JSON.stringify({ username, password }));
        hideLoginOverlay();
        showLoginError('');
        if (nameInput) {
          nameInput.value = username;
          socket.emit('player:updateName', username);
          nameInput.disabled = true;
        }
        if (saveNameBtn) {
          saveNameBtn.disabled = true;
        }

        // עדכון הרשאת מנהל על פי תשובת השרת
        isAdmin = !!res.isAdmin;
        updateAdminUi();
      } else if (res && res.error) {
        showLoginError(res.error);
      } else {
        showLoginError('שגיאה בהרשמה');
      }
    });
  });
}

// Emoji picker
const EMOJIS = ['🙂','😂','😍','👍','🔥','❤️','🎉','✨','😎','🤔','🙏','👏','😴','🤖','🐱','⚽','🎮','🎵','🍕','🍔','🍟','🍩','🍓','☕','🌙','🌧️','🌈','🚀','📷','💡','🧠'];
function renderEmojiPanel() {
  emojiPanel.innerHTML = '';
  EMOJIS.forEach(ch => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'emojiItem';
    b.textContent = ch;
    b.addEventListener('click', () => {
      insertAtCursor(chatInput, ch);
      closeEmojiPanel();
    });
    emojiPanel.appendChild(b);
  });
}
function openEmojiPanel() {
  if (!emojiPanel.classList.contains('open')) {
    renderEmojiPanel();
    emojiPanel.classList.add('open');
    emojiPanel.setAttribute('aria-hidden', 'false');
  }
}
function closeEmojiPanel() {
  emojiPanel.classList.remove('open');
  emojiPanel.setAttribute('aria-hidden', 'true');
}
function toggleEmojiPanel() {
  if (emojiPanel.classList.contains('open')) closeEmojiPanel(); else openEmojiPanel();
}
function insertAtCursor(input, text) {
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  const v = input.value;
  input.value = v.slice(0, start) + text + v.slice(end);
  const pos = start + text.length;
  input.setSelectionRange(pos, pos);
  input.focus();
}
emojiBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleEmojiPanel(); });
document.addEventListener('click', (e) => {
  if (!emojiPanel.contains(e.target) && e.target !== emojiBtn) closeEmojiPanel();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeEmojiPanel(); });

// Bag / Inventory UI next to emoji button — modal window with close button
// פריטי התחלה שניתנים ללבישה
const STARTER_ITEMS = [
  { key: 'Apple',         name: 'תפוח',           type: 'wear-hand',  icon: '🍎' },
  { key: 'StarterShirt',  name: 'חולצת התחלה',   type: 'wear-shirt', icon: '👕' },
  { key: 'StarterPants',  name: 'מכנס התחלה',    type: 'wear-pants', icon: '👖' },
  { key: 'StarterHat',    name: 'כובע התחלה',    type: 'wear-hat',   icon: '🧢' },
];
let shopItems = {};
const inventory = [];

// סינון קטגוריות בחנות / תיק
let currentShopFilter = 'all'; // 'all' | 'shirts' | 'pants' | 'hair' | 'accessories'
let currentBagFilter = 'all';

function getItemCategory(slot, id) {
  if (slot === 'shirt') return 'shirts';
  if (slot === 'pants') return 'pants';
  if (slot === 'hair') return 'hair';
  // כל השאר – אביזרים (חרב, מגן, כובעים, גלימות וכו׳)
  return 'accessories';
}
function addSystemMessage(text) {
  const div = document.createElement('div');
  div.className = 'msg system';
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
function positionBagPanel() {
  // מרכזי: אין מיקום יחסי, המודאל ממורכז ע"י Flex על #bagPanel.
  if (bagPanel) { bagPanel.style.left = ''; bagPanel.style.top = ''; }
}
function renderBagPanel() {
  bagPanel.innerHTML = '';
  const win = document.createElement('div');
  win.className = 'bagWindow';
  const header = document.createElement('div');
  header.className = 'bagHeader';
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'תיק — פריטי התחלה';
  const close = document.createElement('button');
  close.className = 'closeBtn';
  close.type = 'button';
  close.textContent = '✕';
  close.addEventListener('click', () => closeBagPanel());
  header.appendChild(title); header.appendChild(close);
  const body = document.createElement('div');
  body.className = 'bagBody';

  // Tabs for categories
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  const bagCategories = [
    { key: 'all', label: 'הכל' },
    { key: 'shirts', label: 'חולצות' },
    { key: 'pants', label: 'מכנסיים' },
    { key: 'hair', label: 'שיער' },
    { key: 'accessories', label: 'אביזרים' }
  ];
  const activeFilter = currentBagFilter || 'all';
  bagCategories.forEach(cat => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = cat.label;
    btn.className = 'tabBtn' + (activeFilter === cat.key ? ' active' : '');
    btn.addEventListener('click', () => {
      currentBagFilter = cat.key;
      renderBagPanel();
    });
    tabs.appendChild(btn);
  });
  body.appendChild(tabs);

  const grid = document.createElement('div');
  grid.className = 'bagGrid';

  // Helper: קטגוריה לפריטי התחלה
  function starterCategory(item) {
    if (item.type === 'wear-shirt') return 'shirts';
    if (item.type === 'wear-pants') return 'pants';
    if (item.type === 'wear-hat') return 'accessories';
    if (item.type === 'wear-hand') return 'accessories';
    return 'accessories';
  }

  const filter = activeFilter;

  const me = players[myId];

  STARTER_ITEMS.forEach(item => {
    const cat = starterCategory(item);
    if (filter !== 'all' && filter !== cat) return;

    let slot = null;
    if (item.type === 'wear-hand') slot = 'hand';
    else if (item.type === 'wear-shirt') slot = 'shirt';
    else if (item.type === 'wear-pants') slot = 'pants';
    else if (item.type === 'wear-hat') slot = 'hat';

    const isEquipped =
      !!me &&
      !!me.clothes &&
      slot &&
      me.clothes[slot] === item.key;

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'bagCell' + (isEquipped ? ' equipped' : '');
    const icon = document.createElement('div'); icon.className = 'icon'; icon.textContent = item.icon || '🎒';
    const name = document.createElement('div'); name.className = 'name'; name.textContent = item.name;
    cell.appendChild(icon); cell.appendChild(name);
    cell.addEventListener('click', () => {
      if (!slot) return;
      const meNow = players[myId];
      const currently =
        meNow && meNow.clothes ? meNow.clothes[slot] : null;
      const alreadyOn = currently === item.key;

      if (alreadyOn) {
        // הסר את הפריט מהגוף
        socket.emit('player:equip', { slot, itemId: null });
        addSystemMessage('הורדת: ' + item.name);
      } else {
        // לבש את הפריט
        socket.emit('player:equip', { slot, itemId: item.key });
        if (slot === 'hand') {
          addSystemMessage('לבשת על היד: ' + item.name);
        } else {
          addSystemMessage('לבשת: ' + item.name);
        }
      }
      closeBagPanel();
    });
    grid.appendChild(cell);
  });

  // Add shop items to bag if owned
  if (me && me.inventory) {
    me.inventory.forEach(itemId => {
      const item = shopItems[itemId];
      if (!item) return;
      const cat = getItemCategory(item.slot, itemId);
      if (filter !== 'all' && filter !== cat) return;
      
      const isEquipped =
        !!me &&
        !!me.clothes &&
        me.clothes[item.slot] === itemId;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'bagCell' + (isEquipped ? ' equipped' : '');
      
      // Icons based on slot/type
      let iconChar = '🎒';
      if (item.slot === 'hand') iconChar = '🗡️';
      else if (item.slot === 'offhand') iconChar = '🛡️';
      else if (item.slot === 'hat') iconChar = '⛑️';
      else if (item.slot === 'cape') iconChar = '🧣';
      else if (item.slot === 'shirt') iconChar = '👕';
      else if (item.slot === 'pants') iconChar = '👖';
      else if (item.slot === 'hair') iconChar = '💇';

      const icon = document.createElement('div'); icon.className = 'icon'; icon.textContent = iconChar;
      const name = document.createElement('div'); name.className = 'name'; name.textContent = item.name;
      
      cell.appendChild(icon); cell.appendChild(name);
      
      // Click to equip / unequip
      cell.addEventListener('click', () => {
        const meNow = players[myId];
        const current =
          meNow && meNow.clothes ? meNow.clothes[item.slot] : null;
        const alreadyOn = current === itemId;

        if (alreadyOn) {
          socket.emit('player:equip', { slot: item.slot, itemId: null });
          addSystemMessage('הורדת: ' + item.name);
        } else {
          socket.emit('player:equip', { slot: item.slot, itemId: itemId });
          addSystemMessage('לבשת: ' + item.name);
        }
        closeBagPanel();
      });
      
      grid.appendChild(cell);
    });
  }

  body.appendChild(grid);
  win.appendChild(header); win.appendChild(body);
  bagPanel.appendChild(win);
}
function openBagPanel() {
  if (!bagPanel.classList.contains('open')) {
    renderBagPanel();
    bagPanel.classList.add('open');
    bagPanel.setAttribute('aria-hidden', 'false');
  }
}
function closeBagPanel() {
  bagPanel.classList.remove('open');
  bagPanel.setAttribute('aria-hidden', 'true');
}
function toggleBagPanel() {
  if (bagPanel.classList.contains('open')) closeBagPanel(); else openBagPanel();
}
if (bagBtn) {
  bagBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleBagPanel(); });
}
// סגור את התיק רק בלחיצה על הרקע הכהה (לא כשמשנים קטגוריות)
document.addEventListener('click', (e) => {
  if (bagPanel && e.target === bagPanel) closeBagPanel();
});

// Shop UI
function renderShopPanel() {
  shopPanel.innerHTML = '';
  const win = document.createElement('div');
  win.className = 'shopWindow';
  
  const header = document.createElement('div');
  header.className = 'shopHeader';
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'חנות חפצים';
  const close = document.createElement('button');
  close.className = 'closeBtn';
  close.type = 'button';
  close.textContent = '✕';
  close.addEventListener('click', () => closeShopPanel());
  header.appendChild(title); header.appendChild(close);
  
  const body = document.createElement('div');
  body.className = 'shopBody';

  // Tabs for shop categories
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  const shopCategories = [
    { key: 'all', label: 'הכל' },
    { key: 'shirts', label: 'חולצות' },
    { key: 'pants', label: 'מכנסיים' },
    { key: 'hair', label: 'שיער' },
    { key: 'accessories', label: 'אביזרים' }
  ];
  const activeShopFilter = currentShopFilter || 'all';
  shopCategories.forEach(cat => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = cat.label;
    btn.className = 'tabBtn' + (activeShopFilter === cat.key ? ' active' : '');
    btn.addEventListener('click', () => {
      currentShopFilter = cat.key;
      renderShopPanel();
    });
    tabs.appendChild(btn);
  });
  body.appendChild(tabs);

  const grid = document.createElement('div');
  grid.className = 'shopGrid';
  
  const me = players[myId];
  const myCoins = me ? (me.coins || 0) : 0;
  const myInv = me ? (me.inventory || []) : [];

  const filter = activeShopFilter;

  Object.keys(shopItems).forEach(id => {
    const item = shopItems[id];
    const cat = getItemCategory(item.slot, id);
    if (filter !== 'all' && filter !== cat) return;
    const owned = myInv.includes(id);
    const canAfford = myCoins >= item.cost;
    
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'shopCell';
    if (owned) cell.classList.add('owned');
    else if (!canAfford) cell.classList.add('cant-afford');
    
    let iconChar = '🛒';
    if (item.slot === 'hand') iconChar = '🗡️';
    else if (item.slot === 'offhand') iconChar = '🛡️';
    else if (item.slot === 'hat') iconChar = '⛑️';
    else if (item.slot === 'cape') iconChar = '🧣';
    else if (item.slot === 'shirt') iconChar = '👕';
    else if (item.slot === 'pants') iconChar = '👖';
    else if (item.slot === 'hair') iconChar = '💇';

    const icon = document.createElement('div'); icon.className = 'icon'; icon.textContent = iconChar;
    const name = document.createElement('div'); name.className = 'name'; name.textContent = item.name;
    const price = document.createElement('div'); price.className = 'price'; 
    price.textContent = owned ? 'נקנה' : `${item.cost} 🪙`;
    
    cell.appendChild(icon); cell.appendChild(name); cell.appendChild(price);
    
    cell.addEventListener('click', () => {
      if (owned) return;
      if (!canAfford) {
        addSystemMessage('אין לך מספיק מטבעות!');
        return;
      }
      // Optimistic update handled by server response usually, but we can emit immediately
      socket.emit('shop:buy', id);
    });
    
    grid.appendChild(cell);
  });
  
  body.appendChild(grid);
  win.appendChild(header); win.appendChild(body);
  shopPanel.appendChild(win);
}

function openShopPanel() {
  if (!shopPanel.classList.contains('open')) {
    renderShopPanel();
    shopPanel.classList.add('open');
    shopPanel.setAttribute('aria-hidden', 'false');
  }
}
function closeShopPanel() {
  shopPanel.classList.remove('open');
  shopPanel.setAttribute('aria-hidden', 'true');
}
function toggleShopPanel() {
  if (shopPanel.classList.contains('open')) closeShopPanel(); else openShopPanel();
}

if (shopBtn) {
  shopBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleShopPanel(); });
}
// סגור את החנות רק בלחיצה על הרקע הכהה (לא כשמשנים קטגוריות)
document.addEventListener('click', (e) => {
  if (shopPanel && e.target === shopPanel) closeShopPanel();
});

// Toggle history overlay
chatToggleBtn.addEventListener('click', () => {
  const open = chatEl.classList.toggle('history-open');
  chatToggleBtn.setAttribute('aria-expanded', String(open));
  chatToggleBtn.textContent = open ? 'סגור היסטוריה' : 'הצג היסטוריה';
  if (open) {
    // scroll to bottom when opening
    messagesEl.scrollTop = messagesEl.scrollHeight;
    messagesEl.setAttribute('aria-hidden', 'false');
  } else {
    messagesEl.setAttribute('aria-hidden', 'true');
  }
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (text) socket.emit('chat:message', text);
  chatInput.value = '';
});

socket.on('chat:message', (m) => {
  const div = document.createElement('div');
  div.className = 'msg';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = m.name + ':';
  const text = document.createElement('span');
  text.textContent = ' ' + m.text;
  div.appendChild(name);
  div.appendChild(text);
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  // show bubble above the speaking player for a few seconds
  // נשתמש ב-performance.now כדי שיהיה תואם לזמן ב-draw()
  bubbles[m.id] = { text: String(m.text || '').slice(0, 200), ts: performance.now() };
});

saveNameBtn.addEventListener('click', () => {
  const n = nameInput.value.trim() || 'שחקן';
  socket.emit('player:updateName', n);
});

// Socket events
socket.on('connect', () => {
  statusEl.textContent = 'מחובר';
  // נסה להתחבר אוטומטית לפי משתמש שנשמר בדפדפן
  tryAutoLogin();
});

socket.on('disconnect', () => {
  statusEl.textContent = 'מנותק';
  if (onlineEl) onlineEl.textContent = 'מחוברים: 0';
});

socket.on('init', (state) => {
  myId = state.id;
  world = state.world;
  shopItems = state.shopItems || {};
  collectibleTypes = state.collectibleTypes || {};
  Object.keys(state.players).forEach((id) => {
    players[id] = state.players[id];
    lastPos[id] = { x: players[id].x, y: players[id].y };
    renderPos[id] = { x: players[id].x, y: players[id].y };
    lastAngle[id] = 0;
    walkPhase[id] = 0;
  });
  if (state.collectibles) {
    Object.keys(state.collectibles).forEach(id => {
      collectibles[id] = state.collectibles[id];
    });
  }
  if (state.leaderboard) {
    leaderboard = state.leaderboard;
    updateLeaderboard();
  }

  // קבל הרשאת מנהל מהשרת (אם המשתמש הנוכחי הוא אחד המנהלים)
  if (typeof state.isAdmin === 'boolean') {
    isAdmin = state.isAdmin;
    updateAdminUi();
  } else {
    isAdmin = false;
    updateAdminUi();
  }
  statusEl.textContent = 'מחובר';
  if (onlineEl) onlineEl.textContent = 'מחוברים: ' + Object.keys(players).length;
  updateScoreDisplay();
  if (isAdmin) renderAdminPanel();

  // ניסוי להפעיל מוזיקת רקע אוטומטית כשנכנסים למשחק (יתכן שבחלק מהדפדפנים יידרש קליק ראשון)
  if (soundEnabled) {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    startBackgroundMusic();
  }
});

socket.on('player:join', (p) => { 
  players[p.id] = p; 
  lastPos[p.id] = { x: p.x, y: p.y };
  renderPos[p.id] = { x: p.x, y: p.y };
  lastAngle[p.id] = 0;
  walkPhase[p.id] = 0;
  if (onlineEl) onlineEl.textContent = 'מחוברים: ' + Object.keys(players).length;
  if (isAdmin) renderAdminPanel();
  // צליל חיבור נחמד כאשר שחקן חדש מצטרף
  if (p.id !== myId) {
    playJoinSound();
  }
});
socket.on('player:update', (p) => { 
  // שמור את כל השדות הקיימים (כולל isStarred, isInvisible, coins, score) כדי שלא יאבדו
  if (players[p.id]) {
    const existing = players[p.id];
    // עדכן את כל השדות חוץ ממטבעות וניקוד
    const { coins, score, ...rest } = p;
    Object.assign(existing, rest);
    // עדכן מטבעות וניקוד: תמיד קח מהשרת אם הוא שולח ערך
    if (typeof p.coins === 'number') {
      existing.coins = p.coins;
    }
    if (typeof p.score === 'number') {
      existing.score = p.score;
    }
  } else {
    players[p.id] = p;
    // וודא שהמטבעות והניקוד תמיד מספרים
    if (players[p.id].coins === undefined || players[p.id].coins === null) {
      players[p.id].coins = 0;
    }
    if (players[p.id].score === undefined || players[p.id].score === null) {
      players[p.id].score = 0;
    }
  }
  // עדכן את התצוגה אם זה השחקן שלי
  if (p.id === myId) {
    updateScoreDisplay();
  }
  // עדכן את פאנל המנהלים אם הוא פתוח
  if (isAdmin && adminPanel && adminPanel.classList.contains('open')) {
    renderAdminPanel();
  }
});
socket.on('collectible:spawn', (c) => { collectibles[c.id] = c; });
socket.on('collectible:collected', (data) => {
  delete collectibles[data.collectibleId];
  // עדכן את המטבעות והניקוד של השחקן שאוסף
  if (players[data.playerId]) {
    players[data.playerId].score = data.score;
    players[data.playerId].coins = data.coins;
  }
  if (data.playerId === myId) {
    updateScoreDisplay();
    // הצג אפקט מטבעות בלבד (אין יותר ניקוד / מטבעות כחולים)
    const collectibleType = data.collectibleType;
    const typeInfo = collectibleTypes[collectibleType];
    
    if (typeInfo && typeInfo.givesCoins) {
      const oldCoins = (players[myId]?.coins || 0) - (data.value || 0);
      const coinsGained = data.coins - oldCoins;
      if (coinsGained > 0) {
        showCoinsCollectionEffect(coinsGained);
      }
    }
  }
  if (isAdmin) renderAdminPanel();
});
socket.on('leaderboard:update', (lb) => {
  leaderboard = lb;
  updateLeaderboard();
});
socket.on('admin:coinsGranted', (data) => {
  const amount = data && typeof data.amount === 'number' ? data.amount : 0;
  const fromName = (data && data.fromName) || 'מנהל';
  if (amount > 0) {
    showAdminGiftNotice(amount, fromName);
    // גם הודעת מערכת בצ'אט כדי שהשחקן יראה בהיסטוריה
    addSystemMessage(`קיבלת ${amount} מטבעות ממנהל (${fromName}).`);
  }
});
socket.on('player:leave', (id) => { 
  delete players[id]; 
  delete lastPos[id]; 
  delete renderPos[id];
  delete lastAngle[id]; 
  delete walkPhase[id];
  if (onlineEl) onlineEl.textContent = 'מחוברים: ' + Object.keys(players).length;
  if (isAdmin) renderAdminPanel();
});

// Coins / leaderboard UI functions
function updateScoreDisplay() {
  const me = players[myId];
  if (!scoreDisplay || !me) return;
  scoreDisplay.textContent = `מטבעות: ${me.coins || 0}`;
}

function updateLeaderboard() {
  if (!leaderboardList) return;
  leaderboardList.innerHTML = '';
  if (leaderboard.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'leaderboardEmpty';
    empty.textContent = 'אין תוצאות עדיין';
    leaderboardList.appendChild(empty);
    return;
  }
  leaderboard.forEach((entry, index) => {
    const row = document.createElement('div');
    row.className = 'leaderboardRow';
    if (entry.id === myId) row.classList.add('isMe');
    const rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = `${index + 1}.`;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = entry.name;
    const score = document.createElement('span');
    score.className = 'score';
    score.textContent = `${entry.coins} מטבעות`;
    row.appendChild(rank);
    row.appendChild(name);
    row.appendChild(score);
    leaderboardList.appendChild(row);
  });
}

function showCollectionEffect(points) {
  // Create floating text effect
  const me = players[myId];
  if (!me) return;
  const rp = renderPos[myId] || { x: me.x, y: me.y };
  const effect = {
    text: `+${points}`,
    x: rp.x,
    y: rp.y - 30,
    life: 1.0,
    vy: -30
  };
  collectionEffects.push(effect);
}

function showCoinsAddedEffect(coins) {
  // Create floating text effect for coins added from admin panel
  const me = players[myId];
  if (!me) return;
  const rp = renderPos[myId] || { x: me.x, y: me.y };
  const effect = {
    text: `+${coins} 🪙`,
    x: rp.x,
    y: rp.y - 30,
    life: 1.5,
    vy: -30,
    color: '#FFD700' // Gold color for coins
  };
  collectionEffects.push(effect);
}

function showCoinsCollectionEffect(coins) {
  // Create floating text effect for coins collected from map
  const me = players[myId];
  if (!me) return;
  const rp = renderPos[myId] || { x: me.x, y: me.y };
  const effect = {
    text: `+${coins} 🪙`,
    x: rp.x,
    y: rp.y - 30,
    life: 1.0,
    vy: -30,
    color: '#FFD700' // Gold color for coins
  };
  collectionEffects.push(effect);
}

const collectionEffects = []; // { text, x, y, life, vy }

// חלונית קופצת כאשר מנהל מוסיף לי מטבעות
let adminGiftOverlay = null;
function showAdminGiftNotice(amount, fromName) {
  if (adminGiftOverlay) {
    adminGiftOverlay.remove();
    adminGiftOverlay = null;
  }
  adminGiftOverlay = document.createElement('div');
  adminGiftOverlay.className = 'adminGiftOverlay';
  const win = document.createElement('div');
  win.className = 'adminGiftWindow';

  const header = document.createElement('div');
  header.className = 'adminGiftHeader';
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'מזל טוב!';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'closeBtn';
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => {
    adminGiftOverlay.remove();
    adminGiftOverlay = null;
  });
  header.appendChild(title);
  header.appendChild(closeBtn);

  const body = document.createElement('div');
  body.className = 'adminGiftBody';
  const msg = document.createElement('p');
  msg.textContent = `מזל טוב! קיבלת ${amount} מטבעות ממנהל.`;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = `מנהל (${fromName || 'מנהל'}) שלח לך את המתנה הזאת. אפשר להשתמש במטבעות בחנות כדי לקנות חפצים מיוחדים.`;
  body.appendChild(msg);
  body.appendChild(hint);

  win.appendChild(header);
  win.appendChild(body);
  adminGiftOverlay.appendChild(win);
  document.body.appendChild(adminGiftOverlay);

  adminGiftOverlay.addEventListener('click', (e) => {
    if (e.target === adminGiftOverlay) {
      adminGiftOverlay.remove();
      adminGiftOverlay = null;
    }
  });
}

// ציור מיני-מפה בצד ימין
function drawMinimap() {
  if (!minimap || !minimapCtx) return;
  const mw = minimap.width;
  const mh = minimap.height;
  minimapCtx.clearRect(0, 0, mw, mh);

  // רקע
  minimapCtx.fillStyle = '#0b140b';
  minimapCtx.fillRect(0, 0, mw, mh);

  if (!world || !world.width || !world.height) return;

  const sx = mw / world.width;
  const sy = mh / world.height;
  const scale = Math.min(sx, sy);
  const wPix = world.width * scale;
  const hPix = world.height * scale;
  const offX = (mw - wPix) / 2;
  const offY = (mh - hPix) / 2;

  // מסגרת עולם
  minimapCtx.strokeStyle = '#3c6f3c';
  minimapCtx.lineWidth = 2;
  minimapCtx.strokeRect(offX, offY, wPix, hPix);

  // אוספים
  minimapCtx.fillStyle = '#ffd700';
  for (const id in collectibles) {
    const c = collectibles[id];
    const x = offX + c.x * scale;
    const y = offY + c.y * scale;
    minimapCtx.beginPath();
    minimapCtx.arc(x, y, 2, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  // שחקנים
  for (const id in players) {
    const p = players[id];
    // כבדוק בלתי נראה – לא להציג לאחרים
    if (p.isInvisible && id !== myId) continue;
    const x = offX + p.x * scale;
    const y = offY + p.y * scale;
    minimapCtx.beginPath();
    if (id === myId) {
      minimapCtx.fillStyle = '#00e0ff';
      minimapCtx.arc(x, y, 4, 0, Math.PI * 2);
    } else {
      minimapCtx.fillStyle = '#ffffff';
      minimapCtx.arc(x, y, 3, 0, Math.PI * 2);
    }
    minimapCtx.fill();
  }
}

// קליק על המיני-מפה – התשגרות למיקום שנבחר
if (minimap) {
  minimap.addEventListener('click', (e) => {
    if (!world || !world.width || !world.height) return;
    const rect = minimap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const mw = minimap.width;
    const mh = minimap.height;
    const sx = mw / world.width;
    const sy = mh / world.height;
    const scale = Math.min(sx, sy);
    const wPix = world.width * scale;
    const hPix = world.height * scale;
    const offX = (mw - wPix) / 2;
    const offY = (mh - hPix) / 2;

    const wx = (mx - offX) / scale;
    const wy = (my - offY) / scale;
    if (wx < 0 || wy < 0 || wx > world.width || wy > world.height) return;

    socket.emit('player:teleport', { x: wx, y: wy });
  });
}

// כפתור מפה: הגדלה / הקטנה (פתיחה / מיזעור)
if (minimapToggleBtn && minimapContainer) {
  minimapToggleBtn.addEventListener('click', () => {
    const expanded = minimapContainer.classList.toggle('expanded');
    updateMinimapSize();
    minimapToggleBtn.textContent = expanded ? 'מזער מפה' : 'מפה';
  });
}

// כפתור סאונד – הפעלת / כיבוי צלילים
if (soundToggleBtn) {
  soundToggleBtn.addEventListener('click', async () => {
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
      if (!audioCtx) initAudio();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      soundToggleBtn.textContent = '🔊';
      startBackgroundMusic();
    } else {
      soundToggleBtn.textContent = '🔇';
      stopBackgroundMusic();
    }
  });
}

// Leaderboard panel controls
if (leaderboardBtn) {
  leaderboardBtn.addEventListener('click', () => {
    leaderboardPanel.classList.add('open');
    leaderboardPanel.setAttribute('aria-hidden', 'false');
    socket.emit('leaderboard:request');
  });
}
if (closeLeaderboard) {
  closeLeaderboard.addEventListener('click', () => {
    leaderboardPanel.classList.remove('open');
    leaderboardPanel.setAttribute('aria-hidden', 'true');
  });
}
document.addEventListener('click', (e) => {
  if (leaderboardPanel && !leaderboardPanel.contains(e.target) && e.target !== leaderboardBtn) {
    leaderboardPanel.classList.remove('open');
    leaderboardPanel.setAttribute('aria-hidden', 'true');
  }
});

// Simple admin dashboard (local only, with basic "secret" prompt)
function renderAdminPanel() {
  if (!adminPanel || !adminStats || !adminPlayers) return;

  const me = players[myId];
  const playerCount = Object.keys(players).length;
  const collectibleCount = Object.keys(collectibles).length;
  const speed = world && typeof world.speed === 'number' ? world.speed : '—';

  adminStats.innerHTML = `
    <div><strong>שחקנים מחוברים:</strong> ${playerCount}</div>
    <div><strong>אוספים במפה:</strong> ${collectibleCount}</div>
    <div><strong>גודל עולם:</strong> ${world.width} × ${world.height}</div>
    <div><strong>מהירות שחקן (שרת):</strong> ${speed}</div>
    ${me ? `<div class="meLine"><strong>את/ה:</strong> ${me.name || 'שחקן'} (מטבעות: ${me.coins || 0})</div>` : ''}
  `;

  // כפתורי קיצור להוספת מטבעות לעצמי ישירות מהכותרת
  if (me) {
    const selfControls = document.createElement('div');
    selfControls.style.marginTop = '6px';
    selfControls.style.display = 'flex';
    selfControls.style.gap = '6px';

    const add50 = document.createElement('button');
    add50.type = 'button';
    add50.textContent = '+50 🪙 לעצמי';
    add50.className = 'adminSelfCoinsBtn';
    add50.addEventListener('click', () => {
      // עדכון מקומי מהיר
      const mePlayer = players[myId];
      if (!mePlayer) return;
      mePlayer.coins = (mePlayer.coins || 0) + 50;
      updateScoreDisplay();
      showCoinsAddedEffect(50);
      renderAdminPanel();
      socket.emit('admin:addCoins', { targetId: myId, amount: 50 });
    });

    const add500 = document.createElement('button');
    add500.type = 'button';
    add500.textContent = '+500 🪙 לעצמי';
    add500.className = 'adminSelfCoinsBtn';
    add500.addEventListener('click', () => {
      const mePlayer = players[myId];
      if (!mePlayer) return;
      mePlayer.coins = (mePlayer.coins || 0) + 500;
      updateScoreDisplay();
      showCoinsAddedEffect(500);
      renderAdminPanel();
      socket.emit('admin:addCoins', { targetId: myId, amount: 500 });
    });

    selfControls.appendChild(add50);
    selfControls.appendChild(add500);
    adminStats.appendChild(selfControls);
  }

  adminPlayers.innerHTML = '';
  if (playerCount === 0) {
    const empty = document.createElement('div');
    empty.textContent = 'אין שחקנים מחוברים כרגע.';
    empty.style.color = '#888';
    adminPlayers.appendChild(empty);
    return;
  }

  Object.values(players).forEach(p => {
    const row = document.createElement('div');
    row.className = 'adminPlayerRow' + (p.id === myId ? ' me' : '');

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = p.name || 'שחקן';

    const id = document.createElement('div');
    id.className = 'id';
    id.textContent = p.id;

    const score = document.createElement('div');
    score.className = 'score';
  score.textContent = `${p.coins || 0} 🪙`;

    const controls = document.createElement('div');
    controls.className = 'controls';

    // כפתור כוכב מנהל – רלוונטי רק לעצמי (אבל כולם רואים את הכוכב במשחק)
    if (p.id === myId) {
      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      const starred = !!p.isStarred;
      starBtn.textContent = starred ? '⭐' : '☆';
      starBtn.title = 'לבוש כוכב מנהל (כוכב שיופיע לכולם)';
      if (starred) starBtn.classList.add('is-on');
      starBtn.addEventListener('click', () => {
        const player = players[p.id];
        if (!player) return;
        const next = !player.isStarred;
        player.isStarred = next;        // עדכון מקומי כדי שהכפתור והכוכב יגיבו מיד
        renderAdminPanel();
        socket.emit('admin:setFlags', { targetId: p.id, isStarred: next });
      });
      controls.appendChild(starBtn);
    }

    const invisBtn = document.createElement('button');
    invisBtn.type = 'button';
    invisBtn.textContent = p.isInvisible ? '👻' : '👁️';
    invisBtn.title = 'הפוך לבלתי נראה לשחקנים רגילים';
    if (p.isInvisible) invisBtn.classList.add('is-on');
    invisBtn.addEventListener('click', () => {
      const player = players[p.id];
      if (!player) return;
      const nextInv = !player.isInvisible;
      player.isInvisible = nextInv;     // עדכון מקומי מיידי
      renderAdminPanel();
      socket.emit('admin:setFlags', { targetId: p.id, isInvisible: nextInv });
    });

    controls.appendChild(invisBtn);

    // כפתור להוספת מטבעות - עם תפריט נפתח
    const addCoinsContainer = document.createElement('div');
    addCoinsContainer.className = 'adminAddCoinsContainer';
    
    const addCoinsBtn = document.createElement('button');
    addCoinsBtn.type = 'button';
    addCoinsBtn.textContent = '🪙+';
    addCoinsBtn.title = 'הוסף מטבעות לשחקן';
    addCoinsBtn.className = 'adminAddCoinsBtn';
    
    const addCoinsMenu = document.createElement('div');
    addCoinsMenu.className = 'adminAddCoinsMenu';
    addCoinsMenu.style.display = 'none';
    
    // כפתורים מהירים
    const quickAmounts = [10, 50, 100, 500];
    quickAmounts.forEach(amt => {
      const quickBtn = document.createElement('button');
      quickBtn.type = 'button';
      quickBtn.textContent = `+${amt}`;
      quickBtn.className = 'adminAddCoinsQuickBtn';
      quickBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        addCoinsToPlayer(p.id, amt);
        addCoinsMenu.style.display = 'none';
      });
      addCoinsMenu.appendChild(quickBtn);
    });
    
    // כפתור להזנה ידנית
    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.textContent = 'הזן סכום...';
    customBtn.className = 'adminAddCoinsCustomBtn';
    customBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addCoinsMenu.style.display = 'none';
      const amount = prompt(`כמה מטבעות להוסיף ל-${p.name || 'שחקן'}?`, '10');
      if (amount === null) return;
      const num = parseInt(amount, 10);
      if (isNaN(num) || num <= 0) {
        alert('אנא הכנס מספר חיובי');
        return;
      }
      addCoinsToPlayer(p.id, num);
    });
    addCoinsMenu.appendChild(customBtn);
    
    addCoinsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isVisible = addCoinsMenu.style.display !== 'none';
      addCoinsMenu.style.display = isVisible ? 'none' : 'block';
    });
    
    // סגור תפריט כשלוחצים מחוץ לו
    document.addEventListener('click', (e) => {
      if (!addCoinsContainer.contains(e.target)) {
        addCoinsMenu.style.display = 'none';
      }
    });
    
    addCoinsContainer.appendChild(addCoinsBtn);
    addCoinsContainer.appendChild(addCoinsMenu);
    controls.appendChild(addCoinsContainer);
    
    // פונקציה להוספת מטבעות עם אנימציה
    function addCoinsToPlayer(playerId, amount) {
      const player = players[playerId];
      if (!player) return;
      
      // עדכון מקומי מיידי (optimistic update)
      const oldCoins = player.coins || 0;
      player.coins = oldCoins + amount;
      
      // עדכן תצוגה
      if (player.id === myId) {
        updateScoreDisplay();
        // אנימציה ויזואלית
        showCoinsAddedEffect(amount);
      }
      
      // עדכן את הפאנל מיד
      renderAdminPanel();
      
      // שלח לשרת
      socket.emit('admin:addCoins', { targetId: playerId, amount: amount });
    }
    row.appendChild(name);
    row.appendChild(id);
    row.appendChild(score);
    row.appendChild(controls);
    adminPlayers.appendChild(row);
  });
}

if (adminBtn && adminPanel) {
  // כפתור פאנל מנהלים זמין רק למשתמשים שהשרת סימן כמנהלים (למשל lior / liorman)
  adminBtn.addEventListener('click', () => {
    if (!isAdmin) {
      alert('רק מנהלים מורשים יכולים לפתוח את פאנל המנהלים.');
      return;
    }
    // מנהלים אמיתיים עדיין יכולים לפתוח את כל פריטי החנות לעצמם
    socket.emit('admin:unlockAllItems');
    renderAdminPanel();
    adminPanel.classList.add('open');
    adminPanel.setAttribute('aria-hidden', 'false');
  });
}

if (closeAdmin && adminPanel) {
  closeAdmin.addEventListener('click', () => {
    adminPanel.classList.remove('open');
    adminPanel.setAttribute('aria-hidden', 'true');
  });
}

document.addEventListener('click', (e) => {
  if (
    adminPanel &&
    adminPanel.classList.contains('open') &&
    !adminPanel.contains(e.target) &&
    e.target !== adminBtn
  ) {
    adminPanel.classList.remove('open');
    adminPanel.setAttribute('aria-hidden', 'true');
  }
});

// Drawing helpers for a simple humanoid sprite
function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w)/2, Math.abs(h)/2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawHumanoid(x, y, isMe, color, phase, amp, scale = 1, clothes = {}) {
  const s = scale;
  // Shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 14*s, 14*s, 6*s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cape (Behind everything)
  if (clothes && clothes.cape === 'MagicCape') {
    ctx.save();
    ctx.translate(x, y + Math.sin(phase*2)*2*s);
    ctx.fillStyle = '#9370db'; // Purple
    ctx.beginPath();
    ctx.moveTo(-6*s, -8*s);
    ctx.lineTo(6*s, -8*s);
    ctx.lineTo(8*s + Math.sin(phase)*4*s, 16*s);
    ctx.lineTo(-8*s + Math.sin(phase)*4*s, 16*s);
    ctx.fill();
    ctx.restore();
  }

  // Bobbing while walking
  const bob = Math.sin(phase * 2) * 1.5 * amp * s;

  ctx.save();
  ctx.translate(x, y + bob);

  // Torso – גוף בסיס + שכבת חולצה "על" הגוף
  let baseTorsoColor = '#caa37a'; // צבע גוף ברירת מחדל מתחת לבגדים
  ctx.fillStyle = baseTorsoColor;
  ctx.strokeStyle = '#222';        // בלי מסגרת לבנה מיוחדת לשחקן שלי
  ctx.lineWidth = 2 * s;

  // צורת גוף אנושית: כתפיים, מותניים, אגן
  ctx.beginPath();
  // כתף שמאל
  ctx.moveTo(-6*s, -8*s);
  // כתף ימין
  ctx.lineTo(6*s, -8*s);
  // צד ימין – ירידה מהכתף דרך החזה למותן
  ctx.quadraticCurveTo(7*s, -2*s, 4.5*s, 2*s);
  // צד ימין – מהמותן לאגן
  ctx.quadraticCurveTo(3.5*s, 6*s, 2.5*s, 9*s);
  // תחתית אגן
  ctx.quadraticCurveTo(0, 12*s, -2.5*s, 9*s);
  // צד שמאל – אגן למותן
  ctx.quadraticCurveTo(-3.5*s, 6*s, -4.5*s, 2*s);
  // צד שמאל – מותן לחזה ולכתף
  ctx.quadraticCurveTo(-7*s, -2*s, -6*s, -8*s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // שכבת חולצה מעל הגוף – נראית כמו בגד עם שרוולים וצווארון
  if (clothes && clothes.shirt) {
    let shirtColor = color || '#3b6cff';
    let accent = '#ffffff';
    if (clothes.shirt === 'GalaxyShirt') {
      shirtColor = '#201a4f';
      accent = '#8ab4ff';
    } else if (clothes.shirt === 'ForestShirt') {
      shirtColor = '#1f5c3a';
      accent = '#a6e3b4';
    } else if (clothes.shirt === 'StarterShirt') {
      shirtColor = '#3465a4';
      accent = '#d0e4ff';
    }

    // גוף החולצה
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    // קווי מתאר זהים לגוף אבל מעט פנימה כדי לתת תחושה של שכבה
    ctx.moveTo(-5.8*s, -8*s);
    ctx.lineTo(5.8*s, -8*s);
    ctx.quadraticCurveTo(6.8*s, -2*s, 4.2*s, 2*s);
    ctx.quadraticCurveTo(3.2*s, 5.5*s, 2.2*s, 8.3*s);
    ctx.quadraticCurveTo(0, 10.8*s, -2.2*s, 8.3*s);
    ctx.quadraticCurveTo(-3.2*s, 5.5*s, -4.2*s, 2*s);
    ctx.quadraticCurveTo(-6.8*s, -2*s, -5.8*s, -8*s);
    ctx.closePath();
    ctx.fill();

    // צווארון V קטן
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2*s;
    ctx.beginPath();
    ctx.moveTo(-2.2*s, -8*s);
    ctx.lineTo(0, -4.5*s);
    ctx.lineTo(2.2*s, -8*s);
    ctx.stroke();

    // שרוולים קצרים בצידי הכתפיים
    ctx.fillStyle = shirtColor;
    // שרוול שמאל
    ctx.beginPath();
    ctx.moveTo(-6*s, -8*s);
    ctx.lineTo(-8*s, -6*s);
    ctx.lineTo(-7*s, -3.5*s);
    ctx.lineTo(-5.6*s, -5*s);
    ctx.closePath();
    ctx.fill();
    // שרוול ימין
    ctx.beginPath();
    ctx.moveTo(6*s, -8*s);
    ctx.lineTo(8*s, -6*s);
    ctx.lineTo(7*s, -3.5*s);
    ctx.lineTo(5.6*s, -5*s);
    ctx.closePath();
    ctx.fill();

    // דקורציה לפי סוג החולצה
    if (clothes.shirt === 'GalaxyShirt') {
      // כמה "כוכבים" לבנים על החולצה
      ctx.fillStyle = '#e5f0ff';
      const stars = [
        [-2*s, -2*s], [1.5*s, -1*s], [0*s, 1*s],
        [3*s, 0*s], [-3*s, 3*s]
      ];
      stars.forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 0.8*s, 0, Math.PI*2);
        ctx.fill();
      });
    } else if (clothes.shirt === 'ForestShirt') {
      // פס אנכי בהיר באמצע
      ctx.fillStyle = 'rgba(210, 240, 210, 0.5)';
      ctx.beginPath();
      ctx.moveTo(-1*s, -8*s);
      ctx.lineTo(1*s, -8*s);
      ctx.lineTo(1.5*s, 8*s);
      ctx.lineTo(-1.5*s, 8*s);
      ctx.closePath();
      ctx.fill();
    } else if (clothes.shirt === 'StarterShirt') {
      // שני פסים אופקיים בחלק התחתון
      ctx.strokeStyle = 'rgba(230, 240, 255, 0.8)';
      ctx.lineWidth = 1*s;
      ctx.beginPath();
      ctx.moveTo(-4.5*s, 5.5*s);
      ctx.lineTo(4.5*s, 5.5*s);
      ctx.moveTo(-4*s, 7*s);
      ctx.lineTo(4*s, 7*s);
      ctx.stroke();
    }
  }

  // Head
  ctx.beginPath();
  ctx.fillStyle = '#ddd';
  ctx.strokeStyle = '#222';            // בלי הילה לבנה מיוחדת לשחקן עצמו
  ctx.lineWidth = 1.4 * s;
  ctx.arc(0, -16*s, 7*s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hat/Helmet / כובע
  if (clothes && clothes.hat === 'DiamondHelmet') {
    ctx.fillStyle = '#0ff'; // Cyan
    ctx.strokeStyle = '#008b8b';
    ctx.lineWidth = 2*s;
    ctx.beginPath();
    ctx.arc(0, -17*s, 8*s, Math.PI, 0); // Dome
    ctx.lineTo(8*s, -12*s); // Side
    ctx.lineTo(-8*s, -12*s); // Side
    ctx.fill();
    ctx.stroke();
    // Shine
    ctx.fillStyle = '#e0ffff';
    ctx.beginPath(); ctx.arc(-3*s, -20*s, 2*s, 0, Math.PI*2); ctx.fill();
  } else if (clothes && clothes.hat === 'RoyalHat') {
    // כובע מלכותי
    ctx.fillStyle = '#8b0000';
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2*s;
    ctx.beginPath();
    ctx.moveTo(-7*s, -18*s);
    ctx.lineTo(0, -22*s);
    ctx.lineTo(7*s, -18*s);
    ctx.lineTo(7*s, -14*s);
    ctx.lineTo(-7*s, -14*s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // אבנים
    ctx.fillStyle = '#00e0ff';
    ctx.beginPath(); ctx.arc(0, -19*s, 1.4*s, 0, Math.PI*2); ctx.fill();
  } else if (clothes && clothes.hat === 'StarterHat') {
    // כובע התחלה פשוט
    ctx.fillStyle = '#2c3e50';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5*s;
    ctx.beginPath();
    ctx.arc(0, -17*s, 7*s, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }
  // Hair styles – רק אם אין כובע מיוחד
  else {
    const hairStyle = clothes && clothes.hair;
    if (hairStyle === 'HairShortBrown') {
      // שיער קצר חום
      ctx.fillStyle = '#5c3b1a';
      ctx.beginPath();
      ctx.arc(0, -17*s, 7.2*s, Math.PI, 0);
      ctx.fill();
      // קצת קווצות מקדימה
      ctx.strokeStyle = '#3b2614';
      ctx.lineWidth = 1.2*s;
      ctx.beginPath(); ctx.moveTo(-3*s, -16*s); ctx.lineTo(-2*s, -14.5*s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo( 0*s, -16*s); ctx.lineTo( 0*s, -14.5*s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo( 3*s, -16*s); ctx.lineTo( 2*s, -14.5*s); ctx.stroke();
    } else if (hairStyle === 'HairLongBrown') {
      // שיער ארוך – יורד לצדדים
      ctx.fillStyle = '#5c3b1a';
      ctx.beginPath();
      ctx.arc(0, -17*s, 7.5*s, Math.PI, 0);
      ctx.fill();
      // גדילים יורדים
      ctx.beginPath();
      ctx.moveTo(-6*s, -14*s);
      ctx.quadraticCurveTo(-7*s, -6*s, -4*s, 0*s);
      ctx.quadraticCurveTo(-3*s, -2*s, -3*s, -6*s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(6*s, -14*s);
      ctx.quadraticCurveTo(7*s, -6*s, 4*s, 0*s);
      ctx.quadraticCurveTo(3*s, -2*s, 3*s, -6*s);
      ctx.fill();
    } else if (hairStyle === 'HairSpikyBlue') {
      // שיער בסיס כחול שמכסה את הראש
      ctx.fillStyle = '#1565c0';
      ctx.beginPath();
      // הראש במרכז -16*s עם רדיוס 7*s → בסיס שיער קצת מעל, רדיוס דומה
      ctx.arc(0, -17.2*s, 7.3*s, Math.PI, 0);
      ctx.fill();

      // שיער קוצים כחול – קוצים מעל הראש, לא על המצח
      ctx.fillStyle = '#1e88e5';
      ctx.beginPath();
      ctx.moveTo(-6*s, -20*s);
      ctx.lineTo(-4*s, -27*s);
      ctx.lineTo(-2*s, -20*s);
      ctx.lineTo( 0*s, -28*s);
      ctx.lineTo( 2*s, -20*s);
      ctx.lineTo( 4*s, -27*s);
      ctx.lineTo( 6*s, -20*s);
      ctx.closePath();
      ctx.fill();
    } else {
      // Hair default – כובע שיער בסיסי
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath();
      ctx.arc(0, -17*s, 7*s, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = 1.5*s;
      ctx.strokeStyle = '#2a1d12';
      ctx.beginPath(); ctx.moveTo(-3*s, -16*s); ctx.lineTo(-1*s, -14*s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo( 0*s, -16*s); ctx.lineTo( 0*s, -14*s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo( 3*s, -16*s); ctx.lineTo( 1*s, -14*s); ctx.stroke();
    }
  }

  // Eyes – לבן + אישון שחור
  const eyeY = -17*s;
  const eyeOffsetX = 2.4*s;
  // לובן העין
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-eyeOffsetX, eyeY, 1.6*s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( eyeOffsetX, eyeY, 1.6*s, 0, Math.PI * 2); ctx.fill();
  // אישונים
  ctx.fillStyle = '#111111';
  const pupilY = eyeY + 0.4*s;
  ctx.beginPath(); ctx.arc(-eyeOffsetX, pupilY, 0.7*s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( eyeOffsetX, pupilY, 0.7*s, 0, Math.PI * 2); ctx.fill();

  // Nose – קו קצר עם קצוות מעוגלים (בלי "שפיצים" בצדדים)
  ctx.save();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 0.6*s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -15.8*s);
  ctx.lineTo(0, -15.0*s);
  ctx.stroke();
  ctx.restore();

  // Mouth – פה עם שיניים ולשון
  const mouthY = -13.6*s;
  const mouthW = 4.4*s;
  const mouthH = 2.4*s;
  // מסגרת הפה
  ctx.fillStyle = '#5b2b2b';
  ctx.beginPath();
  ctx.ellipse(0, mouthY, mouthW/2, mouthH/2, 0, 0, Math.PI * 2);
  ctx.fill();

  // שיניים עליונות – פס לבן בחלק העליון
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath();
  ctx.rect(-mouthW/2 + 0.2*s, mouthY - mouthH/2 + 0.1*s, mouthW - 0.4*s, mouthH/2);
  ctx.fill();

  // לשון – חצי עיגול אדמדם בחלק התחתון
  ctx.fillStyle = '#d55454';
  ctx.beginPath();
  ctx.arc(0, mouthY + mouthH/4, mouthW/3, 0, Math.PI, false);
  ctx.fill();

  // Arms swing (opposite to legs)
  const armSwing = Math.sin(phase + Math.PI) * 4 * amp * s;
  ctx.lineWidth = 3*s;
  ctx.strokeStyle = '#ccc';
  
  // Left Arm – מחובר לכתף שמאל של הגוף
  ctx.beginPath();
  ctx.moveTo(-6*s, -6*s);              // נקודת כתף שמאל על הגוף
  ctx.lineTo(-14*s, -2*s + armSwing);  // כף יד שמאל
  ctx.stroke();
  // Right Arm – מחובר לכתף ימין של הגוף
  ctx.beginPath();
  ctx.moveTo( 6*s, -6*s);              // נקודת כתף ימין על הגוף
  ctx.lineTo( 14*s, -2*s - armSwing);  // כף יד ימין
  ctx.stroke();

  // Held Items (Hand)
  if (clothes && clothes.hand) {
    // מיקום היד הימנית
    ctx.save();
    ctx.translate(16*s, -0 - armSwing);

    if (clothes.hand === 'SwordOfFire') {
      ctx.rotate(-Math.PI/4 + armSwing * 0.1); // Point forward/up
      
      // Hilt
      ctx.lineWidth = 2*s;
      ctx.strokeStyle = '#444';
      ctx.beginPath(); ctx.moveTo(0, 2*s); ctx.lineTo(0, -2*s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2*s, 0); ctx.lineTo(2*s, 0); ctx.stroke();
      
      // Blade (Fire)
      ctx.fillStyle = '#ff4500'; // OrangeRed
      ctx.beginPath();
      ctx.moveTo(-1*s, -2*s);
      ctx.lineTo(1*s, -2*s);
      ctx.lineTo(0, -14*s);
      ctx.fill();
      
      // Glow
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 5*s;
      ctx.strokeStyle = '#ffa500';
      ctx.stroke();
    } else if (clothes.hand === 'Apple') {
      // תפוח ביד – עיגול אדום קטן
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.arc(0, -4*s, 3*s, 0, Math.PI*2);
      ctx.fill();
      // עלה קטן
      ctx.fillStyle = '#2ecc71';
      ctx.beginPath();
      ctx.ellipse(1.5*s, -7*s, 1.2*s, 0.7*s, -0.4, 0, Math.PI*2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Offhand Items (Shield)
  if (clothes && clothes.offhand === 'GoldShield') {
    ctx.save();
    // Attach to left hand
    ctx.translate(-16*s, -0 + armSwing);
    
    ctx.fillStyle = '#ffd700';
    ctx.strokeStyle = '#daa520';
    ctx.lineWidth = 1.5*s;
    
    ctx.beginPath();
    ctx.arc(0, 4*s, 6*s, 0, Math.PI*2);
    ctx.fill();
    ctx.stroke();
    
    // Detail
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 4*s, 2*s, 0, Math.PI*2); ctx.fill();
    
    ctx.restore();
  }

  // Legs walking animation
  const leftAng = Math.sin(phase) * 0.5 * amp;
  const rightAng = Math.sin(phase + Math.PI) * 0.5 * amp;
  ctx.lineWidth = 4*s;
  // צבע מכנסיים – ברירת מחדל או פריטי חנות/התחלה
  let legsColor = '#bbb';
  if (clothes && clothes.pants === 'ShadowPants') {
    legsColor = '#222';
  } else if (clothes && clothes.pants === 'SkyPants') {
    legsColor = '#4fa3ff';
  } else if (clothes && clothes.pants === 'StarterPants') {
    legsColor = '#555';
  }
  ctx.strokeStyle = legsColor;
  // Left leg
  ctx.save();
  ctx.translate(-5*s, 10*s);
  ctx.rotate(leftAng);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, (8 + amp * 2) * s); ctx.stroke();
  ctx.restore();
  // Right leg
  ctx.save();
  ctx.translate(5*s, 10*s);
  ctx.rotate(rightAng);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, (8 + amp * 2) * s); ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// Rendering
function draw() {
  requestAnimationFrame(draw);
  const now = performance.now();
  // הגבל את dt כדי למנוע קפיצות גדולות (nap / מעבר טאב) שגורמות לרעידות
  let dt = (now - (lastTime || now)) / 1000;
  if (dt > 0.05) dt = 0.05;
  lastTime = now;
  const me = players[myId];
  const rme = me ? (renderPos[myId] || { x: me.x, y: me.y }) : null;
  const cx = rme ? rme.x : world.width / 2;
  const cy = rme ? rme.y : world.height / 2;

  // עדכון זום חלק לכיוון היעד (zoom smoothing)
  if (CAMERA.targetZoom && CAMERA.targetZoom !== CAMERA.zoom) {
    const zoomLerp = 1 - Math.exp(-10 * dt); // מספר גדול יותר = התאמה מהירה יותר
    CAMERA.zoom += (CAMERA.targetZoom - CAMERA.zoom) * zoomLerp;
  }

  // Clear
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Camera transform (world -> screen)
  const zoom = CAMERA.zoom;
  const viewW = canvas.width / zoom;
  const viewH = canvas.height / zoom;
  const left = cx - viewW / 2;
  const top = cy - viewH / 2;

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);

  // רקע בסיסי - דשא ירוק נעים
  const bgGradient = ctx.createLinearGradient(0, 0, 0, world.height);
  bgGradient.addColorStop(0, '#88d86b');   // ירוק בהיר למעלה
  bgGradient.addColorStop(1, '#52a641');   // ירוק כהה למטה
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, world.width, world.height);

  // אזורי נוי – שבילים ו"אזורי פארק" פשוטים
  ctx.save();
  const pathWidth = 80;
  ctx.fillStyle = '#c9a16b'; // שביל חום-זהוב
  // שביל אופקי באמצע העולם
  ctx.fillRect(0, world.height / 2 - pathWidth / 2, world.width, pathWidth);
  // שביל אנכי באמצע העולם
  ctx.fillRect(world.width / 2 - pathWidth / 2, 0, pathWidth, world.height);

  // "אגם" קטן בפינה אחת
  ctx.fillStyle = '#4aa3ff';
  const lakeRadius = 140;
  ctx.beginPath();
  ctx.arc(world.width * 0.2, world.height * 0.25, lakeRadius, 0, Math.PI * 2);
  ctx.fill();

  // אזור חול/חוף ליד האגם
  ctx.fillStyle = 'rgba(230, 210, 150, 0.9)';
  ctx.beginPath();
  ctx.arc(world.width * 0.2 + 40, world.height * 0.25 + 30, lakeRadius * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // מרקם דשא עדין עם שוני בין "מרובעים"
  const TILE = 64;
  const startX = Math.floor(left / TILE) * TILE;
  const startY = Math.floor(top / TILE) * TILE;
  const endX = left + viewW + TILE;
  const endY = top + viewH + TILE;

  for (let x = startX; x < endX; x += TILE) {
    for (let y = startY; y < endY; y += TILE) {
      const ix = Math.floor(x / TILE);
      const iy = Math.floor(y / TILE);

      // רעש פשוט כדי לקבל גוונים שונים של דשא
      const noise = Math.sin(ix * 0.7) * Math.cos(iy * 0.6);
      let grassColor;
      if (noise > 0.4) {
        grassColor = 'rgba(140, 210, 90, 0.65)'; // דשא בהיר
      } else if (noise > 0) {
        grassColor = 'rgba(115, 190, 80, 0.7)';
      } else if (noise > -0.4) {
        grassColor = 'rgba(95, 170, 70, 0.7)';
      } else {
        grassColor = 'rgba(80, 150, 60, 0.75)'; // דשא כהה
      }
      ctx.fillStyle = grassColor;
      ctx.fillRect(x, y, TILE, TILE);

      // פרחים קטנים פה ושם
      const hash = (ix * 73856093) ^ (iy * 19349663);
      const flowerChance = hash & 15; // 0-15
      if (flowerChance === 0) {
        const fx = x + (hash % TILE);
        const fy = y + ((hash >> 4) % TILE);
        ctx.fillStyle = '#ffef5b';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (flowerChance === 1) {
        const fx = x + (hash % TILE);
        const fy = y + ((hash >> 4) % TILE);
        ctx.fillStyle = '#ff6ba8';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // World bounds with glow
  ctx.save();
  ctx.strokeStyle = 'rgba(120,160,255,0.35)';
  ctx.lineWidth = 8 / zoom; // keep roughly constant on screen
  ctx.shadowColor = 'rgba(80,120,255,0.4)';
  ctx.shadowBlur = 12 / zoom;
  ctx.strokeRect(0, 0, world.width, world.height);
  ctx.restore();

  // Draw collectibles
  const collectibleAnimTime = now * 0.002;
  for (const id in collectibles) {
    const c = collectibles[id];
    const typeInfo = collectibleTypes[c.type];
    if (!typeInfo) continue;
    
    // Animated floating effect
    const floatY = c.y + Math.sin(collectibleAnimTime * 2 + c.x * 0.01) * 3;
    const pulse = 1 + Math.sin(collectibleAnimTime * 3 + c.x * 0.01) * 0.15;
    const radius = typeInfo.radius * pulse;
    
    ctx.save();
    // Glow
    ctx.shadowColor = typeInfo.color;
    ctx.shadowBlur = 8 / zoom;
    // Main circle
    ctx.fillStyle = typeInfo.color;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(c.x, floatY, radius, 0, Math.PI * 2);
    ctx.fill();
    // Icon
    ctx.font = `${(radius * 1.2) / zoom}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 1;
    ctx.fillText(typeInfo.icon, c.x, floatY);
    ctx.restore();
  }

  // Target marker (only my client knows it)
  if (currentTarget) {
    const t = performance.now() * 0.003;
    const r = 12 + Math.sin(t) * 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(120,200,255,0.9)';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath(); ctx.arc(currentTarget.x, currentTarget.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(currentTarget.x - r - 4, currentTarget.y); ctx.lineTo(currentTarget.x + r + 4, currentTarget.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(currentTarget.x, currentTarget.y - r - 4); ctx.lineTo(currentTarget.x, currentTarget.y + r + 4); ctx.stroke();
    ctx.restore();
  }

  // Draw players
  for (const id in players) {
    const p = players[id];

    // Invisible players: מוסתרים לשחקנים אחרים, אבל הבעלים עצמו עדיין רואה את עצמו
    if (p.isInvisible && id !== myId) {
      continue;
    }

    // Smooth render position towards latest server position
    const rp = renderPos[id] || { x: p.x, y: p.y };
    const alpha = 1 - Math.exp(-SMOOTHING * dt);
    rp.x += (p.x - rp.x) * alpha;
    rp.y += (p.y - rp.y) * alpha;
    renderPos[id] = rp;

    // Movement for animation based on smoothed motion
    const lp = lastPos[id] || { x: rp.x, y: rp.y };
    const vx = rp.x - lp.x;
    const vy = rp.y - lp.y;
    const speed = Math.hypot(vx, vy);
    const moving = speed > 0.01;
    const freq = moving ? 6 * (0.6 + Math.min(speed * 60, 6) / 6) : 0; // scale a bit
    walkPhase[id] = (walkPhase[id] || 0) + freq * dt;
    const phase = walkPhase[id] || 0;
    const amp = moving ? Math.min(speed * 8, 1) : 0; // from smoothed px/frame to amplitude

    drawHumanoid(rp.x, rp.y, id === myId, p.color, phase, amp, PLAYER_SCALE, p.clothes);

    // Name label – מתחת לדמות (לא מעל הראש)
    ctx.font = `${14/zoom}px system-ui, Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#eee';
    const nameY = rp.y + 30 * PLAYER_SCALE; // קצת מתחת לרגליים
    ctx.fillText(p.name || 'שחקן', rp.x, nameY);

    // Admin star מתחת לשם – כוכב צהוב שכולם רואים כאשר isStarred true
    // משתמשים ב-rp (smoothed position) כדי שהכוכב יזוז חלק עם השחקן
    if (p.isStarred) {
      ctx.save();
      ctx.font = `${16/zoom}px system-ui, Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFD700';
      // הכוכב מצויר מתחת לשם השחקן
      const starY = nameY + 16/zoom;
      ctx.fillText('⭐', rp.x, starY);
      ctx.restore();
    }

    // Speech bubble if any
    const b = bubbles[id];
    // בועה מעל השחקן נשארת עד 7 שניות ואז נעלמת
    if (b) {
      if (now - b.ts < 7000) {
        drawSpeechBubble(rp.x, rp.y - 36 * PLAYER_SCALE, b.text, zoom);
      } else {
        // מחק בועות ישנות כדי שלא יישארו בזיכרון
        delete bubbles[id];
      }
    }

    // Save last smoothed pos for next frame
    lastPos[id] = { x: rp.x, y: rp.y };
  }

  // Draw collection effects (floating +points text)
  for (let i = collectionEffects.length - 1; i >= 0; i--) {
    const eff = collectionEffects[i];
    eff.life -= dt * 1.5;
    eff.y += eff.vy * dt;
    eff.vy *= 0.95;
    if (eff.life <= 0) {
      collectionEffects.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.font = `${20/zoom}px system-ui, Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // תמוך בצבע מותאם אישית (למטבעות) או צבע ברירת מחדל (לניקוד)
    const baseColor = eff.color || '#FFD700'; // ברירת מחדל: זהב
    const r = parseInt(baseColor.slice(1, 3), 16);
    const g = parseInt(baseColor.slice(3, 5), 16);
    const b = parseInt(baseColor.slice(5, 7), 16);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${eff.life})`;
    ctx.strokeStyle = `rgba(0, 0, 0, ${eff.life * 0.5})`;
    ctx.lineWidth = 2 / zoom;
    ctx.strokeText(eff.text, eff.x, eff.y);
    ctx.fillText(eff.text, eff.x, eff.y);
    ctx.restore();
  }

  ctx.restore();

  // Subtle vignette light to add depth (screen space)
  const grd = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 50, canvas.width/2, canvas.height/2, Math.max(canvas.width, canvas.height)/1.15);
  grd.addColorStop(0, 'rgba(255,255,255,0.05)');
  grd.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = grd;
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // מיני-מפה
  drawMinimap();
}
requestAnimationFrame(draw);

// Mouse wheel zoom in/out (מוגבל: אפשר טיפה להתרחק, ועד פי 3 להתקרב פנימה)
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY > 0 ? 0.9 : 1.1;
  // מינימום זום החוצה 0.9 (עוד יותר קרוב לדמות), מקסימום זום פנימה 3
  const newZoom = Math.max(0.9, Math.min(3, CAMERA.targetZoom * factor));
  CAMERA.targetZoom = parseFloat(newZoom.toFixed(3));
}, { passive: false });
