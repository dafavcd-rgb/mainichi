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
function bagiHari(n, opsi) {
  const mode = opsi?.mode || 'perHari';
  const nilai = Math.max(1, parseInt(opsi?.nilai, 10) || 100);
  const bagian = mode === 'jmlHari'
    ? Math.max(1, Math.min(n, nilai))
    : Math.max(1, Math.ceil(n / nilai));
  const per = Math.ceil(n / bagian);
  return i => Math.min(bagian, Math.floor(i / per) + 1);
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
function hitungPercobaan(list, keyFn) {
  const hitung = {};
  const urut = [...list].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  for (const x of urut) {
    const k = keyFn(x);
    hitung[k] = (hitung[k] || 0) + 1;
    x._ke = hitung[k];
  }
  return list;
}

async function tabMurid() {
  const isi = layout('murid', '<p class="muted">Memuat…</p>');
  const [rowsRes, decksRes, mdRes, aktRes, thRaw, khRaw] = await Promise.all([
    sb.rpc('admin_murid'),
    sb.from('decks').select('id,nama,urutan').order('urutan').order('id'),
    sb.from('murid_deck').select('user_id,deck_id'),
    semua(() => sb.from('aktivitas_harian').select('user_id,tanggal,detik')),
    semua(() => sb.from('tugas_hasil').select('user_id,set_id,benar,total,persen,lulus,created_at,tugas_set(deck_id,jenis,bab,nomor_set)').order('created_at', { ascending: false })),
    semua(() => sb.from('kuis_hasil').select('user_id,deck_id,jenis,bab,hari,benar,total,persen,created_at').order('created_at', { ascending: false }))
  ]);
  const rows = cek(rowsRes) || [];
  const decks = cek(decksRes) || [];
  const mdRows = cek(mdRes) || [];
  const aktRows = aktRes || [];
  const aktByUser = new Map();
  for (const a of aktRows) {
    if (!aktByUser.has(a.user_id)) aktByUser.set(a.user_id, new Map());
    aktByUser.get(a.user_id).set(a.tanggal, Number(a.detik || 0));
  }
  const tglIni = hariIni();
  const tujuhHariLalu = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const statsAkt = new Map();
  for (const r of rows) {
    const m = aktByUser.get(r.id) || new Map();
    const totDetik = [...m.values()].reduce((a, b) => a + b, 0);
    const hariIniDet = m.get(tglIni) || 0;
    const tgls = [...m.keys()].filter(k => m.get(k) > 0).sort();
    const lastTgl = tgls.length ? tgls[tgls.length - 1] : null;
    statsAkt.set(r.id, { streak: window.hitungStreak(m), totDetik, hariIniDet, lastTgl });
  }
  const deckMap = new Map(decks.map(d => [Number(d.id), d]));
  const aksesMap = new Map();
  for (const m of mdRows) {
    if (!aksesMap.has(m.user_id)) aksesMap.set(m.user_id, new Set());
    aksesMap.get(m.user_id).add(Number(m.deck_id));
  }
  const namaMap = new Map(rows.map(r => [r.id, r]));

  // Gabung dan beri nomor percobaan per murid per tugas/kuis
  hitungPercobaan(thRaw, t => `${t.user_id}|${t.set_id}`);
  hitungPercobaan(khRaw, k => `${k.user_id}|${k.jenis}|${k.deck_id ?? ''}|${k.bab ?? ''}|${k.hari ?? ''}`);
  const bts = batas();
  const semuaSkor = [
    ...thRaw.map(t => {
      const isTry = t.tugas_set?.jenis === 'tryout';
      return {
        waktu: t.created_at, userId: t.user_id, nama: namaMap.get(t.user_id)?.nama || '?',
        username: namaMap.get(t.user_id)?.username || '?',
        deckId: t.tugas_set?.deck_id ? Number(t.tugas_set.deck_id) : null,
        deckNama: deckMap.get(Number(t.tugas_set?.deck_id))?.nama || '—',
        jenis: isTry ? 'tryout' : 'tugas', jenisLabel: isTry ? 'Try Out' : 'Tugas',
        bab: isTry ? null : (t.tugas_set?.bab ?? null),
        sub: t.tugas_set?.nomor_set ?? null, subLabel: t.tugas_set?.nomor_set != null ? `Set ${t.tugas_set.nomor_set}` : '—',
        ke: t._ke, benar: t.benar, total: t.total, persen: t.persen, lulus: !!t.lulus
      };
    }),
    ...khRaw.map(k => ({
      waktu: k.created_at, userId: k.user_id, nama: namaMap.get(k.user_id)?.nama || '?',
      username: namaMap.get(k.user_id)?.username || '?',
      deckId: k.deck_id ? Number(k.deck_id) : null,
      deckNama: k.deck_id ? (deckMap.get(Number(k.deck_id))?.nama || '—') : 'Campuran',
      jenis: k.jenis, jenisLabel: k.jenis === 'kuis' ? 'Kuis' : 'Review', bab: k.bab ?? null,
      sub: k.hari ?? null, subLabel: k.hari != null ? `Hari ${k.hari}` : '—',
      ke: k._ke, benar: k.benar, total: k.total, persen: k.persen,
      lulus: k.jenis === 'kuis' ? k.persen >= bts : null
    }))
  ].sort((a, b) => new Date(b.waktu) - new Date(a.waktu));

  const jml = rows.filter(r => r.role === 'murid').length;
  isi.innerHTML = `
    <div class="subtabs">
      <button type="button" class="subtab aktif" data-subtab="murid">Daftar Murid (${jml})</button>
      <button type="button" class="subtab" data-subtab="skor">Riwayat Skor Percobaan</button>
    </div>
    <div class="panel" id="panelMurid">
      <div class="bar">
        <div><h3 style="margin:0">Daftar Murid & Bidang SSW</h3>
          <p class="muted" style="margin:4px 0 0">${jml} murid · ${rows.length - jml} admin. Klik nama untuk melihat detail murid.</p></div>
        <button class="btn" id="bEkspor">Ekspor skor ke Excel</button>
      </div>
      <div class="filter-bar">
        <input id="fCariMurid" placeholder="Cari nama atau username…">
        <select id="fBidangMurid">
          <option value="">Semua bidang</option>
          <option value="_kosong">Belum diatur</option>
          ${decks.map(d => `<option value="${d.id}">${esc(d.nama)}</option>`).join('')}
        </select>
        <select id="fAktifMurid">
          <option value="">Semua keaktifan</option>
          <option value="hari_ini">Aktif hari ini</option>
          <option value="belum_hari_ini">Belum aktif hari ini</option>
          <option value="pasif_7h">Tidak aktif &gt; 7 hari</option>
        </select>
      </div>
      <div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Bidang (SSW / JFT)</th><th>Streak &amp; Waktu</th><th>Login terakhir</th><th>Kartu</th>
        <th>Hari lulus</th><th>Kuis (kali · rata²)</th><th>Set lulus</th><th>Tugas (kali · rata²)</th><th>Review</th><th>Aksi</th></tr></thead>
        <tbody id="tbMurid"></tbody></table></div>
    </div>

    <div class="panel" id="panelSkor" hidden>
      <div class="bar">
        <div><h3 style="margin:0">Filter Nilai Tugas & Kuis (Tiap Percobaan)</h3>
          <p class="muted" style="margin:4px 0 0">Lihat riwayat setiap percobaan per murid, bidang, bab, atau set tugas.</p></div>
        <button class="btn" id="bEksporFilter">Ekspor hasil filter</button>
      </div>
      <div class="filter-bar">
        <select id="fMurid"><option value="">Semua murid</option>
          ${rows.filter(r => r.role === 'murid').map(r => `<option value="${r.id}">${esc(r.nama)} (${esc(r.username)})</option>`).join('')}</select>
        <select id="fDeck"><option value="">Semua bidang</option>
          ${decks.map(d => `<option value="${d.id}">${esc(d.nama)}</option>`).join('')}</select>
        <select id="fJenis"><option value="">Semua jenis</option>
          <option value="tugas">Tugas Pemahaman</option>
          <option value="tryout">Try Out</option>
          <option value="kuis">Kuis Kotoba</option>
          <option value="review">Review</option></select>
        <select id="fBab"><option value="">Semua bab</option></select>
        <select id="fSub"><option value="">Semua set / hari</option></select>
        <select id="fStatus"><option value="">Semua status</option>
          <option value="lulus">Lulus</option>
          <option value="belum">Belum lulus</option></select>
        <button class="btn kecil" id="bResetFilter">Reset</button>
      </div>
      <p id="ringkasSkor" class="muted"></p>
      <div class="tabel-wrap"><table><thead><tr><th>Waktu</th><th>Murid</th><th>Bidang</th><th>Jenis</th><th>Bab</th><th>Set / Hari</th>
        <th>Percobaan</th><th>Benar</th><th>Nilai</th><th>Status</th></tr></thead>
        <tbody id="tbSkor"></tbody></table></div>
    </div>
    <div id="modalBidang" class="modal-bg" hidden></div>`;

  function renderMurid() {
    const q = document.getElementById('fCariMurid').value.trim().toLowerCase();
    const fb = document.getElementById('fBidangMurid').value;
    const fa = document.getElementById('fAktifMurid').value;
    const filtered = rows.filter(r => {
      if (q && !r.nama.toLowerCase().includes(q) && !r.username.toLowerCase().includes(q)) return false;
      if (fb) {
        const set = aksesMap.get(r.id) || new Set();
        if (fb === '_kosong') { if (!(r.role === 'murid' && set.size === 0)) return false; }
        else if (!(r.role === 'admin' || set.has(Number(fb)))) return false;
      }
      if (fa) {
        const st = statsAkt.get(r.id);
        if (fa === 'hari_ini' && !(st.hariIniDet > 0)) return false;
        if (fa === 'belum_hari_ini' && (st.hariIniDet > 0 || r.role !== 'murid')) return false;
        if (fa === 'pasif_7h' && ((st.lastTgl && st.lastTgl >= tujuhHariLalu) || r.role !== 'murid')) return false;
      }
      return true;
    });
    document.getElementById('tbMurid').innerHTML = filtered.map(r => {
      const ids = [...(aksesMap.get(r.id) || [])];
      const st = statsAkt.get(r.id);
      const badgeBidang = r.role === 'admin'
        ? '<span class="badge ok">Semua (Admin)</span>'
        : ids.length
          ? ids.map(id => `<span class="badge">${esc(deckMap.get(id)?.nama || '?')}</span>`).join(' ')
          : '<span class="badge warn">Belum diatur</span>';
      const aktInfo = r.role === 'admin' ? '<span class="muted">—</span>'
        : `🔥 ${st.streak}h · ⏱️ ${window.formatDurasi(st.totDetik)}<br>${st.hariIniDet > 0
            ? `<span class="badge ok">✓ Hari ini (${Math.max(1, Math.round(st.hariIniDet / 60))}m)</span>`
            : `<span class="badge warn">Belum hari ini</span>`}`;
      return `<tr><td><a href="#/admin/murid/${r.id}">${esc(r.nama)}</a>${r.role === 'admin' ? ' <span class="badge">admin</span>' : ''}</td>
        <td>${esc(r.username)}</td><td class="bidang-sel">${badgeBidang}</td><td>${aktInfo}</td><td>${tgl(r.terakhir_login)}</td>
        <td>${r.kartu_dipelajari}</td><td>${r.hari_lulus}</td><td>${r.kuis_jumlah} · ${pct(r.kuis_rata)}</td>
        <td>${r.tugas_lulus}</td><td>${r.tugas_jumlah} · ${pct(r.tugas_rata)}</td><td>${r.review_hari_ini}</td>
        <td class="aksi">
          ${r.role === 'murid' ? `<button class="btn kecil primary" data-bidang="${r.id}">Atur bidang</button>` : ''}
          <button class="btn kecil" data-reset="${r.id}" data-u="${esc(r.username)}">Reset password</button>
          ${r.id !== S.user.id ? `<button class="btn kecil bahaya" data-hapus="${r.id}" data-u="${esc(r.username)}">Hapus</button>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="12" class="muted">Tidak ada murid yang cocok.</td></tr>';
  }

  function isiOpsiBabSub() {
    const fDeck = document.getElementById('fDeck').value;
    const fJenis = document.getElementById('fJenis').value;
    const fBabEl = document.getElementById('fBab'), prevBab = fBabEl.value;
    const base = semuaSkor.filter(s => (!fDeck || String(s.deckId) === fDeck) && (!fJenis || s.jenis === fJenis));
    const babs = [...new Set(base.map(s => s.bab).filter(x => x != null))].sort((a, b) => a - b);
    fBabEl.innerHTML = '<option value="">Semua bab</option>' + babs.map(b => `<option value="${b}">Bab ${b}</option>`).join('');
    if (babs.map(String).includes(prevBab)) fBabEl.value = prevBab;

    const fSubEl = document.getElementById('fSub'), prevSub = fSubEl.value;
    const subs = [...new Set(base.filter(s => !fBabEl.value || String(s.bab) === fBabEl.value)
      .map(s => s.subLabel).filter(x => x && x !== '—'))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    fSubEl.innerHTML = '<option value="">Semua set / hari</option>' + subs.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    if (subs.includes(prevSub)) fSubEl.value = prevSub;
  }

  let skorTersaring = [];
  function renderSkor() {
    const fm = document.getElementById('fMurid').value;
    const fd = document.getElementById('fDeck').value;
    const fj = document.getElementById('fJenis').value;
    const fb = document.getElementById('fBab').value;
    const fs = document.getElementById('fSub').value;
    const fst = document.getElementById('fStatus').value;
    skorTersaring = semuaSkor.filter(s =>
      (!fm || s.userId === fm) &&
      (!fd || String(s.deckId) === fd) &&
      (!fj || s.jenis === fj) &&
      (!fb || String(s.bab) === fb) &&
      (!fs || s.subLabel === fs) &&
      (!fst || (fst === 'lulus' ? s.lulus === true : s.lulus === false))
    );
    const jmlS = skorTersaring.length;
    const rata = jmlS ? Math.round(skorTersaring.reduce((a, x) => a + x.persen, 0) * 10 / jmlS) / 10 : 0;
    const jmlLulus = skorTersaring.filter(x => x.lulus === true).length;
    const maks = jmlS ? Math.max(...skorTersaring.map(x => x.persen)) : 0;
    document.getElementById('ringkasSkor').textContent = jmlS
      ? `Menampilkan ${jmlS} percobaan · Rata-rata: ${rata}% · Lulus: ${jmlLulus} · Tertinggi: ${maks}%`
      : 'Tidak ada data yang cocok dengan filter.';

    const tampil = skorTersaring.slice(0, 300);
    document.getElementById('tbSkor').innerHTML = tampil.map(s => `<tr>
      <td>${tgl(s.waktu)}</td><td><a href="#/admin/murid/${s.userId}">${esc(s.nama)}</a></td>
      <td>${esc(s.deckNama)}</td><td>${esc(s.jenisLabel)}</td><td>${s.bab ?? '—'}</td><td>${esc(s.subLabel)}</td>
      <td><span class="badge">Ke-${s.ke}</span></td><td>${s.benar}/${s.total}</td><td><b>${s.persen}%</b></td>
      <td>${s.lulus === null ? '—' : s.lulus ? '<span class="badge ok">Lulus</span>' : '<span class="badge warn">Belum</span>'}</td>
    </tr>`).join('') + (skorTersaring.length > 300
      ? `<tr><td colspan="10" class="muted">Menampilkan 300 dari ${skorTersaring.length} baris. Gunakan filter atau ekspor ke Excel untuk melihat semua.</td></tr>` : '')
      || '<tr><td colspan="10" class="muted">Belum ada data.</td></tr>';
  }

  function bukaModalBidang(uid) {
    const r = namaMap.get(uid); if (!r) return;
    const dimiliki = aksesMap.get(uid) || new Set();
    const modal = document.getElementById('modalBidang');
    modal.hidden = false;
    modal.innerHTML = `<div class="modal-card">
      <h3>Atur Bidang SSW / JFT</h3>
      <p class="muted">Murid: <b>${esc(r.nama)}</b> (${esc(r.username)})<br>Pilih satu atau beberapa bidang yang boleh dibuka murid ini.</p>
      <div class="cek-list">${decks.map(d => `<label class="cek-item">
        <input type="checkbox" value="${d.id}" ${dimiliki.has(Number(d.id)) ? 'checked' : ''}>
        <span>${esc(d.nama)}</span></label>`).join('')}</div>
      <div class="baris-aksi" style="justify-content:flex-end;margin-top:16px">
        <button class="btn" id="bBatalBidang">Batal</button>
        <button class="btn primary" id="bSimpanBidang">Simpan akses</button>
      </div></div>`;
    document.getElementById('bBatalBidang').onclick = () => { modal.hidden = true; };
    modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
    document.getElementById('bSimpanBidang').onclick = async () => {
      const btn = document.getElementById('bSimpanBidang');
      const terpilih = [...modal.querySelectorAll('input[type=checkbox]:checked')].map(c => Number(c.value));
      btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        cek(await sb.from('murid_deck').delete().eq('user_id', uid));
        if (terpilih.length) {
          cek(await sb.from('murid_deck').insert(terpilih.map(did => ({ user_id: uid, deck_id: did }))));
        }
        aksesMap.set(uid, new Set(terpilih));
        modal.hidden = true;
        toast('Akses bidang disimpan', 'ok');
        renderMurid();
      } catch (err) {
        toast('Gagal menyimpan: ' + err.message, 'err');
        btn.disabled = false; btn.textContent = 'Simpan akses';
      }
    };
  }

  renderMurid();
  isiOpsiBabSub();
  renderSkor();

  isi.querySelectorAll('[data-subtab]').forEach(btn => {
    btn.onclick = () => {
      const target = btn.dataset.subtab;
      isi.querySelectorAll('[data-subtab]').forEach(b => b.classList.toggle('aktif', b === btn));
      document.getElementById('panelMurid').hidden = target !== 'murid';
      document.getElementById('panelSkor').hidden = target !== 'skor';
    };
  });

  document.getElementById('fCariMurid').oninput = renderMurid;
  document.getElementById('fBidangMurid').onchange = renderMurid;
  document.getElementById('fAktifMurid').onchange = renderMurid;
  document.getElementById('fMurid').onchange = renderSkor;
  document.getElementById('fDeck').onchange = () => { isiOpsiBabSub(); renderSkor(); };
  document.getElementById('fJenis').onchange = () => { isiOpsiBabSub(); renderSkor(); };
  document.getElementById('fBab').onchange = () => { isiOpsiBabSub(); renderSkor(); };
  document.getElementById('fSub').onchange = renderSkor;
  document.getElementById('fStatus').onchange = renderSkor;
  document.getElementById('bResetFilter').onclick = () => {
    ['fMurid', 'fDeck', 'fJenis', 'fBab', 'fSub', 'fStatus'].forEach(id => { document.getElementById(id).value = ''; });
    isiOpsiBabSub(); renderSkor();
  };
  document.getElementById('bEkspor').onclick = () => ekspor(rows, semuaSkor, aksesMap, deckMap).catch(e => toast(e.message, 'err'));
  document.getElementById('bEksporFilter').onclick = () => {
    if (!skorTersaring.length) return toast('Tidak ada data untuk diekspor', 'err');
    eksporDaftar('mainichi_skor_filter_' + hariIni(), skorTersaring);
  };
  isi.onclick = async e => {
    const bd = e.target.closest('[data-bidang]'), r = e.target.closest('[data-reset]'), h = e.target.closest('[data-hapus]');
    if (bd) { bukaModalBidang(bd.dataset.bidang); return; }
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

function buatSheet(data, lebar) {
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = lebar.map(w => ({ wch: w }));
  return ws;
}

function kelompokRekap(list) {
  const urut = [...list].sort((a, b) =>
    a.nama.localeCompare(b.nama) || a.deckNama.localeCompare(b.deckNama) ||
    a.jenisLabel.localeCompare(b.jenisLabel) || (a.bab ?? 999) - (b.bab ?? 999) ||
    (a.sub ?? 999) - (b.sub ?? 999) || a.ke - b.ke);
  const grup = new Map();
  for (const s of urut) {
    const k = `${s.userId}|${s.deckNama}|${s.jenisLabel}|${s.bab ?? ''}|${s.subLabel}`;
    if (!grup.has(k)) grup.set(k, []);
    grup.get(k).push(s);
  }
  const rekap = [];
  let no = 1;
  for (const arr of grup.values()) {
    const f = arr[0];
    const nilaiArr = arr.map(x => `${x.persen}%`).join(' → ');
    const terbaik = Math.max(...arr.map(x => x.persen));
    const terakhir = arr[arr.length - 1].persen;
    const pernahLulus = arr.some(x => x.lulus === true);
    rekap.push({
      No: no++,
      'Nama Murid': f.nama,
      Username: f.username,
      Bidang: f.deckNama,
      Jenis: f.jenisLabel,
      Bab: f.bab ?? '—',
      'Set / Hari': f.subLabel,
      'Jml Percobaan': arr.length,
      'Riwayat Nilai (Ke-1, 2, …)': nilaiArr,
      'Terbaik (%)': terbaik,
      'Terakhir (%)': terakhir,
      Status: f.lulus === null ? '—' : pernahLulus ? 'Lulus' : 'Belum'
    });
  }
  const detail = urut.map((s, i) => ({
    No: i + 1,
    'Nama Murid': s.nama,
    Username: s.username,
    Bidang: s.deckNama,
    Jenis: s.jenisLabel,
    Bab: s.bab ?? '—',
    'Set / Hari': s.subLabel,
    'Percobaan Ke': s.ke,
    Benar: s.benar,
    'Total Soal': s.total,
    'Nilai (%)': s.persen,
    Status: s.lulus === null ? '—' : s.lulus ? 'Lulus' : 'Belum',
    'Waktu Pengerjaan': tgl(s.waktu)
  }));
  return { rekap, detail };
}

function eksporDaftar(namaFile, list) {
  const { rekap, detail } = kelompokRekap(list);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buatSheet(rekap, [5, 22, 16, 28, 10, 6, 12, 14, 34, 12, 12, 10]), 'Rekap per Materi');
  XLSX.utils.book_append_sheet(wb, buatSheet(detail, [5, 22, 16, 28, 10, 6, 12, 13, 8, 10, 10, 10, 22]), 'Semua Percobaan');
  XLSX.writeFile(wb, `${namaFile}.xlsx`);
}

async function ekspor(rows, semuaSkor, aksesMap, deckMap) {
  toast('Menyiapkan file Excel…');
  const { rekap, detail } = kelompokRekap(semuaSkor);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buatSheet(rekap, [5, 22, 16, 28, 10, 6, 12, 14, 34, 12, 12, 10]), 'Rekap per Materi');
  XLSX.utils.book_append_sheet(wb, buatSheet(detail, [5, 22, 16, 28, 10, 6, 12, 13, 8, 10, 10, 10, 22]), 'Semua Percobaan');
  XLSX.utils.book_append_sheet(wb, buatSheet(rows.map((r, i) => ({
    No: i + 1,
    Nama: r.nama,
    Username: r.username,
    Peran: r.role,
    Bidang: r.role === 'admin' ? 'Semua (Admin)'
      : [...(aksesMap.get(r.id) || [])].map(id => deckMap.get(id)?.nama || '?').join(', ') || 'Belum diatur',
    'Login terakhir': tgl(r.terakhir_login),
    'Kartu dipelajari': r.kartu_dipelajari,
    'Hari lulus': r.hari_lulus,
    'Jumlah kuis': r.kuis_jumlah,
    'Rata-rata kuis (%)': r.kuis_rata ?? '—',
    'Set tugas lulus': r.tugas_lulus,
    'Jumlah tugas': r.tugas_jumlah,
    'Rata-rata tugas (%)': r.tugas_rata ?? '—',
    'Review hari ini': r.review_hari_ini
  })), [5, 22, 16, 8, 32, 22, 15, 11, 12, 17, 15, 13, 18, 15]), 'Ringkasan Murid');
  XLSX.writeFile(wb, `mainichi_skor_${hariIni()}.xlsx`);
}

async function detailMurid(id) {
  const isi = layout('murid', '<p class="muted">Memuat…</p>');
  const [p, md, dks, aktRes, th, kh, sl] = await Promise.all([
    sb.from('profiles').select('*').eq('id', id).single(),
    sb.from('murid_deck').select('deck_id').eq('user_id', id),
    sb.from('decks').select('id,nama').order('urutan'),
    sb.from('aktivitas_harian').select('tanggal,detik').eq('user_id', id),
    sb.from('tugas_hasil').select('set_id,benar,total,persen,lulus,created_at,tugas_set(deck_id,jenis,bab,nomor_set)').eq('user_id', id).order('created_at', { ascending: false }).limit(500),
    sb.from('kuis_hasil').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(500),
    sb.rpc('admin_kartu_sulit', { p_user: id, p_limit: 30 })]);
  const prof = cek(p), decks = cek(dks) || [], deckMap = new Map(decks.map(d => [Number(d.id), d.nama]));
  const aktRows = cek(aktRes) || [];
  const akses = (cek(md) || []).map(x => deckMap.get(Number(x.deck_id))).filter(Boolean);
  const tugas = hitungPercobaan(cek(th) || [], t => String(t.set_id));
  const kuis = hitungPercobaan(cek(kh) || [], k => `${k.jenis}|${k.deck_id ?? ''}|${k.bab ?? ''}|${k.hari ?? ''}`);
  const sulit = cek(sl) || [];
  const babsT = [...new Set(tugas.map(t => t.tugas_set?.bab).filter(Boolean))].sort((a, b) => a - b);
  isi.innerHTML = `<p><a href="#/admin/murid">← Semua murid</a></p>
    <h3>${esc(prof.nama)} <span class="muted">(${esc(prof.username)})</span></h3>
    <p>Bidang: ${prof.role === 'admin' ? '<span class="badge ok">Semua (Admin)</span>'
      : akses.length ? akses.map(n => `<span class="badge">${esc(n)}</span>`).join(' ') : '<span class="badge warn">Belum diatur</span>'}</p>
    <div class="panel"><h3>📅 Jadwal belajar murid</h3><div id="jadwalMurid"></div></div>
    <div class="panel"><h3>Riwayat tugas pemahaman</h3>
      <div class="filter-bar">
        <select id="dBab"><option value="">Semua bab</option>${babsT.map(b => `<option value="${b}">Bab ${b}</option>`).join('')}</select>
        <select id="dStatus"><option value="">Semua status</option><option value="lulus">Lulus</option><option value="belum">Belum</option></select>
      </div>
      <div class="tabel-wrap"><table><thead><tr><th>Waktu</th><th>Bidang</th><th>Bab</th><th>Set</th><th>Percobaan</th><th>Benar</th><th>Nilai</th><th>Status</th></tr></thead>
      <tbody id="tbDetailTugas"></tbody></table></div></div>
    <div class="panel"><h3>Riwayat kuis & review</h3><div class="tabel-wrap"><table>
      <tr><th>Waktu</th><th>Bidang</th><th>Jenis</th><th>Bab</th><th>Hari</th><th>Percobaan</th><th>Benar</th><th>Nilai</th></tr>
      ${kuis.map(k => `<tr><td>${tgl(k.created_at)}</td><td>${esc(deckMap.get(Number(k.deck_id)) || '—')}</td><td>${k.jenis}</td>
        <td>${k.bab ?? '—'}</td><td>${k.hari ?? '—'}</td><td><span class="badge">Ke-${k._ke}</span></td>
        <td>${k.benar}/${k.total}</td><td>${k.persen}%</td></tr>`).join('') || '<tr><td colspan="8">Belum ada</td></tr>'}
    </table></div></div>
    <div class="panel"><h3>Kartu yang paling sering salah</h3>${tabelSulit(sulit)}</div>`;
  function renderDetailTugas() {
    const fb = document.getElementById('dBab').value, fs = document.getElementById('dStatus').value;
    const f = tugas.filter(t => (!fb || String(t.tugas_set?.bab) === fb) && (!fs || (fs === 'lulus' ? t.lulus : !t.lulus)));
    document.getElementById('tbDetailTugas').innerHTML = f.map(t => `<tr><td>${tgl(t.created_at)}</td>
      <td>${esc(deckMap.get(Number(t.tugas_set?.deck_id)) || '—')}</td>
      <td>${t.tugas_set?.jenis === 'tryout' ? '<span class="badge ok">Try Out</span>' : (t.tugas_set?.bab ?? '?')}</td><td>${t.tugas_set?.nomor_set ?? '?'}</td><td><span class="badge">Ke-${t._ke}</span></td>
      <td>${t.benar}/${t.total}</td><td>${t.persen}%</td><td>${t.lulus ? '<span class="badge ok">Lulus</span>' : '<span class="badge warn">Belum</span>'}</td></tr>`).join('')
      || '<tr><td colspan="8">Belum ada</td></tr>';
  }
  renderDetailTugas();
  window.kalenderBelajar(document.getElementById('jadwalMurid'), aktRows);
  document.getElementById('dBab').onchange = renderDetailTugas;
  document.getElementById('dStatus').onchange = renderDetailTugas;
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

function cekKartu(rows, deckDefault, bagiOpsi) {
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
  for (const arr of Object.values(grup)) { const f = bagiHari(arr.length, bagiOpsi); arr.forEach((c, i) => { c.hari = f(i); c.urutan = i + 1; }); }
  return { ok, err, warn, grup };
}

/* ---------- dibagikan ke admin2.js, admin3.js, admin4.js ---------- */
window.AdminUtil = { DECK_DEFAULT, BUCKET, layout, tgl, pct, semua, bagiHari, bacaExcel, nilaiForm,
  daftarGambar, cariAtauBuatDeck, petaDeck, daftarPesan, tabelSulit, tabMurid, detailMurid, tabSulit,
  ALIAS_KARTU, unduhTemplateKartu, cekKartu };
})();