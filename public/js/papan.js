/* Nama pemain, papan 10 besar, dan halaman penjaga (Ctrl+Alt+J).
   Data hanya tersimpan di browser laptop ini. */
const KUNCI = 'ninjaimpact_pemain';
const QR = ["11111110011000101011000110011001001111111","10000010000010101010101100100001101000001","10111010110010110000000011111110001011101","10111010100111110010011101011000001011101","10111010101111001101100011100010101011101","10000010101001111001111111101101001000001","11111110101010101010101010101010101111111","00000000111010110100110000110000000000000","10111110001000001000101100010101101111100","01000001110000100001110011100011100100110","11100010110000101001011010111010111110011","01001101001000010100100011111001110001000","11000011101110101010011001110001101101100","10011100100011111010100011010010010000010","10100110011001010001010000001001010110001","10110001111010011101101011010100101111110","01110011101110101111010000111010010101111","01111101101010011100110111010110101110000","01111011100011001101010100000011010011001","00110000101101101110011001010110000010100","00110011111111100001010010000001011010010","00000100101001011010001010000010101101111","01111010010111100011101000001011000011000","10110100001111011100110010011000110111111","00001011110001110011000111000110011011001","01111001111101010001001011101111000101010","01111110100010100000110110011000110110011","10100001000001011110000001011101100111000","01110010001110000010111010001011011011110","10001001011000111000010000111001000001010","10010011010100110000111110001001111111001","10101000110100000100000100111100011010010","10011111111100001000010111001110111110100","00000000110001111010101110100010100010111","11111110001110011011001100101010101011001","10000010110001111000100010011101100010100","10111010111100101010011110010001111110000","10111010100111000000100000000110010100010","10111010101101000011110111101101011110010","10000010011010001000001000011011001010110","11111110111111110100111001110100110111000"];
const Data = {
  isi: { nomor: 0, batas: 0, main: [] }, rusak: false,
  muat() { try { const d = JSON.parse(localStorage.getItem(KUNCI)); if (d && Array.isArray(d.main)) this.isi = d; } catch (e) { this.rusak = true; } },
  simpan() { try { localStorage.setItem(KUNCI, JSON.stringify(this.isi)); this.rusak = false; } catch (e) { this.rusak = true; } },
  tambah(skor, bintang, sisaBug, lencana = '') { this.muat(); const p = { no: ++this.isi.nomor, nama: '', skor, bintang, sisaBug, lencana, t: Date.now() }; this.isi.main.push(p); this.simpan(); return p.no; },
  beriNama(no, nama) { this.muat(); const p = this.isi.main.find(p => p.no === no); if (p) { p.nama = nama; this.simpan(); } },
  beriLencana(no, l) { this.muat(); const p = this.isi.main.find(p => p.no === no); if (p) { p.lencana = l; this.simpan(); } },
  hariIni() { const a = new Date(); a.setHours(0, 0, 0, 0); const m = Math.max(+a, this.isi.batas || 0); return this.isi.main.filter(p => p.t >= m).sort((x, y) => y.skor - x.skor || x.t - y.t); },
};
Data.muat();
const label = p => (p.nama || 'Tamu') + ' #' + String(p.no).padStart(3, '0');
const rapikanNama = s => s.replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, 10);

/* ---------- isian nama ---------- */
const elForm = document.getElementById('nama'), elIsi = document.getElementById('isi');
let formBuka = false;
function bukaForm() { formBuka = true; elIsi.value = ''; elForm.style.display = 'block'; elIsi.focus(); }
function tutupForm() { formBuka = false; elForm.style.display = 'none'; elIsi.blur(); }
elIsi.addEventListener('input', e => { if (!e.isComposing) { const v = rapikanNama(elIsi.value); if (v !== elIsi.value) elIsi.value = v; } });
elForm.addEventListener('submit', e => { e.preventDefault(); const n = rapikanNama(elIsi.value).trim(); if (!n) return elIsi.focus(); Data.beriNama(hasil.no, n[0].toUpperCase() + n.slice(1)); if (n.toUpperCase() === 'SEKHOZ') rahasiaNama(hasil.no); bukaPapan(); });
document.getElementById('lewati').addEventListener('click', () => bukaPapan());

/* ---------- halaman penjaga ---------- */
const elJaga = document.getElementById('jaga'), elBaris = document.getElementById('baris'), elSemua = document.getElementById('semua');
let jagaBuka = false;
const jam = t => new Date(t).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function daftarJaga() { return elSemua.checked ? [...Data.isi.main].sort((a, b) => b.t - a.t) : Data.hariIni(); }
function duaKali(b, teks, aksi) { // tombol berisiko perlu ditekan dua kali
  b.addEventListener('click', () => { if (b.dataset.yakin) { aksi(); return; } const asal = b.textContent; b.dataset.yakin = 1; b.textContent = teks; setTimeout(() => { delete b.dataset.yakin; b.textContent = asal; }, 3000); });
}
const elRamai = document.getElementById('ramai');
elRamai.addEventListener('change', () => { Data.muat(); Data.isi.ramai = elRamai.checked; Data.simpan(); });
function isiJaga() {
  Data.muat(); elRamai.checked = !!Data.isi.ramai; const d = daftarJaga(); elBaris.textContent = '';
  document.getElementById('ringkas').textContent = d.length + ' permainan' + (d.length ? ' · skor tertinggi ' + Math.max(...d.map(p => p.skor)).toLocaleString('id-ID') : '') + (Data.rusak ? ' · PERINGATAN: data tidak bisa disimpan di browser ini' : '');
  d.forEach((p, i) => {
    const tr = document.createElement('tr');
    [elSemua.checked ? '' : i + 1, label(p), p.skor.toLocaleString('id-ID'), p.bintang + ' dari 3', p.lencana || '-', jam(p.t)].forEach(t => { const td = document.createElement('td'); td.textContent = t; tr.append(td); });
    const td = document.createElement('td');
    if (p.nama) { const a = document.createElement('button'); a.textContent = 'Hapus nama'; a.onclick = () => { Data.beriNama(p.no, ''); isiJaga(); }; td.append(a); }
    const h = document.createElement('button'); h.textContent = 'Hapus skor'; duaKali(h, 'Yakin?', () => { Data.muat(); Data.isi.main = Data.isi.main.filter(q => q.no !== p.no); Data.simpan(); isiJaga(); }); td.append(h);
    tr.append(td); elBaris.append(tr);
  });
}
function jaga(buka) { jagaBuka = buka; elJaga.style.display = buka ? 'block' : 'none'; if (buka) isiJaga(); else { rekor = (Data.hariIni()[0] || {}).skor || 0; if (formBuka) elIsi.focus(); } }
elSemua.addEventListener('change', isiJaga);
document.getElementById('tutup').addEventListener('click', () => jaga(false));
duaKali(document.getElementById('baru'), 'Yakin? Tekan lagi', () => { Data.muat(); Data.isi.batas = Date.now(); Data.simpan(); isiJaga(); });
document.getElementById('unduh').addEventListener('click', () => {
  const b = [['Nomor', 'Nama', 'Skor', 'Bintang', 'Bug tersisa', 'Lencana', 'Waktu'], ...daftarJaga().map(p => [p.no, p.nama || 'Tamu', p.skor, p.bintang, p.sisaBug, p.lencana || '', jam(p.t).replace(',', '')])];
  const a = document.createElement('a'), d = new Date(), z = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + b.map(r => r.join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = `skor_ninja_impact_${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
addEventListener('keydown', e => { if (e.ctrlKey && e.altKey && e.code === 'KeyJ') { e.preventDefault(); jaga(!jagaBuka); } else if (e.key === 'Escape' && jagaBuka) jaga(false); });
