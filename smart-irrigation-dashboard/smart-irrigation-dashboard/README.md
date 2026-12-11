# Smart Irrigation Water Monitoring Dashboard (PWA)

Dashboard Next.js untuk ESP32 + HC-SR04 + YF-S401 + Blynk IoT. Siap dijalankan lokal dan di-deploy ke Vercel.

## Fitur

- Membaca Virtual Pin Blynk V0–V4 melalui route server `/api/sensors`.
- Ketinggian air dihitung dari `tinggi acuan sensor - jarak HC-SR04 (V0)`.
- Menampilkan debit (V1), total volume (V2), status HC-SR04 (V3), dan indikator pulsa YF-S401 (V4).
- KPI ketinggian, debit, dan volume dengan target yang dapat diubah.
- Kerangka analisis DIKW (Data, Information, Knowledge, Wisdom) dengan interpretasi dan rekomendasi berbasis target.
- Grafik tren 36 sampel terakhir; polling data setiap 5 detik.
- PWA manifest, service worker, dan aset ikon untuk pemasangan ke layar utama.
- Blynk Auth Token hanya dibaca di server; tidak dikirim sebagai variabel publik ke browser.

## Pemetaan Virtual Pin Blynk

| Virtual Pin | Data dari sketch ESP32 | Dashboard |
|---|---|---|
| V0 | Jarak HC-SR04 (cm) | Jarak sensor dan dasar perhitungan ketinggian |
| V1 | Debit YF-S401 (L/min) | Debit air |
| V2 | Total volume (L) | Total volume air |
| V3 | Status HC-SR04 (0/1) | Status pembacaan HC-SR04 |
| V4 | `flowEverDetected` (0/1) | Pernah/belum pernah menerima pulsa sejak ESP32 hidup |

**Penting untuk V4:** kode Arduino Anda mempertahankan V4 = 1 setelah pulsa pertama diterima. Karena itu dashboard menamai indikator ini "Pulsa pernah diterima", bukan "sensor online". Sensor flow tidak mengirim pulsa ketika tidak ada aliran.

## 1. Persiapan keamanan

Auth token Blynk dan kata sandi Wi-Fi yang pernah ditempelkan pada percakapan/kode sebaiknya dianggap telah terekspos. Sebelum deploy:

1. Regenerate/ganti Device Auth Token dari Device Info di Blynk.Console.
2. Ganti kata sandi Wi-Fi bila kata sandi yang dibagikan merupakan kredensial jaringan aktif.
3. Perbarui token baru pada sketch ESP32 dan Environment Variables Vercel.
4. Jangan memasukkan token ke `NEXT_PUBLIC_*`, file source frontend, atau repository GitHub.

## 2. Menjalankan di komputer

Pastikan Node.js versi 20.9 atau lebih baru dan npm tersedia. Proyek menggunakan Next.js 16.5.1 dan React 19.3.1.

```bash
npm install
```

Salin `.env.example` menjadi `.env.local`, lalu isi token Blynk BARU:

```env
BLYNK_AUTH_TOKEN=TOKEN_BLYNK_BARU_ANDA
BLYNK_SERVER=blynk.cloud
```

Jalankan server pengembangan:

```bash
npm run dev
```

Buka `http://localhost:3000`.

Tes route API dengan membuka `http://localhost:3000/api/sensors`. Jika benar, hasilnya berisi `ok: true` dan objek `data` untuk V0–V4.

## 3. Deploy ke Vercel

1. Buat repository GitHub baru dan unggah seluruh isi folder proyek ini.
2. Masuk ke Vercel, pilih **Add New → Project**, lalu import repository GitHub tersebut.
3. Framework akan terdeteksi sebagai **Next.js**. Gunakan pengaturan build default (`npm run build`).
4. Pada konfigurasi Environment Variables, tambahkan:
   - `BLYNK_AUTH_TOKEN` = Device Auth Token Blynk BARU.
   - `BLYNK_SERVER` = `blynk.cloud` (atau alamat server yang ditunjukkan Blynk Console akun Anda).
5. Klik **Deploy**.
6. Setelah deployment selesai, buka URL `.vercel.app` yang diberikan.
7. Pada HP, buka URL tersebut melalui Chrome/Safari dan pilih **Add to Home Screen / Tambahkan ke Layar Utama**. Browser yang mendukung instalasi PWA juga dapat menampilkan tombol pemasangan.

Jika mengubah Environment Variables, lakukan redeploy agar konfigurasi baru diterapkan.

## 4. Kalibrasi tinggi air

Dashboard tidak dapat mengetahui tinggi acuan fisik hanya dari V0. Ukur jarak vertikal dari muka sensor ultrasonik (posisi pemasangan sensor) ke titik dasar wadah/saluran yang dijadikan nol pengukuran air. Masukkan angka tersebut di tombol Pengaturan.

Contoh perhitungan saja: jika tinggi acuan terukur 80 cm dan jarak HC-SR04 ke permukaan air 25 cm, maka tinggi air yang dihitung = 80 - 25 = 55 cm. Jangan gunakan angka contoh ini sebagai kalibrasi aktual tanpa mengukur prototipe.

Target KPI bawaan (20 cm, 1 L/min, 100 L) hanya nilai awal contoh. Ubah melalui Pengaturan sesuai desain pengujian, lokasi, dan fase pertumbuhan tanaman. Target ini bukan rekomendasi agronomi universal.

## 5. Catatan pembacaan dan keterbatasan

- Data diperbarui setiap 5 detik. Route API melakukan pengambilan langsung dari Blynk dan menonaktifkan cache.
- `V0` pada sketch Anda masih bernama jarak. Perhitungan ketinggian dilakukan di dashboard, jadi sketch Arduino tidak perlu diubah.
- `V3 = 1` berarti pengukuran HC-SR04 terakhir valid menurut logika sketch.
- `V4 = 1` hanya menunjukkan bahwa pulsa flow pernah diterima sejak ESP32 menyala; bukan pemeriksaan kabel atau status fisik sensor secara terus-menerus.
- `V2` adalah total akumulasi yang dihitung oleh sketch. Nilai ini kembali mulai dari nol setelah ESP32 restart karena `totalLiters` disimpan di RAM.
- Grafik di browser hanya menyimpan maksimal 36 sampel selama halaman terbuka. Ini bukan penyimpanan histori permanen.
- Mode offline PWA menyimpan shell halaman, tetapi pembacaan sensor tetap membutuhkan internet dan server Blynk.

## Struktur utama

```text
app/
  api/sensors/route.ts  # Server route untuk mengambil V0–V4 dari Blynk
  globals.css           # Tampilan dashboard responsif
  layout.tsx            # Metadata dan registrasi service worker
  manifest.ts           # Metadata PWA
  page.tsx              # Dashboard, grafik, DIKW, KPI, dan pengaturan
public/
  icon.svg
  icon-192.png
  icon-512.png
  offline.html
  sw.js
.env.example
```
