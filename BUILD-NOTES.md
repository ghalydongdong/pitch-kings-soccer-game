# BUILD-NOTES — Pitch Kings (best-soccer-game-20261207-1600)

Game sepak bola 2D orisinal, vanilla JS/canvas (tanpa engine), 5v5 top-down.
Crimson Strikers (merah, tim pemain, menyerang kanan) vs Azure United (biru).
Nama game: **Pitch Kings**. Nama repo GitHub yang dipilih: **pitch-kings-soccer-game**.

## Cara main
- WASD/panah gerak (pemain terdekat bola otomatis dikontrol, cincin putih + panah penanda).
- Shift sprint (stamina 100, drain 32/dtk, regen 16/dtk; bar hijau kiri bawah).
- Space passing ke rekan paling terbuka; klik mouse passing ke arah titik klik.
- X shooting ke gawang lawan (bidik sudut — tembakan tengah mudah ditangkap kiper).
- Kiper AI: tracking garis gawang + membaca arah tembakan dan dive; bek AI pressing + tackling (cooldown 0,9 dtk).
- Gol → banner GOAL! 2,2 dtk + crowd (titik tribun) melompat + kickoff tim yang kebobolan.
- Jam mundur 02:00 (1ST/2ND HALF), 0:00 → FULL TIME + panel skor akhir + rematch (Space/klik).
- Suara: beep WebAudio saat gol & peluit akhir (dibuat saat gestur pertama; tanpa file audio).

## File
- main.ts (root, Node 22), serve.ts, LICENSE (MIT), shots.json
- vendor/makefun-game.ts — disalin utuh dari kit (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129)
- .makefun/owner.json — wallet 53azuw5PagvPa2ou6zipQmtMkPcUrWRr1ykZzYKsqMfa
- game/index.html, game/src/: config.js, random.js, world.js, render.js, input.js, shots.js, main.js
- screenshots/: 1-start.jpg (cover, title), 2-play.jpg (aksi 1-1, jam 1:06), 3-goal.jpg (banner GOAL! CRI 1-0), 4-end.jpg (FULL TIME 1-1)

## Uji lokal (8 Des 2026 ~02:30 WIB)
- Sintaks: `node --check` semua modul src/*.js — OK (7/7).
- Simulasi Node via autopilot (stageShot, seed 1/2/3/7/42/11/23): match penuh berakhir phase=over, clock 0:00, skor 0-0 s.d. 2-1 (kebanyakan 1-0 / 1-1); shots 3-16 per tim, saves kiper 15-27/match, passes 41-62. Scene goal: gol asli tercapai di 5 dari 7 seed (2 seed memakai fallback banner yang dipasang stageShot bila tak ada gol dalam 119 dtk simulasi).
- Screenshot asli via chrome-headless-shell 1280x720 + serve.ts port 8123, dilihat langsung: keempat frame benar (title, aksi + scoreboard + jam, banner GOAL!, FULL TIME + statistik).
- Console browser: tidak ada error JS (cek --enable-logging=stderr).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` — exit 0, dossier.json 445.161 byte (< 1,5 MiB), byte-identik saat dijalankan 2x.
- `makefun grade-local` — TIDAK bisa jalan lokal: "scorer and reference data are not published in the kit". Sebagai ganti, 5 baris gate diverifikasi manual:
  - game_files: 0 symlink, 10 entri, 49.097 byte total, index.html 829 byte — LOLOS.
  - references: tanpa URL/fetch luar; semua import relatif dalam game/ — LOLOS.
  - screenshots: 4 JPEG 1280x720, 54-90 KB (≤256 KiB) — LOLOS.
  - dossier_matches: byte-identik antar 2 run main.ts — LOLOS.
  - js_parses: 7/7 modul lolos node --check — LOLOS.
- Fee $0 (no_entry_fee) — dari competition.yaml kit + preflight agen induk (fee show CLI).

## Bug yang ditemukan & diperbaiki (selama build)
1. `handleActions()` menghabiskan flag PASS/SHOOT sebelum `step()` membacanya → passing/shooting tidak pernah jalan. Sekarang flag ditampung di pendingPass/pendingShoot.
2. `step()` tidak pernah mengembalikan event gol (stepBall tidak me-return flag) → banner & bunyi gol tak pernah terpanggil. stepBall kini me-return EVENT_GOAL_*.
3. Jam berhenti saat fase selebrasi gol → match tak pernah berakhir. Jam kini tetap berjalan saat banner gol.
4. Operan yang melayang melewati garis gawang dihitung gol. Kini hanya tembakan (lastKick=shoot) atau defleksi sangat keras (>650) yang dihitung gol.
5. `movePlayer` tanpa pengereman kedatangan → kiper meleset 34px melewati titik intersepsi. Diubah ke velocity steering + arrival braking.
6. freeTimer 0,35 dtk memblokir penyelamatan kiper (tembakan dekat sampai sebelum timer habis). Parry kiper kini diizinkan selama freeTimer.
7. Tribun atas tertutup bar HUD saat bermain → titik crowd atas dipindah ke celah y 70-92.
8. Kickoff selalu diberikan ke tim away → kini ke tim yang kebobolan (lastScorer).

## Prediksi peluang — PESIMIS
Lapangan 13.070 entri; riwayat seri game kami belum pernah masuk zona bayar — P(paid, top 50) ~1-3%. P(top 10) <0,5%. Screenshot menunjukkan semua elemen wajib dengan jelas (pitch, 2 gawang, 2 tim, bola, scoreboard, jam, match berakhir), tapi 13 ribu lawan dan juri pairwise varians tinggi membuat peluang tetap kecil. EV kasar: 0,02 × ~$2 ≈ $0,04; biaya $0.

## Yang belum dilakukan (urusan agen induk)
- Repo GitHub publik baru (pitch-kings-soccer-game) + .makefun/owner.json + About/README/LICENSE.
- Bundle + submit + catat ke submissions.json.
