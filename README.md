# Ovation Ticketing System — Portal Internal Web Backoffice & Gate Check-In

Aplikasi web internal **Ovation Ticketing System** yang dibangun menggunakan **Next.js 16 (App Router + Turbopack)**, **React 19**, **TypeScript**, dan **Tailwind CSS v4**. Aplikasi ini berfungsi sebagai **Backoffice Operasional** untuk `SuperAdmin` & `Admin`, serta **Portal Gate Check-In QR Live** untuk petugas `Scanner` (termasuk *Mode Admin Override*).

Seluruh komunikasi ke Express REST API backend dijalankan melalui pola **BFF (Backend-for-Frontend)** pada `app/api/**` dengan penyimpanan token JWT di cookie **`httpOnly`** sehingga token tidak pernah terekspos ke JavaScript browser.

---

## Ringkasan Peran & Akses (RBAC)

Portal ini **khusus staf internal** (`Customer` otomatis ditolak pada saat login maupun verifikasi sesi):

| Role | Rute Landing | Hak Akses Utama |
| --- | --- | --- |
| **SuperAdmin** | `/admin/dashboard` | Akses penuh seluruh Backoffice (`/admin/*`), termasuk manajemen role `Admin`/`SuperAdmin`, hapus pengguna (dengan proteksi SuperAdmin terakhir), dan akses override Portal Scanner (`/scanner/*`). |
| **Admin** | `/admin/dashboard` | Akses Backoffice operasional (Dashboard, Event & Detail Operasional, Tempat Konser, Master Data, Pesanan & Refund, direktori Pengguna untuk `Customer`/`Scanner`), serta akses override Portal Scanner (`/scanner/*`). |
| **Scanner** | `/scanner/events` | Akses Portal Gate Check-In (`/scanner/events` & `/scanner/events/[id]` untuk event yang ditugaskan), pemindaian QR kamera/USB HID, rekap check-in, ekspor CSV, serta ubah kata sandi profil. |

---

## Tech Stack & Arsitektur

- **Framework**: Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`)
- **UI Library**: React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`)
- **Tipografi & Ikon**: Google Fonts `Inter` & `Poppins` (`next/font/google`), `lucide-react`
- **QR Scanner & Audio**: `jsqr` (decode real-time via offscreen `<canvas>` mendukung QR normal maupun *dark mode* `attemptBoth`) + Web Audio API sintetis (`lib/scannerAudio.ts`) tanpa aset audio eksternal
- **Zona Waktu Deterministik**: Seluruh pemformatan tanggal, waktu, dan filter rentang hari menggunakan kalkulasi **UTC+7 (WIB)** deterministik (`lib/format.ts`) untuk mencegah *hydration mismatch* SSR/Client
- **Autentikasi & Keamanan**:
  - Cookie `httpOnly` bernama `ovation_token` (`SameSite=Lax`, flag `Secure` otomatis mengikuti HTTPS / `x-forwarded-proto`)
  - Guard navigasi Next.js 16 di `proxy.ts` untuk `/admin/:path*` dan `/scanner/:path*`
  - Validasi token & role server-side terhadap `GET /api/auth/me` yang dimemoisasi per request lewat React `cache()` (`lib/auth.ts`)
  - Guard BFF terpusat di `lib/bffAuth.ts` (`requireAdminBffSession`, `requireInternalBffSession`, validasi `INT4` / `MAX_PG_INT = 2.147.483.647`, penanganan `401` session expired & `429` rate limit)
  - Proteksi ekspor CSV dengan UTF-8 BOM (`\uFEFF`) dan netralisasi karakter formula spreadsheet (`=`, `+`, `-`, `@`)

---

## Fitur & Daftar Halaman

### Redirect Otomatis (`next.config.ts`)
- `/` → `/login`
- `/admin` → `/admin/dashboard`
- `/profile` → `/admin/profile`

### 1. Autentikasi
- **`/login`** — Halaman login portal internal (`InternalLoginForm`) dengan pengalihan otomatis berdasarkan role (`SuperAdmin`/`Admin` → `/admin/dashboard`, `Scanner` → `/scanner/events`) serta indikator sesi berakhir (`?expired=1`).

### 2. Backoffice Admin (`/admin/*`)
Menggunakan `AdminShell` (`AdminSidebar`, `AdminTopbar`, `AdminToastContext`, `LogoutConfirmModal`):
- **`/admin/dashboard`** — Dashboard Eksekutif:
  - 4 kartu KPI utama, ringkasan performa event & transaksi terbaru.
  - Antrean **Needs Refund** dengan modal pemrosesan cepat (`NeedsRefundModal`) menampilkan konteks event, jumlah tiket, dan metode pembayaran.
- **`/admin/events`** — Manajemen Event Konser:
  - Pencarian real-time, filter status (`upcoming`, `ongoing`, `completed`, `cancelled`) dan genre, kartu/tabel event, serta konfirmasi hapus (`DeleteEventModal`).
- **`/admin/events/new`** & **`/admin/events/[id]/edit`** — Formulir Event Konser:
  - Dukungan upload poster/banner (`multipart/form-data`), pilihan venue & genre, konversi input `datetime-local` WIB ke ISO 8601 `+07:00`, dan validasi payload (`lib/eventValidation.ts`).
- **`/admin/events/[id]`** — Detail Operasional Event (3 Tab):
  - **Tab Kategori Tiket** (`TicketCategoriesTab`, `TicketCategoryModal`, `DeleteCategoryModal`): CRUD kategori tiket, harga, kuota total/tersedia, tipe kursi (`numbered`/`standing`), dan label gate (`deskripsi_gate`).
  - **Tab Manajemen Kursi** (`SeatMapTab`, `GenerateSeatsModal`, `DeleteSeatsConfirmModal`, `UnlockSeatsConfirmModal`): Pembuatan kursi massal per kategori/baris, visualisasi status kursi, hapus kursi tunggal/massal, dan buka kunci (*unlock*) kursi terkunci.
  - **Tab Penugasan Scanner & Rekap Check-In** (`ScannerCheckInTab`, `RevokeScannerModal`): Penugasan & pencabutan petugas `Scanner` lengkap dengan `gate_label`, monitoring jumlah scan per petugas, tabel rekap check-in berpaginasi dengan pencarian `?q=`, dan ekspor CSV.
- **`/admin/venues`** — Manajemen Tempat Konser:
  - KPI ringkasan (`GET /api/venues/summary`), pencarian & filter tipe tempat/kota, CRUD venue (`VenueFormModal`, `DeleteVenueModal`), koordinat lintang/bujur, dan pratinjau lokasi peta (`VenueMapPreviewModal`).
- **`/admin/master-data`** — Master Data Tipe Tempat & Genre Musik:
  - CRUD Tipe Tempat (`VenueTypeModal`) dengan slug ikon valid (`ICON_SLUG_REGEX`), jumlah venue aktif (`venue_count`), dan stempel waktu `updated_at`.
  - CRUD Genre Musik (`GenreFormModal`) dengan jumlah event aktif (`event_count`) dan stempel waktu `updated_at`.
  - Modal hapus (`DeleteMasterItemModal`) yang menangani proteksi `409 Conflict` (`ON DELETE RESTRICT`) saat master data masih digunakan.
- **`/admin/orders`** — Monitoring Pesanan, Pembayaran & Refund:
  - 4 kartu KPI interaktif dan 3 tab (*Semua Pesanan*, *Pengajuan Refund*, *Needs Refund*) dengan pencarian, filter status (termasuk `refund_needed`), dan paginasi.
  - **Slide-over Detail Order** (`OrderDetailDrawer`): kartu Midtrans Payment Gateway dengan tombol **Sync Status Midtrans**, rincian pembeli/event/kursi/E-Ticket, riwayat multi-percobaan pembayaran, **Blok Audit Refund Pembayaran** (referensi, admin pemroses/webhook, waktu WIB, catatan), konfirmasi batal order `pending`, dan pintasan aksi refund.
  - **Aksi Refund & Ekspor** (`RefundActionModal`, `ExportOrdersModal`): Setujui/Tolak pengajuan refund, tandai `Needs Refund` telah direfund, serta ekspor CSV berfilter cakupan data dan rentang tanggal WIB.
- **`/admin/users`** — Manajemen Pengguna:
  - 4 kartu KPI real-time (`GET /api/users/summary`), 5 filter pill (`Semua`, `Customer`, `Scanner`, `Admin`, `SuperAdmin`, termasuk pengelompokan `admin_group`), pencarian server-side debounced (`username`, `email`, `#ID`), dan paginasi PostgreSQL.
  - Tambah pengguna atomik 1-langkah (`CreateUserModal` → `POST /api/users`), edit akun & ubah role + reset kata sandi opsional (`EditUserModal`), serta hapus permanen khusus `SuperAdmin` (`DeleteUserModal`) dengan penjagaan RBAC dan proteksi SuperAdmin terakhir.
- **`/admin/profile`** — Profil & Keamanan Akun Staf:
  - Perbarui username/email (`PUT /api/profile`) dan ganti kata sandi (`PUT /api/profile/password`) yang otomatis menyinkronkan ulang cookie JWT baru.

### 3. Portal Gate Check-In Scanner (`/scanner/*`)
Menggunakan `ScannerShell` (topbar dark navy `#091e42`, tombol **Kembali ke Backoffice** & badge **Mode Admin Override** khusus `Admin`/`SuperAdmin`, `ScannerProfileModal`, `ScannerToastContext`, `LogoutConfirmModal`):
- **`/scanner/events`** — Pilih Event Gate Check-In (*Master-Detail Split Workspace*):
  - Memuat paralel `GET /api/scanner/assigned-events` (1-query yang sudah diperkaya data venue, genre, kuota, terjual, check-in, `checkin_window`, & `server_time`) dan total scan pribadi.
  - 4 KPI interaktif, filter status jendela check-in, pencarian event, panel detail timeline jendela check-in (berbasis offset jam server), progres kehadiran, dan tombol **Buka Scanner Pintu Masuk**.
  - **Drawer Rekap** (`ScannerRecapDrawer`): 2 tab (*Rekap Gate Event* & *Riwayat Saya* dengan filter `Semua Event` / `Event Ini Saja`), pencarian server-side `?q=`, paginasi, serta tombol **Export CSV** untuk kedua tab.
- **`/scanner/events/[id]`** — Live QR Scanner & Rekap Check-In (*Balanced Split Gate Terminal*):
  - **SSR 1-Query**: Memuat `GET /api/scanner/events/:eventId/summary` dalam satu request (mengembalikan detail event, kategori beserta `scanned_count` & `active_tickets`, total scan pribadi, jendela check-in, `server_time`, serta status otoritatif `401`/`403`/`404`).
  - **Pemindai QR Kamera Live & Mode USB HID** (`QrCameraViewfinder`):
    - Decode QR real-time (`jsqr`, `inversionAttempts: "attemptBoth"`, throttle ~120ms, cooldown 3 detik per kode sama, jeda otomatis saat tab tidak aktif `document.hidden`).
    - Dropdown pemilihan perangkat kamera dengan deteksi hot-plug `devicechange`, deteksi putus koneksi `ended`, pesan error spesifik (`NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`), dan tombol recovery **Coba Lagi** / **Kamera Otomatis**.
    - **Mode USB Barcode/QR Scanner** + input manual `readOnly` saat submit agar fokus keyboard scanner USB HID tidak terlepas di tengah antrean check-in.
    - Toggle **Kamera Aktif** dan **Suara Beep** (Web Audio API sintetis untuk *berhasil*, *duplikat*, dan *ditolak*), dengan indikator batas kecepatan `60 scan/menit per petugas`.
  - **Kartu Hasil Validasi Real-Time** (`ScanValidationCard`):
    - 4 status visual (*Siap*, *Check-In Berhasil*, *Duplikat / Sudah Dipindai* lengkap dengan waktu & petugas pemindai pertama, *Tiket Ditolak*).
    - Menampilkan metadata penolakan `409` terstruktur (`reason`: `wrong_event` lengkap dengan nama & jadwal event asli tiket, `order_not_paid` dengan status order termasuk `refund_needed`, `pending_refund`, `ticket_inactive`, `event_not_open`, `window_not_open`, `window_closed`) beserta nama pemegang, kategori, dan nomor kursi.
  - **Breakdown Check-In per Kategori Real-Time**:
    - Progress bar kehadiran (`scanned_count / sold_tickets`) per kategori lengkap dengan badge `tipe_kursi` & `deskripsi_gate`, update optimis instan saat check-in `200 OK`, tombol segarkan mandiri, serta auto-resync via `GET /api/scanner/events/[eventId]/summary` saat terjadi perbedaan total lintas petugas gate (*multi-scanner*).
  - **Tabel Rekap Check-In Live** (`LiveRecapTable`):
    - 2 tab (*Semua Rekap Event* & *Dipindai Saya*), pencarian server-side debounced `?q=`, paginasi (otomatis kembali ke halaman 1 tiap check-in baru), sinkronisasi paralel dengan `/summary`, dan tombol **Export CSV** *tab-aware* (`rekap-checkin-event-[id].csv` atau `rekap-scan-saya-event-[id].csv`).

---

## Daftar Route BFF API (`app/api/**`)

| Domain | Endpoint BFF | Method | Deskripsi |
| --- | --- | --- | --- |
| **Sesi & Profil** | `/api/session/login` | `POST` | Login internal & set cookie `httpOnly` `ovation_token` |
| | `/api/session/logout` | `POST` | Logout server-side & hapus cookie sesi |
| | `/api/profile` | `PUT` | Perbarui profil akun staf yang sedang login |
| | `/api/profile/password` | `PUT` | Ganti kata sandi & perbarui cookie JWT |
| **Event** | `/api/events` | `POST` | Buat event baru (`multipart/form-data` / JSON) |
| | `/api/events/[id]` | `PUT`, `DELETE` | Perbarui atau hapus event |
| **Kategori Tiket** | `/api/ticket-categories` | `GET`, `POST` | Daftar & tambah kategori tiket |
| | `/api/ticket-categories/[id]` | `PUT`, `DELETE` | Perbarui atau hapus kategori tiket |
| **Kursi** | `/api/seats` | `GET`, `DELETE` | Daftar kursi per event/kategori & hapus massal |
| | `/api/seats/[id]` | `DELETE` | Hapus satu kursi |
| | `/api/seats/generate` | `POST` | Generate kursi massal |
| | `/api/seats/unlock` | `POST` | Buka kunci kursi yang sedang terkunci |
| **Tempat Konser** | `/api/venues` | `GET`, `POST` | Daftar & tambah tempat konser |
| | `/api/venues/summary` | `GET` | Ringkasan KPI tempat konser |
| | `/api/venues/[id]` | `PUT`, `DELETE` | Perbarui atau hapus tempat konser |
| **Master Data** | `/api/venue-types` | `POST` | Tambah tipe tempat konser |
| | `/api/venue-types/[id]` | `PUT`, `DELETE` | Perbarui atau hapus tipe tempat konser |
| | `/api/genres` | `POST` | Tambah genre musik |
| | `/api/genres/[id]` | `PUT`, `DELETE` | Perbarui atau hapus genre musik |
| **Pesanan & Refund** | `/api/orders/[id]/cancel` | `POST` | Batalkan order berstatus `pending` |
| | `/api/payments/[id]` | `GET` | Detail order, pembayaran, tiket & auto-sync Midtrans |
| | `/api/payments/[id]/mark-refunded` | `PATCH` | Tandai pembayaran `needs_refund` telah direfund |
| | `/api/refunds` | `GET` | Daftar pengajuan refund |
| | `/api/refunds/[id]/approve` | `POST` | Setujui pengajuan refund |
| | `/api/refunds/[id]/reject` | `POST` | Tolak pengajuan refund |
| **Pengguna** | `/api/users` | `GET`, `POST` | Daftar pengguna berpaginasi/terfilter & tambah atomik |
| | `/api/users/summary` | `GET` | Ringkasan KPI pengguna |
| | `/api/users/[id]` | `PUT`, `DELETE` | Edit pengguna/role/reset password & hapus (SuperAdmin) |
| **Scanner & Gate** | `/api/scanner/events` | `GET` | Daftar event tertugas / semua event (Admin Override) |
| | `/api/scanner/check-in` | `POST` | Validasi & check-in QR tiket (`200` / `409` terstruktur / `429`) |
| | `/api/scanner/scanned-tickets` | `GET` | Riwayat scan pribadi (`?event_id=`, `?q=`, `?format=csv`) |
| | `/api/scanner/events/[eventId]/summary` | `GET` | Ringkasan gate 1-query (event, breakdown kategori, scan saya) |
| | `/api/scanner/events/[eventId]/scanned` | `GET` | Rekap check-in seluruh event (`?q=`, `?format=csv`) |
| | `/api/scanner/events/[eventId]/assignments` | `GET`, `POST` | Daftar & tugaskan petugas scanner ke event |
| | `/api/scanner/events/[eventId]/assignments/[scannerId]` | `DELETE` | Cabut penugasan petugas scanner dari event |

---

## Struktur Direktori

```text
web-tiket-konser/
├── app/
│   ├── layout.tsx                  # Root layout (Inter, Poppins, metadata)
│   ├── globals.css                 # Konfigurasi Tailwind CSS v4 & animasi scan laser
│   ├── login/page.tsx              # Halaman login portal internal
│   ├── admin/                      # Modul Backoffice Admin & SuperAdmin
│   │   ├── layout.tsx              # Guard sesi Admin/SuperAdmin + AdminShell
│   │   ├── dashboard/page.tsx
│   │   ├── events/                 # List, new, [id] detail operasional, [id]/edit
│   │   ├── venues/page.tsx
│   │   ├── master-data/page.tsx
│   │   ├── orders/page.tsx
│   │   ├── users/page.tsx
│   │   └── profile/page.tsx
│   ├── scanner/                    # Portal Khusus Gate Check-In
│   │   ├── layout.tsx              # Guard sesi Internal + ScannerShell
│   │   └── events/                 # Pilih Event (page.tsx) & Live Gate ([id]/page.tsx)
│   └── api/                        # 35 Route BFF Proxy ke Express REST API
├── components/
│   ├── auth/                       # Form login & tombol logout
│   ├── admin/                      # Shell, Sidebar, Topbar, Toast & fitur tiap modul
│   └── scanner/                    # Shell Scanner, Profil Modal, Pilih Event & Live Gate
├── lib/                            # Auth, BFF helper, server loaders, validator, format WIB, audio beep
├── proxy.ts                        # Next.js 16 proxy guard untuk /admin/* dan /scanner/*
├── next.config.ts                  # Cache Components, Partial Prefetching, Redirects, Turbopack
└── .env.example                    # Contoh konfigurasi environment
```

---

## Prasyarat & Instalasi

### Prasyarat
- **Node.js** `>= 20` dan **npm**
- Server **Express REST API** Ovation berjalan (default pada `http://localhost:5000`)

### 1. Pasang Dependensi
```bash
npm install
```

### 2. Konfigurasi Environment
Salin `.env.example` menjadi `.env.local`:
```bash
# macOS / Linux / Git Bash
cp .env.example .env.local
```
```powershell
# Windows PowerShell
Copy-Item .env.example .env.local
```

Isi variabel di `.env.local`:
```env
API_BASE_URL=http://localhost:5000
```
> `API_BASE_URL` dibaca di sisi server Next.js (`lib/auth.ts`). Jika tidak diisi, fallback ke `NEXT_PUBLIC_API_URL` lalu `http://localhost:5000`.

### 3. Jalankan Aplikasi
```bash
# Mode pengembangan (Turbopack)
npm run dev

# Verifikasi tipe TypeScript
npx tsc --noEmit

# Linting ESLint (Next.js 16 + React 19 strict hooks)
npm run lint

# Build produksi & jalankan server produksi
npm run build
npm run start
```

Buka [http://localhost:3000](http://localhost:3000) di browser (otomatis diarahkan ke `/login`).

> **Catatan Kamera Live QR**: Browser mewajibkan **HTTPS** atau **`localhost`** untuk mengizinkan akses `navigator.mediaDevices.getUserMedia()`. Pada perangkat tanpa kamera atau jaringan non-HTTPS, petugas tetap dapat menggunakan **Mode USB Barcode/QR Scanner** atau **Input Manual**.
