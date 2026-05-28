<div align="center">

# ⚡ DLMM Rescue

**Close posisi DLMM Meteora & tarik semua SOL ke wallet baru — dalam satu atomic Jito bundle.**

`atomic` · `fee payer terpisah` · `auto-detect posisi`

</div>

---

## ✨ Apa ini?

Tutup posisi liquidity di Meteora DLMM, lalu kirim seluruh SOL-nya ke wallet lain —
semua dalam **satu bundle Jito** yang all-or-nothing. Fee dibayar wallet terpisah,
jadi SOL owner bisa disapu habis.

| | |
|---|---|
| 🔒 **Atomic** | Close & sweep jadi/batal bareng. Tidak ada setengah jalan. |
| 💸 **Fee payer terpisah** | Fee + tip dari wallet khusus, bukan wallet owner. |
| 🎯 **Auto-detect** | Cukup kasih pool address — posisi terdeteksi sendiri. |
| 🪙 **SOL-only** | Pool meme/SOL: hanya SOL disapu, token dibiarkan. |

---

## 🔄 Cara kerja

```
  pool address  ──▶  deteksi posisi  ──▶  hitung proyeksi SOL
                                                  │
                          ┌───────────────────────┴───────────┐
                          │           JITO BUNDLE              │
                          │  TX1  remove + claim + close       │
                          │  TX2  SOL → wallet baru  + tip     │
                          └───────────────────────┬───────────┘
                                                  │
                              ✅ confirmed  ·  ❌ batal total
```

Fee payer bayar semua biaya di kedua TX. Owner hanya menandatangani sebagai authority.

---

## 🚀 Mulai

```bash
git clone <repo-url> && cd <repo-folder>
npm install
cp .env.example .env      # lalu isi
```

**`.env`:**

```ini
RPC_URL=https://mainnet.helius-rpc.com/?api-key=KEY   # RPC pribadi wajib
OWNER_PRIVATE_KEY=...      # pemilik posisi (base58 / [1,2,3,...])
FEE_PAYER_PRIVATE_KEY=...  # wallet khusus bayar fee + tip
DEST_WALLET=...            # address tujuan SOL (bukan private key)

JITO_TIP_SOL=0.01          # opsional
SAFETY_BUFFER_SOL=0.002    # opsional
```

**Jalankan:**

```bash
node dlmm-close-jito.js <POOL_ADDRESS>                    # semua posisi
node dlmm-close-jito.js <POOL_ADDRESS> <POSITION_ADDRESS> # satu posisi
```

Sisa SOL nyangkut di owner? Sapu dengan:

```bash
node sweep-owner.js
```

> 💡 Sebelum bundle terkirim, script mencetak `liqSOL`, `Sweep ke DEST`, dan `Tip account`.
> Cek `liqSOL` mendekati likuiditas posisimu sebelum lanjut.

---

## 🔐 Keamanan

- `.env` **tidak boleh** ke GitHub — sudah diblok `.gitignore`. Cek `git status` sebelum push.
- Pernah ter-commit? Anggap key **bocor**, pindahkan dana & ganti wallet.
- Verifikasi `DEST_WALLET` dua kali. Transfer SOL tidak bisa dibatalkan.
- Uji nilai kecil dulu.

---

## 📋 Requirements

Node.js 18+ · RPC pribadi (Helius/Triton/QuickNode) · fee payer dengan ~0.02+ SOL

<sub>Dibangun dengan `@solana/web3.js` · `@meteora-ag/dlmm` · `bs58` · `bn.js` · `dotenv`</sub>

---

<div align="center">
<sub>⚠️ Berinteraksi dengan dana on-chain. Pakai dengan risiko sendiri.</sub>
</div>