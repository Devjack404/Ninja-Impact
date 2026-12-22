/* Ninja Impact - tiga babak. Angka yang sering disetel ada di SET. */
const SET = {
  waktu: 30,          // detik, mulai dihitung sejak lontaran pertama
  tarikMaks: 210,     // jarak tarik terjauh
  tenaga: 0.142,      // kecepatan per piksel tarikan
  batasKena: 2.0,     // benturan terkecil yang melukai Bug (makin kecil makin mudah)
  batasKalah: 12,      // benturan yang langsung mengalahkan Bug
  nyawaBos: 4,        // nyawa Si Ruwet
  bantuBidik: [0, 54, 38, 30], // panjang titik bidikan di babak 1, 2, 3 (makin pendek makin sulit)
  gulingLama: 80,     // lama jurus menggulung Gilang (60 = 1 detik)
  labelTerendah: 'Murid Si Lemot', // lencana untuk skor terendah hari ini (hanya tampil di layar pemain itu)
  peluangEmas: 1 / 15, // peluang Bug Emas muncul dalam satu permainan
  skorEmas: 500,      // nilai Bug Emas (sama dengan Bug biasa supaya lomba tetap adil)
  volMusik: 0.34,     // volume musik (0 sampai 1)
  demoSetelah: 12,    // detik layar judul diam sebelum demo otomatis
  skorBug: 500, skorBalok: 50, skorSisa: 1000, skorBos: 2000, skorKombo: 50,
};
const { Engine, Bodies, Body, Composite, Events, Query } = Matter;
const W = 1920, H = 1080, LANTAI = 900, DASAR = 470, SKALA_P = 0.3;
const DUDUK = { x: DASAR - 141, y: 572 };
const cv = document.getElementById('c'), g = cv.getContext('2d');

/* ---------- gambar ---------- */
const NAMA = ['latar_1','logo','tanah_1','pelontar_diam','bambu_utuh','bambu_retak','tiang_utuh','tiang_retak','kardus_utuh','kardus_retak','kendi_utuh','kendi_retak',
  'lemot_normal','lemot_kena','lemot_kalah','tombol_ulang','tombol_suara','tombol_senyap','tombol_panjang','papan_skor','papan_waktu','panel_hasil','bintang','bintang_kosong',
  'efek_ledakan','efek_asap','efek_serpihan','efek_piksel','efek_cincin','efek_tali','efek_angin','medali_emas','medali_perak','medali_perunggu',
  'latar_2','latar_3','tanah_2','tanah_3','efek_listrik'];
for (const j of ['papan','peti','nota','lampion','baja','server','kaca','komputer']) NAMA.push(j + '_utuh', j + '_retak');
for (const m of ['dobel','ruwet']) NAMA.push(m + '_normal', m + '_kena', m + '_kalah');
const TIM = ['gilang','toke','tala'];
for (const n of TIM) { NAMA.push('kartu_' + n); for (const p of ['siap','tarik','terbang','jurus','mendarat']) NAMA.push(n + '_' + p); }
const G = {};
const muat = Promise.all(NAMA.map(n => new Promise((ok, no) => {
  const i = new Image(); i.onload = ok; i.onerror = () => no(new Error('Gambar tidak ditemukan: ' + n)); i.src = 'gambar/' + n + '.webp'; G[n] = i;
})));

/* ---------- suara (dibuat langsung, tanpa berkas) ---------- */
let ac = null, senyap = false;
function nada(f1, f2, d, jenis, v) {
  if (!ac || senyap) return;
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
  o.type = jenis; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
  a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(a).connect(ac.destination); o.start(); o.stop(t + d);
}
let bisingAkhir = 0;
function bising(d, f, v) {
  if (!ac || senyap || ac.currentTime - bisingAkhir < 0.05) return;
  bisingAkhir = ac.currentTime;
  const b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 2;
  const s = ac.createBufferSource(), q = ac.createBiquadFilter(), a = ac.createGain();
  s.buffer = b; q.type = 'lowpass'; q.frequency.value = f; a.gain.value = v;
  s.connect(q).connect(a).connect(ac.destination); s.start();
}
/* musik: berganti halus, mengecil saat tokoh bersuara */
const LAGU = { judul: [90.91, 170.92], babak_1: [8, 138], babak_2: [6, 147], babak_3: [2, 147], papan: [0, 158] }; // [titik ulang, akhir] dalam detik
const Musik = {
  el: {}, kini: null, redam: 0, siap: false,
  pasang() { for (const n in LAGU) { const a = new Audio('musik/' + n + '.mp3'); a.preload = 'auto'; a.volume = 0; this.el[n] = a; } },
  main(n) { if (this.kini === n) return; this.kini = n; const a = this.el[n]; if (a && this.siap) { a.currentTime = n === 'judul' ? 0 : LAGU[n][0]; a.play().catch(() => {}); } },
  buka() { if (this.siap) return; this.siap = true; const n = this.kini; this.kini = null; if (n) this.main(n); },
  putar(dt) {
    this.redam = Math.max(0, this.redam - dt);
    const tegang = fase === 'hasil' && akhir < tBeres;
    for (const n in this.el) {
      const a = this.el[n], tuju = n !== this.kini || senyap ? 0 : SET.volMusik * (tegang ? 0.25 : this.redam > 0 ? 0.42 : 1) * (demo ? 0.8 : 1);
      a.volume = Math.max(0, Math.min(1, a.volume + (tuju - a.volume) * Math.min(1, dt / (tuju < a.volume ? 90 : 350))));
      if (n !== this.kini && !a.paused && a.volume < 0.01) a.pause();
      if (n === this.kini && !a.paused && a.currentTime > LAGU[n][1]) a.currentTime = LAGU[n][0] + (a.currentTime - LAGU[n][1]); // tetap di ketukan yang sama
    }
  },
};
Musik.pasang();

/* suara tokoh: satu tokoh hanya punya satu suara pada satu waktu */
const VOK = {}, vokAktif = {}, VOL = { diam: 0.45, siap: 0.7, tarik: 0.6, bentur: 0.8, pusing: 0.75, kaget: 0.7 };
function siapkanSuara() {
  if (ac) return ac.resume();
  ac = new (window.AudioContext || window.webkitAudioContext)();
  for (const n in SUARA_DATA) ac.decodeAudioData(Uint8Array.from(atob(SUARA_DATA[n]), c => c.charCodeAt(0)).buffer).then(b => { VOK[n] = b; if (n === vokTunda) { vokTunda = null; vokal(n); } });
}
let vokTunda = null, vokLog = [];
function hentikan(tokoh) { const v = vokAktif[tokoh]; if (!v) return; v.a.gain.setTargetAtTime(0, ac.currentTime, 0.015); v.s.stop(ac.currentTime + 0.08); vokAktif[tokoh] = null; }
function vokal(n) {
  if (!ac || senyap) return;
  if (!VOK[n]) { vokTunda = n; return; }
  const [tokoh, aksi] = n.split('_'); hentikan(tokoh); Musik.redam = VOK[n].duration * 1000 * 0.85; vokLog.push(n); if (vokLog.length > 50) vokLog.shift();
  const s = ac.createBufferSource(), a = ac.createGain(); s.buffer = VOK[n];
  s.playbackRate.value = 0.95 + Math.random() * 0.1; // variasi kecil supaya tidak monoton
  a.gain.value = (VOL[aksi] || 0.9) * (demo ? 0.35 : 1); s.connect(a).connect(ac.destination); s.start();
  const v = vokAktif[tokoh] = { s, a }; s.onended = () => { if (vokAktif[tokoh] === v) vokAktif[tokoh] = null; };
}
const BUNYI = {
  lontar: () => bising(0.18, 1800, 0.2),
  jurus: () => nada(420, 1250, 0.2, 'triangle', 0.06),
  bentur: k => bising(0.14, 500 + k * 90, Math.min(0.32, 0.05 + k * 0.016)),
  pecah: () => bising(0.3, 2400, 0.28),
  kalah: () => bising(0.3, 3000, 0.15),
  menang: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => nada(f, f, 0.25, 'triangle', 0.25), i * 120)),
  gagal: () => [392, 330, 262].forEach((f, i) => setTimeout(() => nada(f, f, 0.3, 'triangle', 0.22), i * 170)),
};

/* ---------- keadaan ---------- */
let fase = 'judul', mesin, balok, bug, ninja, giliran, skor, skorTampil, waktu, jalan, efek, angka, jejak, guncang, lentur, tarik, akhir, bintang = 0, rekor = 0, tik = 0, tenang = 0;
const mouse = { x: 0, y: 0 };
let babak = 1, bersih = 0, sisaBug = 0, antar = {}, spanduk = 0, demo = false, robot = null, putarDemo = 0, kabel = [], kenaBos = false;
let serpih = [];
let hujan = [], pesan = null, logoKlik = 0, logoGoyang = 0, emas = null, emasBabak = 0, kenal = null, sapa = null, giliranSapa = 0;
const KENAL = {
  gilang: { a: '#7a1f1a', b: '#f08a2c', sebut: 'Trenggiling pemberani', jurus: 'Menggulung dan menerobos menara!' },
  toke: { a: '#0f5e5a', b: '#f2c230', sebut: 'Tokek usil', jurus: 'Tali lengket, tarik apa saja sampai jatuh!' },
  tala: { a: '#38207a', b: '#4fb8f0', sebut: 'Tupai terbang yang tenang', jurus: 'Melayang bebas mengikuti arahmu!' },
};
let stat = {}, varian = {}; // catatan untuk lencana; susunan menara yang sedang dipakai
let urutan = [...TIM], ganti = 0; // urutan ninja di babak ini, bisa diubah pemain
const JURUS = { gilang: 'Menggulung, menerobos balok', toke: 'Arahkan mouse ke balok atau Bug, klik untuk menarik!', tala: 'Melayang, ikuti arah mouse' };
const letakKartu = i => 80 + i * 128;
function kartuDi() { return mouse.y > H - 190 ? TIM.findIndex((n, i) => Math.abs(mouse.x - letakKartu(i)) < 62) : -1; }
function bisaPilih(i) { return fase === 'main' && !demo && spanduk <= 0 && !tarik && giliran < 3 && i >= 0 && urutan.indexOf(TIM[i]) > giliran; }
function pilihNinja(i) { // tukar ninja terpilih ke giliran berikutnya
  if (!bisaPilih(i)) return false;
  const a = urutan.indexOf(TIM[i]); [urutan[giliran], urutan[a]] = [urutan[a], urutan[giliran]];
  if (!ninja) { ganti = 1; tambahEfek('efek_asap', DUDUK.x, DUDUK.y, 170, 22); }
  nada(620, 980, 0.1, 'triangle', 0.12); vokal(TIM[i] + '_siap'); return true;
}
let kombo = 0, komboSisa = 0, komboTeks = null, pecahBaru = 0, lambat = 0, sudahLambat = false, zum = 1, fokus = { x: W / 2, y: H / 2 };
const INTRO = 175, HENTAK = 34, BELAH = 148; // pembukaan babak: lama, saat angka menghantam, saat layar terbelah
const TEMA = [null, { a: '#0f5a3c', b: '#e8a72c', c: '#d8f3a0', musuh: 'lemot_normal', kata: 'Bangunkan Si Lemot!' }, { a: '#6a1b6e', b: '#ff7a2f', c: '#ffd9a0', musuh: 'dobel_normal', kata: 'Awas, Si Dobel bisa terbelah!' }, { a: '#1a1150', b: '#19b8d8', c: '#b9f4ff', musuh: 'ruwet_normal', kata: 'Kalahkan Si Ruwet!' }];
const TEMPAT = ['', 'KEBUN BAMBU', 'PASAR MALAM', 'MENARA SERVER'], TINGGI_TANAH = [0, 78, 24, 44];
let lemotDiam = 0, sepi = 0; // sepi: langkah sejak sentuhan terakhir

const JENIS = {
  bambu: { w: 310, h: 58, hp: 13 }, tiang: { w: 50, h: 160, hp: 9 },
  kardus: { w: 126, h: 122, hp: 9 }, kendi: { w: 96, h: 96, hp: 5, bulat: 1 },
  papan: { w: 310, h: 54, hp: 13 }, peti: { w: 112, h: 112, hp: 11 }, nota: { w: 140, h: 66, hp: 6 }, lampion: { w: 76, h: 76, hp: 4, bulat: 1, gw: 150, gh: 181 },
  baja: { w: 420, h: 58, hp: 24 }, server: { w: 168, h: 76, hp: 15 }, kaca: { w: 62, h: 140, hp: 5 }, komputer: { w: 92, h: 142, hp: 10 },
};
function pasang(j, x, alas) {
  const d = JENIS[j];
  const b = d.bulat ? Bodies.circle(x, alas - d.h / 2, d.h / 2, { friction: 0.8 })
    : Bodies.rectangle(x, alas - d.h / 2, d.w, d.h, { chamfer: { radius: 4 }, friction: 0.8 });
  Body.setDensity(b, ['kardus', 'nota', 'lampion'].includes(j) ? 0.0007 : 0.001);
  Object.assign(b, { jenis: 'balok', j, hp: d.hp, x0: x, y0: alas - d.h / 2, gw: d.gw || d.w, gh: d.gh || d.h });
  balok.push(b); return alas - d.h;
}
/* w, h: ukuran badan; g: lebar gambar; dy: geser gambar */
const MACAM = {
  lemot: { w: 128, h: 116, nyawa: 2, g: 152, dy: -8, r: 34, skor: SET.skorBug }, dobel: { w: 116, h: 104, nyawa: 1, g: 156, dy: -4, r: 38, skor: 250 },
  dobelKecil: { w: 72, h: 66, nyawa: 1, g: 100, dy: -3, r: 24, skor: 250 }, ruwet: { w: 156, h: 138, nyawa: SET.nyawaBos, g: 222, dy: -16, r: 44, skor: SET.skorBos },
};
function buatBug(m, x, y) {
  const d = MACAM[m], b = Bodies.rectangle(x, y, d.w, d.h, { chamfer: { radius: d.r }, friction: 0.9, density: m === 'ruwet' ? 0.0007 : 0.001 });
  return Object.assign(b, { jenis: 'bug', m, macam: m === 'dobelKecil' ? 'dobel' : m, nyawa: d.nyawa, kebal: 0 });
}
function pasangBug(m, x, alas) { const b = buatBug(m, x, alas - MACAM[m].h / 2); bug.push(b); return b; }
/* rintangan bergerak: tidak bisa dihancurkan, harus dihindari pada waktu yang tepat */
let rintang = [];
function pasangRintang(tipe, x) {
  const b = tipe === 'ayun' ? Bodies.circle(x, 450, 46, { isStatic: true, restitution: 0.6 }) : Bodies.rectangle(x, 450, 176, 78, { isStatic: true, chamfer: { radius: 10 }, restitution: 0.4 });
  Object.assign(b, { jenis: 'rintang', tipe, px: x, fase: Math.random() * 6 }); rintang.push(b);
}
function gerakRintang() {
  for (const b of rintang) {
    b.fase += b.tipe === 'ayun' ? 0.034 : 0.03; const x0 = b.position.x, y0 = b.position.y, a = Math.sin(b.fase) * 0.52;
    const x = b.tipe === 'ayun' ? b.px + Math.sin(a) * 520 : b.px, y = b.tipe === 'ayun' ? -60 + Math.cos(a) * 520 : 430 + Math.sin(b.fase) * 190;
    Body.setPosition(b, { x, y }); Body.setVelocity(b, { x: x - x0, y: y - y0 });
  }
}
// tiap babak punya 3 susunan menara; dipilih acak dan tidak berulang dua kali berturut-turut
const LEVEL = {
  1: [() => {
    pasang('tiang', 1190, LANTAI); let a = pasang('tiang', 1440, LANTAI); pasangBug('lemot', 1315, LANTAI);
    a = pasang('bambu', 1315, a); pasang('kardus', 1235, a); let b = pasang('kardus', 1395, a);
    b = pasang('bambu', 1315, b); pasang('kendi', 1315, b);
    let c = pasang('kardus', 1740, LANTAI); c = pasang('kardus', 1740, c); pasangBug('lemot', 1740, c);
    c = pasang('tiang', 1600, LANTAI); pasang('tiang', 1600, c); // pagar bambu pelindung
  }, () => {
    pasang('kendi', 1180, LANTAI); pasang('tiang', 1330, LANTAI); let a = pasang('tiang', 1570, LANTAI);
    pasangBug('lemot', 1450, LANTAI); a = pasang('bambu', 1450, a); pasangBug('lemot', 1450, a); pasang('kendi', 1345, a); pasang('kendi', 1555, a);
  }, () => {
    let a; for (const x of [1200, 1330, 1460]) a = pasang('kardus', x, LANTAI); a = pasang('bambu', 1330, a); pasang('kendi', 1225, a); pasangBug('lemot', 1330, a);
    pasang('tiang', 1610, LANTAI); let b = pasang('tiang', 1830, LANTAI); pasangBug('lemot', 1720, LANTAI); b = pasang('bambu', 1720, b); pasang('kardus', 1720, b);
  }],
  2: [() => {
    pasang('peti', 1130, LANTAI); let a = pasang('peti', 1350, LANTAI); a = pasang('papan', 1240, a);
    pasang('lampion', 1130, a); pasang('lampion', 1350, a); pasangBug('dobel', 1240, a);
    for (const x of [1560, 1800]) pasang('peti', x, pasang('peti', x, LANTAI));
    pasang('lampion', 1680, pasang('nota', 1680, LANTAI)); pasangRintang('ayun', 850);
    const b = pasang('papan', 1680, LANTAI - 224); pasangBug('dobel', 1680, b);
  }, () => {
    let a = pasang('peti', 1180, pasang('peti', 1180, LANTAI)); pasangBug('dobel', 1180, a);
    pasang('peti', 1440, LANTAI); a = pasang('peti', 1680, LANTAI); a = pasang('papan', 1560, a); pasang('nota', 1480, a); a = pasang('nota', 1640, a); a = pasang('papan', 1560, a); pasangBug('dobel', 1560, a);
    pasang('lampion', 1560, LANTAI); pasangRintang('ayun', 800);
  }, () => {
    pasang('peti', 1200, LANTAI); let a = pasang('peti', 1420, LANTAI); a = pasang('papan', 1310, a); a = pasang('peti', 1310, a); pasangBug('dobel', 1310, a); pasang('lampion', 1310, LANTAI);
    let b = LANTAI; for (let i = 0; i < 3; i++) b = pasang('nota', 1700, b); pasangBug('dobel', 1700, b); pasang('peti', 1560, LANTAI); pasangRintang('ayun', 880);
  }],
  3: [() => {
    for (const x of [1150, 1490]) pasang('server', x, pasang('server', x, LANTAI));
    pasangBug('lemot', 1320, LANTAI); let a = pasang('baja', 1320, LANTAI - 152);
    pasang('kaca', 1200, a); pasang('kaca', 1440, a); pasang('kardus', 1320, a);
    a = pasang('papan', 1320, a - 140); pasangBug('ruwet', 1320, a);
    let c = pasang('komputer', 1730, LANTAI); pasang('nota', 1730, c); pasangRintang('apung', 880);
  }, () => {
    pasang('komputer', 1190, LANTAI); let a = pasang('komputer', 1450, LANTAI); pasangBug('lemot', 1320, LANTAI); a = pasang('baja', 1320, a);
    pasang('server', 1220, a); a = pasang('server', 1420, a); a = pasang('papan', 1320, a); pasangBug('ruwet', 1320, a);
    pasang('kaca', 1650, LANTAI); let c = pasang('kaca', 1830, LANTAI); c = pasang('papan', 1740, c); pasang('nota', 1740, c); pasangRintang('apung', 860);
  }, () => {
    let a; for (const x of [1160, 1480]) { a = LANTAI; for (let i = 0; i < 2; i++) a = pasang('server', x, a); a = pasang('kaca', x, a); }
    pasang('kardus', 1320, LANTAI); a = pasang('baja', 1320, a); pasangBug('ruwet', 1320, a);
    let c = pasang('peti', 1740, LANTAI); c = pasang('nota', 1740, c); pasangBug('lemot', 1740, c); pasangRintang('apung', 900);
  }],
};
function susunBabak(n) { let v; do v = Math.random() * 3 | 0; while (v === varian[n]); varian[n] = v; LEVEL[n][v](); }
function mulai() { // permainan baru dari babak 1
  demo = false; robot = null; skor = skorTampil = 0; bersih = sisaBug = 0; stat = { kombo: 0, balok: 0, satu: 0, bos: 0, tarik: 0, emas: 0 }; emasBabak = Math.random() < SET.peluangEmas ? 1 + (Math.random() * 3 | 0) : 0; kenal = sapa = null; mulaiBabak(1);
}
function mulaiBabak(n) {
  tutupForm(); sepi = 0; babak = n;
  mesin = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  balok = []; bug = []; efek = []; angka = []; jejak = []; ninja = null; giliran = 0; urutan = [...TIM]; ganti = 0; emas = !demo && n === emasBabak ? { x: 1250, y: 230, t: 0 } : null; kabel = []; rintang = [];
  waktu = SET.waktu; jalan = false; guncang = 0; tik = 0; akhir = 0; tenang = 0; tarik = null; spanduk = INTRO;
  kombo = komboSisa = pecahBaru = lambat = 0; komboTeks = null; sudahLambat = false; zum = 1;
  lentur = { x: 0, y: 0, vx: 0, vy: 0 };
  susunBabak(n);
  Composite.add(mesin.world, [Bodies.rectangle(W / 2, LANTAI + 100, W * 3, 200, { isStatic: true, friction: 0.9 }), ...balok, ...bug, ...rintang]);
  for (let i = 0; i < 90; i++) Engine.update(mesin, 1000 / 60);
  for (const b of [...balok, ...bug]) { b.x0 = b.position.x; b.y0 = b.position.y; }
  const bos = bug.find(b => b.m === 'ruwet'); if (bos) kabel = balok.filter(b => b.j === 'kaca' || b.j === 'baja').slice(-3); // kabel yang mengikat menara
  Events.on(mesin, 'collisionStart', tabrakan);
  fase = 'main'; lemotDiam = 260; if (!demo) Musik.main('babak_' + n);
  serpih = [];
}

/* ---------- benturan ---------- */
function tabrakan(e) {
  for (const p of e.pairs) {
    const a = p.bodyA, b = p.bodyB, n = p.collision.normal;
    const va = a.isStatic ? { x: 0, y: 0 } : a.velocity, vb = b.isStatic ? { x: 0, y: 0 } : b.velocity;
    const k = Math.abs((va.x - vb.x) * n.x + (va.y - vb.y) * n.y);
    if (k < 1.6) continue;
    const t = p.collision.supports[0] || a.position;
    BUNYI.bentur(k);
    if (k > 7) { tambahEfek('efek_asap', t.x, t.y, 60 + k * 5, 26); guncang = Math.max(guncang, Math.min(16, k * 0.7)); }
    for (const [s, l] of [[a, b], [b, a]]) {
      const beban = l.isStatic ? (s.m === 'dobelKecil' ? 0.5 : 0.7) : Math.min(1.5, l.mass / s.mass);
      if (s.jenis === 'balok') s.hp -= k * beban;
      if (s.jenis === 'bug' && s.kebal <= 0 && k * beban > (s.m === 'dobelKecil' ? 0.6 : SET.batasKena)) {
        s.nyawa -= k * beban > SET.batasKalah ? 2 : 1; s.kebal = 24;
        tambahEfek('efek_ledakan', t.x, t.y, 150, 16);
        if (s.nyawa > 0) vokal(s.macam + '_kena');
        if (s.m === 'ruwet') { kenaBos = true; if (s.nyawa <= SET.nyawaBos / 2 && kabel.length) lepasKabel(s); }
      }
      if (s === ninja && !s.mendarat) { s.mendarat = 1; vokal(s.n + '_bentur'); if (k > 5) tambahEfek('efek_ledakan', t.x, t.y, 170, 14); }
    }
  }
}
function lepasKabel(bos) { // Si Ruwet marah: kabel putus dan menara melemah
  for (const b of kabel) if (!b.mati) { b.hp = Math.min(b.hp, 3); tambahEfek('efek_listrik', b.position.x, b.position.y, 220, 30); }
  kabel = []; guncang = 18; bising(0.5, 3500, 0.3); if (bos.nyawa > 0) setTimeout(() => { if (bug.includes(bos)) vokal('ruwet_marah'); }, 350);
}
function catatKombo(x, y) { kombo++; komboSisa = 80; stat.balok++; stat.kombo = Math.max(stat.kombo, kombo); if (kombo >= 3) komboTeks = { n: kombo, t: 0 }; fokusKe(x, y); }
function fokusKe(x, y) { if (lambat <= 0) fokus = { x, y }; }
function gerakLambat(lama, x, y) { lambat = Math.max(lambat, lama); fokus = { x, y }; nada(420, 70, 0.7, 'sine', 0.18); }
function tambahEfek(n, x, y, u, umur, sudut = Math.random() * 6) { if (efek.length < 60) efek.push({ n, x, y, u, umur, sisa: umur, sudut }); }
function poin(v, x, y) { skor += v; angka.push({ t: '+' + v.toLocaleString('id-ID'), x, y, sisa: 60, besar: v >= 500 }); }

/* ---------- ninja ---------- */
function lontar() {
  const dx = -tarik.x, dy = -tarik.y;
  const b = Bodies.circle(DUDUK.x + tarik.x, DUDUK.y + tarik.y, 42, { density: 0.0024, friction: 0.6, restitution: 0.25, frictionAir: 0 });
  Object.assign(b, { jenis: 'ninja', n: urutan[giliran], usia: 0, diam: 0, jurus: 0, pakai: false, mendarat: 0 });
  Body.setVelocity(b, { x: dx * SET.tenaga, y: dy * SET.tenaga });
  Composite.add(mesin.world, b); ninja = b; giliran++; jalan = true; jejak = [];
  kenaBos = false; sudahLambat = false;
  lentur.vx = dx * 0.25; lentur.vy = dy * 0.25; tarik = null; BUNYI.lontar(); vokal(b.n + '_lontar');
}
function sasaranTali(b) { // yang terdekat dengan mouse; bila mouse jauh dari apa pun, yang terdekat dengan Toke
  let pilih = null, m = 190, dekat = null, d = 800;
  for (const s of [...balok, ...bug]) {
    if (s.mati) continue; const p = s.position, jt = Math.hypot(p.x - b.position.x, p.y - b.position.y), jm = Math.hypot(p.x - mouse.x, p.y - mouse.y);
    if (jt > 1150) continue; if (jm < m) { m = jm; pilih = s; } if (p.x > b.position.x + 20 && jt < d) { d = jt; dekat = s; }
  }
  return pilih || dekat;
}
function sentakTali(b) {
  const s = b.tali; if (!s || s.mati) return;
  const dx = b.position.x - s.position.x, dy = b.position.y - s.position.y, r = Math.hypot(dx, dy) || 1, k = s.m === 'ruwet' ? 5 : s.jenis === 'bug' ? 14 : 20; // Si Ruwet berat, sulit ditarik
  Body.setVelocity(s, { x: dx / r * k, y: Math.min(s.m === 'ruwet' ? -1.5 : -4, dy / r * k * 0.6) }); Body.setAngularVelocity(s, s.m === 'ruwet' ? -0.02 : -0.12);
  if (s.jenis === 'balok') s.hp -= 4; else s.ditarik = true;
  guncang = Math.max(guncang, 12); nada(260, 900, 0.16, 'sawtooth', 0.07); bising(0.2, 2200, 0.3); tambahEfek('efek_asap', s.position.x, s.position.y, 150, 22);
}
function pakaiJurus() {
  const b = ninja; if (!b || b.pakai || b.mendarat || b.usia < 4) return;
  b.pakai = true; BUNYI.jurus(); vokal(b.n + '_jurus');
  if (b.n === 'gilang') {           // menggulung: lebih berat, terus menggelinding
    b.jurus = SET.gulingLama; Body.setDensity(b, 0.0029);
    Body.setVelocity(b, { x: b.velocity.x * 1.08 + 1.2, y: b.velocity.y + 2 }); Body.setAngularVelocity(b, 0.4);
    b.friction = 0.15; b.restitution = 0.1; tambahEfek('efek_cincin', b.position.x, b.position.y, 190, 22, 0);
  } else if (b.n === 'toke') {      // tali lengket: menempel dulu, lalu menyentak sasaran pilihan pemain
    b.jurus = 46; b.tali = sasaranTali(b);
    if (b.tali) { const t = b.tali.position; tambahEfek('efek_ledakan', t.x, t.y, 130, 16); if (!demo) gerakLambat(420, (t.x + b.position.x) / 2, (t.y + b.position.y) / 2); }
  } else { b.jurus = 100; Body.setDensity(b, 0.0029); Body.setVelocity(b, { x: Math.max(17, b.velocity.x), y: b.velocity.y * 0.2 }); tambahEfek('efek_angin', b.position.x, b.position.y, 190, 24, 0); }
}

/* ---------- langkah tetap 60x per detik ---------- */
function langkah() {
  tik++; sepi++;
  for (const p of hujan) { p.x += p.vx + Math.sin((p.s + p.f) / 14) * p.ayun; p.y += p.vy; p.r += p.vr; p.s--; } hujan = hujan.filter(p => p.y < H + 80 && p.s > 0);
  if (pesan && ++pesan.t > 260) pesan = null; logoGoyang *= 0.9; if (tik % 150 === 0) logoKlik = 0;
  if (sapa && ++sapa.t > 130) sapa = null;
  if (fase === 'kenal') { langkahKenal(); return; }
  if (fase === 'judul') { if (sepi === (SET.demoSetelah * 60 >> 1)) panggil(); if (sepi > SET.demoSetelah * 60) mulaiKenal(); return; }
  if (fase === 'papan' && demo && sepi === 200) panggil();
  if (fase === 'antar') { if (++antar.t > 150) mulaiBabak(babak + 1); return; }
  if (demo && fase === 'main') langkahDemo();
  if (emas && fase === 'main' && spanduk <= 0) langkahEmas();
  if (fase === 'main' && !demo && !jalan && sepi > 45 * 60) return keJudul();
  if (fase === 'papan') { if (sepi > (demo ? 9 : Data.isi.ramai ? 15 : 30) * 60) keJudul(); return; }
  if (ninja && ninja.jurus > 0) {
    ninja.jurus--;
    if (ninja.n === 'toke' && ninja.jurus === 32) sentakTali(ninja);
    if (ninja.n === 'gilang' && ninja.jurus === 0) { Body.setDensity(ninja, 0.0024); ninja.friction = 0.6; } // gulungan habis, tenaganya kembali biasa
    if (ninja.n === 'tala' && !ninja.mendarat) { // melayang, naik-turun mengikuti mouse
      const vy = Math.max(-7, Math.min(8, (mouse.y - ninja.position.y) * 0.045));
      Body.setVelocity(ninja, { x: Math.max(17, ninja.velocity.x), y: ninja.velocity.y * 0.8 + vy * 0.2 - 0.27 });
    }
  }
  gerakRintang(); Engine.update(mesin, 1000 / 60);
  if (!tarik) { // batang bambu berayun kembali
    lentur.vx = (lentur.vx - lentur.x * 0.16) * 0.88; lentur.vy = (lentur.vy - lentur.y * 0.16) * 0.88;
    lentur.x += lentur.vx; lentur.y += lentur.vy;
  }
  for (const b of balok) {
    if (!b.roboh && (Math.abs(b.position.x - b.x0) > 70 || Math.abs(b.position.y - b.y0) > 60)) { b.roboh = true; pecahBaru += 1; poin(SET.skorBalok, b.position.x, b.position.y); catatKombo(b.position.x, b.position.y); }
    if (b.hp <= 0) {
      b.mati = true; if (!b.roboh) { pecahBaru += 1; poin(SET.skorBalok, b.position.x, b.position.y); catatKombo(b.position.x, b.position.y); }
      tambahEfek(['bambu', 'tiang', 'papan', 'peti'].includes(b.j) ? 'efek_serpihan' : ['baja', 'server', 'komputer'].includes(b.j) ? 'efek_listrik' : 'efek_asap', b.position.x, b.position.y, 200, 28); BUNYI.pecah();
    }
  }
  const baru = [];
  for (const b of bug) {
    b.kebal--; if (b.position.x > W + 50 || b.position.x < -50) b.nyawa = 0;
    if (b.nyawa <= 0) {
      const d = MACAM[b.m], p = b.position; b.mati = true; poin(d.skor, p.x, p.y - 60); catatKombo(p.x, p.y);
      if (b.m === 'dobel') { // terbelah menjadi dua
        vokal('dobel_belah'); tambahEfek('efek_listrik', p.x, p.y, 240, 26); guncang = 10;
        for (const a of [-1, 1]) { const k = buatBug('dobelKecil', p.x + a * 38, p.y - 14); Body.setVelocity(k, { x: a * 2.6, y: -5 }); k.kebal = 34; baru.push(k); }
        continue;
      }
      const bos = b.m === 'ruwet'; if (bos) stat.bos = 1; if (b.ditarik) stat.tarik++; BUNYI.kalah(); vokal(b.macam + '_kalah'); guncang = bos ? 30 : 14;
      tambahEfek('efek_piksel', p.x, p.y, bos ? 620 : 300, bos ? 60 : 40); if (bos) { tambahEfek('efek_ledakan', p.x, p.y, 560, 30); tambahEfek('efek_listrik', p.x, p.y, 460, 50); if (kabel.length) lepasKabel(b); }
      efek.push({ n: b.macam + '_kalah', x: p.x, y: p.y, u: d.g * 1.1, umur: 50, sisa: 50, sudut: 0, tetap: true });
      if (bug.every(q => q.mati || q.nyawa <= 0) && !baru.length) gerakLambat(bos ? 1500 : 1000, p.x, p.y);
    }
  }
  if (baru.length) { bug.push(...baru); Composite.add(mesin.world, baru); }
  if (tik % 24 === 0) { if (pecahBaru >= 4 && !sudahLambat && lambat <= 0) { sudahLambat = true; gerakLambat(700, fokus.x, fokus.y); } pecahBaru = 0; }
  if (komboSisa > 0 && --komboSisa === 0) { if (kombo >= 3) { poin(kombo * SET.skorKombo, W / 2, 330); nada(700, 1400, 0.2, 'triangle', 0.15); } kombo = 0; }
  if (komboTeks && ++komboTeks.t > 80) komboTeks = null;
  if (spanduk > 0) langkahIntro();
  const mati = [...balok, ...bug].filter(b => b.mati);
  if (mati.length) { Composite.remove(mesin.world, mati); balok = balok.filter(b => !b.mati); bug = bug.filter(b => !b.mati); }
  if (ninja) {
    const b = ninja; b.usia++;
    if (!b.mendarat && b.usia % 3 === 0) jejak.push({ x: b.position.x, y: b.position.y });
    if (b.mendarat) { b.mendarat++; b.frictionAir = b.jurus > 0 && b.n === 'gilang' ? 0.002 : 0.02; }
    if (b.mendarat > 20 && b.speed < 3 && !b.pusing) { b.pusing = true; vokal(b.n + '_pusing'); }
    if (!b.kaget && !b.mendarat && bug.some(s => Math.hypot(s.position.x - b.position.x, s.position.y - b.position.y) < 430)) { b.kaget = true; const q = bug.reduce((m, s) => Math.hypot(s.position.x - b.position.x, s.position.y - b.position.y) < Math.hypot(m.position.x - b.position.x, m.position.y - b.position.y) ? s : m); vokal(q.macam === 'lemot' ? 'lemot_kaget' : q.macam + '_diam'); }
    b.diam = b.speed < 0.7 ? b.diam + 1 : 0;
    if (b.diam > 25 || b.mendarat > 170 || b.usia > 420 || b.position.x > W + 150 || b.position.x < -150) {
      if (b.position.x < W && b.position.x > 0) tambahEfek('efek_asap', b.position.x, b.position.y, 170, 28);
      Composite.remove(mesin.world, b); ninja = null;
      if (giliran < 3 && bug.length && waktu > 0) vokal(urutan[giliran] + '_siap');
      if (!kenaBos && bug.some(q => q.m === 'ruwet')) vokal('ruwet_ketawa');
    }
  }
  if (fase === 'main') {
    if (!ninja && bug.length && --lemotDiam <= 0) { lemotDiam = 380 + Math.random() * 240; vokal(bug[Math.random() * bug.length | 0].macam + '_diam'); }
    if (jalan) waktu = Math.max(0, waktu - 1 / 60);
    const habis = !ninja && giliran >= 3 && !tarik;
    if (!bug.length || waktu <= 0 || habis) {
      if (tarik && waktu <= 0) tarik = null;
      if (++tenang > 80) selesai();
    }
  } else if (fase === 'hasil') { langkahHasil(); return; }
  skorTampil += Math.ceil((skor - skorTampil) / 8);
}
const LENCANA = [ // yang teratas menang
  ['Pemburu Emas', () => stat.emas],
  ['Legenda Ninja', () => bintang === 3], ['Sekali Lempar', () => stat.satu > 0], ['Penakluk Ruwet', () => stat.bos], ['Raja Kombo', () => stat.kombo >= 10],
  ['Ahli Tali', () => stat.tarik > 0], ['Perusak Menara', () => stat.balok >= 22], ['Ninja Tangguh', () => bintang > 0], ['Pantang Menyerah', () => true],
];
function pilihLencana() {
  const lain = Data.hariIni(); // skor terendah baru dihitung setelah ada 4 permainan lain
  if (lain.length >= 4 && skor < lain[lain.length - 1].skor) return SET.labelTerendah;
  return LENCANA.find(([, syarat]) => syarat())[0];
}
function targetBerikut() { // orang terdekat di atas pemain
  const d = Data.hariIni(), i = d.findIndex(p => p.no === hasil.no); if (i < 0) return null;
  if (i === 0) return ['KAMU NOMOR 1!', 'Bertahan sampai akhir hari, ya!'];
  const a = d[i - 1]; return [`Kurang ${(a.skor - d[i].skor + 1).toLocaleString('id-ID')} poin lagi`, `untuk mengalahkan ${a.nama || 'Tamu #' + String(a.no).padStart(3, '0')}!`];
}
function selesai() { // akhir satu babak
  const menang = !bug.length, sisa = menang ? 3 - giliran : 0;
  if (kombo >= 3) skor += kombo * SET.skorKombo; kombo = komboSisa = 0;
  skor += sisa * SET.skorSisa; if (sisa === 2) stat.satu++; bersih += menang ? 1 : 0; sisaBug += bug.length;
  if (demo) { sepi = 0; if (!Data.hariIni().length) return keJudul(); hasil = { no: -1 }; fase = 'papan'; akhir = 0; return; }
  if (babak < 3) { antar = { menang, sisa, t: 0 }; fase = 'antar'; tenang = 0; lambat = 0; BUNYI[menang ? 'menang' : 'gagal'](); return; }
  bintang = bersih; rekor = (Data.hariIni()[0] || {}).skor || 0;
  hasil = { menang: bintang > 0, baru: skor > rekor, lencana: pilihLencana() }; hasil.no = Data.tambah(skor, bintang, sisaBug, hasil.lencana); // langsung tersimpan sebagai Tamu
  rekor = Math.max(rekor, skor); lambat = 0;
  fase = 'hasil'; akhir = 0; skorTampil = 0; siapkanHasil();
}

/* ---------- adegan penentuan bintang (satuan: langkah, 60 = 1 detik) ---------- */
const HANTAM = [105, 180, 300];        // saat tiap bintang menghantam panel; jeda ketiga paling panjang
const TERBANG = 20;                    // lama bintang melesat
let pesta = [], gelombang = [], kilat = 0, getar = 0, tBeres = 0;
const letak = i => ({ x: W / 2 + (i - 1) * 156, y: H / 2 - 20 - 176 - (i === 1 ? 16 : 0), u: i === 1 ? 150 : 132 });
const urut = [0, 2, 1];                // kiri, kanan, lalu tengah sebagai puncak
function siapkanHasil() { pesta = []; gelombang = []; kilat = getar = 0; tBeres = HANTAM[Math.min(2, bintang)] + (bintang === 3 ? 60 : 45); }
function percik(x, y, n, kuat, warna) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = kuat * (0.3 + Math.random() * 0.7); pesta.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, u: 5 + Math.random() * 9, w: warna[i % warna.length], s: 45 + Math.random() * 35, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 }); }
}
function langkahHasil() {
  akhir++; kilat *= 0.86; getar *= 0.88;
  if (akhir === 14) { getar = 12; bising(0.25, 350, 0.45); }
  if (akhir > 20 && akhir <= 75) { skorTampil = Math.round(skor * (1 - (1 - (akhir - 20) / 55) ** 3)); if (skor && akhir % 4 === 0) nada(500 + akhir * 9, 520 + akhir * 9, 0.04, 'square', 0.03); }
  else if (akhir > 75) skorTampil = skor;
  for (let k = 0; k < 3 && k <= bintang; k++) {
    const t = HANTAM[k], dapat = k < bintang, p = letak(urut[k]), awal = k ? HANTAM[k - 1] + 25 : 78;
    if (akhir > awal && akhir < t - 4) { // genderang makin rapat
      const u = (akhir - awal) / (t - awal), jeda = Math.max(3, Math.round(13 - u * 10));
      if ((akhir - awal) % jeda === 0) bising(0.09, 180 + u * 260, 0.12 + u * 0.25);
      if (k === 2 && akhir % 3 === 0) { const a = Math.random() * 6.283, d = 210; pesta.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: -Math.cos(a) * 9, vy: -Math.sin(a) * 9, u: 7, w: '#ffe9a0', s: 22, r: 0, vr: 0, diam: true }); }
    }
    if (dapat && akhir === t - TERBANG) nada(220 + k * 60, 1100 + k * 250, 0.32, 'sawtooth', 0.05);
    if (akhir !== t) continue;
    if (dapat) {
      const puncak = k === 2;
      kilat = puncak ? 1 : 0.55; getar = puncak ? 34 : 18 + k * 5;
      gelombang.push({ x: p.x, y: p.y, t: 0, k: puncak ? 2 : 1 }); if (puncak) gelombang.push({ x: p.x, y: p.y, t: -9, k: 2.6 });
      percik(p.x, p.y, puncak ? 70 : 32, puncak ? 24 : 15, ['#ffd23f', '#fff3b0', '#ff8a3c', '#ffffff']);
      bising(puncak ? 0.7 : 0.35, puncak ? 1500 : 900, puncak ? 0.7 : 0.5); nada(150, 42, puncak ? 0.6 : 0.35, 'sine', 0.5);
      [1, 1.25, 1.5].forEach(f => nada([523, 659, 784][k] * f, [523, 659, 784][k] * f, puncak ? 0.8 : 0.4, 'triangle', 0.1));
      vokal(['gilang', 'toke', 'tala'][k] + '_lontar');
    } else { getar = 5; nada(300, 70, 0.55, 'triangle', 0.2); vokal('ruwet_ketawa'); } // slot meredup
  }
  if (akhir >= tBeres && !formBuka) { bukaForm(); sepi = 0; }
  if (formBuka && sepi > 25 * 60) return bukaPapan();
  if (akhir === tBeres - 22 && hasil.menang) BUNYI.menang();
  if (akhir === tBeres && !hasil.menang) BUNYI.gagal();
  if (bintang === 3 && akhir > HANTAM[2] && akhir < HANTAM[2] + 200 && akhir % 2 === 0) pesta.push({ x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 4, u: 9 + Math.random() * 8, w: ['#ffd23f', '#e5383b', '#35c4ff', '#8d7be8', '#4caf6d'][akhir / 2 % 5 | 0], s: 170, r: Math.random() * 6, vr: 0.15, ringan: true });
  for (const p of pesta) { p.x += p.vx; p.y += p.vy; p.r += p.vr; p.s--; if (!p.diam && !p.ringan) { p.vy += 0.45; p.vx *= 0.97; } if (p.ringan) p.x += Math.sin(p.s / 12) * 1.5; }
  pesta = pesta.filter(p => p.s > 0 && p.y < H + 40); for (const q of gelombang) q.t++; gelombang = gelombang.filter(q => q.t < 40);
}
/* ---------- easter egg ---------- */
function turunkan(jenis, n) { // jenis: koin, nota, kertas
  for (let i = 0; i < n; i++) hujan.push({ jenis, x: Math.random() * W, y: -40 - Math.random() * 900, vx: 0, vy: jenis === 'koin' ? 9 + Math.random() * 6 : 4 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.14, u: 0.8 + Math.random() * 0.6, f: Math.random() * 90, ayun: jenis === 'koin' ? 0.3 : 3, s: 700, w: ['#ffd23f', '#e5383b', '#35c4ff', '#8d7be8', '#4caf6d'][i % 5] });
}
function langkahEmas() { // Bug Emas melayang di atas menara
  emas.t++; emas.x = 1180 + Math.sin(emas.t / 70) * 330; emas.y = 235 + Math.sin(emas.t / 26) * 45;
  if (emas.t === 1) { nada(1200, 2400, 0.3, 'triangle', 0.12); pesan = { t: 0, a: 'BUG EMAS!', b: 'Kenai sebelum babak selesai!', kecil: true }; }
  if (!ninja || Math.hypot(ninja.position.x - emas.x, ninja.position.y - emas.y) > 92) return;
  stat.emas = 1; poin(SET.skorEmas, emas.x, emas.y); turunkan('koin', 90); tambahEfek('efek_ledakan', emas.x, emas.y, 420, 34, 0); guncang = 20; gerakLambat(900, emas.x, emas.y + 60);
  [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => nada(f, f, 0.22, 'triangle', 0.2), i * 90)); vokal('lemot_kaget'); pesan = { t: 0, a: 'DAPAT BUG EMAS!', b: 'Lencana Pemburu Emas untukmu', kecil: true }; emas = null;
}
function klikLogo() {
  if (Math.abs(mouse.x - W / 2) > 430 || Math.abs(mouse.y - 330) > 220) return;
  logoGoyang = 1; nada(400 + logoKlik * 120, 500 + logoKlik * 120, 0.08, 'triangle', 0.12);
  if (++logoKlik >= 5) { logoKlik = 0; turunkan('nota', 110); bising(0.6, 1800, 0.3); BUNYI.menang(); pesan = { t: 0, a: 'PEMBUKUAN BERANTAKAN?', b: 'Hubungi Sekhoz, konsultasi gratis!' }; }
}
function rahasiaNama(no) { // nama "SEKHOZ" membuka lencana khusus
  Data.beriLencana(no, 'Sahabat Sekhoz'); hasil.lencana = 'Sahabat Sekhoz'; turunkan('kertas', 160); BUNYI.menang(); pesan = { t: 0, a: 'SAHABAT SEKHOZ!', b: 'Kamu menemukan nama rahasia' };
}
function gambarHujan() {
  for (const p of hujan) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.jenis === 'koin' ? 0 : p.r); g.scale(p.u, p.u); g.lineWidth = 4; g.strokeStyle = '#14121f';
    if (p.jenis === 'koin') { g.scale(Math.max(0.15, Math.abs(Math.cos(p.s / 7 + p.f))), 1); g.fillStyle = '#ffc928'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff0a6'; g.beginPath(); g.arc(-3, -3, 12, 0, 7); g.fill(); }
    else if (p.jenis === 'nota') { g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(-26, -40); g.lineTo(26, -40); g.lineTo(26, 36); for (let i = 0; i < 4; i++) { g.lineTo(26 - i * 13 - 6.5, 44); g.lineTo(26 - i * 13 - 13, 36); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#e5383b'; g.fillRect(-16, -30, 32, 6); g.fillStyle = '#9a93a8'; for (let i = 0; i < 4; i++) g.fillRect(-16, -16 + i * 12, i === 3 ? 18 : 32, 4); }
    else { g.fillStyle = p.w; g.fillRect(-9, -5, 18, 10 * (0.6 + Math.sin(p.s / 6) * 0.4)); }
    g.restore();
  }
  if (sapa) { // ninja melompat ke depan layar
    const u = sapa.t / 130, x = sapa.kiri ? 520 : W - 520, y = H + 420 - Math.sin(u * Math.PI) ** 0.7 * 860;
    gbNinja(sapa.n, sapa.t > 45 && sapa.t < 95 ? 'siap' : 'terbang', x, y, Math.sin(u * 9) * 0.08, 1.05);
    if (sapa.t > 38 && sapa.t < 100) { const k = Math.min(1, (sapa.t - 38) / 8), bx = x + (sapa.kiri ? 480 : -480), by = y - 130; g.save(); g.translate(bx, by); g.scale(k, k); g.fillStyle = '#fff'; g.strokeStyle = '#14121f'; g.lineWidth = 8; g.beginPath(); g.roundRect(-250, -70, 500, 140, 50); g.fill(); g.stroke(); tulis(sapa.kata, 0, 4, 58, '#e5383b', 'center', null); g.restore(); }
  }
  if (pesan) { const u = Math.max(0, Math.min(1, pesan.t / 12, (260 - pesan.t) / 14)); if (pesan.kecil) { g.globalAlpha = u; tulis(pesan.a, W / 2, 218, 78, '#ffd23f'); tulis(pesan.b, W / 2, 282, 36); g.globalAlpha = 1; } else pita(pesan.a, pesan.b, u); }
}
/* ---------- demo otomatis ---------- */
function panggil() { const n = TIM[giliranSapa++ % 3]; sapa = { n, t: 0, kiri: giliranSapa % 2 === 0, kata: ['HEI, MAIN YUK!', 'BERANI COBA?', 'AYO BANTU KAMI!'][giliranSapa % 3] }; vokal(n + '_lontar'); }
function mulaiKenal() { demo = true; sapa = null; kenal = { n: TIM[putarDemo % 3], t: 0 }; fase = 'kenal'; }
function langkahKenal() {
  const k = kenal; k.t++; if (k.t === 22) { bising(0.3, 900, 0.3); vokal(k.n + '_siap'); } if (k.t === 170) { vokal(k.n + '_jurus'); }
  if (k.t > 330) { kenal = null; mulaiDemo(); }
}
function gambarKenal() {
  const k = kenal, T = KENAL[k.n], m = Math.min(1, k.t / 18), keluar = Math.max(0, (k.t - 312) / 18), e = 1 - (1 - m) ** 3, dx = (1 - e) * -1300 + keluar ** 2 * 2200, jurus = k.t > 170;
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, T.a); gr.addColorStop(1, T.b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.save(); g.translate(600, 520); g.rotate(k.t / 240); g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(-110, -1700); g.lineTo(110, -1700); g.fill(); } g.restore();
  const hentak = jurus ? 1 + Math.exp(-(k.t - 170) / 7) * 0.35 : 1;
  gbNinja(k.n, jurus ? 'jurus' : 'siap', 590 + dx, 540 + Math.sin(k.t / 16) * 12, jurus && k.n === 'gilang' ? k.t * 0.12 : 0, 1.35 * hentak);
  const v = Math.max(0, Math.min(1, (k.t - 20) / 14)), tx = 1400 + (1 - v) * 700 + keluar ** 2 * 1200; g.globalAlpha = v;
  tulis(k.n.toUpperCase(), tx, 330, 190, '#fff'); tulis(T.sebut, tx, 455, 56, '#ffe9a0'); g.globalAlpha = jurus ? Math.min(1, (k.t - 170) / 10) : 0;
  tulis('JURUS', tx, 590, 50, '#ffd23f'); g.font = '46px Lilita, sans-serif'; const kata = T.jurus.split(' '); let b = ['']; for (const w of kata) { if (g.measureText(b[b.length - 1] + ' ' + w).width > 720) b.push(w); else b[b.length - 1] += (b[b.length - 1] ? ' ' : '') + w; } b.forEach((t, i) => tulis(t, tx, 662 + i * 58, 46)); g.globalAlpha = 1;
  ajakan();
}
function kalimatAjakan() { const t = Data.hariIni()[0], k = ['Berani lawan Si Ruwet?', '3 ninja, 3 babak, 1 juara!', 'Gratis! Cukup pakai mouse', 'Robohkan menaranya, basmi Bug-nya!']; if (t) k.push(`Kalahkan skor ${t.nama || 'Tamu'}: ${t.skor.toLocaleString('id-ID')}!`); return k; }
function mulaiDemo() { demo = true; skor = skorTampil = 0; bersih = sisaBug = 0; putarDemo = putarDemo % 3 + 1; robot = null; mulaiBabak(putarDemo); urutan.sort(() => Math.random() - 0.5); }
function bidik(t) { // sudut lontaran yang lewat paling dekat dengan sasaran
  let best = null, bd = 1e9;
  for (let A = -20; A < 60; A += 2) { const R = 205, a = A * Math.PI / 180, x0 = -R * Math.cos(a), y0 = R * Math.sin(a); let x = DUDUK.x + x0, y = DUDUK.y + y0, vx = -x0 * SET.tenaga, vy = -y0 * SET.tenaga; for (let i = 0; i < 120; i++) { vy += 0.2778; x += vx; y += vy; const d = Math.hypot(x - t.x, y - t.y); if (d < bd) { bd = d; best = { x: x0, y: y0 }; } } }
  return best;
}
function langkahDemo() {
  if (spanduk > 0) return;
  if (ninja) { if (ninja.usia === 26) pakaiJurus(); const t = bug[0]; if (t) { mouse.x = t.position.x; mouse.y = t.position.y; } robot = null; return; }
  if (giliran >= 3 || !bug.length || waktu <= 0) { tarik = null; return; }
  if (!robot) { const t = bug[Math.random() * bug.length | 0].position, b = bidik(t); robot = { t: -50, x: b.x + (Math.random() - 0.5) * 20, y: b.y + (Math.random() - 0.5) * 20 }; }
  if (++robot.t < 0) return;
  const u = Math.min(1, robot.t / 45), e = u * u * (3 - 2 * u); tarik = { x: robot.x * e, y: robot.y * e, ax: 0, ay: 0 }; lentur = { x: tarik.x, y: tarik.y, vx: 0, vy: 0 };
  if (robot.t > 60) { robot = null; lontar(); }
}
function keJudul() { demo = false; kenal = null; emas = null; sepi = 0; lambat = 0; zum = 1; Musik.main('judul'); tutupForm(); fase = 'judul'; rekor = (Data.hariIni()[0] || {}).skor || 0; }
function bukaPapan() { tutupForm(); fase = 'papan'; akhir = 0; sepi = 0; Musik.main('papan'); nada(660, 990, 0.18, 'triangle', 0.15); }
function lewatiHasil() { akhir = Math.max(akhir, tBeres); skorTampil = skor; pesta = []; gelombang = []; }
let hasil = {};

/* ---------- menggambar ---------- */
function gb(n, x, y, w, h, s = 0) { const i = G[n]; if (h == null) h = w * i.height / i.width; g.save(); g.translate(x, y); if (s) g.rotate(s); g.drawImage(i, -w / 2, -h / 2, w, h); g.restore(); }
function tulis(t, x, y, u, warna = '#fff', rata = 'center', garis = '#14121f') {
  g.font = u + 'px Lilita, sans-serif'; g.textAlign = rata; g.textBaseline = 'middle';
  if (garis) { g.lineJoin = 'round'; g.lineWidth = u * 0.2; g.strokeStyle = garis; g.strokeText(t, x, y); }
  g.fillStyle = warna; g.fillText(t, x, y);
}
function gbNinja(n, pose, x, y, s = 0, k = 0.27) { const i = G[n + '_' + pose]; gb(n + '_' + pose, x, y, i.width / 0.6 * k, null, s); }
function pelontar() { // melengkungkan gambar batang bambu per irisan
  const i = G.pelontar_diam, k = 732 * SKALA_P / i.width, w = i.width * k, h = i.height * k, x0 = DASAR - 600 * SKALA_P, y0 = LANTAI + 14 - h, n = 90, hi = i.height / n;
  for (let q = n - 1; q >= 0; q--) {
    const s = Math.max(0, 1 - q / n - 0.14) / 0.76, s1 = Math.max(0, 1 - (q + 1) / n - 0.14) / 0.76, f = Math.min(1.05, s * s), f1 = Math.min(1.05, s1 * s1);
    const y = y0 + q * h / n + lentur.y * f, yb = y0 + (q + 1) * h / n + lentur.y * f1;
    if (yb > y) g.drawImage(i, 0, q * hi, i.width, hi, x0 + lentur.x * f, y, w, yb - y + 1.2);
  }
}
function tombol() { return [{ n: 'tombol_ulang', x: 1722, y: 82, f: mulai }, { n: senyap ? 'tombol_senyap' : 'tombol_suara', x: 1842, y: 82, f: () => { senyap = !senyap; if (senyap) Object.keys(vokAktif).forEach(hentikan); } }]; }
const BTN = { x: W / 2, y: 0, w: 520, h: 170 };
function tombolBesar(t, y, x = W / 2) {
  BTN.y = y; BTN.x = x; const di = Math.abs(mouse.x - BTN.x) < BTN.w / 2 && Math.abs(mouse.y - y) < 80, k = 1 + (di ? 0.05 : Math.sin(tik / 18) * 0.015);
  gb('tombol_panjang', BTN.x, y, BTN.w * k); tulis(t, BTN.x, y + 2, 50 * k);
}
function gambar() { gambarInti(); gambarHujan(); }
function gambarInti() {
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  g.drawImage(G['latar_' + (fase === 'judul' || fase === 'kenal' ? 1 : babak)], 0, 0, W, H);
  if (fase === 'judul') return gambarJudul();
  if (fase === 'kenal') return gambarKenal();
  if (fase === 'papan') return gambarPapan();
  g.save();
  let zz = zum, zf = fokus;
  if (spanduk > 0 && fase === 'main' && bug.length) { const u = Math.min(1, (INTRO - spanduk) / (INTRO - 8)); zz = 1 + 0.55 * (1 - u * u * (3 - 2 * u)); zf = { x: bug.reduce((a, b) => a + b.position.x, 0) / bug.length, y: 620 }; } // kamera menyorot musuh lalu mundur
  if (zz > 1.002) { g.translate(zf.x, zf.y); g.scale(zz, zz); g.translate(-zf.x, -zf.y); g.drawImage(G['latar_' + babak], 0, 0, W, H); }
  if (guncang > 0.5) { g.translate((Math.random() - 0.5) * guncang, (Math.random() - 0.5) * guncang); guncang *= 0.88; }
  const tn = G['tanah_' + babak]; g.drawImage(tn, -40, LANTAI - TINGGI_TANAH[babak], W + 80, (W + 80) * tn.height / tn.width);
  // titik arah bidikan
  if (tarik && Math.hypot(tarik.x, tarik.y) > 25) {
    let x = DUDUK.x + tarik.x, y = DUDUK.y + tarik.y, vx = -tarik.x * SET.tenaga, vy = -tarik.y * SET.tenaga;
    for (let i = 0; i < SET.bantuBidik[babak]; i++) { vy += 0.2778; x += vx; y += vy; if (i % 5 === 4) { g.globalAlpha = 1 - i / 60; g.fillStyle = '#fff'; g.strokeStyle = '#14121f'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9 - i * 0.08, 0, 7); g.fill(); g.stroke(); } }
    g.globalAlpha = 1;
  }
  g.fillStyle = 'rgba(255,255,255,.75)'; for (const p of jejak) { g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.fill(); }
  // ninja yang menunggu
  for (let i = giliran + 1; i < 3; i++) { const q = i - giliran; gbNinja(urutan[i], 'siap', 250 - q * 105, LANTAI - 52 - Math.abs(Math.sin(tik / 22 + i)) * 8, 0, 0.22); }
  pelontar();
  if (fase === 'main' && giliran < 3 && !ninja) {
    ganti *= 0.8; gbNinja(urutan[giliran], tarik ? 'tarik' : 'siap', DUDUK.x + lentur.x, DUDUK.y + lentur.y - 28 - ganti * 70, 0, 0.27 * (1 + ganti * 0.35));
    if (!tarik && !jalan && !demo && babak === 1 && spanduk <= 0 && !pesan) { // petunjuk tangan
      const u = (tik % 110) / 110, m = Math.min(1, u * 1.6), x = DUDUK.x - 150 * m, y = DUDUK.y + 70 * m;
      g.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1; g.fillStyle = '#fff'; g.strokeStyle = '#14121f'; g.lineWidth = 5; g.lineJoin = 'round';
      g.beginPath(); [[0, 0], [0, 52], [13, 41], [22, 62], [33, 57], [24, 37], [41, 35]].forEach(([a, b]) => g.lineTo(x + a, y + b)); g.closePath(); g.stroke(); g.fill(); g.globalAlpha = 1;
      tulis('Tahan, tarik ke belakang, lalu lepas', 700, 330, 46);
    }
  }
  for (const b of balok) { const d = JENIS[b.j]; gb(b.j + (b.hp < d.hp * 0.55 ? '_retak' : '_utuh'), b.position.x, b.position.y, b.gw + 4, b.gh + 4, b.angle); }
  for (const b of rintang) {
    const p = b.position;
    if (b.tipe === 'ayun') { g.lineCap = 'round'; for (const [w, c] of [[10, '#14121f'], [5, '#c98b3c']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(b.px, -60); g.lineTo(p.x, p.y - 40); g.stroke(); } gb('lampion_utuh', p.x, p.y, 182, 220, -Math.sin(b.fase) * 0.4); }
    else { g.globalAlpha = 0.55 + Math.sin(tik / 5) * 0.2; gb('efek_listrik', p.x, p.y + 44, 150, 90); g.globalAlpha = 1; gb('server_utuh', p.x, p.y, 184, 84); }
  }
  const bos = bug.find(b => b.m === 'ruwet');
  if (bos) for (const b of kabel) if (!b.mati) { // kabel Si Ruwet
    const p = bos.position, q = b.position, n = kabel.indexOf(b), ay = Math.sin(tik / 20 + n) * 10; g.lineCap = 'round';
    for (const [w, c] of [[13, '#14121f'], [7, ['#35c4ff', '#ffd23f', '#e5383b'][n % 3]]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(p.x + (n - 1) * 45, p.y + 40); g.quadraticCurveTo((p.x + q.x) / 2 + (n - 1) * 90, (p.y + q.y) / 2 + 40 + ay, q.x, q.y); g.stroke(); }
  }
  for (const b of bug) {
    const d = MACAM[b.m], k = 1 + Math.sin(tik / 24 + b.id) * 0.018, kena = b.kebal > 0 && b.m !== 'dobelKecil' || b.nyawa <= d.nyawa / 2, n = b.macam + (kena ? '_kena' : '_normal'), i = G[n], getarB = b.m === 'ruwet' && b.nyawa <= SET.nyawaBos / 2 ? (Math.random() - 0.5) * 5 : 0;
    g.save(); g.translate(b.position.x + getarB, b.position.y); g.rotate(b.angle); g.translate(0, d.h / 2); g.scale(1, k); gb(n, 0, -d.h / 2 + d.dy, d.g, d.g * i.height / i.width); g.restore();
  }
  if (bos) { // batang nyawa bos
    const p = bos.position, x = p.x - 90, y = p.y - 150; g.fillStyle = '#14121f'; g.beginPath(); g.roundRect(x - 5, y - 5, 190, 28, 12); g.fill();
    const nb = SET.nyawaBos, lb = 180 / nb; for (let i = 0; i < nb; i++) { g.fillStyle = i < bos.nyawa ? (bos.nyawa <= nb / 2 ? '#ff5d4d' : '#8ee04e') : '#3a3650'; g.beginPath(); g.roundRect(x + i * lb + 2, y, lb - 4, 18, 7); g.fill(); }
  }
  if (ninja) {
    const b = ninja, p = b.position; let pose = 'terbang', s = Math.atan2(b.velocity.y, b.velocity.x) * 0.6;
    if (b.jurus > 0 && (b.n === 'gilang' || !b.mendarat)) { pose = 'jurus'; s = b.n === 'gilang' ? tik * 0.45 : 0; }
    else if (b.mendarat) { pose = b.speed < 3 ? 'mendarat' : 'terbang'; s = b.speed < 3 ? 0 : b.angle; }
    if (b.n === 'toke' && !b.pakai && !b.mendarat && b.usia > 4) { // sasaran tali menyala
      const t = sasaranTali(b);
      if (t) {
        const w = (t.jenis === 'bug' ? MACAM[t.m].w : JENIS[t.j].w) + 22, h = (t.jenis === 'bug' ? MACAM[t.m].h : JENIS[t.j].h) + 22, q = t.position;
        g.save(); g.setLineDash([16, 14]); g.lineDashOffset = -tik * 2; g.lineWidth = 6; g.strokeStyle = 'rgba(255,226,90,.85)'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); g.setLineDash([]);
        g.translate(q.x, q.y); g.rotate(t.angle); g.shadowColor = '#ffd23f'; g.shadowBlur = 24; g.lineWidth = 7 + Math.sin(tik / 4) * 2; g.strokeStyle = '#ffe14d'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 16); g.fillStyle = 'rgba(255,225,77,.22)'; g.fill(); g.stroke(); g.restore();
      }
    }
    if (b.tali && b.jurus > 0 && !b.tali.mati) { const t = b.tali.position, r = Math.hypot(t.x - p.x, t.y - p.y), u = b.jurus > 32 ? Math.min(1, (46 - b.jurus) / 5) : 1, x = p.x + (t.x - p.x) * u, y = p.y + (t.y - p.y) * u; gb('efek_tali', (x + p.x) / 2, (y + p.y) / 2, Math.max(20, r * u), 74, Math.atan2(t.y - p.y, t.x - p.x)); }
    gbNinja(b.n, pose, p.x, p.y - (pose === 'mendarat' ? 12 : 0), s);
    if (!demo && !b.pakai && !b.mendarat && b.usia > 4) tulis(b.n === 'toke' ? 'ARAHKAN, KLIK: TARIK!' : 'KLIK: JURUS!', p.x, Math.max(190, p.y - 95), 34, '#ffd23f');
  }
  if (emas && spanduk <= 0) { // Bug Emas
    const i = lemotEmas(), u = 1 + Math.sin(emas.t / 9) * 0.05; g.save(); g.translate(emas.x, emas.y); const gr = g.createRadialGradient(0, 0, 10, 0, 0, 150); gr.addColorStop(0, 'rgba(255,225,90,.85)'); gr.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = gr; g.fillRect(-150, -150, 300, 300);
    g.rotate(Math.sin(emas.t / 26) * 0.12); g.scale(u, u); g.drawImage(i, -68, -68 * i.height / i.width, 136, 136 * i.height / i.width); g.restore();
  }
  efek = efek.filter(e => e.sisa > 0);
  for (const e of efek) { const u = 1 - e.sisa / e.umur; g.globalAlpha = Math.min(1, (1 - u) * 1.8); gb(e.n, e.x, e.y, e.tetap ? e.u : e.u * (0.5 + u * 0.7), null, e.sudut); }
  g.globalAlpha = 1;
  angka = angka.filter(a => a.sisa > 0);
  for (const a of angka) { g.globalAlpha = Math.min(1, a.sisa / 20); tulis(a.t, a.x, a.y - (60 - a.sisa) * 1.2, a.besar ? 62 : 36, a.besar ? '#ffd23f' : '#fff'); }
  g.globalAlpha = 1; g.restore();
  // papan atas
  gb('papan_skor', 178, 88, 290, 130); tulis('SKOR', 178, 62, 24, '#ffd23f', 'center', null); tulis(skorTampil.toLocaleString('id-ID'), 178, 98, 46, '#fff', 'center', null);
  gb('papan_waktu', W / 2, 88, 470, 140); tulis('BABAK ' + babak, W / 2 - 85, 90, 40, '#fff', 'center', null);
  const dt = Math.ceil(waktu); tulis('0:' + String(dt).padStart(2, '0'), W / 2 + 95, 90, 48, dt <= 10 && jalan ? '#ff6b5e' : '#ffd23f', 'center', null);
  for (const t of tombol()) gb(t.n, t.x, t.y, 104);
  const kini = ninja ? ninja.n : urutan[giliran], sorot = kartuDi(); // kartu pilihan ninja
  TIM.forEach((n, i) => {
    const aktif = n === kini, habis = !aktif && urutan.indexOf(n) < giliran, pilih = bisaPilih(i), di = pilih && sorot === i, berikut = ninja && giliran < 3 && n === urutan[giliran];
    const h = (aktif ? 172 : 146) + (di ? 14 : 0), x = letakKartu(i), y = H - 10 - h / 2 - (di ? 8 : 0), w = h * 0.74;
    if (aktif || di) { g.save(); g.shadowColor = di ? '#ffffff' : '#ffd23f'; g.shadowBlur = 26; gb('kartu_' + n, x, y, w, h); g.restore(); }
    g.globalAlpha = habis ? 0.35 : 1; gb('kartu_' + n, x, y, w, h); gbNinja(n, 'siap', x, y - h * 0.08, 0, h * 0.00115); tulis(n.toUpperCase(), x, y + h * 0.33, h * 0.12); g.globalAlpha = 1;
    if (habis) tulis('TERPAKAI', x, y - 6, 22, '#ffb4a8');
    else if (!demo) { g.fillStyle = aktif ? '#ffd23f' : '#fff'; g.strokeStyle = '#14121f'; g.lineWidth = 4; g.beginPath(); g.arc(x - w / 2 + 10, y - h / 2 + 12, 16, 0, 7); g.fill(); g.stroke(); tulis(String(i + 1), x - w / 2 + 10, y - h / 2 + 13, 22, '#14121f', 'center', null); }
    if (berikut && !habis) tulis('BERIKUT', x, y - h / 2 - 12, 22, '#ffd23f');
  });
  if (fase === 'main' && !demo && spanduk <= 0 && giliran < 3) {
    const n = sorot >= 0 && bisaPilih(sorot) ? TIM[sorot] : ninja ? null : kini;
    if (n) { tulis(n.toUpperCase(), 425, 978, 40, '#ffd23f', 'left'); tulis(JURUS[n], 425, 1018, 28, '#fff', 'left'); }
    if (!ninja && giliran < 2) { g.globalAlpha = babak === 1 && giliran === 0 ? 0.75 + Math.sin(tik / 12) * 0.25 : 0.7; tulis('Klik kartu atau tekan 1, 2, 3 untuk memilih ninja', 425, 1053, 24, '#ffe9b0', 'left'); g.globalAlpha = 1; }
  }
  cv.style.cursor = sorot >= 0 && bisaPilih(sorot) ? 'pointer' : 'default';
  if (komboTeks && !demo) { const c = komboTeks, k = 1 + Math.exp(-c.t / 5) * 0.7; g.globalAlpha = Math.min(1, (80 - c.t) / 15); g.save(); g.translate(W / 2, 235); g.rotate(-0.05); tulis(`KOMBO x${c.n}`, 0, 0, Math.min(110, 60 + c.n * 6) * k, c.n >= 8 ? '#ff6b5e' : c.n >= 5 ? '#ffa62b' : '#ffd23f'); g.restore(); g.globalAlpha = 1; }
  if (fase === 'main' && spanduk > 0) gambarIntro();
  if (fase === 'antar') { const t = antar.t, u = Math.min(1, t / 15, (150 - t) / 12); pita(antar.menang ? `BABAK ${babak} BERSIH!` : 'LANJUT!', antar.menang ? (antar.sisa ? `Bonus sisa ninja +${(antar.sisa * SET.skorSisa).toLocaleString('id-ID')}` : 'Semua Bug dibasmi') : `${bug.length} Bug lolos, balas di babak berikutnya`, u); }
  if (demo && fase === 'main') { const k = kalimatAjakan(), i = Math.floor(sepi / 210) % k.length, u = Math.min(1, (sepi % 210) / 12, (210 - sepi % 210) / 12); ajakan(); g.globalAlpha = Math.max(0, u); tulis(k[i], W / 2, 232, 70 * (0.85 + u * 0.15), '#fff'); g.globalAlpha = 1; }
  if (fase === 'hasil') gambarHasil();
}
/* ---------- pembukaan babak ---------- */
function langkahIntro() {
  spanduk--; const t = INTRO - spanduk, T = TEMA[babak];
  if (t === 4) bising(0.5, 260, 0.35);
  if (t === 14) { bising(0.22, 6500, 0.4); nada(2400, 500, 0.25, 'sawtooth', 0.05); } // sabetan
  if (t > 18 && t < HENTAK && t % 4 === 0) bising(0.07, 220, 0.22);
  if (t === HENTAK) {
    guncang = 24; bising(0.6, 900, 0.7); nada(130, 36, 0.7, 'sine', 0.55); nada(98, 98, 0.9, 'triangle', 0.16); nada(147, 147, 0.9, 'triangle', 0.12);
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, v = 8 + Math.random() * 24; serpih.push({ x: W / 2, y: 470, vx: Math.cos(a) * v * 1.5, vy: Math.sin(a) * v * 0.8, u: 8 + Math.random() * 20, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5, w: [T.b, T.c, '#ffffff'][i % 3] }); }
  }
  if (t === HENTAK + 14) vokal(babak === 3 ? 'ruwet_muncul' : babak === 2 ? 'dobel_diam' : urutan[giliran] + '_siap');
  if (t === BELAH) { bising(0.3, 5200, 0.4); nada(500, 1500, 0.2, 'triangle', 0.1); }
  for (const p of serpih) { p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy = p.vy * 0.94 + 0.35; p.r += p.vr; }
}
function gambarIntro() {
  const t = INTRO - spanduk, buka = Math.max(0, Math.min(1, (t - BELAH) / 24)), geser = buka ** 2.2 * 760;
  const bar = 90 * Math.min(1, t / 10) * (1 - buka); g.fillStyle = '#07080b'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar); // bingkai bioskop
  if (t < 12) { g.fillStyle = `rgba(7,8,11,${0.35 * t / 12})`; g.fillRect(0, 0, W, H); return; }
  if (t < 26) { // kilatan sabetan pedang, menyilang dari kiri bawah ke kanan atas
    const u = (t - 12) / 14, x = -300 + u * (W + 900), l = 1100; g.fillStyle = 'rgba(7,8,11,.35)'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(x, 700 - x * 0.24); g.rotate(-0.236); const gr = g.createLinearGradient(-l, 0, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, '#fff'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.35, -34, 60, 0); g.quadraticCurveTo(-l * 0.35, 34, -l, 0); g.fill(); g.restore();
  }
  if (t < 20) return;
  // setelah kartu selesai tampil, layar terbelah mengikuti garis sabetan
  for (const sisi of buka > 0 ? [-1, 1] : [0]) {
    g.save();
    if (sisi) { g.translate(sisi * geser * 0.5, sisi * geser); g.beginPath(); g.moveTo(-900, 700 + 216); g.lineTo(W + 900, 700 - (W + 900) * 0.24); g.lineTo(W + 900, sisi * 3000); g.lineTo(-900, sisi * 3000); g.clip(); }
    kartuBabak(t); g.restore();
  }
  if (buka > 0 && buka < 0.5) { g.globalAlpha = 1 - buka * 2; g.strokeStyle = '#fff'; g.lineWidth = 18 * (1 - buka * 2); g.beginPath(); g.moveTo(-50, 712); g.lineTo(W + 50, 700 - (W + 50) * 0.24); g.stroke(); g.globalAlpha = 1; }
  const k = t - HENTAK; if (k >= 0 && k < 14) { g.fillStyle = `rgba(255,255,255,${0.85 * (1 - k / 14) ** 2})`; g.fillRect(0, 0, W, H); }
}
function kartuBabak(t) {
  const T = TEMA[babak], m = Math.min(1, (t - 20) / 10), e = 1 - (1 - m) ** 3, k = t - HENTAK, cy = 540;
  const gy = k >= 0 ? Math.exp(-k / 7) * 26 : 0; g.translate((Math.random() - 0.5) * gy, (Math.random() - 0.5) * gy);
  g.save(); g.beginPath(); const tb = 330 * e; g.moveTo(-60, cy - tb + 130); g.lineTo(W + 60, cy - tb - 130); g.lineTo(W + 60, cy + tb - 130); g.lineTo(-60, cy + tb + 130); g.closePath(); // bidang miring yang membuka
  g.shadowColor = '#000'; g.shadowBlur = 40; g.fillStyle = T.a; g.fill(); g.shadowBlur = 0; g.clip();
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, T.a); gr.addColorStop(0.5, T.b); gr.addColorStop(1, '#120a1c'); g.fillStyle = gr; g.fillRect(-60, 0, W + 120, H);
  g.fillStyle = 'rgba(255,255,255,.13)'; // garis kecepatan dari titik hantam
  for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 + Math.floor(t / 4) * 0.37, r0 = 330 + (i * 97 % 170), w = 0.012 + (i % 4) * 0.008; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(W / 2 + Math.cos(a - w) * 1500, cy + Math.sin(a - w) * 1500); g.lineTo(W / 2 + Math.cos(a + w) * 1500, cy + Math.sin(a + w) * 1500); g.fill(); }
  // para ninja melesat dari kiri, musuh menghadang dari kanan
  const maju = Math.min(1, Math.max(0, (t - 24) / 12)), d = (1 - maju) ** 3, l = Math.max(0, k) * 0.45;
  gbNinja('tala', 'jurus', 500 - d * 900 + l, 392, -0.1, 0.4); gbNinja('toke', 'terbang', 210 - d * 1100 + l, 500, -0.08, 0.46); gbNinja('gilang', 'terbang', 400 - d * 1300 + l, 700, -0.08, 0.66);
  const bos = babak === 3, em = bos ? 560 : 430, n = 1 + Math.sin(t / 9) * 0.02; gb(T.musuh, (bos ? 1590 : 1580) + d * 1000 - l, bos ? 480 : 500, em * n, null, bos ? Math.sin(t / 7) * 0.03 : 0);
  g.restore();
  g.strokeStyle = T.c; g.lineWidth = 10; g.beginPath(); g.moveTo(-60, cy - tb + 130); g.lineTo(W + 60, cy - tb - 130); g.moveTo(-60, cy + tb + 130); g.lineTo(W + 60, cy + tb - 130); g.stroke();
  if (t > HENTAK - 10) { // angka raksasa menghantam dari depan layar
    const v = Math.min(1, (t - HENTAK + 10) / 10), z = k < 0 ? 1 + (1 - v) ** 2 * 7 : 1 + Math.exp(-k / 6) * Math.cos(k / 2.6) * 0.16; g.globalAlpha = Math.min(1, v * 1.6);
    if (k >= 0) { const o = Math.min(1, k / 26); g.save(); g.globalAlpha = 1 - o; g.strokeStyle = '#fff'; g.lineWidth = 34 * (1 - o) + 1; g.beginPath(); g.ellipse(W / 2, cy - 40, 150 + o * 900, 110 + o * 560, 0, 0, 7); g.stroke(); g.restore(); }
    g.save(); g.translate(W / 2, cy - 30); g.rotate(-0.07); g.scale(z, z); tulis(String(babak), 14, 18, 430, '#07080b', 'center', '#07080b'); tulis(String(babak), 0, 0, 430, '#fff', 'center', '#14121f');
    g.fillStyle = T.b; g.globalCompositeOperation = 'source-over'; g.fillText(String(babak), 0, 0); g.save(); g.beginPath(); g.rect(-300, -260, 600, 250); g.clip(); g.fillStyle = '#fff3c4'; g.fillText(String(babak), 0, 0); g.restore(); g.restore(); g.globalAlpha = 1;
  }
  if (k >= 4) { const v = Math.min(1, (k - 4) / 8); g.globalAlpha = v; g.save(); g.translate(W / 2 - (1 - v) * 500, cy - 268); g.rotate(-0.07); tulis('BABAK', 0, 0, 104, '#fff'); g.restore(); g.globalAlpha = 1; }
  if (k >= 12) { // nama tempat muncul huruf demi huruf
    const a = TEMPAT[babak]; g.save(); g.translate(W / 2, cy + 232); g.rotate(-0.07); g.font = '118px Lilita, sans-serif'; let x = -g.measureText(a).width / 2;
    [...a].forEach((h, i) => { g.font = '118px Lilita, sans-serif'; const w = g.measureText(h).width, v = Math.max(0, Math.min(1, (k - 12 - i * 1.6) / 7)); if (v) { g.globalAlpha = v; tulis(h, x + w / 2, -(1 - v) * 120, 118 * (1 + (1 - v) * 0.8), '#ffd23f'); } x += w; }); g.restore(); g.globalAlpha = 1;
  }
  if (k >= 44) { const v = Math.min(1, (k - 44) / 8); g.save(); g.globalAlpha = v; g.translate(W / 2 + (1 - v) * 400, cy + 340); g.rotate(-0.07); g.font = '50px Lilita, sans-serif'; const w = g.measureText(T.kata).width + 90; g.fillStyle = '#e5383b'; g.beginPath(); g.moveTo(-w / 2 + 18, -40); g.lineTo(w / 2 + 18, -40); g.lineTo(w / 2 - 18, 40); g.lineTo(-w / 2 - 18, 40); g.fill(); tulis(T.kata, 0, 2, 50); g.restore(); }
  if (k >= 0) for (const p of serpih) { g.globalAlpha = Math.max(0, 1 - k / 70); g.fillStyle = p.w; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath(); g.moveTo(-p.u, 0); g.lineTo(0, -p.u * 0.3); g.lineTo(p.u, 0); g.lineTo(0, p.u * 0.3); g.fill(); g.restore(); } g.globalAlpha = 1;
}
function pita(a, b, u) { // pengumuman akhir babak
  const T = TEMA[babak], h = 170 * Math.max(0, u); g.save(); g.globalAlpha = Math.max(0, u); g.beginPath(); g.moveTo(-50, 520 - h + 60); g.lineTo(W + 50, 520 - h - 60); g.lineTo(W + 50, 520 + h - 60); g.lineTo(-50, 520 + h + 60); g.closePath();
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, T.a); gr.addColorStop(0.5, T.b); gr.addColorStop(1, T.a); g.fillStyle = gr; g.fill(); g.strokeStyle = T.c; g.lineWidth = 8; g.stroke();
  g.translate(W / 2, 520); g.rotate(-0.06); tulis(a, 0, -38, 128 * (1 + (1 - u) * 1.8), '#ffd23f'); tulis(b, (1 - u) * 300, 72, 48); g.restore(); g.globalAlpha = 1;
}
function ajakan(x = W / 2, y = 1004) { const k = 1 + Math.sin(tik / 14) * 0.04; g.fillStyle = 'rgba(10,11,14,.6)'; g.beginPath(); g.roundRect(x - 330, y - 49, 660, 96, 40); g.fill(); tulis('KLIK UNTUK MAIN!', x, y, 62 * k, '#ffd23f'); }
function gambarJudul() {
  const tn = G.tanah_1; g.drawImage(tn, -40, LANTAI - 78, W + 80, (W + 80) * tn.height / tn.width);
  gb('logo', W / 2, 330, 860 + Math.sin(tik / 40) * 12 + logoGoyang * 60, null, Math.sin(tik / 2) * logoGoyang * 0.05);
  const l = i => Math.abs(Math.sin(tik / 24 + i)) * 18;
  gbNinja('gilang', 'siap', 330, LANTAI - 118 - l(0), 0, 0.56); gbNinja('toke', 'siap', 560, LANTAI - 78 - l(1), 0, 0.46); gbNinja('tala', 'jurus', 300, 340 + Math.sin(tik / 30) * 24, 0, 0.5);
  gb('lemot_normal', 1540, LANTAI - 118, 300);
  tombolBesar('KLIK UNTUK MAIN', 720); const top = Data.hariIni()[0]; if (top) tulis(`Skor tertinggi hari ini: ${label(top)}  ${top.skor.toLocaleString('id-ID')}`, W / 2, 850, 36, '#ffd23f'); tulis('sekhoz.com  •  Pemecah Masalah Digitalmu', W / 2, 1010, 38);
}
let kanvasEmas = null;
function lemotEmas() { // Si Lemot diwarnai emas, dibuat sekali saja
  if (kanvasEmas) return kanvasEmas; const i = G.lemot_normal, c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d');
  x.drawImage(i, 0, 0); x.globalCompositeOperation = 'color'; x.fillStyle = '#ffb800'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'soft-light'; x.fillStyle = '#ffe27a'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(i, 0, 0); return kanvasEmas = c;
}
function gambarPapan() {
  akhir++; g.fillStyle = 'rgba(10,11,14,.55)'; g.fillRect(0, 0, W, H);
  const d = Data.hariIni(), pos = d.findIndex(p => p.no === hasil.no), cx = 600, baris = d.slice(0, 10).map((p, i) => [p, i]);
  if (pos >= 10) baris.push([d[pos], pos]);
  const lb = baris.length > 10 ? 64 : 70;
  gb('panel_hasil', cx, H / 2, 1100, 1050); tulis('10 BESAR HARI INI', cx, 118, 62, '#ffd23f');
  baris.forEach(([p, i], k) => {
    const y = 205 + k * lb, m = Math.max(0, Math.min(1, (akhir / 2 - k * 3) / 10)), x = cx + (1 - m) * -80, saya = p.no === hasil.no; g.globalAlpha = m;
    if (saya) { g.fillStyle = `rgba(255,190,40,${0.75 + Math.sin(tik / 10) * 0.2})`; g.beginPath(); g.roundRect(x - 325, y - lb / 2 + 3, 650, lb - 6, 16); g.fill(); }
    if (i < 3) gb(['medali_emas', 'medali_perak', 'medali_perunggu'][i], x - 290, y, 36); else tulis(String(i + 1), x - 290, y, 34, '#5a3a1c', 'center', null);
    tulis(p.nama || 'Tamu', x - 250, y, 38, '#3b2412', 'left', null); const lebar = g.measureText(p.nama || 'Tamu').width;
    tulis('#' + String(p.no).padStart(3, '0'), x - 241 + lebar, y + 5, 22, '#8a6a4a', 'left', null);
    for (let b = 0; b < 3; b++) gb(b < p.bintang ? 'bintang' : 'bintang_kosong', x + 108 + b * 28, y, 27);
    tulis(p.skor.toLocaleString('id-ID'), x + 308, y, 40, saya ? '#b3261e' : '#3b2412', 'right', null); g.globalAlpha = 1;
  });
  tulis('Punya masalah digital', 1465, 130, 50); tulis('sungguhan?', 1465, 190, 50);
  const u = 400 / (QR.length + 8), qx = 1465 - 200, qy = 245; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(qx - 8, qy - 8, 416, 416, 24); g.fill(); g.fillStyle = '#000';
  QR.forEach((b, y) => { for (let x = 0; x < b.length; x++) if (b[x] === '1') g.fillRect(qx + (x + 4) * u, qy + (y + 4) * u, u + 0.4, u + 0.4); });
  tulis('Pindai untuk konsultasi gratis', 1465, 715, 40, '#ffd23f'); tulis('sekhoz.com', 1465, 768, 34);
  if (demo) { BTN.y = -999; ajakan(1465, 900); }
  else {
    const ramai = Data.isi.ramai, t = targetBerikut(); tombolBesar(ramai ? 'SELESAI' : 'MAIN LAGI', 878, 1465);
    if (ramai) tulis('Giliran pemain berikutnya!', 1465, 992, 42 * (1 + Math.sin(tik / 12) * 0.03), '#ffd23f');
    if (t) { const y = ramai ? 1042 : 990; tulis(ramai ? t.join(' ') : t[0], 1465, y, ramai ? 27 : 44, ramai ? '#fff' : '#ffd23f'); if (!ramai) tulis(t[1], 1465, 1040, 36); }
  }
}
function gambarHasil() {
  const t = akhir, masuk = Math.min(1, t / 14), jatuh = t < 14 ? 1 - masuk * masuk : -Math.sin(Math.min(1, (t - 14) / 16) * Math.PI) * 0.035, cx = W / 2, y = H / 2 - 20 - jatuh * 950;
  const tegang = bintang >= 2 && t > HANTAM[1] + 25 && t < HANTAM[2] ? Math.min(1, (t - HANTAM[1] - 25) / 45) : 0; // layar menggelap sebelum bintang terakhir
  g.fillStyle = `rgba(10,11,14,${0.62 * masuk + 0.2 * tegang})`; g.fillRect(0, 0, W, H);
  if (bintang === 3 && t > HANTAM[2]) { // sinar berputar
    const a = Math.min(1, (t - HANTAM[2]) / 20), p = letak(1); g.save(); g.translate(p.x, p.y); g.rotate(t / 160);
    const gr = g.createRadialGradient(0, 0, 60, 0, 0, 1000); gr.addColorStop(0, `rgba(255,214,80,${0.6 * a})`); gr.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = gr;
    for (let i = 0; i < 14; i++) { g.rotate(Math.PI / 7); g.beginPath(); g.moveTo(0, 0); g.lineTo(-100, -1000); g.lineTo(100, -1000); g.fill(); } g.restore();
  }
  g.save(); if (getar > 0.4) g.translate((Math.random() - 0.5) * getar, (Math.random() - 0.5) * getar);
  gb('panel_hasil', cx, y, 680, 880);
  tulis(skorTampil.toLocaleString('id-ID'), cx, y - 40, 110 * (t > 20 && t < 75 ? 1 + Math.abs(Math.sin(t / 3)) * 0.04 : 1));
  if (tegang) { g.fillStyle = `rgba(10,11,14,${0.55 * tegang})`; g.fillRect(-60, -60, W + 120, H + 120); const p = letak(1), gr = g.createRadialGradient(p.x, p.y, 20, p.x, p.y, 260); gr.addColorStop(0, `rgba(255,225,130,${0.75 * tegang})`); gr.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gr; g.fillRect(p.x - 260, p.y - 260, 520, 520); }
  const dy = y - (H / 2 - 20);
  for (let k = 0; k < 3; k++) {
    const p = letak(urut[k]), h = HANTAM[k], awal = k ? HANTAM[k - 1] + 25 : 78, tunggu = k <= bintang && t > awal && t < h ? (t - awal) / (h - awal) : 0;
    const redup = k === bintang && t >= h ? Math.min(1, (t - h) / 20) : 0;
    g.globalAlpha = 1 - redup * 0.35; // slot bergetar makin kuat
    gb('bintang_kosong', p.x + (Math.random() - 0.5) * tunggu * 11, p.y + dy + (Math.random() - 0.5) * tunggu * 11 + redup * 6, p.u * (1 + tunggu * 0.1 - redup * 0.06), null, (Math.random() - 0.5) * tunggu * 0.12); g.globalAlpha = 1;
    if (k < bintang && t >= h) { const e = t - h, k1 = 1 + Math.exp(-e / 9) * Math.cos(e / 3.2) * 0.45; gb('bintang', p.x, p.y + dy, p.u * k1 * (1 + (t > tBeres ? Math.sin(t / 16 + k * 2) * 0.03 : 0)), null, Math.exp(-e / 8) * Math.sin(e / 3) * 0.3); }
  }
  const beres = Math.max(0, Math.min(1, (t - tBeres + 25) / 14)); // judul seperti dicap
  if (beres) {
    const cap = 1 + (1 - beres) ** 2 * 1.6; g.globalAlpha = beres;
    tulis(hasil.menang ? ['', 'LUMAYAN!', 'HEBAT!', 'SEMPURNA!'][bintang] : 'HAMPIR!', cx, y - 300, 68 * cap, hasil.menang ? '#ffd23f' : '#ff8a5c');
    tulis(`Lencana: ${hasil.lencana}`, cx, y + 50, 34, '#5a3a1c', 'center', null);
    tulis(hasil.baru ? 'Skor tertinggi hari ini!' : 'Tertinggi hari ini  ' + rekor.toLocaleString('id-ID'), cx, y + 100, 36 * (hasil.baru ? 1 + Math.sin(t / 9) * 0.04 : 1), '#b3261e', 'center', null); g.globalAlpha = 1;
  }
  BTN.y = -999;
  if (!formBuka) tulis('sekhoz.com', cx, y + 340, 30, '#5a3a1c', 'center', null);
  for (let k = 0; k < bintang; k++) { // bintang melesat dari luar layar
    const s = (t - HANTAM[k] + TERBANG) / TERBANG; if (s < 0 || s >= 1) continue;
    const p = letak(urut[k]), a = [{ x: -250, y: H + 150 }, { x: W + 250, y: H + 150 }, { x: W / 2, y: H / 2 - 212 }][k];
    for (let q = 5; q >= 0; q--) { const v = Math.max(0, s - q * 0.045), e = v ** 2.4; g.globalAlpha = q ? 0.22 * (1 - q / 6) : 1; gb('bintang', a.x + (p.x - a.x) * e, a.y + (p.y - a.y) * e - (k < 2 ? Math.sin(e * Math.PI) * 220 : 0), p.u * (1 + (1 - e) * (k === 2 ? 11 : 3.5)), null, (1 - e) * (k === 1 ? -9 : 9)); }
    g.globalAlpha = 1;
  }
  for (const q of gelombang) if (q.t > 0) { const u = q.t / 40; g.globalAlpha = (1 - u) ** 1.5; g.strokeStyle = '#fff3b0'; g.lineWidth = 26 * (1 - u) + 2; g.beginPath(); g.arc(q.x, q.y, 60 + (1 - (1 - u) ** 3) * 330 * q.k, 0, 7); g.stroke(); }
  for (const p of pesta) { g.globalAlpha = Math.min(1, p.s / 16); g.fillStyle = p.w; g.save(); g.translate(p.x, p.y); g.rotate(p.r); if (p.ringan) g.fillRect(-p.u / 2, -p.u / 4, p.u, p.u / 2 * (1 + Math.sin(p.s / 6))); else { g.beginPath(); g.moveTo(0, -p.u); g.lineTo(p.u * 0.35, 0); g.lineTo(0, p.u); g.lineTo(-p.u * 0.35, 0); g.fill(); } g.restore(); }
  g.globalAlpha = 1; g.restore();
  if (kilat > 0.02) { g.fillStyle = `rgba(255,248,220,${kilat * 0.8})`; g.fillRect(0, 0, W, H); }
}

/* ---------- kontrol ---------- */
function posisi(e) { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; }
function atur() {
  if (!tarik) return;
  let x = mouse.x - tarik.ax, y = mouse.y - tarik.ay; const r = Math.hypot(x, y), m = Math.min(1, SET.tarikMaks / (r || 1));
  tarik.x = Math.min(40, x * m); tarik.y = y * m; lentur.x = tarik.x; lentur.y = tarik.y; lentur.vx = lentur.vy = 0;
  if (r > 70 && !tarik.bunyi) { tarik.bunyi = true; vokal(urutan[giliran] + '_tarik'); }
}
cv.addEventListener('pointerdown', e => {
  if (formBuka) return e.preventDefault(); // fokus tetap di isian nama
  posisi(e); siapkanSuara(); Musik.buka(); jagaLayar();
  if (demo) return mulai();
  const besar = Math.abs(mouse.x - BTN.x) < BTN.w / 2 && Math.abs(mouse.y - BTN.y) < 80;
  if (fase === 'judul') { if (besar) mulai(); else klikLogo(); return; }
  if (fase === 'antar') { if (antar.t > 25) antar.t = Math.max(antar.t, 138); return; }
  if (fase === 'hasil') { if (akhir < tBeres) { if (akhir > 30) lewatiHasil(); } return; }
  if (fase === 'papan') { if (besar && akhir > 20) Data.isi.ramai ? keJudul() : mulai(); return; }
  for (const t of tombol()) if (Math.hypot(mouse.x - t.x, mouse.y - t.y) < 56) return t.f();
  if (spanduk > 0) { if (spanduk < INTRO - 20) spanduk = Math.min(spanduk, INTRO - BELAH); return; } // klik melewati pembukaan
  if (kartuDi() >= 0) { pilihNinja(kartuDi()); return; } // klik di kartu tidak pernah memicu jurus
  if (ninja) return pakaiJurus();
  if (giliran < 3 && waktu > 0 && bug.length && Math.hypot(mouse.x - DUDUK.x, mouse.y - DUDUK.y) < 120) { tarik = { x: 0, y: 0, ax: mouse.x, ay: mouse.y }; cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => { if (demo) return; posisi(e); atur(); });
cv.addEventListener('pointerup', e => { if (demo) return; posisi(e); if (!tarik) return; atur(); if (Math.hypot(tarik.x, tarik.y) > 40) lontar(); else tarik = null; });
cv.addEventListener('pointercancel', () => { tarik = null; });
for (const j of ['pointermove', 'pointerdown', 'keydown']) addEventListener(j, () => { sepi = 0; });
addEventListener('keydown', e => { if (formBuka || jagaBuka || e.ctrlKey || e.altKey || e.metaKey) return; if ('123'.includes(e.key)) return pilihNinja(e.key - 1); if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if ((e.key === 'r' || e.key === 'R') && fase !== 'judul' && !demo) mulai(); });
function ukur() { const k = Math.min(innerWidth / W, innerHeight / H), d = Math.min(devicePixelRatio || 1, 1.5); cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; cv.width = Math.round(Math.min(W, W * k * d)); cv.height = Math.round(Math.min(H, H * k * d)); const q = cv.getBoundingClientRect(); document.getElementById('lapis').style.cssText = `left:${q.left}px;top:${q.top}px;transform:scale(${k})`; }
addEventListener('resize', ukur); ukur();

let lalu = 0, sisa = 0;
function putar(t) {
  const dt = Math.min(100, t - lalu); lalu = t; lambat = Math.max(0, lambat - dt); Musik.putar(dt);
  zum += ((lambat > 0 ? 1.22 : 1) - zum) * Math.min(1, dt / 140);
  sisa += jagaBuka ? 0 : dt * (lambat > 0 ? 0.28 : 1);
  while (sisa >= 1000 / 60) { langkah(); for (const e of efek || []) e.sisa--; for (const a of angka || []) a.sisa--; sisa -= 1000 / 60; }
  gambar(); requestAnimationFrame(putar);
}
Promise.all([muat, document.fonts.load('40px Lilita')]).then(() => { Musik.main('judul'); requestAnimationFrame(t => { lalu = t; putar(t); }); })
  .catch(e => { document.getElementById('hp').style.display = 'grid'; document.getElementById('hp').textContent = e.message; });

/* layar laptop tidak meredup selama game terbuka (bila browser mengizinkan) */
let kunciLayar = null;
async function jagaLayar() { try { if (navigator.wakeLock && !kunciLayar) { kunciLayar = await navigator.wakeLock.request('screen'); kunciLayar.addEventListener('release', () => { kunciLayar = null; }); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) jagaLayar(); });
