/* =====================================================
   MAINICHI · admin.js — alat bantu, murid & skor, kartu sulit
   ===================================================== */
(function () {
const DECK_DEFAULT = 'SSW Manufaktur (Mesin & Logam)';
const TABS = [['murid', 'Murid & Skor'], ['sulit', 'Kartu Sulit'], ['deck', 'Deck Kotoba'],
  ['tugas', 'Soal Tugas'], ['gambar', 'Gambar Soal'], ['pengaturan', 'Pengaturan']];
const BUCKET = 'gambar-soal';

/* ---------- alat bantu ---------- */
function layout(aktif, isi) {
  $app.innerHTML = `<div class="bar"><h2>Halaman Admin</h2><a class="btn kecil" href="#/">← Beranda murid</a></div>
    <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/admin/${k}" class="${k === aktif ? 'aktif' : ''}">${l}</a>`).join('')}</nav>
    <div id="isi">${isi}</div>`;
  return document.getElementById('isi');
}
const tgl = x => x ? new Date(x).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '—';
const pct = x => x != null ? x + '%' : '—';
const normKey = k => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
async function semua(buat) {
  const out = []; let dari = 0;
  while (true) {
    const d = cek(await buat().range(dari, dari + 999)) || [];
    out.push(...d); if (d.length < 1000) break; dari += 1000;
  }
  return out;
}
function bagiHari(n) {
  const bagian = Math.max(1, Math.ceil(n / 100)), per = Math.ceil(n / bagian);
  return i => Math.floor(i / per) + 1;
}
async function bacaExcel(file, alias) {
  const wb = XLSX.read(await file.arrayBuffer());
  const ws = wb.Sheets[wb.SheetNames[0]];
  const mentah = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
  return mentah.map((r, i) => {
    const o = { _baris: i + 2 };
    for (const [k, v] of Object.entries(r)) { const c = alias[normKey(k)]; if (c && o[c] === undefined) o[c] = String(v).trim(); }
    return o;
  }).filter(o => Object.keys(o).some(k => k !== '_baris' && o[k] !== ''));
}
function nilaiForm(box) {
  const v = {};
  box.querySelectorAll('[name]').forEach(x => { v[x.name] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
  return v;
}
async function daftarGambar() {
  const d = cek(await sb.storage.from(BUCKET).list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } })) || [];
  return d.filter(f => f.name && !f.name.startsWith('.'));
}
async function cariAtauBuatDeck(nama, cache) {
  if (cache.has(nama)) return cache.get(nama);
  const d = cek(await sb.from('decks').insert({ nama, urutan: cache.size + 1 }).select().single());
  cache.set(nama, d.id); return d.id;
}
async function petaDeck() {
  const d = cek(await sb.from('decks').select('id,nama'));
  return new Map(d.map(x => [x.nama, x.id]));
}
function daftarPesan(judul, arr, kelas) {
  if (!arr.length) return '';
  return `<div class="${kelas}"><b>${judul} (${arr.length})</b><br>${arr.slice(0, 60).map(esc).join('<br>')}
    ${arr.length > 60 ? `<br>… dan ${arr.length - 60} lainnya` : ''}</div>`;
}

/* =========== MURID & SKOR =========== */
async function tabMurid() {
  const isi = layout('murid', '<p class="muted">Memuat…</p>');
  const rows = cek(await sb.rpc('admin_murid')) || [];
  const jml = rows.filter(r => r.role === 'murid').length;
  isi.innerHTML = `<div class="bar"><p class="muted">${jml} murid · ${rows.length - jml} admin. Klik nama untuk melihat detail.</p>
      <button class="btn" id="bEkspor">Ekspor skor ke Excel</button></div>
    <div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Login terakhir</th><th>Kartu dipelajari</th>
      <th>Hari lulus</th><th>Kuis (kali · rata²)</th><th>Set tugas lulus</th><th>Tugas (kali · rata²)</th><th>Review hari ini</th><th>Aksi</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><a href="#/admin/murid/${r.id}">${esc(r.nama)}</a>${r.role === 'admin' ? ' <span class="badge">admin</span>' : ''}</td>
      <td>${esc(r.username)}</td><td>${tgl(r.terakhir_login)}</td><td>${r.kartu_dipelajari}</td><td>${r.hari_lulus}</td>
      <td>${r.kuis_jumlah} · ${pct(r.kuis_rata)}</td><td>${r.tugas_lulus}</td><td>${r.tugas_jumlah} · ${pct(r.tugas_rata)}</td><td>${r.review_hari_ini}</td>
      <td class="aksi"><button class="btn kecil" data-reset="${r.id}" data-u="${esc(r.username)}">Reset password</button>
        ${r.id !== S.user.id ? `<button class="btn kecil bahaya" data-hapus="${r.id}" data-u="${esc(r.username)}">Hapus</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
  document.getElementById('bEkspor').onclick = () => ekspor(rows).catch(e => toast(e.message, 'err'));
  isi.onclick = async e => {
    const r = e.target.closest('[data-reset]'), h = e.target.closest('[data-hapus]');
    if (r) {
      const pw = prompt(`Password baru untuk "${r.dataset.u}" (minimal 6 karakter):`);
      if (!pw) return;
      const { error } = await sb.rpc('admin_reset_password', { p_user: r.dataset.reset, p_password: pw });
      error ? toast(error.message, 'err') : toast(`Password ${r.dataset.u} sudah diganti. Beritahukan ke murid.`, 'ok');
    }
    if (h) {
      const k = prompt(`Ketik "${h.dataset.u}" untuk menghapus akun ini beserta semua nilainya:`);
      if (k !== h.dataset.u) return;
      const { error } = await sb.rpc('admin_hapus_user', { p_user: h.dataset.hapus });
      if (error) return toast(error.message, 'err');
      toast('Akun dihapus', 'ok'); tabMurid();
    }
  };
}

async function ekspor(rows) {
  toast('Menyiapkan file Excel…');
  const nm = Object.fromEntries(rows.map(r => [r.id, r]));
  const th = await semua(() => sb.from('tugas_hasil').select('user_id,benar,total,persen,lulus,created_at,tugas_set(bab,nomor_set)').order('created_at'));
  const kh = await semua(() => sb.from('kuis_hasil').select('user_id,jenis,bab,hari,benar,total,persen,created_at').order('created_at'));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(r => ({
    Nama: r.nama, Username: r.username, Peran: r.role, 'Login terakhir': tgl(r.terakhir_login),
    'Kartu dipelajari': r.kartu_dipelajari, 'Hari lulus': r.hari_lulus, 'Jumlah kuis': r.kuis_jumlah,
    'Rata-rata kuis (%)': r.kuis_rata, 'Set tugas lulus': r.tugas_lulus, 'Jumlah tugas': r.tugas_jumlah,
    'Rata-rata tugas (%)': r.tugas_rata, 'Review hari ini': r.review_hari_ini }))), 'Ringkasan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(th.map(t => ({
    Nama: nm[t.user_id]?.nama || '?', Bab: t.tugas_set?.bab, Set: t.tugas_set?.nomor_set,
    Benar: t.benar, Total: t.total, 'Nilai (%)': t.persen, Lulus: t.lulus ? 'Ya' : 'Tidak', Waktu: tgl(t.created_at) }))), 'Riwayat Tugas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kh.map(k => ({
    Nama: nm[k.user_id]?.nama || '?', Jenis: k.jenis, Bab: k.bab, Hari: k.hari,
    Benar: k.benar, Total: k.total, 'Nilai (%)': k.persen, Waktu: tgl(k.created_at) }))), 'Riwayat Kuis');
  XLSX.writeFile(wb, `mainichi_skor_${hariIni()}.xlsx`);
}

async function detailMurid(id) {
  const isi = layout('murid', '<p class="muted">Memuat…</p>');
  const [p, th, kh, sl] = await Promise.all([
    sb.from('profiles').select('*').eq('id', id).single(),
    sb.from('tugas_hasil').select('benar,total,persen,lulus,created_at,tugas_set(bab,nomor_set)').eq('user_id', id).order('created_at', { ascending: false }).limit(300),
    sb.from('kuis_hasil').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(300),
    sb.rpc('admin_kartu_sulit', { p_user: id, p_limit: 30 })]);
  const prof = cek(p), tugas = cek(th) || [], kuis = cek(kh) || [], sulit = cek(sl) || [];
  isi.innerHTML = `<p><a href="#/admin/murid">← Semua murid</a></p>
    <h3>${esc(prof.nama)} <span class="muted">(${esc(prof.username)})</span></h3>
    <div class="panel"><h3>Riwayat tugas pemahaman</h3><div class="tabel-wrap"><table>
      <tr><th>Waktu</th><th>Bab</th><th>Set</th><th>Benar</th><th>Nilai</th><th>Status</th></tr>
      ${tugas.map(t => `<tr><td>${tgl(t.created_at)}</td><td>${t.tugas_set?.bab ?? '?'}</td><td>${t.tugas_set?.nomor_set ?? '?'}</td>
        <td>${t.benar}/${t.total}</td><td>${t.persen}%</td><td>${t.lulus ? '<span class="badge ok">Lulus</span>' : '<span class="badge warn">Belum</span>'}</td></tr>`).join('') || '<tr><td colspan="6">Belum ada</td></tr>'}
    </table></div></div>
    <div class="panel"><h3>Riwayat kuis & review</h3><div class="tabel-wrap"><table>
      <tr><th>Waktu</th><th>Jenis</th><th>Bab</th><th>Hari</th><th>Benar</th><th>Nilai</th></tr>
      ${kuis.map(k => `<tr><td>${tgl(k.created_at)}</td><td>${k.jenis}</td><td>${k.bab ?? '—'}</td><td>${k.hari ?? '—'}</td>
        <td>${k.benar}/${k.total}</td><td>${k.persen}%</td></tr>`).join('') || '<tr><td colspan="6">Belum ada</td></tr>'}
    </table></div></div>
    <div class="panel"><h3>Kartu yang paling sering salah</h3>${tabelSulit(sulit)}</div>`;
}

/* =========== KARTU SULIT =========== */
function tabelSulit(rows) {
  if (!rows.length) return '<p class="muted">Belum ada data.</p>';
  return `<div class="tabel-wrap"><table><tr><th>Kata</th><th>Arti</th><th>Bab</th><th>Salah</th><th>Dijawab</th><th>% salah</th></tr>
    ${rows.map(r => `<tr><td class="jp" style="font-size:20px">${rubyKata(r.kanji, r.hiragana)}</td><td>${esc(r.arti)}</td><td>${r.bab}</td>
      <td>${r.salah}</td><td>${r.total}</td><td>${Math.round(r.salah * 100 / r.total)}%</td></tr>`).join('')}</table></div>`;
}
async function tabSulit() {
  const isi = layout('sulit', '<p class="muted">Memuat…</p>');
  const rows = cek(await sb.rpc('admin_kartu_sulit', { p_user: null, p_limit: 60 })) || [];
  isi.innerHTML = `<div class="panel"><h3>Kartu yang paling sering salah (semua murid)</h3>
    <p class="muted">Untuk melihat per murid, buka tab Murid lalu klik nama murid.</p>${tabelSulit(rows)}</div>`;
}

/* =========== TEMPLATE & PEMERIKSA KOTOBA =========== */
const ALIAS_KARTU = { deck: 'deck', bidang: 'deck', bab: 'bab', kanji: 'kanji', kata: 'kanji', kotoba: 'kanji',
  hiragana: 'hiragana', carabaca: 'hiragana', bacaan: 'hiragana', furigana: 'hiragana',
  artiindonesia: 'arti', arti: 'arti' };

function unduhTemplateKartu() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['deck', 'bab', 'kanji', 'hiragana', 'arti_indonesia'],
    [DECK_DEFAULT, 2, '安全', 'あんぜん', 'keselamatan'],
    [DECK_DEFAULT, 2, '取り扱う', 'とりあつかう', 'menangani'],
    [DECK_DEFAULT, 2, '重要（な）', 'じゅうよう', 'penting'],
    [DECK_DEFAULT, 2, 'ヒヤリ・ハット', 'ひやり・はっと', 'kejadian nyaris celaka']]);
  ws['!cols'] = [{ wch: 32 }, { wch: 6 }, { wch: 18 }, { wch: 20 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Kotoba');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['PETUNJUK'],
    ['1. Satu baris = satu kartu. Jangan hapus baris judul kolom.'],
    ['2. deck: nama bidang SSW. Boleh dikosongkan, nanti memakai nama deck di halaman unggah.'],
    ['3. bab: angka saja (2, 3, 4 …).'],
    ['4. kanji: kata seperti tertulis (boleh katakana). hiragana: cara baca lengkap. Furigana dibuat otomatis.'],
    ['5. Bab berisi lebih dari 100 kata otomatis dibagi menjadi beberapa hari.'],
    ['6. Tabel dari Word (No | Kata | Cara baca | Arti) boleh langsung ditempel, cukup tambahkan kolom "bab".'],
    ['7. Mengunggah bab yang sudah ada akan MENGGANTI isi bab itu.']]), 'Petunjuk');
  XLSX.writeFile(wb, 'template_kotoba_mainichi.xlsx');
}

function cekKartu(rows, deckDefault) {
  const err = [], warn = [], ok = [], lihat = new Set();
  for (const r of rows) {
    if (/^(kata|kanji|kotoba)$/i.test(r.kanji || '')) continue;
    if (!r.kanji && !r.arti && !r.hiragana) continue;
    const deck = (r.deck || deckDefault || '').trim(), bab = Number(r.bab), e = [];
    if (!deck) e.push('deck kosong');
    if (!Number.isInteger(bab) || bab < 1) e.push('bab harus angka (contoh: 2)');
    if (!r.kanji) e.push('kanji kosong');
    if (!r.arti) e.push('arti_indonesia kosong');
    if (r.kanji && RE_KANJI.test(r.kanji) && !r.hiragana) e.push('hiragana wajib untuk kata berkanji');
    if (/[a-zA-Z]/.test(r.hiragana || '')) e.push('hiragana berisi huruf latin');
    if (e.length) { err.push(`Baris ${r._baris}: ${e.join(', ')}`); continue; }
    const k = `${deck}|${bab}|${r.kanji}`;
    if (lihat.has(k)) warn.push(`Baris ${r._baris}: "${r.kanji}" muncul lebih dari sekali di Bab ${bab}`);
    lihat.add(k);
    ok.push({ deck, bab, kanji: r.kanji, hiragana: r.hiragana || '', arti: r.arti });
  }
  const grup = {};
  ok.forEach(c => { (grup[c.deck + '\u0001' + c.bab] ||= []).push(c); });
  for (const arr of Object.values(grup)) { const f = bagiHari(arr.length); arr.forEach((c, i) => { c.hari = f(i); c.urutan = i + 1; }); }
  return { ok, err, warn, grup };
}

/* ---------- dibagikan ke admin2.js, admin3.js, admin4.js ---------- */
window.AdminUtil = { DECK_DEFAULT, BUCKET, layout, tgl, pct, semua, bagiHari, bacaExcel, nilaiForm,
  daftarGambar, cariAtauBuatDeck, petaDeck, daftarPesan, tabelSulit, tabMurid, detailMurid, tabSulit,
  ALIAS_KARTU, unduhTemplateKartu, cekKartu };
})();