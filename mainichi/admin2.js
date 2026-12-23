/* =====================================================
   MAINICHI · admin2.js — deck kotoba
   ===================================================== */
(function () {
const { DECK_DEFAULT, layout, bagiHari, bacaExcel, nilaiForm, cariAtauBuatDeck, petaDeck,
  daftarPesan, ALIAS_KARTU, unduhTemplateKartu, cekKartu } = window.AdminUtil;

async function tabDeck() {
  const isi = layout('deck', `
    <div class="panel"><h3>Template & Tambah Jurusan</h3>
      <p class="muted">Kolom Excel: <b>bab, kanji, hiragana, arti_indonesia</b> (kolom <b>deck</b> boleh dikosongkan karena sudah diunggah langsung di masing-masing jurusan di bawah). Tabel dari Word (No | Kata | Cara baca | Arti) juga bisa dipakai, cukup tambahkan kolom <b>bab</b>.</p>
      <div class="baris-aksi">
        <button class="btn" id="bTpl">Unduh template Excel</button>
      </div>
      <div class="form-baris" style="align-items:flex-end;margin-top:10px">
        <label style="margin:0">Tambah jurusan / bidang baru<input id="iJurusanBaru" placeholder="contoh: SSW Restoran"></label>
        <button class="btn primary" id="bTambahJurusan" style="flex:0 0 auto">Tambah jurusan</button>
      </div>
    </div>
    <div class="panel"><h3>Upload & Kelola Kotoba per Jurusan</h3><div id="daftarDeck"><p class="muted">Memuat…</p></div></div>`);
  document.getElementById('bTpl').onclick = unduhTemplateKartu;
  document.getElementById('bTambahJurusan').onclick = async () => {
    const inp = document.getElementById('iJurusanBaru');
    const nama = inp.value.trim();
    if (!nama) return toast('Masukkan nama jurusan terlebih dahulu', 'err');
    const { error } = await sb.from('decks').insert({ nama, urutan: 99, aktif: true });
    if (error) return toast(error.message, 'err');
    inp.value = ''; S.peta = null;
    toast(`Jurusan "${nama}" ditambahkan`, 'ok');
    daftarDeck();
  };
  await daftarDeck();
}

function tampilPratinjauKartu(box, h, setelah) {
  const grup = Object.values(h.grup);
  box.innerHTML = `
    ${daftarPesan('Baris bermasalah — perbaiki di Excel lalu unggah ulang', h.err, 'err')}
    ${daftarPesan('Peringatan', h.warn, 'warn')}
    <h3>Pratinjau: ${h.ok.length} kartu siap disimpan</h3>
    <div class="tabel-wrap"><table><tr><th>Deck</th><th>Bab</th><th>Jumlah kata</th><th>Pembagian hari</th></tr>
    ${grup.map(a => {
      const hr = {}; a.forEach(c => { hr[c.hari] = (hr[c.hari] || 0) + 1; });
      return `<tr><td>${esc(a[0].deck)}</td><td>${a[0].bab}</td><td>${a.length}</td>
        <td>${Object.entries(hr).map(([k, v]) => `Hari ${k}: ${v}`).join(' · ')}</td></tr>`;
    }).join('')}</table></div>
    <p class="muted">Contoh tampilan kartu:</p>
    <div class="tabel-wrap"><table><tr><th>Bab</th><th>Hari</th><th>Depan</th><th>Arti</th></tr>
    ${h.ok.slice(0, 8).map(c => `<tr><td>${c.bab}</td><td>${c.hari}</td>
      <td class="jp" style="font-size:22px">${rubyKata(c.kanji, c.hiragana)}</td><td>${esc(c.arti)}</td></tr>`).join('')}</table></div>
    <div class="warn">Bab yang ada di file ini akan <b>menggantikan</b> isi bab yang sama di database.
      Riwayat review murid untuk kartu lama di bab itu ikut terhapus.</div>
    <button class="btn primary big" id="bSimpan" ${h.err.length || !h.ok.length ? 'disabled' : ''}>Simpan ${h.ok.length} kartu</button>
    ${h.err.length ? '<p class="gagal-teks">Tombol simpan aktif setelah semua baris bermasalah diperbaiki.</p>' : ''}`;
  const b = document.getElementById('bSimpan');
  b.onclick = async () => {
    if (!confirm(`Simpan ${h.ok.length} kartu ke ${grup.length} bab?`)) return;
    b.disabled = true; b.textContent = 'Menyimpan…';
    try {
      const cache = await petaDeck();
      for (const arr of grup) {
        const did = await cariAtauBuatDeck(arr[0].deck, cache);
        cek(await sb.from('cards').delete().eq('deck_id', did).eq('bab', arr[0].bab));
        const data = arr.map(c => ({ deck_id: did, bab: c.bab, hari: c.hari, urutan: c.urutan,
          kanji: c.kanji, hiragana: c.hiragana, arti: c.arti }));
        for (let i = 0; i < data.length; i += 500) cek(await sb.from('cards').insert(data.slice(i, i + 500)));
      }
      S.peta = null; toast('Deck tersimpan!', 'ok'); setelah();
    } catch (err) {
      toast('Gagal menyimpan: ' + err.message, 'err');
      b.disabled = false; b.textContent = 'Coba simpan lagi';
    }
  };
}

async function daftarDeck() {
  const box = document.getElementById('daftarDeck');
  const [d, st] = await Promise.all([sb.from('decks').select('*').order('urutan').order('id'), sb.rpc('struktur_deck')]);
  const decks = cek(d) || [], struk = cek(st) || [];
  if (!decks.length) { box.innerHTML = '<p class="muted">Belum ada jurusan. Tambahkan di atas.</p>'; return; }
  box.innerHTML = decks.map(dk => {
    const s = struk.filter(x => Number(x.deck_id) === dk.id);
    const babs = [...new Set(s.map(x => x.bab))];
    const total = s.reduce((a, x) => a + Number(x.jumlah), 0);
    return `<div class="deck-blok" data-id="${dk.id}" data-nama="${esc(dk.nama)}">
      <div class="form-baris"><label>Nama jurusan / deck<input name="nama" value="${esc(dk.nama)}"></label>
        <label style="max-width:110px">Urutan<input name="urutan" type="number" value="${dk.urutan}"></label>
        <label style="max-width:170px">Tampil ke murid
          <input name="aktif" type="checkbox" ${dk.aktif ? 'checked' : ''} style="width:auto;margin-left:8px"></label></div>
      <div class="baris-aksi"><button class="btn kecil primary" data-aksi="simpan">Simpan jurusan</button>
        <button class="btn kecil bahaya" data-aksi="hapus">Hapus jurusan</button></div>
      <div class="upload-jurusan">
        <label style="margin:0 0 8px">Unggah Excel Kotoba ke <b>${esc(dk.nama)}</b>
          <input type="file" class="iFileDeck" accept=".xlsx,.xls,.csv"></label>
        <div class="form-baris" style="align-items:center;margin-top:6px">
          <select class="iModeBagi" style="max-width:210px">
            <option value="perHari">Maks. kata per hari</option>
            <option value="jmlHari">Atur jumlah hari</option>
          </select>
          <input type="number" class="iNilaiBagi" min="1" value="100" style="max-width:100px" title="Jumlah kata per hari atau total hari">
          <small class="muted" style="flex:1">Atur pembagian hari sebelum memilih file</small>
        </div>
        <div class="pratinjau-deck"></div>
      </div>
      <p class="muted">${total} kartu · ${babs.length} bab</p>
      ${babs.length ? `<div class="tabel-wrap"><table><tr><th>Bab</th><th>Hari</th><th>Jumlah</th><th></th></tr>
      ${babs.map(b => {
        const hs = s.filter(x => x.bab === b);
        return `<tr><td>Bab ${b}</td><td>${hs.map(x => `Hari ${x.hari}: ${x.jumlah}`).join(' · ')}</td>
          <td>${hs.reduce((a, x) => a + Number(x.jumlah), 0)}</td>
          <td><a class="btn kecil" href="#/admin/deck/${dk.id}/${b}">Kelola kartu</a></td></tr>`;
      }).join('')}</table></div>` : '<p class="muted">Belum ada kotoba di jurusan ini.</p>'}</div>`;
  }).join('');
  box.onchange = async e => {
    const blok = e.target.closest('.deck-blok'); if (!blok) return;
    if (!e.target.closest('.iFileDeck') && !e.target.closest('.iModeBagi') && !e.target.closest('.iNilaiBagi')) return;
    const inp = blok.querySelector('.iFileDeck');
    const f = inp?.files?.[0]; if (!f) return;
    const namaDeck = blok.dataset.nama;
    const mode = blok.querySelector('.iModeBagi').value;
    const nilai = Math.max(1, parseInt(blok.querySelector('.iNilaiBagi').value || '100', 10) || 100);
    const pv = blok.querySelector('.pratinjau-deck');
    pv.innerHTML = '<p class="muted">Membaca file…</p>';
    try {
      const rows = (await bacaExcel(f, ALIAS_KARTU)).map(r => ({ ...r, deck: namaDeck }));
      const h = cekKartu(rows, namaDeck, { mode, nilai });
      tampilPratinjauKartu(pv, h, () => daftarDeck());
    } catch (err) { pv.innerHTML = `<div class="err">Gagal membaca file: ${esc(err.message)}</div>`; }
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-aksi]'); if (!b) return;
    const blok = b.closest('.deck-blok'), id = +blok.dataset.id;
    if (b.dataset.aksi === 'simpan') {
      const v = nilaiForm(blok);
      if (!v.nama) return toast('Nama jurusan tidak boleh kosong', 'err');
      const { error } = await sb.from('decks').update({ nama: v.nama, urutan: Number(v.urutan) || 0, aktif: v.aktif }).eq('id', id);
      error ? toast(error.message, 'err') : toast('Jurusan disimpan', 'ok');
      S.peta = null; daftarDeck();
    } else {
      const nama = blok.querySelector('[name=nama]').value;
      if (prompt('Menghapus jurusan juga menghapus SEMUA kartu, soal tugas, dan nilai di jurusan ini.\nKetik HAPUS untuk melanjutkan:') !== 'HAPUS') return;
      const { error } = await sb.from('decks').delete().eq('id', id);
      if (error) return toast(error.message, 'err');
      toast(`Jurusan "${nama}" dihapus`, 'ok'); S.peta = null; daftarDeck();
    }
  };
}

async function kelolaKartu(did, bab) {
  const isi = layout('deck', '<p class="muted">Memuat…</p>');
  const [d, c] = await Promise.all([
    sb.from('decks').select('nama').eq('id', did).single(),
    sb.from('cards').select('*').eq('deck_id', did).eq('bab', bab).order('urutan').order('id')]);
  const deck = cek(d), cards = cek(c) || [];
  const maxHari = cards.reduce((a, x) => Math.max(a, x.hari), 1);
  const maxUrut = cards.reduce((a, x) => Math.max(a, x.urutan), 0);
  const baris = (x, i) => `<tr data-id="${x.id}"><td>${i + 1}</td>
    <td><input name="hari" type="number" min="1" value="${x.hari}" style="width:70px;min-width:70px"></td>
    <td><input name="kanji" value="${esc(x.kanji)}"></td><td><input name="hiragana" value="${esc(x.hiragana)}"></td>
    <td><input name="arti" value="${esc(x.arti)}"></td>
    <td class="jp" style="font-size:20px">${rubyKata(x.kanji, x.hiragana)}</td>
    <td class="aksi"><button class="btn kecil" data-aksi="simpan">Simpan</button>
      <button class="btn kecil bahaya" data-aksi="hapus">Hapus</button></td></tr>`;
  isi.innerHTML = `<p><a href="#/admin/deck">← Daftar deck</a></p>
    <h3>${esc(deck.nama)} · Bab ${bab} (${cards.length} kartu)</h3>
    <div class="baris-aksi" style="align-items:center">
      <select id="iBagiMode" style="width:auto;padding:8px 10px">
        <option value="jmlHari">Bagi menjadi (hari)</option>
        <option value="perHari">Maks. kata per hari</option>
      </select>
      <input type="number" id="iBagiNilai" min="1" value="${maxHari}" style="width:80px;padding:8px 10px">
      <button class="btn" id="bBagi">Bagi ulang hari</button>
      <button class="btn bahaya" id="bHapusBab">Hapus seluruh Bab ${bab}</button></div>
    <div class="tabel-wrap"><table><thead><tr><th>#</th><th>Hari</th><th>Kanji</th><th>Hiragana</th><th>Arti</th>
      <th>Tampilan</th><th></th></tr></thead><tbody>
    ${cards.map(baris).join('')}
    <tr data-id="baru"><td>+</td>
      <td><input name="hari" type="number" min="1" value="${maxHari}" style="width:70px;min-width:70px"></td>
      <td><input name="kanji" placeholder="kanji"></td><td><input name="hiragana" placeholder="hiragana"></td>
      <td><input name="arti" placeholder="arti"></td><td></td>
      <td><button class="btn kecil primary" data-aksi="simpan">Tambah kartu</button></td></tr></tbody></table></div>`;
  const ulang = () => kelolaKartu(did, bab);

  isi.onclick = async e => {
    const b = e.target.closest('[data-aksi]'); if (!b) return;
    const tr = b.closest('tr'), id = tr.dataset.id, v = nilaiForm(tr);
    if (b.dataset.aksi === 'hapus') {
      if (!confirm(`Hapus kartu "${v.kanji}"?`)) return;
      const { error } = await sb.from('cards').delete().eq('id', id);
      if (error) return toast(error.message, 'err');
      toast('Kartu dihapus', 'ok'); S.peta = null; return ulang();
    }
    if (!v.kanji || !v.arti) return toast('Kanji dan arti wajib diisi', 'err');
    if (RE_KANJI.test(v.kanji) && !v.hiragana) return toast('Hiragana wajib untuk kata berkanji', 'err');
    const data = { hari: Math.max(1, parseInt(v.hari, 10) || 1), kanji: v.kanji, hiragana: v.hiragana, arti: v.arti };
    const res = id === 'baru'
      ? await sb.from('cards').insert({ ...data, deck_id: did, bab, urutan: maxUrut + 1 })
      : await sb.from('cards').update(data).eq('id', id);
    if (res.error) return toast(res.error.message, 'err');
    toast(id === 'baru' ? 'Kartu ditambahkan' : 'Kartu disimpan', 'ok'); S.peta = null;
    if (id === 'baru') ulang(); else tr.querySelector('.jp').innerHTML = rubyKata(data.kanji, data.hiragana);
  };

  document.getElementById('bBagi').onclick = async () => {
    const mode = document.getElementById('iBagiMode').value;
    const nilai = Math.max(1, parseInt(document.getElementById('iBagiNilai').value || '1', 10) || 1);
    const label = mode === 'jmlHari' ? `${nilai} hari` : `maks. ${nilai} kartu per hari`;
    if (!confirm(`Bagi ulang ${cards.length} kartu menjadi ${label}?`)) return;
    const f = bagiHari(cards.length, { mode, nilai });
    const ubah = cards.map((x, i) => ({ id: x.id, hari: f(i), lama: x.hari })).filter(x => x.hari !== x.lama);
    try {
      for (let i = 0; i < ubah.length; i += 20)
        await Promise.all(ubah.slice(i, i + 20).map(x => sb.from('cards').update({ hari: x.hari }).eq('id', x.id).then(cek)));
      toast(`${ubah.length} kartu dipindah hari`, 'ok'); S.peta = null; ulang();
    } catch (err) { toast(err.message, 'err'); }
  };

  document.getElementById('bHapusBab').onclick = async () => {
    if (prompt(`Semua kartu Bab ${bab} akan dihapus. Ketik HAPUS untuk melanjutkan:`) !== 'HAPUS') return;
    const { error } = await sb.from('cards').delete().eq('deck_id', did).eq('bab', bab);
    if (error) return toast(error.message, 'err');
    toast(`Bab ${bab} dihapus`, 'ok'); S.peta = null; go('#/admin/deck');
  };
}

Object.assign(window.AdminUtil, { tabDeck, kelolaKartu });
})();