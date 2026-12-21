/* =====================================================
   MAINICHI · admin3.js — soal tugas, gambar, pengaturan, router admin
   ===================================================== */
(function () {
const U = window.AdminUtil;
const { DECK_DEFAULT, BUCKET, layout, bacaExcel, nilaiForm, daftarGambar,
  cariAtauBuatDeck, petaDeck, daftarPesan } = U;

/* =========== SOAL TUGAS =========== */
const ALIAS_SOAL = { deck: 'deck', bidang: 'deck', jenis: 'jenis', kategori: 'jenis', bab: 'bab', set: 'set', nomorset: 'set',
  no: 'no', nomor: 'no', nomorsoal: 'no', tipe: 'tipe', jenis: 'tipe', soal: 'soal', pertanyaan: 'soal',
  gambar: 'gambar', pilihana: 'a', pilihanb: 'b', pilihanc: 'c', pilihand: 'd',
  jawaban: 'jawaban', kunci: 'jawaban', kuncijawaban: 'jawaban', terjemahan: 'terjemahan', penjelasan: 'penjelasan' };

function unduhTemplateSoal() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['deck', 'bab', 'set', 'no', 'tipe', 'soal', 'gambar', 'pilihan_a', 'pilihan_b', 'pilihan_c', 'pilihan_d', 'jawaban', 'terjemahan', 'penjelasan'],
    [DECK_DEFAULT, 2, 1, 1, 'BS', '整理（せいり）とは、要（い）るものと要（い）らないものを分（わ）けて、要（い）らないものをなくすことである。', '', '', '', '', '', 'A',
      'Seiri adalah memisahkan barang perlu dan tidak perlu, lalu menyingkirkan yang tidak perlu.', 'Benar.'],
    [DECK_DEFAULT, 2, 1, 2, 'BS', 'この表示（ひょうじ）は「AED」である。', 'b2_s1_02.png', '', '', '', '', 'B',
      'Tanda ini berarti "AED".', 'Ini tanda 消火器 (alat pemadam api).'],
    [DECK_DEFAULT, 6, 1, 1, 'PG', '図（ず）のマイクロメータから読（よ）み取（と）れる測定値（そくていち）として正（ただ）しいものを選（えら）びなさい。',
      'b6_p1_01.png', '14.43mm', '14.07mm', '14.57mm', '15.07mm', 'B',
      'Pilih nilai ukur mikrometer pada gambar.', 'Sleeve 14 mm, thimble 0,07 mm → 14,07 mm.']]);
  ws['!cols'] = [{ wch: 28 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 6 }, { wch: 60 }, { wch: 16 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 8 }, { wch: 45 }, { wch: 45 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Soal');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['PETUNJUK'],
    ['1. Satu baris = satu soal. Jangan hapus baris judul kolom.'],
    ['2. tipe: BS = Benar/Salah (jawaban A = benar, B = salah). PG = pilihan ganda A–D (isi pilihan_a sampai pilihan_d).'],
    ['3. Furigana ditulis dengan kurung Jepang tepat setelah kanji: 漢字（かんじ）. Contoh: 安全（あんぜん）'],
    ['4. gambar: nama file gambar, huruf kecil tanpa spasi (contoh b2_s1_02.png). Unggah gambarnya di tab "Gambar Soal".'],
    ['5. Mengunggah set yang sudah ada akan MENGGANTI semua soal di set itu. Nilai murid sebelumnya tetap tersimpan.'],
    ['6. Urutan soal di website diacak, tetapi nomor tetap dipakai untuk mengurutkan di halaman admin.']]), 'Petunjuk');
  XLSX.writeFile(wb, 'template_soal_mainichi.xlsx');
}

function cekSoal(rows, deckDefault, adaGambar, jenisDefault = 'tugas') {
  const err = [], warn = [], ok = [], lihat = new Set();
  for (const r of rows) {
    const deck = (r.deck || deckDefault || '').trim();
    const jRaw = (r.jenis || '').toLowerCase().replace(/[^a-z]/g, '');
    const jenis = jRaw ? (/^(tryout|to)$/.test(jRaw) ? 'tryout' : jRaw === 'tugas' ? 'tugas' : '') : jenisDefault;
    const bab = r.bab === '' && jenis === 'tryout' ? 0 : Number(r.bab);
    const set = Number(r.set), no = Number(r.no);
    const tipe = (r.tipe || 'BS').toUpperCase().replace(/[^A-Z]/g, '');
    const jwb = (r.jawaban || '').toUpperCase().trim().charAt(0);
    const e = [];
    if (!deck) e.push('deck kosong');
    if (!jenis) e.push('jenis harus tugas atau tryout');
    if (jenis === 'tugas' && (!Number.isInteger(bab) || bab < 1)) e.push('bab bukan angka');
    if (jenis === 'tryout' && (!Number.isInteger(bab) || bab < 0)) e.push('bab tidak valid');
    if (!Number.isInteger(set) || set < 1) e.push('set bukan angka');
    if (!Number.isInteger(no) || no < 1) e.push('no bukan angka');
    if (!['BS', 'PG'].includes(tipe)) e.push('tipe harus BS atau PG');
    if (!r.soal) e.push('soal kosong');
    if (tipe === 'BS' && !['A', 'B'].includes(jwb)) e.push('jawaban BS harus A (benar) atau B (salah)');
    if (tipe === 'PG') {
      if (!['A', 'B', 'C', 'D'].includes(jwb)) e.push('jawaban PG harus A, B, C, atau D');
      if (['a', 'b', 'c', 'd'].filter(x => r[x]).length < 2) e.push('PG perlu minimal 2 pilihan');
      if (jwb && !r[jwb.toLowerCase()]) e.push(`pilihan_${jwb.toLowerCase()} kosong padahal menjadi jawaban`);
    }
    if (r.gambar && /\s/.test(r.gambar)) e.push('nama gambar tidak boleh mengandung spasi');
    if (e.length) { err.push(`Baris ${r._baris}: ${e.join(', ')}`); continue; }
    const k = `${deck}|${jenis}|${bab}|${set}|${no}`;
    if (lihat.has(k)) { err.push(`Baris ${r._baris}: nomor ${no} muncul dua kali di ${jenis === 'tryout' ? 'Try Out' : 'Bab ' + bab} Set ${set}`); continue; }
    lihat.add(k);
    if (r.gambar && !adaGambar.has(r.gambar)) warn.push(`Baris ${r._baris}: gambar "${r.gambar}" belum diunggah`);
    ok.push({ deck, jenis, bab, set, nomor: no, tipe, soal: r.soal, gambar: r.gambar || null,
      pilihan_a: tipe === 'PG' ? r.a || null : null, pilihan_b: tipe === 'PG' ? r.b || null : null,
      pilihan_c: tipe === 'PG' ? r.c || null : null, pilihan_d: tipe === 'PG' ? r.d || null : null,
      jawaban: jwb, terjemahan: r.terjemahan || null, penjelasan: r.penjelasan || null });
  }
  const grup = {};
  ok.forEach(s => { (grup[s.deck + '\u0001' + s.jenis + '\u0001' + s.bab + '\u0001' + s.set] ||= []).push(s); });
  return { ok, err, warn, grup };
}

function pratinjauSoalHtml(s) {
  const pil = s.tipe === 'PG'
    ? ['a', 'b', 'c', 'd'].filter(x => s['pilihan_' + x]).map(x => `${x.toUpperCase()}. ${rubyTeks(s['pilihan_' + x])}`).join('　')
    : 'A = 正しい (Benar) · B = 間違っている (Salah)';
  return `<div class="pratinjau-soal">${s.gambar ? `<img src="${esc(urlGambar(s.gambar))}" alt="" style="max-height:140px;display:block">` : ''}
    <span class="jp">${rubyTeks(s.soal)}</span><br><small class="muted">${pil}</small><br>
    <small>Jawaban: <b>${esc(s.jawaban)}</b>${s.terjemahan ? ' · ' + esc(s.terjemahan) : ''}</small></div>`;
}

async function tabTugas() {
  const isi = layout('tugas', `
    <div class="panel"><h3>Unggah soal tugas pemahaman dari Excel</h3>
      <p class="muted">Kolom: <b>deck, bab, set, no, tipe, soal, gambar, pilihan_a–d, jawaban, terjemahan, penjelasan</b>.
      Furigana ditulis <code>漢字（かんじ）</code>. Unggah gambar dulu di tab "Gambar Soal" supaya pratinjau lengkap.</p>
      <div class="baris-aksi"><button class="btn" id="bTpl">Unduh template Excel</button></div>
      <div class="form-baris">
        <label>Jurusan / Deck tujuan<select id="iDeck"><option value="${esc(DECK_DEFAULT)}">${esc(DECK_DEFAULT)}</option></select></label>
        <label>Jenis soal<select id="iJenis">
          <option value="tugas">Tugas Pemahaman (per Bab)</option>
          <option value="tryout">Try Out (terbuka setelah semua tugas selesai)</option>
        </select></label>
        <label style="max-width:170px">Timer (menit, 0 = bebas)<input type="number" id="iWaktu" min="0" value="0"></label>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-weight:500">
        <input type="checkbox" id="iPaksaDeck" checked style="width:auto;margin:0">
        Masukkan semua soal ke jurusan yang dipilih di atas (abaikan kolom deck di Excel agar tidak membuat deck baru)
      </label>
      <label>File Excel (.xlsx)<input type="file" id="iFile" accept=".xlsx,.xls,.csv"></label>
      <div id="pratinjau"></div></div>
    <div class="panel"><h3>Set soal & Try Out yang sudah ada</h3><div id="daftarSet"><p class="muted">Memuat…</p></div></div>`);
  document.getElementById('bTpl').onclick = unduhTemplateSoal;
  document.getElementById('iJenis').onchange = e => {
    const w = document.getElementById('iWaktu');
    if (e.target.value === 'tryout' && Number(w.value) === 0) w.value = '30';
    if (e.target.value === 'tugas') w.value = '0';
  };
  document.getElementById('iDeck').onchange = e => {
    if (/kaigo/i.test(e.target.value)) {
      document.getElementById('iJenis').value = 'tryout';
      document.getElementById('iWaktu').value = '30';
    }
  };
  document.getElementById('iFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const box = document.getElementById('pratinjau');
    box.innerHTML = '<p class="muted">Membaca file…</p>';
    try {
      const deckDipilih = document.getElementById('iDeck').value;
      const paksaDeck = document.getElementById('iPaksaDeck').checked;
      const [rowsMentah, gb] = await Promise.all([bacaExcel(f, ALIAS_SOAL), daftarGambar()]);
      const rows = paksaDeck ? rowsMentah.map(r => ({ ...r, deck: deckDipilih })) : rowsMentah;
      const h = cekSoal(rows, deckDipilih, new Set(gb.map(g => g.name)),
        document.getElementById('iJenis').value);
      tampilPratinjauSoal(box, h);
    } catch (err) { box.innerHTML = `<div class="err">Gagal membaca file: ${esc(err.message)}</div>`; }
  };
  await daftarSet();
}

function tampilPratinjauSoal(box, h) {
  const grup = Object.values(h.grup);
  box.innerHTML = `
    ${daftarPesan('Baris bermasalah — perbaiki di Excel lalu unggah ulang', h.err, 'err')}
    ${daftarPesan('Peringatan (boleh disimpan, gambar bisa diunggah nanti)', h.warn, 'warn')}
    <h3>Pratinjau: ${h.ok.length} soal dalam ${grup.length} set</h3>
    <div class="tabel-wrap"><table><tr><th>Deck</th><th>Jenis</th><th>Bab</th><th>Set</th><th>Jumlah soal</th><th>BS / PG</th><th>Bergambar</th></tr>
    ${grup.map(a => `<tr><td>${esc(a[0].deck)}</td><td>${a[0].jenis === 'tryout' ? '<span class="badge ok">Try Out</span>' : 'Tugas'}</td>
      <td>${a[0].jenis === 'tryout' ? '—' : a[0].bab}</td><td>${a[0].set}</td><td>${a.length}</td>
      <td>${a.filter(s => s.tipe === 'BS').length} / ${a.filter(s => s.tipe === 'PG').length}</td>
      <td>${a.filter(s => s.gambar).length}</td></tr>`).join('')}</table></div>
    <p class="muted">Contoh tampilan 5 soal pertama:</p>${h.ok.slice(0, 5).map(pratinjauSoalHtml).join('')}
    <div class="warn">Set yang ada di file ini akan <b>menggantikan</b> semua soal di set yang sama. Nilai murid sebelumnya tetap tersimpan.</div>
    <button class="btn primary big" id="bSimpan" ${h.err.length || !h.ok.length ? 'disabled' : ''}>Simpan ${h.ok.length} soal</button>`;
  const b = document.getElementById('bSimpan');
  b.onclick = async () => {
    if (!confirm(`Simpan ${h.ok.length} soal ke ${grup.length} set?`)) return;
    b.disabled = true; b.textContent = 'Menyimpan…';
    try {
      const cache = await petaDeck();
      for (const arr of grup) {
        const did = await cariAtauBuatDeck(arr[0].deck, cache);
        const wkt = Math.max(0, parseInt(document.getElementById('iWaktu')?.value || '0', 10) || 0);
        let st = cek(await sb.from('tugas_set').select('id').eq('deck_id', did).eq('jenis', arr[0].jenis).eq('bab', arr[0].bab).eq('nomor_set', arr[0].set).maybeSingle());
        if (!st) st = cek(await sb.from('tugas_set').insert({ deck_id: did, jenis: arr[0].jenis, bab: arr[0].bab, nomor_set: arr[0].set, waktu_menit: wkt }).select().single());
        else await sb.from('tugas_set').update({ waktu_menit: wkt }).eq('id', st.id);
        cek(await sb.from('tugas_soal').delete().eq('set_id', st.id));
        cek(await sb.from('tugas_soal').insert(arr.map(({ deck, jenis, bab, set, ...s }) => ({ ...s, set_id: st.id }))));
      }
      S.peta = null; toast('Soal tersimpan!', 'ok'); tabTugas();
    } catch (err) { toast('Gagal menyimpan: ' + err.message, 'err'); b.disabled = false; b.textContent = 'Coba simpan lagi'; }
  };
}

async function daftarSet() {
  const box = document.getElementById('daftarSet');
  const [d, t] = await Promise.all([sb.from('decks').select('id,nama').order('urutan').order('id'), sb.rpc('struktur_tugas')]);
  const decks = cek(d) || [];
  const selDeck = document.getElementById('iDeck');
  if (selDeck && decks.length) {
    const prev = selDeck.value;
    selDeck.innerHTML = decks.map(x => `<option value="${esc(x.nama)}">${esc(x.nama)}</option>`).join('');
    if (decks.some(x => x.nama === prev)) selDeck.value = prev;
  }
  const nama = Object.fromEntries(decks.map(x => [x.id, x.nama])), sets = cek(t) || [];
  if (!sets.length) { box.innerHTML = '<p class="muted">Belum ada soal. Unggah file Excel di atas.</p>'; return; }
  box.innerHTML = `
    <div class="filter-bar">
      <select id="fSetDeck"><option value="">Semua jurusan</option>
        ${decks.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')}</select>
      <select id="fSetJenis"><option value="">Semua jenis</option>
        <option value="tugas">Tugas</option><option value="tryout">Try Out</option></select>
      <button class="btn kecil bahaya" id="bHapusBanyak" disabled>Hapus terpilih (0)</button>
    </div>
    <div class="tabel-wrap"><table><thead><tr>
      <th style="width:36px"><input type="checkbox" id="cPilihSemuaSet" style="width:auto;margin:0"></th>
      <th>Deck</th><th>Jenis</th><th>Bab</th><th>Set</th><th>Jumlah soal</th><th>Timer</th><th></th></tr></thead>
      <tbody id="tbSet"></tbody></table></div>`;

  const updateHapusBtn = () => {
    const n = box.querySelectorAll('.cSet:checked').length;
    const btn = document.getElementById('bHapusBanyak');
    btn.disabled = n === 0;
    btn.textContent = `Hapus terpilih (${n})`;
  };

  function renderSets() {
    const fd = document.getElementById('fSetDeck').value;
    const fj = document.getElementById('fSetJenis').value;
    const filtered = sets.filter(s => (!fd || String(s.deck_id) === fd) && (!fj || (s.jenis || 'tugas') === fj));
    document.getElementById('cPilihSemuaSet').checked = false;
    document.getElementById('tbSet').innerHTML = filtered.map(s => `<tr>
      <td><input type="checkbox" class="cSet" value="${s.id}" style="width:auto;margin:0"></td>
      <td>${esc(nama[s.deck_id] || '?')}</td>
      <td>${s.jenis === 'tryout' ? '<span class="badge ok">Try Out</span>' : 'Tugas'}</td>
      <td>${s.jenis === 'tryout' ? '—' : s.bab}</td><td>${s.nomor_set}</td><td>${s.jumlah}</td>
      <td>${s.waktu_menit > 0 ? `${s.waktu_menit} mnt` : '—'}</td>
      <td class="aksi"><a class="btn kecil" href="#/admin/set/${s.id}">Lihat & edit</a>
        <button class="btn kecil bahaya" data-hapus="${s.id}" data-label="${s.jenis === 'tryout' ? 'Try Out' : 'Bab ' + s.bab} Set ${s.nomor_set}">Hapus</button></td></tr>`).join('')
      || '<tr><td colspan="8" class="muted">Tidak ada set yang cocok.</td></tr>';
    updateHapusBtn();
  }
  renderSets();

  document.getElementById('fSetDeck').onchange = renderSets;
  document.getElementById('fSetJenis').onchange = renderSets;
  document.getElementById('cPilihSemuaSet').onchange = e => {
    box.querySelectorAll('.cSet').forEach(c => { c.checked = e.target.checked; });
    updateHapusBtn();
  };
  box.onchange = e => { if (e.target.classList.contains('cSet')) updateHapusBtn(); };
  document.getElementById('bHapusBanyak').onclick = async () => {
    const ids = [...box.querySelectorAll('.cSet:checked')].map(c => Number(c.value));
    if (!ids.length) return;
    if (prompt(`Hapus ${ids.length} set terpilih beserta semua soal DAN nilai murid di set tersebut?\nKetik HAPUS untuk melanjutkan:`) !== 'HAPUS') return;
    const { error } = await sb.from('tugas_set').delete().in('id', ids);
    if (error) return toast(error.message, 'err');
    toast(`${ids.length} set dihapus`, 'ok'); S.peta = null; daftarSet();
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-hapus]'); if (!b) return;
    if (prompt(`Hapus ${b.dataset.label} beserta semua soal DAN nilai murid di set ini?\nKetik HAPUS untuk melanjutkan:`) !== 'HAPUS') return;
    const { error } = await sb.from('tugas_set').delete().eq('id', b.dataset.hapus);
    if (error) return toast(error.message, 'err');
    toast('Set dihapus', 'ok'); S.peta = null; daftarSet();
  };
}

function formSoal(s) {
  const pilih = (n, opsi, v) => `<select name="${n}">${opsi.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  return `<div class="form-soal" data-id="${s.id || 'baru'}">
    ${s.id ? `<div class="bar" style="margin-bottom:6px">
      <label style="display:flex;align-items:center;gap:8px;margin:0;cursor:pointer">
        <input type="checkbox" class="cSoal" value="${s.id}" style="width:auto;margin:0">
        <b>Soal #${s.nomor}</b></label></div>${pratinjauSoalHtml(s)}` : '<b>Soal baru</b>'}
    <div class="form-baris">
      <label>No<input name="nomor" type="number" min="1" value="${s.nomor || ''}"></label>
      <label>Tipe${pilih('tipe', ['BS', 'PG'], s.tipe || 'BS')}</label>
      <label>Jawaban${pilih('jawaban', ['A', 'B', 'C', 'D'], s.jawaban || 'A')}</label>
      <label>Gambar<input name="gambar" value="${esc(s.gambar || '')}" placeholder="contoh: b2_s1_02.png"></label></div>
    <label>Soal (furigana: 漢字（かんじ）)<textarea name="soal" rows="2">${esc(s.soal || '')}</textarea></label>
    <div class="form-baris">${['a', 'b', 'c', 'd'].map(x => `<label>Pilihan ${x.toUpperCase()} (PG)
      <input name="pilihan_${x}" value="${esc(s['pilihan_' + x] || '')}"></label>`).join('')}</div>
    <label>Terjemahan<textarea name="terjemahan" rows="2">${esc(s.terjemahan || '')}</textarea></label>
    <label>Penjelasan<textarea name="penjelasan" rows="2">${esc(s.penjelasan || '')}</textarea></label>
    <div class="baris-aksi"><button class="btn kecil primary" data-aksi="simpan">${s.id ? 'Simpan' : 'Tambah soal'}</button>
      ${s.id ? '<button class="btn kecil bahaya" data-aksi="hapus">Hapus</button>' : ''}</div></div>`;
}

async function kelolaSet(setId) {
  const isi = layout('tugas', '<p class="muted">Memuat…</p>');
  const [t, q] = await Promise.all([
    sb.from('tugas_set').select('*, decks(nama)').eq('id', setId).single(),
    sb.from('tugas_soal').select('*').eq('set_id', setId).order('nomor')]);
  const st = cek(t), soal = cek(q) || [];
  const noBaru = soal.reduce((a, s) => Math.max(a, s.nomor), 0) + 1;
  isi.innerHTML = `<p><a href="#/admin/tugas">← Daftar set</a></p>
    <div class="bar">
      <h3>${esc(st.decks?.nama || '')} · ${st.jenis === 'tryout' ? 'Try Out' : `Bab ${st.bab}`} · Set ${st.nomor_set} (${soal.length} soal)</h3>
      <div class="baris-aksi" style="align-items:center">
        <label style="display:flex;align-items:center;gap:6px;margin:0">Timer (menit)
          <input type="number" id="iSetWaktu" min="0" value="${st.waktu_menit || 0}" style="width:80px;padding:6px 8px"></label>
        <button class="btn kecil" id="bSimpanWaktu">Simpan timer</button>
        ${soal.length ? `<label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer">
          <input type="checkbox" id="cPilihSemuaSoal" style="width:auto;margin:0"> Pilih semua</label>
        <button class="btn kecil bahaya" id="bHapusSoalBanyak" disabled>Hapus soal terpilih (0)</button>` : ''}
      </div>
    </div>
    ${soal.map(formSoal).join('')}${formSoal({ nomor: noBaru })}`;
  document.getElementById('bSimpanWaktu').onclick = async () => {
    const w = Math.max(0, parseInt(document.getElementById('iSetWaktu').value || '0', 10) || 0);
    const { error } = await sb.from('tugas_set').update({ waktu_menit: w }).eq('id', setId);
    if (error) return toast(error.message, 'err');
    S.peta = null; toast(w > 0 ? `Timer diatur ${w} menit` : 'Timer dimatikan', 'ok');
  };
  const updateBtnSoal = () => {
    const b = document.getElementById('bHapusSoalBanyak'); if (!b) return;
    const n = isi.querySelectorAll('.cSoal:checked').length;
    b.disabled = n === 0;
    b.textContent = `Hapus soal terpilih (${n})`;
  };
  const cAll = document.getElementById('cPilihSemuaSoal');
  if (cAll) cAll.onchange = e => {
    isi.querySelectorAll('.cSoal').forEach(c => { c.checked = e.target.checked; });
    updateBtnSoal();
  };
  const bDel = document.getElementById('bHapusSoalBanyak');
  if (bDel) bDel.onclick = async () => {
    const ids = [...isi.querySelectorAll('.cSoal:checked')].map(c => Number(c.value));
    if (!ids.length || !confirm(`Hapus ${ids.length} soal terpilih?`)) return;
    const { error } = await sb.from('tugas_soal').delete().in('id', ids);
    if (error) return toast(error.message, 'err');
    toast(`${ids.length} soal dihapus`, 'ok'); S.peta = null; kelolaSet(setId);
  };
  isi.onchange = e => { if (e.target.classList.contains('cSoal')) updateBtnSoal(); };
  isi.onclick = async e => {
    const b = e.target.closest('[data-aksi]'); if (!b) return;
    const box = b.closest('.form-soal'), id = box.dataset.id;
    if (b.dataset.aksi === 'hapus') {
      if (!confirm('Hapus soal ini?')) return;
      const { error } = await sb.from('tugas_soal').delete().eq('id', id);
      if (error) return toast(error.message, 'err');
      toast('Soal dihapus', 'ok'); return kelolaSet(setId);
    }
    const v = nilaiForm(box);
    const nomor = parseInt(v.nomor, 10);
    if (!nomor || nomor < 1) return toast('Nomor soal harus angka', 'err');
    if (!v.soal) return toast('Teks soal wajib diisi', 'err');
    if (v.tipe === 'BS' && !['A', 'B'].includes(v.jawaban)) return toast('Jawaban BS harus A atau B', 'err');
    if (v.tipe === 'PG' && !v['pilihan_' + v.jawaban.toLowerCase()]) return toast(`Pilihan ${v.jawaban} masih kosong`, 'err');
    if (/\s/.test(v.gambar)) return toast('Nama gambar tidak boleh ada spasi', 'err');
    const data = { nomor, tipe: v.tipe, soal: v.soal, gambar: v.gambar || null, jawaban: v.jawaban,
      pilihan_a: v.tipe === 'PG' ? v.pilihan_a || null : null, pilihan_b: v.tipe === 'PG' ? v.pilihan_b || null : null,
      pilihan_c: v.tipe === 'PG' ? v.pilihan_c || null : null, pilihan_d: v.tipe === 'PG' ? v.pilihan_d || null : null,
      terjemahan: v.terjemahan || null, penjelasan: v.penjelasan || null };
    const res = id === 'baru'
      ? await sb.from('tugas_soal').insert({ ...data, set_id: setId })
      : await sb.from('tugas_soal').update(data).eq('id', id);
    if (res.error) return toast(res.error.message, 'err');
    toast(id === 'baru' ? 'Soal ditambahkan' : 'Soal disimpan', 'ok'); S.peta = null; kelolaSet(setId);
  };
}

Object.assign(window.AdminUtil, { tabTugas, kelolaSet });
})();