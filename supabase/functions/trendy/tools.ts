// Definisi tiap alat: kolom yang diterima dan susunan hasil yang wajib dibuat AI.
export type Tool = { fields: string[]; required: string[]; research: boolean; title: (i: Record<string, string>) => string; brief: string };

export const TOOLS: Record<string, Tool> = {
  riset: {
    fields: ["topik", "platform", "tujuan"], required: ["topik"], research: true,
    title: (i) => i.topik,
    brief: `Buat riset tren untuk topik itu, dari sudut pandang usaha pengguna.
Susunan "bagian":
1. "Apa yang sedang terjadi" (teks): jelaskan trennya dan bukti dari SUMBER. Jika sumber tidak membahasnya, katakan terus terang.
2. "Kenapa orang tertarik" (daftar): 3-5 pemicu, masing-masing dikaitkan dengan kebutuhan atau emosi pembeli.
3. "Cocok atau tidak untuk usaha Anda" (teks): beri putusan jelas (cocok / cocok dengan penyesuaian / sebaiknya dilewati) beserta alasannya.
4. "Peluang yang bisa diambil" (tabel, kolom: Peluang, Cara menjalankan, Modal, Tingkat kesulitan): 3-5 baris.
5. "Risiko" (daftar): 2-4 hal, termasuk umur tren dan persaingan.
6. "Langkah 7 hari" (tabel, kolom: Hari, Yang dikerjakan, Hasil yang dicek): 7 baris.`,
  },
  script: {
    fields: ["topik", "platform", "durasi", "gaya", "tujuan", "poin"], required: ["topik", "durasi"], research: false,
    title: (i) => `Script: ${i.topik}`,
    brief: `Tulis script video pendek yang siap direkam oleh satu orang dengan ponsel.
Susunan "bagian":
1. "Pilihan hook" (daftar): 3 kalimat pembuka yang berbeda pendekatan, masing-masing maksimal 12 kata, tanpa janji berlebihan.
2. "Script" (tabel, kolom: Detik, Gambar, Narasi, Teks di layar): adegan berurutan tanpa celah dari detik 0 sampai tepat durasi yang diminta. Narasi memakai hook pertama. Jumlah kata narasi total kira-kira 2,3 kata per detik, supaya wajar diucapkan. Adegan terakhir berisi ajakan yang sesuai tujuan.
3. "Caption" (teks): siap tempel, dengan baris pertama yang menarik.
4. "Hashtag" (teks): 5-8 hashtag, campuran umum dan khusus.
5. "Persiapan syuting" (daftar): 3-5 hal praktis tentang alat, cahaya, suara dan properti.`,
  },
  kalender: {
    fields: ["topik", "platform", "hari", "tujuan"], required: ["topik", "hari"], research: true,
    title: (i) => `Kalender ${i.hari} hari: ${i.topik}`,
    brief: `Susun kalender konten sesuai jumlah hari yang diminta.
Susunan "bagian":
1. "Tema utama" (daftar): 3-4 pilar konten dan porsinya.
2. "Kalender" (tabel, kolom: Hari, Format, Ide konten, Hook, Ajakan): tepat satu baris per hari. Ide harus spesifik untuk produk pengguna dan tidak berulang. Campur edukasi, hiburan, bukti dan jualan; jualan langsung maksimal sepertiga.
3. "Cara produksi hemat waktu" (daftar): cara merekam beberapa konten sekaligus.
4. "Yang dipantau" (daftar): 3-4 metrik dan keputusan yang diambil dari tiap metrik.`,
  },
  caption: {
    fields: ["topik", "platform", "gaya", "tujuan", "poin"], required: ["topik"], research: false,
    title: (i) => `Caption: ${i.topik}`,
    brief: `Tulis teks promosi siap tempel.
Susunan "bagian":
1. "Caption pendek" (teks), maksimal 30 kata.
2. "Caption bercerita" (teks), 80-120 kata.
3. "Caption jualan langsung" (teks), dengan manfaat, penawaran yang disebut pengguna, dan ajakan.
4. "Teks iklan" (tabel, kolom: Versi, Judul, Isi, Siapa yang dituju): 3 versi untuk diuji.
5. "Pesan WhatsApp" (teks): untuk pelanggan lama, sopan dan singkat.
6. "Hashtag" (teks): 5-8 hashtag.
Jangan mengarang promo, harga, testimoni atau sertifikasi yang tidak disebut pengguna.`,
  },
  usaha: {
    fields: ["masalah", "omzet", "modal", "jalur", "tujuan"], required: ["masalah"], research: true,
    title: (i) => `Rencana usaha: ${i.masalah}`,
    brief: `Bertindaklah sebagai konsultan usaha kecil. Diagnosis masalahnya lalu beri rencana yang sesuai modal pengguna.
Susunan "bagian":
1. "Kemungkinan penyebab" (tabel, kolom: Penyebab, Tanda-tandanya, Cara mengeceknya): 3-4 baris, urut dari yang paling mungkin.
2. "Prioritas utama" (teks): satu hal yang dikerjakan lebih dulu dan alasannya.
3. "Strategi" (daftar): 4-6 strategi tentang produk, harga, penawaran, jalur jual dan pelanggan berulang.
4. "Rencana 30 hari" (tabel, kolom: Minggu, Yang dikerjakan, Perkiraan biaya, Ukuran berhasil): 4 baris. Total biaya tidak boleh melebihi modal yang disebut.
5. "Kapan harus berubah arah" (daftar): 2-3 tanda bahwa strategi tidak berjalan.`,
  },
  visual: {
    fields: ["topik", "format", "gaya", "poin"], required: ["topik"], research: false,
    title: (i) => `Visual: ${i.topik}`,
    brief: `Buat prompt gambar dan video AI yang rinci untuk produk pengguna.
Isi juga "prompt_gambar": satu prompt foto produk terbaik dalam bahasa Inggris, 40-70 kata, tanpa tulisan di dalam gambar, tanpa merek dan tanpa orang terkenal.
Susunan "bagian":
1. "Prompt foto produk" (teks), bahasa Inggris: subjek, latar, komposisi, lensa, cahaya, suasana.
2. "Prompt foto suasana" (teks), bahasa Inggris: produk sedang dipakai atau dinikmati.
3. "Prompt video pendek" (teks), bahasa Inggris: gerak kamera, gerak subjek, durasi, cahaya.
4. "Arahan desain" (daftar), bahasa Indonesia: warna, tata letak, ruang untuk teks, rasio gambar.
5. "Yang perlu dihindari" (daftar), bahasa Indonesia.`,
  },
};
