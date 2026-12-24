/* =====================================================
   MAINICHI · app.js — bagian murid
   ===================================================== */
const C = window.MAINICHI_CONFIG || {};
const $app = document.getElementById('app');
const $top = document.getElementById('topbar');
const S = { user: null, profil: null, pengaturan: { batas_lulus: 90 }, peta: null, onKey: null, cleanup: null };
let sb = null;

/* ---------- alat bantu ---------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function toast(msg, tipe = '') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show ' + tipe;
  clearTimeout(t._h); t._h = setTimeout(() => { t.className = ''; }, 3200);
}
function acak(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
function cek(res) { if (res.error) throw new Error(res.error.message); return res.data; }
function hariIni() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()); }
function go(h) { if (location.hash === h) router(); else location.hash = h; }
function isAdmin() { return S.profil?.role === 'admin'; }
function batas() { return S.pengaturan?.batas_lulus ?? 90; }
function emailDari(u) { const [l, d] = String(C.EMAIL_DASAR || '').split('@'); return `${l}+mn_${u}@${d}`; }
function urlGambar(n) {
  if (!n) return '';
  if (/^https?:\/\//.test(n)) return n;
  return sb.storage.from('gambar-soal').getPublicUrl(String(n).trim()).data.publicUrl;
}
function loading(t = 'Memuat…') { $app.innerHTML = `<p class="muted center">${esc(t)}</p>`; }
function setKey(fn) { S.onKey = fn; }
document.addEventListener('keydown', e => {
  if (S.onKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) S.onKey(e);
});

/* ---------- furigana ---------- */
const KJ = '\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆ヵヶ';
const RE_KANJI = new RegExp(`[${KJ}]`);
function kataKeHira(s) {
  return String(s || '').replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
// Kotoba: kolom kanji + hiragana → <ruby> per bagian kanji
function rubyKata(kanji, kana) {
  const asli = String(kanji || '').trim();
  const m = asli.match(/^(.*?)([（(][^）)]*[）)])$/);          // contoh: 重要（な）
  const base = m ? m[1] : asli, akhir = m ? m[2] : '';
  const baca = kataKeHira(String(kana || '').trim().replace(/[（(][^）)]*[）)]$/, ''));
  if (!RE_KANJI.test(base) || !baca) return esc(asli);
  const runs = base.match(new RegExp(`[${KJ}]+|[^${KJ}]+`, 'g'));
  const pola = '^' + runs.map(r => RE_KANJI.test(r) ? '(.+?)'
    : kataKeHira(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$';
  const hit = baca.match(new RegExp(pola));
  let out;
  if (!hit) out = `<ruby>${esc(base)}<rt>${esc(baca)}</rt></ruby>`;
  else { let g = 1; out = runs.map(r => RE_KANJI.test(r) ? `<ruby>${esc(r)}<rt>${esc(hit[g++])}</rt></ruby>` : esc(r)).join(''); }
  return out + esc(akhir);
}
// Kalimat soal: 漢字（かんじ） → <ruby>
function rubyTeks(s) {
  return esc(s)
    .replace(new RegExp(`([${KJ}]+)[（(]([ぁ-ゖァ-ヺー・]+)[）)]`, 'g'),
      (all, k, r) => r === 'な' ? all : `<ruby>${k}<rt>${kataKeHira(r)}</rt></ruby>`)
    .replace(/\n/g, '<br>');
}

/* ---------- akun ---------- */
async function setUser(user) {
  const p = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (p.error || !p.data) { await sb.auth.signOut(); S.user = null; S.profil = null; return false; }
  S.user = user; S.profil = p.data; S.peta = null;
  const g = await sb.from('pengaturan').select('*').eq('id', 1).maybeSingle();
  if (g.data) S.pengaturan = g.data;
  return true;
}

function renderTop() {
  if (!S.user) { $top.innerHTML = ''; return; }
  const gelap = document.body.classList.contains('dark');
  $top.innerHTML = `<a class="brand" href="#/">毎日<b>Mainichi</b></a>
    <nav>${isAdmin() ? '<a href="#/admin">Admin</a>' : ''}
      <button class="link" id="tTema" title="Mode gelap/terang">${gelap ? '☀️' : '🌙'}</button>
      <button class="link" id="tFuri" title="Tampilkan/sembunyikan furigana">ふりがな</button>
      <button class="link" id="tKeluar">Keluar</button></nav>`;
  document.getElementById('tTema').onclick = () => {
    const d = document.body.classList.toggle('dark');
    localStorage.setItem('mn_tema', d ? 'dark' : 'light');
    document.getElementById('tTema').textContent = d ? '☀️' : '🌙';
  };
  document.getElementById('tFuri').onclick = () => {
    const mati = document.body.classList.toggle('tanpa-furigana');
    localStorage.setItem('mn_furi', mati ? '0' : '1');
    toast(mati ? 'Furigana disembunyikan' : 'Furigana ditampilkan');
  };
  document.getElementById('tKeluar').onclick = async () => {
    if (!confirm('Keluar dari akun?')) return;
    await sb.auth.signOut();
    S.user = null; S.profil = null; S.peta = null; go('#/login');
  };
}

function viewLogin() {
  $app.innerHTML = `<div class="auth">
    <p class="logo center">毎日 <span>Mainichi</span></p>
    <p class="center muted">Belajar kotoba SSW sedikit demi sedikit, setiap hari.</p>
    <form class="card" id="f">
      <label>Nama pengguna<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
      <label>Password<input name="p" type="password" autocomplete="current-password" required></label>
      <button class="btn primary big full" id="bMasuk">Masuk</button>
    </form>
    <p class="center">Belum punya akun? <a href="#/daftar">Daftar di sini</a></p>
    <p class="center muted" style="font-size:14px">Lupa password? Minta guru untuk meresetnya.</p></div>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = document.getElementById('bMasuk');
    const u = f.u.value.trim().toLowerCase();
    btn.disabled = true; btn.textContent = 'Masuk…';
    const { data, error } = await sb.auth.signInWithPassword({ email: emailDari(u), password: f.p.value });
    if (error) {
      btn.disabled = false; btn.textContent = 'Masuk';
      toast('Nama pengguna atau password salah.', 'err'); return;
    }
    if (!(await setUser(data.user))) { btn.disabled = false; btn.textContent = 'Masuk'; toast('Profil akun tidak ditemukan. Hubungi guru.', 'err'); return; }
    go('#/');
  };
}

function viewDaftar() {
  $app.innerHTML = `<div class="auth">
    <p class="logo center">毎日 <span>Mainichi</span></p>
    <h2 class="center">Daftar akun murid</h2>
    <form class="card" id="f">
      <label>Nama lengkap<input name="nama" required maxlength="60"></label>
      <label>Nama pengguna (untuk login)
        <input name="u" autocapitalize="none" spellcheck="false" required placeholder="contoh: budi_s">
        <small class="muted">3–20 karakter: huruf kecil, angka, atau garis bawah (_)</small></label>
      <label>Password<input name="p" type="password" autocomplete="new-password" required minlength="6">
        <small class="muted">Minimal 6 karakter</small></label>
      <label>Ulangi password<input name="p2" type="password" autocomplete="new-password" required></label>
      <label>Kode pendaftaran kelas<input name="kode" required autocapitalize="characters">
        <small class="muted">Minta kode ini kepada guru</small></label>
      <button class="btn primary big full" id="bDaftar">Daftar</button>
    </form>
    <p class="center">Sudah punya akun? <a href="#/login">Masuk</a></p></div>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = document.getElementById('bDaftar');
    const nama = f.nama.value.trim(), u = f.u.value.trim().toLowerCase(), kode = f.kode.value.trim();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return toast('Nama pengguna hanya boleh huruf kecil, angka, dan _ (3–20 karakter).', 'err');
    if (f.p.value.length < 6) return toast('Password minimal 6 karakter.', 'err');
    if (f.p.value !== f.p2.value) return toast('Kedua password tidak sama.', 'err');
    btn.disabled = true; btn.textContent = 'Memeriksa…';
    const selesai = () => { btn.disabled = false; btn.textContent = 'Daftar'; };
    const cekRes = await sb.rpc('cek_daftar', { p_username: u, p_kode: kode });
    if (cekRes.error) { selesai(); return toast('Gagal memeriksa: ' + cekRes.error.message, 'err'); }
    if (cekRes.data === 'KODE_SALAH') { selesai(); return toast('Kode pendaftaran salah.', 'err'); }
    if (cekRes.data === 'USERNAME_DIPAKAI') { selesai(); return toast('Nama pengguna sudah dipakai. Pilih yang lain.', 'err'); }
    const { data, error } = await sb.auth.signUp({
      email: emailDari(u), password: f.p.value,
      options: { data: { username: u, nama, kode } }
    });
    if (error) {
      selesai();
      if (/database error/i.test(error.message)) return toast('Kode pendaftaran salah.', 'err');
      if (/registered|exists/i.test(error.message)) return toast('Nama pengguna sudah dipakai.', 'err');
      return toast('Gagal mendaftar: ' + error.message, 'err');
    }
    if (!data.session) {
      $app.innerHTML = `<div class="auth card"><h2>Akun dibuat</h2>
        <p>Akun belum bisa dipakai karena masih memerlukan konfirmasi email.
        Minta guru mematikan <b>Confirm email</b> di Supabase, lalu coba masuk.</p>
        <a class="btn primary full" href="#/login">Ke halaman masuk</a></div>`;
      return;
    }
    await setUser(data.session.user);
    toast('Selamat datang di Mainichi!', 'ok');
    go('#/');
  };
}

/* ---------- peta materi & kunci ---------- */
async function muatPeta(paksa) {
  if (S.peta && !paksa) return S.peta;
  const uid = S.user.id;
  const [dRes, stRes, tgRes, prRes, thRes] = await Promise.all([
    sb.from('decks').select('id,nama,urutan').eq('aktif', true).order('urutan').order('id'),
    sb.rpc('struktur_deck'),
    sb.rpc('struktur_tugas'),
    sb.from('progress_hari').select('deck_id,bab,hari,lulus,skor_terbaik').eq('user_id', uid),
    sb.from('tugas_hasil').select('set_id,persen,lulus').eq('user_id', uid)
  ]);
  const decks = cek(dRes), st = cek(stRes) || [], tg = cek(tgRes) || [], pr = cek(prRes) || [], th = cek(thRes) || [];
  let reviewCount = 0;
  if (decks.length) {
    const rvRes = await sb.from('srs').select('card_id, cards!inner(deck_id)', { count: 'exact', head: true })
      .eq('user_id', uid).lte('jatuh_tempo', hariIni()).in('cards.deck_id', decks.map(d => d.id));
    if (rvRes.error) throw new Error(rvRes.error.message);
    reviewCount = rvRes.count || 0;
  }

  for (const d of decks) {
    const units = [];
    const stD = st.filter(x => Number(x.deck_id) === d.id);
    const tgD = tg.filter(x => Number(x.deck_id) === d.id);
    const isKaigo = /kaigo/i.test(d.nama);
    const tgReg = isKaigo ? [] : tgD.filter(x => (x.jenis || 'tugas') === 'tugas');
    const tgTry = tgD.filter(x => x.jenis === 'tryout');
    const babs = [...new Set([...stD.map(x => x.bab), ...tgReg.map(x => x.bab)])].sort((a, b) => a - b);
    for (const bab of babs) {
      for (const h of stD.filter(x => x.bab === bab).sort((a, b) => a.hari - b.hari)) {
        const p = pr.find(x => Number(x.deck_id) === d.id && x.bab === bab && x.hari === h.hari);
        units.push({ jenis: 'hari', deckId: d.id, bab, hari: h.hari, jumlah: Number(h.jumlah),
          lulus: !!p?.lulus, skor: p ? p.skor_terbaik : null });
      }
      for (const t of tgReg.filter(x => x.bab === bab).sort((a, b) => a.nomor_set - b.nomor_set)) {
        const hs = th.filter(x => Number(x.set_id) === Number(t.id));
        units.push({ jenis: 'tugas', deckId: d.id, bab, setId: Number(t.id), nomorSet: t.nomor_set,
          jumlah: Number(t.jumlah), lulus: hs.some(x => x.lulus),
          skor: hs.length ? Math.max(...hs.map(x => x.persen)) : null });
      }
    }
    let terbukaHari = true, terbukaTugas = true;
    for (const u of units) {
      if (u.jenis === 'hari') { u.terbuka = terbukaHari || isAdmin(); if (!u.lulus) terbukaHari = false; }
      else { u.terbuka = terbukaTugas || isAdmin(); if (!u.lulus) terbukaTugas = false; }
    }
    const tugasUnits = units.filter(u => u.jenis === 'tugas');
    const tryoutTerbuka = isKaigo ? true : (units.length > 0 && (tugasUnits.length > 0 ? tugasUnits.every(u => u.lulus) : units.every(u => u.lulus)));
    d.tryoutTerbuka = tryoutTerbuka || isAdmin();
    for (const t of tgTry.sort((a, b) => a.nomor_set - b.nomor_set)) {
      const hs = th.filter(x => Number(x.set_id) === Number(t.id));
      units.push({ jenis: 'tryout', deckId: d.id, bab: t.bab, setId: Number(t.id), nomorSet: t.nomor_set,
        jumlah: Number(t.jumlah), waktuMenit: isKaigo ? 30 : Number(t.waktu_menit || 0), lulus: hs.some(x => x.lulus),
        skor: hs.length ? Math.max(...hs.map(x => x.persen)) : null,
        terbuka: d.tryoutTerbuka });
    }
    d.units = units;
  }
  S.peta = { decks, review: reviewCount };
  return S.peta;
}

async function bolehBuka(pred) {
  const peta = await muatPeta();
  for (const d of peta.decks) {
    const u = d.units.find(pred);
    if (u) {
      if (!u.terbuka) {
        toast(u.jenis === 'tryout'
          ? 'Selesaikan semua tugas terlebih dahulu untuk membuka Try Out.'
          : `Selesaikan materi sebelumnya dulu (minimal ${batas()}%).`, 'err');
        go('#/'); return null;
      }
      return { d, u };
    }
  }
  toast('Materi tidak ditemukan.', 'err'); go('#/'); return null;
}

/* ---------- pelacak waktu & kalender belajar ---------- */
function hitungStreak(aktMap) {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  const fmt = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (!(aktMap.get(fmt(d)) > 0)) d.setDate(d.getDate() - 1);
  let s = 0;
  while (aktMap.get(fmt(d)) > 0) { s++; d.setDate(d.getDate() - 1); }
  return s;
}
function formatDurasi(detik) {
  const m = Math.round((detik || 0) / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}j ${m % 60}m`;
}
function kalenderBelajar(box, rows) {
  const aktMap = new Map((rows || []).map(r => [r.tanggal, Number(r.detik || 0)]));
  const streak = hitungStreak(aktMap);
  const totalDetik = [...aktMap.values()].reduce((a, b) => a + b, 0);
  const nowJkt = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  let thn = nowJkt.getFullYear(), bln = nowJkt.getMonth();
  const NAMA_BLN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const HARI = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];

  function render() {
    const awal = new Date(thn, bln, 1).getDay();
    const jmlHari = new Date(thn, bln + 1, 0).getDate();
    const prefix = `${thn}-${String(bln + 1).padStart(2, '0')}-`;
    let hariBulan = 0;
    const cells = [];
    for (let i = 0; i < awal; i++) cells.push('<div class="kal-sel kosong"></div>');
    for (let t = 1; t <= jmlHari; t++) {
      const key = prefix + String(t).padStart(2, '0');
      const det = aktMap.get(key) || 0;
      if (det > 0) hariBulan++;
      const mnt = det > 0 ? Math.max(1, Math.round(det / 60)) : 0;
      const lv = mnt >= 90 ? 'lv4' : mnt >= 45 ? 'lv3' : mnt >= 15 ? 'lv2' : mnt > 0 ? 'lv1' : '';
      cells.push(`<div class="kal-sel ${lv}"><b>${t}</b>${mnt > 0 ? `<small>✓${mnt}m</small>` : ''}</div>`);
    }
    box.innerHTML = `<div class="kal-box">
      <div class="kal-pills">
        <span class="kal-pill">🔥 ${streak} hari konsisten</span>
        <span class="kal-pill">📅 ${hariBulan} hari bulan ini</span>
        <span class="kal-pill">⏱️ total ${formatDurasi(totalDetik)}</span>
      </div>
      <div class="kal-nav">
        <button type="button" class="btn kecil" id="kPrev">‹</button>
        <b>${NAMA_BLN[bln]} ${thn}</b>
        <button type="button" class="btn kecil" id="kNext">›</button>
      </div>
      <div class="kal-hari">${HARI.map(x => `<span>${x}</span>`).join('')}</div>
      <div class="kal-grid">${cells.join('')}</div>
      <div class="kal-leg"><span>Kurang</span><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i><span>Rajin</span></div>
    </div>`;
    box.querySelector('#kPrev').onclick = () => { bln--; if (bln < 0) { bln = 11; thn--; } render(); };
    box.querySelector('#kNext').onclick = () => { bln++; if (bln > 11) { bln = 0; thn++; } render(); };
  }
  render();
}
window.kalenderBelajar = kalenderBelajar;
window.hitungStreak = hitungStreak;
window.formatDurasi = formatDurasi;

function isBelajarRoute() {
  return /^#\/(kartu|kuis|review|sulit|tugas)(\/|$)/.test(location.hash || '');
}
function mulaiPelacakBelajar() {
  if (window._pelacakAktif) return;
  window._pelacakAktif = true;
  let last = Date.now();
  let sedangBelajar = isBelajarRoute();
  const kirim = async () => {
    if (!S.user || !sedangBelajar) { last = Date.now(); return; }
    const det = Math.floor((Date.now() - last) / 1000);
    last = Date.now();
    if (det >= 3) {
      try { await sb.rpc('catat_belajar', { p_detik: Math.min(det, 180) }); } catch {}
    }
  };
  setInterval(() => {
    sedangBelajar = isBelajarRoute();
    if (!document.hidden && S.user && sedangBelajar) kirim();
    else last = Date.now();
  }, 15000);
  window.addEventListener('hashchange', () => {
    if (sedangBelajar) kirim();
    sedangBelajar = isBelajarRoute();
    last = Date.now();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) kirim();
    else { sedangBelajar = isBelajarRoute(); last = Date.now(); }
  });
}

/* ---------- beranda ---------- */
function unitHtml(d, u) {
  const kunci = !u.terbuka;
  const judul = u.jenis === 'hari' ? `Hari ${u.hari} · Kotoba`
    : u.jenis === 'tryout' ? `Try Out · Set ${u.nomorSet}`
    : `Tugas pemahaman · Set ${u.nomorSet}`;
  const info = u.jenis === 'hari' ? `${u.jumlah} kata`
    : `${u.jumlah} soal${u.waktuMenit ? ` · ⏱️ ${u.waktuMenit} menit` : ''}`;
  const status = kunci ? '<span class="badge">🔒 Terkunci</span>'
    : u.lulus ? `<span class="badge ok">✓ Lulus ${u.skor}%</span>`
    : u.skor != null ? `<span class="badge warn">Terbaik ${u.skor}%</span>`
    : '<span class="badge">Belum</span>';
  let aksi = '';
  if (!kunci) {
    aksi = u.jenis === 'hari'
      ? `<div class="unit-aksi"><a class="btn" href="#/kartu/${d.id}/${u.bab}/${u.hari}">Flashcard</a>
         <a class="btn primary" href="#/kuis/${d.id}/${u.bab}/${u.hari}">Kuis</a></div>`
      : `<div class="unit-aksi"><a class="btn primary" href="#/tugas/${u.setId}">${u.skor != null ? 'Kerjakan lagi' : (u.jenis === 'tryout' ? 'Mulai Try Out' : 'Kerjakan')}</a></div>`;
  }
  return `<div class="unit ${kunci ? 'terkunci' : ''}"><div><b>${judul}</b><small>${info}</small></div>${status}${aksi}</div>`;
}

async function viewBeranda() {
  loading();
  const [peta, aktRes] = await Promise.all([
    muatPeta(true),
    sb.from('aktivitas_harian').select('tanggal,detik').eq('user_id', S.user.id)
  ]);
  const aktRows = aktRes.data || [];
  const aktMap = new Map(aktRows.map(r => [r.tanggal, Number(r.detik || 0)]));
  const streak = hitungStreak(aktMap);
  const jurusanBadges = isAdmin()
    ? '<span class="badge ok">Admin</span>'
    : peta.decks.map(d => `<span class="badge jurusan-badge">${esc(d.nama)}</span>`).join(' ');
  let h = `<div class="beranda-head"><h2>Halo, ${esc(S.profil.nama)}</h2>${jurusanBadges ? `<div class="jurusan-list">${jurusanBadges}</div>` : ''}</div>`;
  const reviewCard = peta.review > 0
    ? `<a class="ringkas-card aktif" href="#/review"><span class="ringkas-label">Review hari ini</span>
        <div class="ringkas-angka">${peta.review}</div><small class="muted">kartu siap diulang</small></a>`
    : `<div class="ringkas-card"><span class="ringkas-label">Review hari ini</span>
        <div class="ringkas-angka ok">0</div><small class="muted">Sudah selesai semua!</small></div>`;
  const sulitCard = peta.decks.length
    ? `<a class="ringkas-card" href="#/sulit"><span class="ringkas-label">Kartu sulit</span>
        <small class="muted">Latih kata yang sering salah</small>
        <span class="badge warn" style="margin-top:auto;align-self:flex-start">Latihan →</span></a>`
    : '';
  h += `<div class="ringkas-grid${sulitCard ? '' : ' satu'}">${reviewCard}${sulitCard}</div>`;
  h += `<details class="bab jadwal-lipat"><summary><span class="summary-kiri">Jadwal belajar</span>
    <span class="summary-kanan"><span class="badge${streak > 0 ? ' warn' : ''}">🔥 ${streak} hari konsisten</span><span class="chev">›</span></span></summary>
    <div id="jadwalBelajar" style="padding:12px"></div></details>`;
  if (!peta.decks.length) {
    h += isAdmin()
      ? `<div class="card"><p>Belum ada materi. Tunggu guru mengunggah deck.</p></div>`
      : `<div class="card"><p><b>Akun Anda belum memiliki akses bidang SSW / JFT.</b></p>
          <p class="muted">Minta guru untuk mengatur bidang belajar Anda.</p></div>`;
  } else {
    h += `<div class="card cari-box"><div class="cari-input-wrap">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="iCariKata" type="search" placeholder="Cari kotoba (kanji, kana, arti)…">
    </div><div id="hasilCari"></div></div>`;
  }

  let deckAktifId = peta.decks[0]?.id ?? null;
  if (peta.decks.length > 1) {
    const saved = Number(localStorage.getItem('mn_deck_aktif') || 0);
    if (peta.decks.some(d => d.id === saved)) deckAktifId = saved;
    else deckAktifId = (peta.decks.find(d => d.units.length > 0) || peta.decks[0]).id;
    h += `<div class="deck-tabs" id="deckTabs">${peta.decks.map(d =>
      `<button type="button" class="subtab${d.id === deckAktifId ? ' aktif' : ''}" data-deck-tab="${d.id}">${esc(d.nama)}</button>`
    ).join('')}</div>`;
  }

  for (const d of peta.decks) {
    const tot = d.units.length, sel = d.units.filter(u => u.lulus).length;
    h += `<section class="deck" data-deck-id="${d.id}"${peta.decks.length > 1 && d.id !== deckAktifId ? ' hidden' : ''}><h3>${esc(d.nama)}</h3>`;
    if (!tot) {
      h += `<p class="muted">Belum ada materi di bidang ini.</p></section>`;
      continue;
    }
    h += `<div class="progress"><div style="width:${tot ? sel / tot * 100 : 0}%"></div></div>
      <p class="muted">${sel} dari ${tot} tahap selesai · lulus minimal ${batas()}%</p>`;
    const regUnits = d.units.filter(u => u.jenis !== 'tryout');
    const babs = [...new Set(regUnits.map(u => u.bab))];
    for (const bab of babs) {
      const us = regUnits.filter(u => u.bab === bab);
      const semua = us.every(u => u.lulus), kunci = !us[0].terbuka;
      const aktif = us.some(u => u.terbuka && !u.lulus);
      const badge = semua ? '<span class="badge ok">✓ Selesai</span>'
        : kunci ? '<span class="badge">🔒</span>'
        : `<span class="badge warn">${us.filter(u => u.lulus).length}/${us.length}</span>`;
      h += `<details class="bab" ${aktif ? 'open' : ''}><summary><span>Bab ${bab}</span>${badge}</summary>
        ${us.map(u => unitHtml(d, u)).join('')}</details>`;
    }
    const tryUnits = d.units.filter(u => u.jenis === 'tryout');
    if (tryUnits.length) {
      const semuaTry = tryUnits.every(u => u.lulus), kunciTry = !d.tryoutTerbuka;
      const aktifTry = d.tryoutTerbuka && !semuaTry;
      const badgeTry = kunciTry ? '<span class="badge">🔒 Selesaikan semua tugas</span>'
        : semuaTry ? '<span class="badge ok">✓ Selesai</span>'
        : `<span class="badge warn">${tryUnits.filter(u => u.lulus).length}/${tryUnits.length}</span>`;
      h += `<details class="bab tryout-box" ${aktifTry ? 'open' : ''}><summary><span>📝 Try Out</span>${badgeTry}</summary>
        ${kunciTry ? '<div class="unit muted" style="grid-template-columns:1fr"><small>Try Out baru terbuka setelah semua tugas pemahaman selesai (lulus).</small></div>' : ''}
        ${tryUnits.map(u => unitHtml(d, u)).join('')}</details>`;
    }
    h += '</section>';
  }
  $app.innerHTML = h;
  const dt = document.getElementById('deckTabs');
  if (dt) {
    dt.onclick = e => {
      const b = e.target.closest('[data-deck-tab]'); if (!b) return;
      const id = Number(b.dataset.deckTab);
      localStorage.setItem('mn_deck_aktif', String(id));
      dt.querySelectorAll('[data-deck-tab]').forEach(x => x.classList.toggle('aktif', x === b));
      $app.querySelectorAll('section.deck[data-deck-id]').forEach(sec => {
        sec.hidden = Number(sec.dataset.deckId) !== id;
      });
    };
  }
  const jb = document.getElementById('jadwalBelajar');
  if (jb) kalenderBelajar(jb, aktRows);
  const iCari = document.getElementById('iCariKata');
  if (iCari) {
    let tmr = null;
    const jalankanCari = async () => {
      const q = iCari.value.trim();
      const box = document.getElementById('hasilCari');
      if (q.length < 2) { box.innerHTML = q ? '<p class="muted" style="margin:8px 0 0">Ketik minimal 2 huruf…</p>' : ''; return; }
      box.innerHTML = '<p class="muted" style="margin:8px 0 0">Mencari…</p>';
      try {
        const res = cek(await sb.rpc('cari_kotoba', { p_kata: q })) || [];
        const multiDeck = peta.decks.length > 1;
        box.innerHTML = res.length
          ? `<div class="cari-list">${res.map(c => `<div class="cari-item">
              <div><span class="jp" style="font-size:20px">${rubyKata(c.kanji, c.hiragana)}</span>
                <small class="muted" style="display:block">${multiDeck ? esc(c.deck_nama) + ' · ' : ''}Bab ${c.bab} · Hari ${c.hari}</small></div>
              <div style="text-align:right"><b>${esc(c.arti)}</b></div></div>`).join('')}</div>`
          : '<p class="muted" style="margin:8px 0 0">Kata tidak ditemukan.</p>';
      } catch (e) { box.innerHTML = `<p class="gagal-teks">${esc(e.message)}</p>`; }
    };
    iCari.oninput = () => { clearTimeout(tmr); tmr = setTimeout(jalankanCari, 300); };
    iCari.onkeydown = e => { if (e.key === 'Enter') { clearTimeout(tmr); jalankanCari(); } };
  }
}

/* ---------- flashcard ---------- */
async function viewKartu(deck, bab, hari) {
  loading();
  if (!(await bolehBuka(u => u.jenis === 'hari' && u.deckId === deck && u.bab === bab && u.hari === hari))) return;
  const kartu = cek(await sb.from('cards').select('id,kanji,hiragana,arti')
    .eq('deck_id', deck).eq('bab', bab).eq('hari', hari).order('urutan').order('id'));
  if (!kartu.length) { $app.innerHTML = '<div class="card">Belum ada kartu.</div>'; return; }
  let urut = [...kartu], i = 0, balik = false;
  let mode = localStorage.getItem('mn_fc_mode') === 'id' ? 'id' : 'jp';

  const maju = () => { if (i < urut.length - 1) { i++; balik = false; tampil(); } };
  const mundur = () => { if (i > 0) { i--; balik = false; tampil(); } };
  const flip = () => { balik = !balik; document.getElementById('fc')?.classList.toggle('balik', balik); };

  function tampil() {
    const k = urut[i];
    const depan = mode === 'jp'
      ? `<div class="jp-besar jp">${rubyKata(k.kanji, k.hiragana)}</div><p class="muted">Ketuk untuk melihat arti</p>`
      : `<div class="arti" style="font-size:clamp(26px,7vw,38px)">${esc(k.arti)}</div><p class="muted">Ketuk untuk melihat bahasa Jepang</p>`;
    const belakang = mode === 'jp'
      ? `<div class="arti">${esc(k.arti)}</div><div class="baca">${esc(k.kanji)}・${esc(k.hiragana)}</div>`
      : `<div class="jp-besar jp">${rubyKata(k.kanji, k.hiragana)}</div><div class="baca">${esc(k.kanji)}・${esc(k.hiragana)}</div>`;
    $app.innerHTML = `<div class="kepala"><a class="kembali" href="#/">← Beranda</a><h2>Bab ${bab} · Hari ${hari}</h2></div>
      <div class="toolbar"><span>Kartu ${i + 1} / ${urut.length}</span>
        <button class="btn kecil" id="bMode" title="Balik arah kartu">${mode === 'jp' ? 'JP → ID' : 'ID → JP'}</button>
        <button class="btn kecil" id="bAcak">Acak</button></div>
      <div class="progress"><div style="width:${(i + 1) / urut.length * 100}%"></div></div>
      <div class="flash ${balik ? 'balik' : ''}" id="fc"><div class="dalam">
        <div class="muka">${depan}</div>
        <div class="muka belakang">${belakang}</div>
      </div></div>
      <div class="nav2"><button class="btn big" id="bPrev" ${i === 0 ? 'disabled' : ''}>← Sebelumnya</button>
        ${i < urut.length - 1 ? '<button class="btn big primary" id="bNext">Berikutnya →</button>'
          : `<a class="btn big primary" href="#/kuis/${deck}/${bab}/${hari}">Mulai kuis →</a>`}</div>
      <p class="muted center" style="font-size:14px">Geser kartu ke kiri/kanan untuk pindah</p>`;
    document.getElementById('bPrev').onclick = mundur;
    const bn = document.getElementById('bNext'); if (bn) bn.onclick = maju;
    document.getElementById('bMode').onclick = () => {
      mode = mode === 'jp' ? 'id' : 'jp';
      localStorage.setItem('mn_fc_mode', mode);
      balik = false; tampil();
      toast(mode === 'jp' ? 'Mode: Jepang → Indonesia' : 'Mode: Indonesia → Jepang');
    };
    document.getElementById('bAcak').onclick = () => { urut = acak(kartu); i = 0; balik = false; tampil(); toast('Urutan kartu diacak'); };
    const fc = document.getElementById('fc'); let x0 = null, geser = false;
    fc.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; geser = false; }, { passive: true });
    fc.addEventListener('touchend', e => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) { geser = true; dx < 0 ? maju() : mundur(); }
    });
    fc.addEventListener('click', () => { if (geser) { geser = false; return; } flip(); });
  }
  setKey(e => {
    if (e.key === 'ArrowRight') maju();
    else if (e.key === 'ArrowLeft') mundur();
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
  });
  tampil();
}

/* ---------- kuis & review ---------- */
async function viewKuis(deck, bab, hari) {
  loading();
  if (!(await bolehBuka(u => u.jenis === 'hari' && u.deckId === deck && u.bab === bab && u.hari === hari))) return;
  const kartu = cek(await sb.from('cards').select('id,deck_id,kanji,hiragana,arti')
    .eq('deck_id', deck).eq('bab', bab).eq('hari', hari));
  if (!kartu.length) { $app.innerHTML = '<div class="card">Belum ada kartu.</div>'; return; }
  jalankanKuis({ jenis: 'kuis', judul: `Kuis Bab ${bab} · Hari ${hari}`, kartu, deckId: deck, bab, hari,
    ulang: () => viewKuis(deck, bab, hari) });
}

async function viewSulit() {
  loading();
  const peta = await muatPeta();
  if (!peta.decks.length) { go('#/'); return; }
  const rows = cek(await sb.rpc('kartu_sulit_saya', { p_limit: 40 })) || [];
  if (!rows.length) {
    $app.innerHTML = `<div class="kepala"><a class="kembali" href="#/">← Beranda</a><h2>Kartu yang sering salah</h2></div>
      <div class="card center"><p class="lulus-teks">Belum ada kartu yang salah. Bagus!</p>
      <p class="muted">Daftar ini akan terisi otomatis jika ada kata yang keliru saat kuis atau review.</p>
      <a class="btn primary full" href="#/">Kembali ke beranda</a></div>`;
    return;
  }
  $app.innerHTML = `<div class="kepala"><a class="kembali" href="#/">← Beranda</a><h2>Kartu yang sering salah (${rows.length})</h2></div>
    <div class="card"><p class="muted">Kata-kata berikut paling sering salah saat kuis/review. Latihan ini tidak mengubah jadwal review harian.</p>
      <button class="btn primary big full" id="bMulaiSulit">Mulai Latihan Kuis (${rows.length} kartu)</button></div>
    <div class="card daftar-salah">${rows.map(k => `<div class="baris">
      <div><span class="jp">${rubyKata(k.kanji, k.hiragana)}</span><small class="muted" style="display:block">Bab ${k.bab}</small></div>
      <div style="text-align:right"><b>${esc(k.arti)}</b><small class="gagal-teks" style="display:block">Salah ${k.salah}/${k.total}</small></div>
    </div>`).join('')}</div>`;
  document.getElementById('bMulaiSulit').onclick = () => jalankanKuis({
    jenis: 'latihan', judul: 'Latihan Kartu Sulit', kartu: rows, ulang: viewSulit
  });
}
async function viewReview() {
  loading();
  const peta = await muatPeta();
  const allowed = new Set(peta.decks.map(d => d.id));
  const rows = cek(await sb.from('srs').select('card_id, cards(id,deck_id,kanji,hiragana,arti)')
    .eq('user_id', S.user.id).lte('jatuh_tempo', hariIni()).limit(2000));
  const kartu = rows.map(r => r.cards).filter(c => c && allowed.has(c.deck_id));
  if (!kartu.length) {
    $app.innerHTML = `<div class="card center"><h2>Tidak ada review hari ini</h2>
      <p class="muted">Kartu akan muncul di sini setelah kamu mengerjakan kuis.</p>
      <a class="btn primary full" href="#/">Kembali ke beranda</a></div>`;
    return;
  }
  const sesi = acak(kartu).slice(0, 100);
  jalankanKuis({ jenis: 'review',
    judul: kartu.length > 100 ? `Review (100 dari ${kartu.length})` : 'Review hari ini', kartu: sesi });
}

async function jalankanKuis(o) {
  loading('Menyiapkan kuis…');
  const pools = {};
  for (const did of new Set(o.kartu.map(k => k.deck_id)))
    pools[did] = cek(await sb.rpc('arti_deck', { p_deck: did })) || [];
  const soal = acak(o.kartu).map(k => ({
    k, opsi: acak([k.arti, ...acak((pools[k.deck_id] || []).filter(a => a !== k.arti)).slice(0, 3)])
  }));
  const hasil = [], salah = [];
  let i = 0, kunci = false;

  function tampil() {
    const { k, opsi } = soal[i]; kunci = false;
    $app.innerHTML = `<div class="kepala"><a class="kembali" href="#/" id="bKeluar">✕ Keluar</a><h2>${esc(o.judul)}</h2></div>
      <div class="toolbar"><span>Soal ${i + 1} / ${soal.length}</span><b style="color:var(--ok)">✓ ${hasil.filter(h => h.benar).length}</b></div>
      <div class="progress"><div style="width:${i / soal.length * 100}%"></div></div>
      <div class="soal-kartu"><div class="jp-besar jp">${rubyKata(k.kanji, k.hiragana)}</div></div>
      <div class="opsi">${opsi.map((a, n) => `<button class="btn" data-n="${n}">${n + 1}. ${esc(a)}</button>`).join('')}</div>
      <div id="umpan"></div>`;
    document.getElementById('bKeluar').onclick = e => {
      if (!confirm('Keluar dari kuis? Jawaban kuis ini tidak akan disimpan.')) e.preventDefault();
    };
    $app.querySelectorAll('.opsi .btn').forEach(b => { b.onclick = () => jawab(+b.dataset.n); });
  }
  function jawab(n) {
    if (kunci || n >= soal[i].opsi.length) return;
    kunci = true;
    const { k, opsi } = soal[i];
    const benar = opsi[n] === k.arti;
    hasil.push({ card_id: k.id, benar });
    if (!benar) salah.push(k);
    $app.querySelectorAll('.opsi .btn').forEach((b, j) => {
      if (opsi[j] === k.arti) b.classList.add('benar');
      else if (j === n) b.classList.add('salah');
    });
    if (benar) setTimeout(lanjut, 650);
    else {
      document.getElementById('umpan').innerHTML = `<p class="center"><span class="baca">${esc(k.kanji)}・${esc(k.hiragana)}</span><br>
        <b>${esc(k.arti)}</b></p><button class="btn primary big full" id="bLanjut">Lanjut →</button>`;
      document.getElementById('bLanjut').onclick = lanjut;
    }
  }
  function lanjut() {
    if (!kunci) return;
    kunci = false; i++;
    if (i < soal.length) tampil(); else selesai();
  }
  async function selesai() {
    S.onKey = null; loading('Menyimpan hasil…');
    let r;
    try {
      r = cek(await sb.rpc('simpan_kuis', { p_deck: o.deckId ?? null, p_bab: o.bab ?? null,
        p_hari: o.hari ?? null, p_jenis: o.jenis, p_hasil: hasil }));
    } catch (e) {
      $app.innerHTML = `<div class="card"><p class="gagal-teks">Gagal menyimpan: ${esc(e.message)}</p>
        <p class="muted">Periksa koneksi internet, lalu tekan tombol di bawah.</p>
        <button class="btn primary full" id="bCoba">Coba simpan lagi</button></div>`;
      document.getElementById('bCoba').onclick = selesai;
      return;
    }
    S.peta = null;
    const unik = [...new Map(salah.map(k => [k.id, k])).values()];
    const kelas = (o.jenis === 'review' || o.jenis === 'latihan') ? '' : (r.lulus ? 'ok' : 'gagal');
    const pesan = o.jenis === 'review'
      ? '<p>Review selesai. Kartu yang salah akan muncul lagi besok.</p>'
      : o.jenis === 'latihan'
      ? '<p>Latihan kartu sulit selesai! Terus ulangi kata yang masih salah.</p>'
      : r.lulus ? '<p class="lulus-teks">Lulus! Materi berikutnya sudah terbuka.</p>'
      : `<p class="gagal-teks">Belum lulus. Minimal ${batas()}%. Pelajari flashcard lagi, lalu ulangi kuis.</p>`;
    $app.innerHTML = `<div class="card hasil ${kelas}"><p class="muted">${esc(o.judul)}</p>
      <div class="skor">${r.persen}%</div><p>${r.benar} dari ${r.total} benar</p>${pesan}
      <div class="aksi-bawah">${o.ulang ? '<button class="btn" id="bUlang">Ulangi kuis</button>' : ''}
        <a class="btn primary" href="#/">Beranda</a></div></div>
      ${unik.length ? `<div class="card daftar-salah"><h3>Perlu dipelajari lagi (${unik.length})</h3>
        ${unik.map(k => `<div class="baris"><span class="jp">${rubyKata(k.kanji, k.hiragana)}</span><span>${esc(k.arti)}</span></div>`).join('')}</div>` : ''}`;
    const bu = document.getElementById('bUlang'); if (bu) bu.onclick = o.ulang;
    window.scrollTo(0, 0);
  }
  setKey(e => {
    if (/^[1-4]$/.test(e.key)) jawab(+e.key - 1);
    else if (e.key === 'Enter' && kunci) lanjut();
  });
  tampil();
}

/* ---------- tugas pemahaman ---------- */
const LABEL_BS = {
  A: '<b>A</b><span><ruby>正<rt>ただ</rt></ruby>しい</span><small>Benar</small>',
  B: '<b>B</b><span><ruby>間違<rt>まちが</rt></ruby>っている</span><small>Salah</small>'
};
function opsiTugas(s) {
  if (s.tipe === 'BS') return [['A', LABEL_BS.A], ['B', LABEL_BS.B]];
  return ['A', 'B', 'C', 'D']
    .filter(v => s['pilihan_' + v.toLowerCase()])
    .map(v => [v, `<span><b>${v}.</b> ${rubyTeks(s['pilihan_' + v.toLowerCase()])}</span>`]);
}
function soalHtml(s, n, dipilih, kor, ragu) {
  const kelas = kor ? (kor.dipilih === kor.jawaban ? 'benar' : 'salah') : '';
  const tombol = opsiTugas(s).map(([v, lbl]) => {
    let c = 'btn';
    if (kor) { if (v === kor.jawaban) c += ' benar'; else if (v === kor.dipilih) c += ' salah'; }
    else if (v === dipilih) c += ' dipilih';
    return `<button class="${c}" data-id="${s.id}" data-v="${v}">${lbl}</button>`;
  }).join('');
  return `<div class="soal ${kelas}" id="s${s.id}"><div class="bar"><span class="no">${n + 1}.</span>
      ${!kor && ragu !== undefined ? `<button type="button" class="btn kecil ${ragu ? 'ragu-aktif' : ''}" data-ragu="${s.id}">⚑ Ragu</button>` : ''}</div>
    ${s.gambar ? `<img src="${esc(urlGambar(s.gambar))}" alt="Gambar soal ${n + 1}" loading="lazy">` : ''}
    <div class="teks jp">${rubyTeks(s.soal)}</div>
    <div class="pilih ${s.tipe}">${tombol}</div>
    ${kor ? `<div class="koreksi">${kor.dipilih ? '' : '<b>Tidak dijawab.</b> '}Jawaban benar: <b>${kor.jawaban}</b>
      ${kor.terjemahan ? `<br><b>Terjemahan:</b> ${esc(kor.terjemahan)}` : ''}
      ${kor.penjelasan ? `<br><b>Penjelasan:</b> ${esc(kor.penjelasan)}` : ''}</div>` : ''}</div>`;
}

async function viewTugas(setId) {
  loading();
  const r = await bolehBuka(u => (u.jenis === 'tugas' || u.jenis === 'tryout') && u.setId === setId);
  if (!r) return;
  const { u } = r;
  const isTO = u.jenis === 'tryout';
  const judulTugas = isTO ? `Try Out · Set ${u.nomorSet}` : `Bab ${u.bab} · Tugas Set ${u.nomorSet}`;
  const soal = cek(await sb.rpc('ambil_soal', { p_set: setId })) || [];
  if (!soal.length) { $app.innerHTML = '<div class="card">Set ini belum berisi soal. <a href="#/">Kembali</a></div>'; return; }
  const kunciDraft = `mn_tugas_${S.user.id}_${setId}`;
  const kunciRagu = `mn_ragu_${S.user.id}_${setId}`;
  const kunciMulai = `mn_to_mulai_${S.user.id}_${setId}`;
  let jawab = {}, ragu = {};
  try { jawab = JSON.parse(localStorage.getItem(kunciDraft) || '{}'); } catch { jawab = {}; }
  try { ragu = JSON.parse(localStorage.getItem(kunciRagu) || '{}'); } catch { ragu = {}; }
  const ids = new Set(soal.map(s => String(s.id)));
  jawab = Object.fromEntries(Object.entries(jawab).filter(([k]) => ids.has(k)));
  ragu = Object.fromEntries(Object.entries(ragu).filter(([k, v]) => ids.has(k) && v));
  const urut = acak(soal);
  const adaBS = soal.some(s => s.tipe === 'BS');
  const waktuDetik = (u.waktuMenit || 0) * 60;
  let timerId = null;

  $app.innerHTML = `<div class="kepala"><a class="kembali" href="#/">← Beranda</a><h2>${esc(judulTugas)}</h2></div>
    <p class="muted">${soal.length} soal · lulus minimal ${batas()}% · jawaban tersimpan otomatis</p>
    ${waktuDetik > 0 ? `<div class="timer-bar" id="timerBar"><span>⏱️ Sisa waktu</span><b id="timerTeks">--:--</b></div>` : ''}
    ${isTO ? `<details class="card nav-soal" id="navSoal" open><summary style="font-weight:700;cursor:pointer">Navigasi Nomor Soal</summary>
      <div class="nav-grid" id="navGrid">${urut.map((s, n) => `<button type="button" class="nav-no" data-sid="${s.id}">${n + 1}</button>`).join('')}</div></details>` : ''}
    ${adaBS ? `<div class="petunjuk jp">■ ${rubyTeks('正（ただ）しい場合（ばあい）はA、間違（まちが）っている場合（ばあい）はBを選（えら）びなさい。')}
      <br><span class="muted">Pilih A jika pernyataan benar, B jika salah.</span></div>` : ''}
    <div id="daftar">${urut.map((s, n) => soalHtml(s, n, jawab[s.id], null, isTO ? !!ragu[s.id] : undefined)).join('')}</div>
    <div class="footer-kirim">${isTO ? '<button type="button" class="btn" id="bKeNav">☰ Nomor</button>' : ''}<span id="jml"></span><button class="btn primary big" id="bKirim">Kirim</button></div>`;

  const hitung = () => {
    const n = soal.filter(s => jawab[s.id]).length;
    document.getElementById('jml').textContent = `Terjawab ${n} / ${soal.length}`;
    if (isTO) {
      document.querySelectorAll('#navGrid .nav-no').forEach(b => {
        const sid = b.dataset.sid;
        b.classList.toggle('terjawab', !!jawab[sid]);
        b.classList.toggle('ragu', !!ragu[sid]);
      });
    }
  };
  hitung();
  if (isTO) {
    document.getElementById('navGrid').onclick = e => {
      const b = e.target.closest('.nav-no'); if (!b) return;
      document.getElementById('s' + b.dataset.sid)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    const bKeNav = document.getElementById('bKeNav');
    if (bKeNav) bKeNav.onclick = () => {
      const ns = document.getElementById('navSoal');
      if (ns) { ns.open = true; ns.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    };
  }
  document.getElementById('daftar').onclick = e => {
    const br = e.target.closest('[data-ragu]');
    if (br) {
      const sid = br.dataset.ragu;
      ragu[sid] = !ragu[sid];
      if (!ragu[sid]) delete ragu[sid];
      localStorage.setItem(kunciRagu, JSON.stringify(ragu));
      br.classList.toggle('ragu-aktif', !!ragu[sid]);
      hitung(); return;
    }
    const b = e.target.closest('.pilih .btn');
    if (!b) return;
    jawab[b.dataset.id] = b.dataset.v;
    localStorage.setItem(kunciDraft, JSON.stringify(jawab));
    b.parentElement.querySelectorAll('.btn').forEach(x => x.classList.toggle('dipilih', x === b));
    hitung();
  };

  const btn = document.getElementById('bKirim');
  let terkirim = false;
  const kirimSekarang = async (otomatis = false) => {
    if (terkirim) return;
    if (!otomatis) {
      const kosong = soal.filter(s => !jawab[s.id]).length;
      if (kosong ? !confirm(`Masih ada ${kosong} soal yang belum dijawab. Tetap kirim?`) : !confirm('Kirim jawaban sekarang?')) return;
    }
    terkirim = true;
    clearInterval(timerId); S.cleanup = null;
    btn.disabled = true; btn.textContent = 'Mengirim…';
    try {
      const hasil = cek(await sb.rpc('kirim_tugas', { p_set: setId, p_jawaban: jawab }));
      localStorage.removeItem(kunciDraft);
      localStorage.removeItem(kunciRagu);
      localStorage.removeItem(kunciMulai);
      S.peta = null;
      hasilTugas(u, urut, hasil);
    } catch (e) {
      terkirim = false;
      toast('Gagal mengirim: ' + e.message, 'err');
      btn.disabled = false; btn.textContent = 'Kirim';
    }
  };
  btn.onclick = () => kirimSekarang(false);

  if (waktuDetik > 0) {
    let mulai = Number(localStorage.getItem(kunciMulai) || 0);
    if (!mulai || mulai > Date.now()) { mulai = Date.now(); localStorage.setItem(kunciMulai, String(mulai)); }
    const updateTimer = () => {
      const sisa = Math.max(0, Math.ceil((mulai + waktuDetik * 1000 - Date.now()) / 1000));
      const m = String(Math.floor(sisa / 60)).padStart(2, '0');
      const d = String(sisa % 60).padStart(2, '0');
      const el = document.getElementById('timerTeks'), bar = document.getElementById('timerBar');
      if (el) el.textContent = `${m}:${d}`;
      if (bar) bar.classList.toggle('peringatan', sisa <= 300);
      if (sisa <= 0) {
        clearInterval(timerId);
        toast('Waktu habis! Jawaban otomatis dikirim.', 'err');
        kirimSekarang(true);
      }
    };
    updateTimer();
    timerId = setInterval(updateTimer, 1000);
    S.cleanup = () => clearInterval(timerId);
  }
}

function hasilTugas(u, urut, r) {
  const det = Object.fromEntries((r.detail || []).map(d => [String(d.id), d]));
  const judulTugas = u.jenis === 'tryout' ? `Try Out · Set ${u.nomorSet}` : `Bab ${u.bab} · Tugas Set ${u.nomorSet}`;
  $app.innerHTML = `<div class="card hasil ${r.lulus ? 'ok' : 'gagal'}">
      <p class="muted">${esc(judulTugas)}</p>
      <div class="skor">${r.persen}%</div><p>${r.benar} dari ${r.total} benar</p>
      ${r.lulus ? '<p class="lulus-teks">Lulus! Materi berikutnya sudah terbuka.</p>'
        : `<p class="gagal-teks">Belum lulus. Minimal ${batas()}%. Baca pembahasan di bawah, lalu kerjakan lagi.</p>`}
      <div class="aksi-bawah"><button class="btn" id="bLagi">Kerjakan lagi</button><a class="btn primary" href="#/">Beranda</a></div></div>
    <h3>Pembahasan</h3>${urut.map((s, n) => soalHtml(s, n, null, det[String(s.id)])).join('')}`;
  window.scrollTo(0, 0);
  document.getElementById('bLagi').onclick = () => viewTugas(u.setId);
}

/* ---------- router ---------- */
async function router() {
  if (S.cleanup) { try { S.cleanup(); } catch {} S.cleanup = null; }
  S.onKey = null;
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  document.body.classList.toggle('lebar', p[0] === 'admin');
  renderTop();
  if (!S.user) {
    if (p[0] === 'daftar') viewDaftar(); else viewLogin();
    return;
  }
  try {
    switch (p[0]) {
      case 'kartu':  return await viewKartu(+p[1], +p[2], +p[3]);
      case 'kuis':   return await viewKuis(+p[1], +p[2], +p[3]);
      case 'review': return await viewReview();
      case 'sulit':  return await viewSulit();
      case 'tugas':  return await viewTugas(+p[1]);
      case 'admin':
        if (!isAdmin()) return go('#/');
        if (!window.Admin) { $app.innerHTML = '<div class="card">File <code>admin.js</code> belum ada.</div>'; return; }
        return await window.Admin.render(p.slice(1));
      default:
        if (p[0] === 'login' || p[0] === 'daftar') { history.replaceState(null, '', '#/'); }
        return await viewBeranda();
    }
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="card"><p class="gagal-teks">Terjadi kesalahan</p>
      <p>${esc(e.message)}</p><button class="btn primary full" onclick="location.reload()">Muat ulang</button></div>`;
  }
}

/* ---------- mulai ---------- */
(async function mulai() {
  if (!C.SUPABASE_URL || /XXXX/.test(C.SUPABASE_URL) || /TEMPEL/.test(C.SUPABASE_KEY || '') || !/@/.test(C.EMAIL_DASAR || '')) {
    $app.innerHTML = `<div class="card"><h2>Pengaturan belum lengkap</h2>
      <p>Buka file <code>config.js</code>, lalu isi <b>SUPABASE_URL</b>, <b>SUPABASE_KEY</b>, dan <b>EMAIL_DASAR</b>.</p></div>`;
    return;
  }
  sb = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
  if (localStorage.getItem('mn_furi') === '0') document.body.classList.add('tanpa-furigana');
  if (localStorage.getItem('mn_tema') === 'dark') document.body.classList.add('dark');
  try {
    const { data } = await sb.auth.getSession();
    if (data.session) await setUser(data.session.user);
  } catch (e) { console.error(e); }
  window.addEventListener('hashchange', router);
  sb.auth.onAuthStateChange(ev => {
    if (ev === 'SIGNED_OUT' && S.user) {
      S.user = null; S.profil = null; S.peta = null;
      setTimeout(() => go('#/login'), 0);
    }
  });
  mulaiPelacakBelajar();
  router();
})();