// common.js — общее для index.html, admin.html и kitchen.html.
// Нужны до него: menu.js, config.js (и supabase-js, если страница работает с заказами).
(function () {
  const C = window.APP_CONFIG;

  // Блюда по id: { id, p, n, d, img, cat }
  const DISH = {};
  MENU.forEach((c) => c.items.forEach((it) => { DISH[it.id] = Object.assign({ cat: c }, it); }));

  // Ссылка «Перевести» для свободного текста гостя: открывает Google Translate, ключ не нужен
  const translateUrl = (text, to) =>
    'https://translate.google.com/?sl=auto&tl=' + encodeURIComponent(to) + '&op=translate&text=' + encodeURIComponent(text);

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // crypto.randomUUID есть только в secure context (https / localhost),
  // а с телефона dev открывается по http://192.168.x.x — там нужен запасной вариант.
  function uuid() {
    if (window.crypto && crypto.randomUUID) { try { return crypto.randomUUID(); } catch (e) {} }
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // Цены в меню в тысячах рупий: 145 → «Rp 145.000»
  const rp = (k) => 'Rp ' + (k * 1000).toLocaleString('id-ID');
  // Сумма заказа считается по меню; неизвестные блюда и битые позиции не считаются
  const orderSum = (o) => (Array.isArray(o.items) ? o.items : []).reduce((s, i) =>
    s + (i && DISH[i.dish] && Number.isFinite(+i.qty) ? DISH[i.dish].p * i.qty : 0), 0);

  // Страховка от мусора в заказе (гость может отправить в API любой JSON в обход интерфейса):
  // одна битая позиция не должна ронять экран официанта или кухни. В БД то же проверяет valid_items.
  const clip = (v, max) => (v == null ? '' : String(v)).slice(0, max);
  function cleanOrder(o) {
    if (!o || typeof o !== 'object') return null;
    const items = (Array.isArray(o.items) ? o.items : [])
      .filter((i) => i && typeof i === 'object' && !Array.isArray(i))
      .slice(0, 30)
      .map((i) => {
        const q = Number(i.qty);
        const x = { dish: clip(i.dish, 64), qty: Number.isFinite(q) ? q : 0 }; // qty 0 админка подсветит
        if (i.note != null && i.note !== '') x.note = clip(i.note, 100);
        return x;
      });
    return Object.assign({}, o, {
      items,
      note: o.note == null || o.note === '' ? null : clip(o.note, 300),
      lang: typeof o.lang === 'string' ? o.lang.slice(0, 5) : null,
      table_no: Number(o.table_no) || 0,
    });
  }
  const cleanOrders = (rows) => (Array.isArray(rows) ? rows : []).map(cleanOrder).filter(Boolean);

  const hhmm = (iso) => {
    const d = new Date(iso);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  // Supabase-клиент. null — если заказы выключены или библиотека не загрузилась.
  // storageKey: у админки и кухни свои ключи, чтобы входы не мешали друг другу на одном устройстве.
  // Для гостя (storageKey = null) сессия не хранится, чтобы страница меню всегда ходила как anon,
  // даже если в этом же браузере кто-то вошёл в админку.
  function client(storageKey) {
    if (!C.ordersEnabled || !window.supabase || !supabase.createClient) return null;
    const auth = storageKey
      ? { storageKey, persistSession: true, autoRefreshToken: true }
      : { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    return supabase.createClient(C.url, C.key, { auth });
  }

  function devBadge() {
    if (C.env !== 'dev') return;
    const d = document.createElement('div');
    d.textContent = 'DEV';
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;background:#0a7d2c;color:#fff;font:800 11px/1 system-ui,sans-serif;letter-spacing:.8px;padding:5px 7px;border-radius:5px;pointer-events:none;opacity:.9';
    document.body.appendChild(d);
  }

  // Звук без файлов: WebAudio. Браузер разрешает звук только после касания страницы,
  // поэтому sound.init(el) показывает el, пока звук не разблокирован.
  const sound = (function () {
    let ac = null, banner = null;
    function ctx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ac) ac = new AC();
      return ac;
    }
    function refresh() { if (banner) banner.hidden = !!(ac && ac.state === 'running'); }
    function unlock() {
      const a = ctx();
      if (!a) return;
      if (a.state !== 'running') a.resume().then(refresh, refresh);
      // короткий беззвучный звук окончательно «будит» iOS
      const o = a.createOscillator(), g = a.createGain();
      g.gain.value = 0; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.01);
      refresh();
    }
    function init(el) {
      banner = el;
      ['pointerdown', 'keydown', 'touchend'].forEach((ev) => document.addEventListener(ev, unlock, { passive: true }));
      refresh();
    }
    // Мелодии. type — форма волны, notes — [частота, сдвиг от начала, длительность], period — пауза между повторами.
    const TONES = {
      // официант: мягкий «динь-дон»
      ding: { type: 'sine', gain: 0.6, period: 0.6, notes: [[880, 0, 0.45], [1320, 0.16, 0.45]] },
      // кухня: резкое «бип-бип-бип», как кухонный таймер, — слышно сквозь шум
      kitchen: { type: 'square', gain: 0.22, period: 0.7, notes: [[1046, 0, 0.09], [1046, 0.14, 0.09], [1046, 0.28, 0.09]] },
    };
    // times — сколько раз повторить, tone — ключ из TONES
    function play(times, tone) {
      const a = ctx();
      if (!a || a.state !== 'running') { refresh(); return; }
      const p = TONES[tone] || TONES.ding;
      const n = times || 1;
      for (let k = 0; k < n; k++) {
        p.notes.forEach(([f, dt, len]) => {
          const t = a.currentTime + k * p.period + dt;
          const o = a.createOscillator(), g = a.createGain();
          o.type = p.type; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(p.gain, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + len);
          o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.05);
        });
      }
      if (navigator.vibrate) { try { navigator.vibrate([150, 80, 150]); } catch (e) {} }
    }
    return { init, play, unlock };
  })();

  // Экран не гаснет (планшет на кухне / у официанта). Работает только в secure context.
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    const req = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
    document.addEventListener('visibilitychange', req);
    req();
  }

  // Вход персонала: форма #login (поля email, password, вывод ошибки .err) и контейнер #app.
  // start() вызывается один раз, когда есть сессия.
  async function staffAuth(sb, start) {
    const form = document.getElementById('login');
    const app = document.getElementById('app');
    let started = false;
    const show = (signed) => {
      form.hidden = signed; app.hidden = !signed;
      if (signed && !started) { started = true; start(); }
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button');
      const err = form.querySelector('.err');
      err.textContent = ''; btn.disabled = true;
      const { error } = await sb.auth.signInWithPassword({
        email: form.email.value.trim(), password: form.password.value,
      });
      btn.disabled = false;
      if (error) { err.textContent = error.message; return; }
      form.password.value = '';
      show(true);
    });
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.reload(); });
    const { data } = await sb.auth.getSession();
    show(!!(data && data.session));
  }

  window.APP = { C, DISH, translateUrl, esc, uuid, rp, orderSum, cleanOrder, cleanOrders, hhmm, startOfToday, store, client, devBadge, sound, keepAwake, staffAuth };
})();
