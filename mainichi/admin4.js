/* =====================================================
   MAINICHI · admin4.js — gambar soal, pengaturan, pengatur halaman admin
   ===================================================== */
(function () {
const U = window.AdminUtil;
const { BUCKET, layout, daftarGambar } = U;

/* =========== GAMBAR SOAL =========== */
async function tabGambar() {
  const isi = layout('gambar', `
    <div class="panel"><h3>Unggah gambar soal</h3>
      <p class="muted">Nama file harus <b>sama persis</b> dengan kolom <b>gambar</b> di Excel soal: huruf kecil, tanpa spasi,
      contoh <code>b2_s1_02.png</code>. File dengan nama yang sama akan ditimpa. Usahakan di bawah 500 KB per gambar.</p>
      <label>Pilih gambar (boleh banyak sekaligus)<input type="file" id="iImg" accept="image/*" multiple></label>
      <div id="status"></div></div>
    <div class="panel"><h3>Gambar yang dipakai soal tetapi belum diunggah</h3><div id="kurang"><p class="muted">Memeriksa…</p></div></div>
    <div class="panel"><h3>Gambar tersimpan</h3><div id="gal"><p class="muted">Memuat…</p></div></div>`);

  async function muat() {
    const [gb, sq] = await Promise.all([daftarGambar(), sb.from('tugas_soal').select('gambar').not('gambar', 'is', null)]);
    const ada = new Set(gb.map(g => g.name));
    const kurang = [...new Set((cek(sq) || []).map(s => s.gambar).filter(g => g && !ada.has(g)))].sort();
    document.getElementById('kurang').innerHTML = kurang.length
      ? `<div class="warn">${kurang.map(esc).join('<br>')}</div>`
      : '<p class="lulus-teks">Semua gambar sudah lengkap.</p>';
    document.getElementById('gal').innerHTML = gb.length
      ? `<p class="muted">${gb.length} gambar</p><div class="galeri">${gb.map(g => `<figure>
          <img src="${esc(urlGambar(g.name))}?v=${encodeURIComponent(g.updated_at || '')}" loading="lazy" alt="">
          <figcaption>${esc(g.name)}</figcaption>
          <button class="btn kecil bahaya" data-hapus="${esc(g.name)}">Hapus</button></figure>`).join('')}</div>`
      : '<p class="muted">Belum ada gambar.</p>';
  }

  document.getElementById('iImg').onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    const st = document.getElementById('status'); let ok = 0; const gagal = [];
    for (const [i, f] of files.entries()) {
      st.innerHTML = `<p class="muted">Mengunggah ${i + 1} / ${files.length}: ${esc(f.name)}</p>`;
      if (/\s/.test(f.name)) { gagal.push(`${f.name}: nama mengandung spasi`); continue; }
      if (f.size > 2 * 1024 * 1024) { gagal.push(`${f.name}: ukuran lebih dari 2 MB`); continue; }
      const { error } = await sb.storage.from(BUCKET).upload(f.name, f, { upsert: true, contentType: f.type || 'image/png' });
      if (error) gagal.push(`${f.name}: ${error.message}`); else ok++;
    }
    st.innerHTML = `<p class="lulus-teks">${ok} gambar berhasil diunggah.</p>
      ${gagal.length ? `<div class="err">${gagal.map(esc).join('<br>')}</div>` : ''}`;
    e.target.value = '';
    muat();
  };

  document.getElementById('gal').onclick = async e => {
    const b = e.target.closest('[data-hapus]'); if (!b) return;
    if (!confirm(`Hapus gambar ${b.dataset.hapus}?`)) return;
    const { error } = await sb.storage.from(BUCKET).remove([b.dataset.hapus]);
    if (error) return toast(error.message, 'err');
    toast('Gambar dihapus', 'ok'); muat();
  };
  await muat();
}

/* =========== PENGATURAN =========== */
async function tabPengaturan() {
  const isi = layout('pengaturan', '<p class="muted">Memuat…</p>');
  const [pRes, dRes, kjRes] = await Promise.all([
    sb.from('pengaturan').select('*').eq('id', 1).single(),
    sb.from('decks').select('id,nama').order('urutan').order('id'),
    sb.from('kode_jurusan').select('id,kode,deck_id,decks(nama)').order('kode')
  ]);
  const p = cek(pRes), decks = cek(dRes) || [], kodes = cek(kjRes) || [];
  isi.innerHTML = `<div class="panel" id="fp"><h3>Pengaturan kelas</h3>
      <label>Kode pendaftaran umum<input name="kode_daftar" value="${esc(p.kode_daftar)}">
        <small class="muted">Kode umum (murid yang daftar pakai kode ini perlu diatur jurusannya secara manual).</small></label>
      <label>Nilai minimal lulus (%)<input name="batas_lulus" type="number" min="1" max="100" value="${p.batas_lulus}">
        <small class="muted">Berlaku untuk kuis kotoba dan tugas pemahaman. Kelulusan yang sudah tercatat tidak berubah.</small></label>
      <button class="btn primary" id="bSimpan">Simpan pengaturan</button></div>
    <div class="panel"><h3>Kode Pendaftaran per Jurusan</h3>
      <p class="muted">Jika murid mendaftar memakai kode jurusan di bawah, akunnya <b>otomatis</b> langsung masuk ke jurusan tersebut.</p>
      <div class="form-baris" style="align-items:flex-end">
        <label style="margin:0">Kode kelas (min. 4 huruf/angka)<input id="iKodeJur" placeholder="contoh: KAI2026" style="text-transform:uppercase"></label>
        <label style="margin:0">Jurusan tujuan<select id="iDeckJur">${decks.map(d => `<option value="${d.id}">${esc(d.nama)}</option>`).join('')}</select></label>
        <button class="btn primary" id="bTambahKode" style="flex:0 0 auto">Tambah kode</button>
      </div>
      <div class="tabel-wrap" style="margin-top:12px"><table><thead><tr><th>Kode</th><th>Jurusan otomatis</th><th></th></tr></thead>
        <tbody>${kodes.map(k => `<tr><td><code>${esc(k.kode)}</code></td><td>${esc(k.decks?.nama || '?')}</td>
          <td class="aksi"><button class="btn kecil bahaya" data-hk="${k.id}">Hapus</button></td></tr>`).join('')
          || '<tr><td colspan="3" class="muted">Belum ada kode jurusan.</td></tr>'}</tbody></table></div>
    </div>
    <div class="panel"><h3>Alamat website untuk murid</h3><p><code>${esc(location.origin)}</code></p>
      <h3>Menambah admin baru</h3>
      <p class="muted">Minta orangnya mendaftar seperti murid, lalu jalankan perintah ini di Supabase → SQL Editor:</p>
      <p><code>update public.profiles set role = 'admin' where username = 'namapengguna';</code></p></div>`;
  document.getElementById('bTambahKode').onclick = async () => {
    const kode = document.getElementById('iKodeJur').value.trim().toUpperCase();
    const deck_id = Number(document.getElementById('iDeckJur').value);
    if (kode.length < 4) return toast('Kode minimal 4 karakter', 'err');
    const { error } = await sb.from('kode_jurusan').insert({ kode, deck_id });
    if (error) return toast(error.message, 'err');
    toast(`Kode ${kode} ditambahkan`, 'ok'); tabPengaturan();
  };
  isi.onclick = async e => {
    const b = e.target.closest('[data-hk]'); if (!b) return;
    const { error } = await sb.from('kode_jurusan').delete().eq('id', b.dataset.hk);
    if (error) return toast(error.message, 'err');
    toast('Kode dihapus', 'ok'); tabPengaturan();
  };
  document.getElementById('bSimpan').onclick = async () => {
    const kode = isi.querySelector('[name=kode_daftar]').value.trim();
    const bts = parseInt(isi.querySelector('[name=batas_lulus]').value, 10);
    if (kode.length < 4) return toast('Kode pendaftaran minimal 4 karakter', 'err');
    if (!(bts >= 1 && bts <= 100)) return toast('Nilai lulus harus 1–100', 'err');
    const { error } = await sb.from('pengaturan').update({ kode_daftar: kode, batas_lulus: bts }).eq('id', 1);
    if (error) return toast(error.message, 'err');
    S.pengaturan = { ...S.pengaturan, kode_daftar: kode, batas_lulus: bts }; S.peta = null;
    toast('Pengaturan disimpan', 'ok');
  };
}

/* =========== PENGATUR HALAMAN ADMIN =========== */
window.Admin = {
  async render(p) {
    const t = p[0] || 'murid';
    if (t === 'murid' && p[1]) return U.detailMurid(p[1]);
    if (t === 'deck' && p[1]) return U.kelolaKartu(+p[1], +p[2]);
    if (t === 'set' && p[1]) return U.kelolaSet(+p[1]);
    const tab = { murid: U.tabMurid, sulit: U.tabSulit, deck: U.tabDeck, tugas: U.tabTugas,
      gambar: tabGambar, pengaturan: tabPengaturan };
    return (tab[t] || U.tabMurid)();
  }
};
})();