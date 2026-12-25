// Motion penjelasan tiap menu. Semua gerak ditentukan oleh satu waktu (t), jadi bisa dijeda, diulang dan dilompati.
// Isi di dalamnya hanya contoh, bukan hasil AI sungguhan.

const h = (tag, kelas, ...isi) => { const n = document.createElement(tag); if (kelas) n.className = kelas; n.append(...isi.flat().filter((x) => x != null)); return n; };
const d = (kelas, ...isi) => h("div", kelas, ...isi);
const gambar = (kode) => { const t = document.createElement("template"); t.innerHTML = kode; return t.content.firstElementChild; }; // hanya untuk SVG tetap di file ini
const rp = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");
const halus = (p) => 1 - (1 - p) ** 3;

const GELAS = `<svg viewBox="0 0 120 170" aria-hidden="true"><path d="M70 8 62 52" stroke="#C8281E" stroke-width="7" stroke-linecap="round"/><path d="M18 40h84l-10 118a8 8 0 0 1-8 7H36a8 8 0 0 1-8-7z" fill="#fff"/><path d="M22 66h76l-3 38H25z" fill="#8A5A33"/><path d="M25 104h70l-3 32H28z" fill="#D9B48A"/><path d="M28 136h64l-2 20a6 6 0 0 1-6 5H36a6 6 0 0 1-6-5z" fill="#5B3216"/><rect x="34" y="72" width="20" height="18" rx="4" fill="#fff" opacity=".55" transform="rotate(-12 44 81)"/><rect x="62" y="78" width="20" height="18" rx="4" fill="#fff" opacity=".45" transform="rotate(14 72 87)"/><rect x="12" y="32" width="96" height="12" rx="6" fill="#101A33"/></svg>`;

// Alat gerak untuk satu adegan. Waktu dalam milidetik sejak adegan mulai.
class Gerak {
  constructor(mulai, film) { this.o = mulai; this.f = film; }
  kunci(el, frames, s, dur, easing = "cubic-bezier(.2,.8,.2,1)") { this.f.anim.push([el, frames, this.o + s, dur, easing]); return el; }
  muncul(el, s, dari = "0 26px", dur = 480) { return this.kunci(el, [{ opacity: 0, translate: dari }, { opacity: 1, translate: "0 0" }], s, dur); }
  tumbuh(el, s, dur = 420) { return this.kunci(el, [{ opacity: 0, scale: .6 }, { opacity: 1, scale: 1 }], s, dur, "cubic-bezier(.3,1.5,.5,1)"); }
  tekan(el, s) { return this.kunci(el, [{ transform: "scale(1)" }, { transform: "scale(.93)" }, { transform: "scale(1)" }], s, 380, "ease-in-out"); }
  lebar(el, s, dur, ke = "100%", easing = "ease-in-out") { return this.kunci(el, [{ width: "0%" }, { width: ke }], s, dur, easing); }
  warna(el, latar, teks, s, dur = 260) { return this.kunci(el, [{}, { backgroundColor: latar, color: teks }], s, dur, "ease"); }
  tiap(fn) { const o = this.o; this.f.tiap.push((t) => fn(t - o)); }
  ketik(el, teks, s, dur) { this.tiap((t) => { const n = Math.round(Math.min(1, Math.max(0, (t - s) / dur)) * teks.length); if (el.dataset.n !== String(n)) { el.dataset.n = n; el.textContent = teks.slice(0, n); } }); el.classList.add("m-ketik"); return el; }
  angka(el, a, b, s, dur, fmt = rp) { this.tiap((t) => { el.textContent = fmt(a + (b - a) * halus(Math.min(1, Math.max(0, (t - s) / dur)))); }); return el; }
}

// ---------- Potongan yang dipakai bersama ----------
function borang(g, judul, label, teks, tombol, pilihan = []) {
  const isi = d("m-isi"), btn = d("m-tombol", tombol), lama = Math.min(1500, 420 + teks.length * 45);
  g.ketik(isi, teks, 550, lama); g.tekan(btn, 900 + lama + pilihan.length * 160);
  return g.muncul(d("m-kartu m-borang", h("b", "m-judul", judul), h("span", "m-label", label), isi,
    pilihan.length ? d("m-baris", pilihan.map((p, i) => g.tumbuh(h("span", "m-cip", p), 700 + lama + i * 160))) : null, btn), 100);
}
const barisan = (g, s, jarak, daftar, kelas = "m-tumpuk", dari = "40px 0") => d(kelas, daftar.map((n, i) => g.muncul(n, s + i * jarak, dari)));
const dua = (atas, bawah, kelas = "m-kartu") => d(kelas, h("b", "", atas), h("span", "", bawah));

// ---------- Naskah film ----------
// Tiap adegan: [latar, teks penjelasan, lama, isi]
const FILM = {
  kenalan: { nama: "Perkenalan", adegan: [
    ["biru", "Trendy AI membantu usaha kecil menentukan langkah berikutnya.", 3600, (g) => { const q = h("span", "m-isi m-besar"); g.ketik(q, "es kopi gula aren", 1200, 1200); return d("m-tengah", g.muncul(h("b", "m-spanduk kuning", "Mau jualan apa hari ini?"), 100, "0 40px", 600), g.muncul(q, 800)); }],
    ["putih", "Isi profil usaha sekali saja, supaya sarannya sesuai.", 3800, (g) => { const k = [["Jenis usaha", "Kedai kopi"], ["Kota", "Bogor"], ["Pembeli utama", "Mahasiswa"]].map(([a, b], i) => { const v = d("m-isi"); g.ketik(v, b, 500 + i * 750, 550); return d("", h("span", "m-label", a), v); }); return g.muncul(d("m-kartu m-borang", h("b", "m-judul", "Profil usaha"), k), 100); }],
    ["kuning", "Pilih salah satu dari tujuh alat.", 3900, (g) => { const n = ["Riset tren", "Script video", "Kalender konten", "Caption dan iklan", "Rencana usaha", "Prompt gambar", "Hitung harga"].map((x) => h("span", "m-alat", x)); g.warna(n[1], "#1546D8", "#fff", 2500); return barisan(g, 200, 220, n, "m-kisi-alat", "0 30px"); }],
    ["dasar", "AI bekerja di server. Anda boleh pindah halaman.", 3900, (g) => { const b = d("m-bar", g.lebar(h("i"), 500, 2700)), L = ["Mencari tren", "Menulis hasil", "Selesai"].map((x) => h("span", "m-langkah", x)); L.forEach((x, i) => g.warna(x, i === 2 ? "#FFD21F" : "#1546D8", i === 2 ? "#101A33" : "#fff", 400 + i * 1250)); return g.muncul(d("m-kartu m-lebar", h("b", "m-judul", "Script: es kopi gula aren"), d("m-langkah-baris", L), b), 100); }],
    ["biru", "Hasilnya tersimpan, dan bisa ditanyakan lagi lewat chat.", 4200, (g) => d("m-berdampingan", g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Script video"), ...[92, 78, 88, 60].map((w, i) => { const x = d("m-garis"); g.lebar(x, 500 + i * 180, 420, w + "%"); return x; })), 100), d("m-obrol", g.tumbuh(d("m-pesan kanan terang", "Buat versi 15 detik"), 1500), g.tumbuh(d("m-pesan", "Bisa. Ini versi singkatnya."), 2500)))],
    ["kuning", "Mulai dari alat yang paling Anda butuhkan.", 3000, (g) => d("m-tengah", g.muncul(h("b", "m-spanduk", "Trendy AI"), 150, "0 40px", 600))],
  ] },

  riset: { nama: "Riset tren", adegan: [
    ["putih", "Tulis tren yang ingin Anda cek.", 3500, (g) => borang(g, "Riset tren", "Tren atau produk", "matcha latte", "Riset tren ini", ["TikTok"])],
    ["biru", "AI menjelaskan trennya, disertai sumber jika tersedia.", 4000, (g) => d("m-berdampingan", barisan(g, 200, 320, ["Sumber 1", "Sumber 2", "Sumber 3"].map((x) => d("m-kartu m-kecil", h("b", "", x), d("m-garis"), d("m-garis pendek"))), "m-tumpuk", "-60px 0"), g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Apa yang sedang terjadi"), ...[94, 86, 70].map((w, i) => { const x = d("m-garis"); g.lebar(x, 1700 + i * 260, 480, w + "%"); return x; }), g.tumbuh(h("span", "m-cip", "[1] [2] [3]"), 2700)), 1200))],
    ["kuning", "Ada putusan jelas untuk usaha Anda.", 3900, (g) => { const n = ["Cocok", "Cocok dengan penyesuaian", "Sebaiknya dilewati"].map((x) => h("b", "m-putusan", x)); n.forEach((x, i) => g.kunci(x, [{ opacity: 0, translate: "0 24px" }, { opacity: 1, translate: "0 0" }], 150 + i * 200, 420)); g.warna(n[1], "#1546D8", "#fff", 1900); g.tekan(n[1], 1900); return d("m-tumpuk m-lebar", n); }],
    ["dasar", "Lalu peluang, modalnya, dan risikonya.", 4000, (g) => barisan(g, 200, 420, [["Menu uji coba", "Modal kecil", "Mudah"], ["Paket berdua", "Tanpa modal tambahan", "Mudah"], ["Risiko", "Bahan baku bisa naik", "Perlu dicek"]].map(([a, b, c], i) => d("m-kartu m-lajur" + (i === 2 ? " merah" : ""), h("b", "", a), h("span", "", b), h("span", "m-cip", c))), "m-tumpuk m-lebar")],
    ["putih", "Ditutup dengan langkah 7 hari yang bisa langsung dikerjakan.", 4200, (g) => { const n = ["Cari bahan", "Uji rasa", "Hitung modal", "Rekam video", "Unggah", "Tawarkan", "Evaluasi"].map((x, i) => d("m-hari", h("b", "", "Hari " + (i + 1)), h("span", "", x))); n.forEach((x, i) => { g.warna(x, i === 6 ? "#FFD21F" : "#1546D8", i === 6 ? "#101A33" : "#fff", 500 + i * 400); }); return d("m-kisi-hari", n); }],
  ] },

  script: { nama: "Script video", adegan: [
    ["putih", "Tulis topik, durasi, dan gaya bicaranya.", 3800, (g) => borang(g, "Script video", "Video tentang apa?", "es kopi gula aren", "Tulis script", ["30 detik", "Santai"])],
    ["kuning", "Anda mendapat tiga pilihan kalimat pembuka.", 3900, (g) => { const n = ["Tugas numpuk, dompet tipis?", "Begini cara kami meracik kopi.", "15 ribu, dekat kampus."].map((x) => h("b", "m-putusan", x)); n.forEach((x, i) => g.kunci(x, [{ opacity: 0, translate: "50px 0" }, { opacity: 1, translate: "0 0" }], 150 + i * 300, 420)); g.warna(n[0], "#1546D8", "#fff", 2100); return d("m-tumpuk m-lebar", n); }],
    ["biru", "Script per adegan: detik, gambar, narasi, dan teks di layar.", 6200, (g) => {
      const T = ["Ngopi hemat", "Gula aren asli", "Cuma 15 ribu"], jam = h("span", "m-jam"), teks = h("b", "m-teks-layar"), gelas = gambar(GELAS);
      g.tiap((t) => { const p = Math.min(1, Math.max(0, (t - 700) / 4800)); jam.textContent = "0:" + String(Math.round(p * 30)).padStart(2, "0"); teks.textContent = T[Math.min(2, Math.floor(p * 3))]; });
      g.kunci(gelas, [{ scale: .8, rotate: "-5deg" }, { scale: 1.05, rotate: "4deg" }, { scale: 1, rotate: "0deg" }], 500, 5000, "ease-in-out");
      const n = [["0-10", "Pegang gelas, senyum ke kamera"], ["10-20", "Tuang gula aren dari dekat"], ["20-30", "Serahkan gelas ke pembeli"]].map(([a, b]) => d("m-kartu m-lajur", h("b", "", a), h("span", "", b)));
      n.forEach((x, i) => g.kunci(x, [{ backgroundColor: "#fff" }, { backgroundColor: "#FFD21F", offset: .06 }, { backgroundColor: "#FFD21F", offset: .94 }, { backgroundColor: "#fff" }], 700 + i * 1600, 1600, "linear"));
      return d("m-berdampingan", g.muncul(d("m-hp", jam, gelas, teks, d("m-bar", g.lebar(h("i"), 700, 4800, "100%", "linear"))), 100), d("m-tumpuk", n)); }],
    ["dasar", "Caption, hashtag, dan persiapan syuting ikut disiapkan.", 4200, (g) => { const c = h("span", "m-paragraf"); g.ketik(c, "Butuh teman nugas yang ramah di kantong? Mampir, yuk!", 400, 1500); return d("m-berdampingan", g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Caption"), c, d("m-baris", ["#KopiBogor", "#EsKopiSusu"].map((x, i) => g.tumbuh(h("span", "m-cip", x), 2000 + i * 180)))), 100), g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Persiapan"), ["Cahaya jendela", "Tripod ponsel", "Suara tenang"].map((x, i) => g.muncul(h("span", "m-centang", x), 1300 + i * 380, "20px 0"))), 700)); }],
  ] },

  kalender: { nama: "Kalender konten", adegan: [
    ["putih", "Tulis fokus konten dan jangka waktunya.", 3700, (g) => borang(g, "Kalender konten", "Fokus konten", "menu baru matcha", "Susun kalender", ["14 hari", "Instagram"])],
    ["biru", "Satu ide per hari, dengan format bergantian.", 4600, (g) => { const F = [["Reels", "k"], ["Foto", "p"], ["Story", "b"]]; return d("m-kisi-kal", Array.from({ length: 14 }, (_, i) => { const [n, w] = F[(i * 2 + (i > 6 ? 1 : 0)) % 3]; return g.tumbuh(d("m-tgl " + w, h("b", "", String(i + 1)), h("span", "", n)), 200 + i * 170); })); }],
    ["kuning", "Tiap hari berisi ide, kalimat pembuka, dan ajakan.", 4300, (g) => g.tumbuh(d("m-kartu m-lebar m-rinci", h("b", "m-judul", "Hari 3, Reels"), [["Ide", "Proses meracik matcha dari dekat"], ["Pembuka", "Begini cara kami bikin matcha"], ["Ajakan", "Cobain di kedai, ya"]].map(([a, b], i) => g.muncul(d("m-pasang", h("span", "m-cip", a), h("span", "", b)), 700 + i * 650, "40px 0"))), 100, 500)],
    ["dasar", "Ada cara merekam sekaligus dan angka yang perlu dipantau.", 4000, (g) => d("m-berdampingan", g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Sekali rekam"), ["Video proses", "Foto produk", "Suasana kedai"].map((x, i) => g.muncul(h("span", "m-centang", x), 500 + i * 300, "20px 0"))), 100), g.muncul(d("m-kartu m-dok", h("b", "m-judul", "Yang dipantau"), [["Disimpan", "80%"], ["Dibagikan", "55%"], ["Pesan masuk", "68%"]].map(([a, w], i) => d("", h("span", "m-label", a), d("m-bar", g.lebar(h("i"), 1100 + i * 350, 800, w))))), 500))],
  ] },

  caption: { nama: "Caption dan iklan", adegan: [
    ["putih", "Tulis produk atau promo Anda.", 3700, (g) => borang(g, "Caption dan iklan", "Produk atau promo", "paket 2 es kopi susu", "Tulis caption", ["Lucu", "25 ribu"])],
    ["kuning", "Tiga gaya caption yang siap ditempel.", 4500, (g) => d("m-tiga", [["Pendek", "Senin berat? Ngopi berdua, 25 ribu saja."], ["Bercerita", "Hari Senin, tugas menumpuk, lalu teman datang membawa kopi..."], ["Jualan langsung", "Paket 2 es kopi susu, 25 ribu. Khusus hari Senin!"]].map(([a, b], i) => { const p = h("span", "m-paragraf"); g.ketik(p, b, 700 + i * 800, 1100); return g.muncul(d("m-kartu", h("b", "", a), p), 150 + i * 250); }))],
    ["biru", "Tiga versi iklan untuk pembeli yang berbeda.", 4000, (g) => barisan(g, 200, 450, [["Dompet aman di hari Senin", "Mahasiswa hemat"], ["Ngopi berdua lebih seru", "Datang bersama teman"], ["Teman begadang nugas", "Butuh kafein"]].map(([a, b], i) => d("m-kartu m-lajur", h("span", "m-cip", "Versi " + (i + 1)), h("b", "", a), h("span", "", b))), "m-tumpuk m-lebar")],
    ["dasar", "Ada pesan WhatsApp untuk pelanggan lama. Tinggal salin.", 4200, (g) => { const p = h("span", ""), b = d("m-tombol kanan", "Salin"); g.ketik(p, "Halo Kak! Senin ini ada paket 2 es kopi susu, 25 ribu saja. Mampir, ya!", 500, 1900); g.tekan(b, 2900); return d("m-tumpuk m-lebar", g.muncul(d("m-pesan kanan m-wa", p), 150), g.muncul(b, 2300)); }],
  ] },

  usaha: { nama: "Rencana usaha", adegan: [
    ["putih", "Ceritakan masalahnya dan modal yang tersedia.", 4300, (g) => borang(g, "Rencana usaha", "Apa yang ingin diperbaiki?", "ramai di akhir pekan, sepi di hari kerja", "Susun rencana", ["Modal 1 juta"])],
    ["biru", "AI mengurutkan kemungkinan penyebab dan cara mengeceknya.", 4300, (g) => barisan(g, 200, 500, [["Bergantung pada pengunjung akhir pekan", "Catat pembeli selama 3 hari"], ["Pekerja sekitar belum tahu", "Cek alamat pesanan"], ["Belum ada paket makan siang", "Hitung isi struk"]].map(([a, b], i) => d("m-kartu m-lajur", h("b", "", a), h("span", "", b), i === 0 ? g.tumbuh(h("span", "m-cip", "Paling mungkin"), 2300) : null)), "m-tumpuk m-lebar")],
    ["kuning", "Satu prioritas utama, lalu strategi pendukungnya.", 4100, (g) => d("m-tengah", g.muncul(h("b", "m-spanduk kecil", "Mulai dari paket hari kerja"), 150, "0 40px", 600), d("m-baris tengah", ["Produk", "Harga", "Penawaran", "Jalur jual", "Pelanggan ulang"].map((x, i) => g.tumbuh(h("span", "m-alat gelap", x), 1200 + i * 260))))],
    ["putih", "Rencana 30 hari yang mengikuti batas modal Anda.", 5000, (g) => { const biaya = [200, 300, 250, 150], n = h("b", "m-angka"), i = h("i"); let sum = 0; const batas = biaya.map((b) => (sum += b));
      g.tiap((t) => { const k = Math.max(0, Math.min(4, (t - 500) / 750)), a = Math.floor(k), v = (batas[a - 1] ?? 0) + (biaya[a] ?? 0) * halus(k - a); n.textContent = rp(v * 1000); i.style.width = v / 10 + "%"; });
      return d("m-tumpuk m-lebar", d("m-kisi-minggu", biaya.map((b, j) => g.muncul(dua("Minggu " + (j + 1), rp(b * 1000), "m-kartu m-kecil garis"), 400 + j * 750))), d("", d("m-antara", h("span", "", "Terpakai"), n, h("span", "", "dari Rp1.000.000")), d("m-bar tebal", i))); }],
    ["dasar", "Ada tanda kapan Anda perlu mengubah arah.", 3500, (g) => barisan(g, 200, 700, ["Dua minggu berjalan, pesanan belum naik", "Biaya promo habis, belum ada pembeli ulang"].map((x) => d("m-kartu m-lajur merah", h("b", "", x))), "m-tumpuk m-lebar")],
  ] },

  visual: { nama: "Prompt gambar dan video", adegan: [
    ["putih", "Jelaskan produk, rasio, dan suasananya.", 3900, (g) => borang(g, "Prompt gambar dan video", "Produk atau adegan", "es kopi susu, gelas plastik", "Buat prompt", ["4:5", "Hangat rumahan"])],
    ["biru", "Anda mendapat prompt rinci untuk foto dan video.", 4600, (g) => { const p = h("span", "m-paragraf"); g.ketik(p, "Iced palm sugar milk coffee in a clear cup, warm wooden table, soft afternoon light, 50mm lens, cozy homey mood", 500, 2900); return g.muncul(d("m-kartu m-lebar", d("m-baris", ["Foto produk", "Foto suasana", "Video pendek"].map((x, i) => i ? h("span", "m-cip redup", x) : h("span", "m-cip", x))), p), 100); }],
    ["kuning", "Satu gambar contoh bisa langsung dibuat dan diunduh.", 4400, (g) => { const b = d("m-tombol", "Buat gambar contoh"), k = d("m-foto", gambar(GELAS)); g.tekan(b, 700); g.kunci(k, [{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }], 1300, 1700, "ease-in-out"); return d("m-tengah", d("m-bingkai", k), g.muncul(b, 100)); }],
    ["dasar", "Arahan desain untuk feed, story, dan banner.", 4000, (g) => d("m-rasio", [["1:1", "1"], ["4:5", ".8"], ["9:16", ".5625"], ["16:9", "1.7778"]].map(([a, r], i) => { const f = d("m-foto", gambar(GELAS)); f.style.aspectRatio = r; return g.tumbuh(d("", f, h("b", "", a)), 200 + i * 450); }))],
  ] },

  harga: { nama: "Hitung harga jual", adegan: [
    ["putih", "Isi biaya Anda. Hitungannya langsung berubah.", 4300, (g) => g.muncul(d("m-kartu m-borang", h("b", "m-judul", "Hitung harga jual"), d("m-kisi-2", [["Bahan, 20 produk", "150.000"], ["Kemasan", "1.000"], ["Biaya tetap", "1.500.000"], ["Terjual sebulan", "500"]].map(([a, b], i) => { const v = d("m-isi"); g.ketik(v, b, 500 + i * 700, 450); return d("", h("span", "m-label", a), v); }))), 100)],
    ["biru", "Semua biaya dijumlahkan menjadi modal per produk.", 4500, (g) => { const n = h("b", "m-angka besar"); g.angka(n, 0, 11500, 600, 2300); return d("m-tengah", d("m-baris tengah", [["Bahan", 7500], ["Kemasan", 1000], ["Biaya tetap", 3000]].map(([a, b], i) => g.muncul(dua(a, rp(b)), 200 + i * 700, "0 -50px"))), g.muncul(d("m-total", h("span", "", "Modal per produk"), n), 500)); }],
    ["kuning", "Anda mendapat harga jual, lengkap dengan untung bersihnya.", 4800, (g) => { const n = h("b", "m-spanduk"); g.angka(n, 11500, 21000, 700, 2100); const S = [["Modal", 11500, "#101A33"], ["Potongan aplikasi", 4200, "#C8281E"], ["Untung", 5300, "#1546D8"]]; return d("m-tengah penuh", g.muncul(n, 100), d("m-susun", S.map(([a, b, w], i) => { const x = d("", h("span", "", a), h("b", "", rp(b))); x.style.cssText = `background:${w};flex:${b} 1 0`; return g.muncul(x, 1000 + i * 600, "0 30px"); }))); }],
    ["dasar", "Titik impas menunjukkan berapa yang harus terjual.", 5000, (g) => { const s = gambar(`<svg class="m-grafik" viewBox="0 0 400 210" role="img" aria-label="Grafik titik impas pada 181 produk"><path d="M40 10v170h350" fill="none" stroke="#55607A" stroke-width="2"/><path class="a" d="M40 150 390 64" fill="none" stroke="#C8281E" stroke-width="5" pathLength="1" stroke-dasharray="1"/><path class="b" d="M40 180 390 10" fill="none" stroke="#1546D8" stroke-width="5" pathLength="1" stroke-dasharray="1"/><g class="c"><path d="M166.5 119V180" stroke="#101A33" stroke-width="2" stroke-dasharray="5 5"/><circle cx="166.5" cy="118.7" r="9" fill="#FFD21F" stroke="#101A33" stroke-width="3"/><text x="166.5" y="202" text-anchor="middle">181 produk</text></g><text x="386" y="90" text-anchor="end" fill="#C8281E">Biaya</text><text x="352" y="20" text-anchor="end" fill="#1546D8">Pendapatan</text></svg>`);
      g.kunci(s.querySelector(".a"), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 300, 1500, "ease-in-out"); g.kunci(s.querySelector(".b"), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 900, 1700, "ease-in-out"); g.kunci(s.querySelector(".c"), [{ opacity: 0 }, { opacity: 1 }], 2600, 400);
      return g.muncul(d("m-kartu m-lebar", s), 50); }],
  ] },
};
export const DAFTAR = Object.keys(FILM);
export const judulFilm = (k) => FILM[k].nama;

// ---------- Pemutar ----------
export function pemutar(k, { otomatis = true, selesai } = {}) {
  const film = { anim: [], tiap: [] }, panggung = d("m-panggung"), ruas = d("m-ruas"), data = FILM[k];
  let total = 0;
  const bab = data.adegan.map(([latar, teks, lama, buat], i) => {
    const mulai = total; total += lama;
    const g = new Gerak(mulai, film), n = d("m-adegan " + latar, d("m-isi-adegan", buat(g)), h("p", "m-teks", teks));
    if (i) film.anim.push([n, [{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0)" }], mulai - 220, 440, "cubic-bezier(.7,0,.2,1)"]);
    panggung.append(n);
    const isi = h("i"), b = h("button", "", isi); b.type = "button"; b.setAttribute("aria-label", `Bagian ${i + 1}: ${teks}`); b.onclick = () => { t = mulai + (i ? 230 : 0); gambarkan(); putar(true); };
    ruas.append(b);
    return { mulai, lama, isi, n };
  });
  const tombol = h("button", "m-putar"), besar = h("button", "m-mulai", "Putar"), ulang = h("button", "m-ulang", "Ulangi");
  for (const b of [tombol, besar, ulang]) b.type = "button";
  const kotak = h("section", "motion", d("m-bungkus", panggung, besar), d("m-kendali", tombol, ruas, ulang));
  kotak.setAttribute("aria-label", `Motion: ${data.nama}. Isinya hanya contoh.`);
  const gerak = film.anim.map(([n, f, s, dur, easing]) => { const a = n.animate(f, { delay: Math.max(0, s), duration: dur, fill: "both", easing }); a.pause(); return a; });
  let t = 0, jalan = false, lalu = 0, tampak = true, bingkai = 0;
  function gambarkan() {
    for (const a of gerak) a.currentTime = t;
    for (const f of film.tiap) f(t);
    for (const [i, b] of bab.entries()) { b.isi.style.width = Math.min(1, Math.max(0, (t - b.mulai) / b.lama)) * 100 + "%"; b.n.style.visibility = t >= b.mulai - 230 && t < b.mulai + b.lama + 260 || (i === bab.length - 1 && t >= b.mulai) ? "visible" : "hidden"; }
  }
  function langkah(kini) {
    bingkai = 0;
    if (!jalan || !kotak.isConnected) return;
    if (tampak) { t = Math.min(total, t + Math.min(60, kini - lalu)); gambarkan(); }
    lalu = kini;
    if (t >= total) { putar(false); selesai?.(); return; }
    bingkai = requestAnimationFrame(langkah);
  }
  function putar(ya) {
    jalan = ya; tombol.textContent = ya ? "Jeda" : "Putar"; besar.hidden = ya || t > 0;
    if (ya) { if (t >= total) t = 0; if (!bingkai) { lalu = performance.now(); bingkai = requestAnimationFrame(langkah); } }
  }
  tombol.onclick = () => putar(!jalan);
  besar.onclick = () => { t = 0; putar(true); };
  ulang.onclick = () => { t = 0; gambarkan(); putar(true); };
  new IntersectionObserver((e) => { tampak = e.at(-1).isIntersecting; }, { threshold: .25 }).observe(panggung);
  // Tanpa gerak otomatis (pilihan pengguna atau pengaturan perangkat), tampilkan akhir adegan pertama sebagai sampul.
  const tenang = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (otomatis && !tenang) { gambarkan(); putar(true); } else { t = bab[0].lama - 300; gambarkan(); t = 0; putar(false); }
  kotak.lompat = (ms) => { putar(false); besar.hidden = true; t = ms; gambarkan(); };
  kotak.total = total;
  return kotak;
}
