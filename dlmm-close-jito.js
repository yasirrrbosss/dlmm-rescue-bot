/**
node dlmm-close-jito.js <POOL_ADDRESS> [POSITION_ADDRESS]
 */

const {
  Connection, Keypair, PublicKey, Transaction, SystemProgram, LAMPORTS_PER_SOL,
} = require("@solana/web3.js");
const DLMM = require("@meteora-ag/dlmm");
const bs58 = require("bs58").default;
const BN = require("bn.js");
try { require("dotenv").config(); } catch (_) {}

const WSOL_MINT = "So11111111111111111111111111111111111111112";

const CONFIG = {
  RPC_URL: process.env.RPC_URL || "https://api.mainnet-beta.solana.com",
  OWNER_PRIVATE_KEY: process.env.OWNER_PRIVATE_KEY || "",
  FEE_PAYER_PRIVATE_KEY: process.env.FEE_PAYER_PRIVATE_KEY || "",
  DEST_WALLET: process.env.DEST_WALLET || "",
  JITO_BLOCK_ENGINE: "https://mainnet.block-engine.jito.wtf/api/v1/bundles",
  JITO_TIP_LAMPORTS: Math.round(parseFloat(process.env.JITO_TIP_SOL || "0.01") * LAMPORTS_PER_SOL),
  SAFETY_BUFFER_LAMPORTS: Math.round(parseFloat(process.env.SAFETY_BUFFER_SOL || "0.002") * LAMPORTS_PER_SOL),
};

const JITO_TIP_ACCOUNTS = [
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
  "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
  "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
  "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
  "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
];

async function fetchTipAccounts() {
  try {
    const res = await fetch(CONFIG.JITO_BLOCK_ENGINE.replace("/bundles", "/getTipAccounts"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTipAccounts", params: [] }),
    });
    const json = await res.json();
    if (Array.isArray(json?.result) && json.result.length) return json.result;
  } catch (_) {}
  console.warn("⚠️  getTipAccounts gagal, pakai daftar hardcoded.");
  return JITO_TIP_ACCOUNTS;
}

function loadKeypair(secret, label) {
  try {
    const s = secret.trim();
    if (s.startsWith("[")) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s)));
    return Keypair.fromSecretKey(bs58.decode(s));
  } catch (e) { throw new Error(`Private key tidak valid (${label}): ${e.message}`); }
}
function tipAccount(list) {
  return new PublicKey(list[Math.floor(Math.random() * list.length)]);
}
async function sendBundle(b58Txs) {
  const res = await fetch(CONFIG.JITO_BLOCK_ENGINE, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendBundle", params: [b58Txs] }),
  });
  const json = await res.json();
  if (json.error) throw new Error("Jito error: " + JSON.stringify(json.error));
  return json.result;
}
async function pollBundle(bundleId) {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(CONFIG.JITO_BLOCK_ENGINE, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBundleStatuses", params: [[bundleId]] }),
    });
    const json = await res.json();
    const st = json?.result?.value?.[0];
    if (st) {
      console.log(`  status: ${st.confirmation_status} (slot ${st.slot ?? "-"})`);
      if (st.confirmation_status === "confirmed" || st.confirmation_status === "finalized") return st;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Bundle tidak ter-confirm dalam waktu polling.");
}

(async () => {
  const POOL_ADDRESS = process.argv[2];
  const POSITION_ADDRESS = process.argv[3] || null;
  if (!POOL_ADDRESS) { console.error("Usage: node dlmm-close-jito.js <POOL_ADDRESS> [POSITION_ADDRESS]"); process.exit(1); }
  if (!CONFIG.OWNER_PRIVATE_KEY || !CONFIG.FEE_PAYER_PRIVATE_KEY || !CONFIG.DEST_WALLET)
    throw new Error("Lengkapi OWNER_PRIVATE_KEY, FEE_PAYER_PRIVATE_KEY, DEST_WALLET di .env");

  let poolPk; try { poolPk = new PublicKey(POOL_ADDRESS); } catch { throw new Error("POOL_ADDRESS tidak valid"); }

  const conn = new Connection(CONFIG.RPC_URL, "confirmed");
  const owner = loadKeypair(CONFIG.OWNER_PRIVATE_KEY, "OWNER");
  const feePayer = loadKeypair(CONFIG.FEE_PAYER_PRIVATE_KEY, "FEE_PAYER");
  const dest = new PublicKey(CONFIG.DEST_WALLET);

  console.log("Pool     :", poolPk.toBase58());
  console.log("Owner    :", owner.publicKey.toBase58());
  console.log("FeePayer :", feePayer.publicKey.toBase58());
  console.log("Dest     :", dest.toBase58());
  console.log("Jito tip :", CONFIG.JITO_TIP_LAMPORTS / LAMPORTS_PER_SOL, "SOL");

  const dlmm = await DLMM.create(conn, poolPk);
  const xMint = dlmm.tokenX.publicKey.toBase58();
  const yMint = dlmm.tokenY.publicKey.toBase58();
  const solIsX = xMint === WSOL_MINT;
  const solIsY = yMint === WSOL_MINT;
  if (!solIsX && !solIsY) throw new Error("Pool ini bukan pasangan SOL (WSOL). Script ini khusus quote SOL.");
  console.log("Sisi SOL :", solIsX ? "tokenX" : "tokenY");

  const { userPositions } = await dlmm.getPositionsByUserAndLbPair(owner.publicKey);
  if (!userPositions.length) throw new Error("Tidak ada posisi untuk owner di pool ini.");
  let positions = userPositions;
  if (POSITION_ADDRESS) {
    positions = userPositions.filter((p) => p.publicKey.toBase58() === POSITION_ADDRESS);
    if (!positions.length) throw new Error("POSITION_ADDRESS tidak ditemukan.");
  }
  console.log(`Posisi diproses: ${positions.length}`);

  let projectedSol = new BN(0);
  const closeIxs = [];
  for (const pos of positions) {
    const d = pos.positionData;
    const liqSol = new BN(solIsX ? d.totalXAmount.split(".")[0] : d.totalYAmount.split(".")[0]);
    const feeSol = solIsX ? d.feeX : d.feeY; // BN
    projectedSol = projectedSol.add(liqSol).add(new BN(feeSol.toString()));
    console.log(`  ${pos.publicKey.toBase58()}: liqSOL=${liqSol.toString()} feeSOL=${feeSol.toString()}`);

    const removeTxs = await dlmm.removeLiquidity({
      user: owner.publicKey,
      position: pos.publicKey,
      fromBinId: d.lowerBinId,
      toBinId: d.upperBinId,
      bps: new BN(10_000),
      shouldClaimAndClose: true,
    });
    const arr = Array.isArray(removeTxs) ? removeTxs : [removeTxs];
    for (const t of arr) closeIxs.push(...t.instructions);
  }

  const ownerBalNow = await conn.getBalance(owner.publicKey, "confirmed");
  const projectedTotal = new BN(ownerBalNow).add(projectedSol);
  const sweepAmount = projectedTotal.sub(new BN(CONFIG.SAFETY_BUFFER_LAMPORTS));
  if (sweepAmount.lten(0)) throw new Error("Sweep amount <= 0; periksa proyeksi/buffer.");

  console.log(`Saldo owner sekarang : ${ownerBalNow / LAMPORTS_PER_SOL} SOL`);
  console.log(`Proyeksi dari close  : ${projectedSol.toNumber() / LAMPORTS_PER_SOL} SOL`);
  console.log(`Sweep ke DEST        : ${sweepAmount.toNumber() / LAMPORTS_PER_SOL} SOL (buffer ${CONFIG.SAFETY_BUFFER_LAMPORTS / LAMPORTS_PER_SOL})`);

  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  const tipList = await fetchTipAccounts();
  const chosenTip = tipAccount(tipList);
  console.log("Tip account :", chosenTip.toBase58());

  // TX1: remove + close (authority owner, fee feePayer)
  const tx1 = new Transaction();
  tx1.add(...closeIxs);
  tx1.feePayer = feePayer.publicKey;
  tx1.recentBlockhash = blockhash;
  tx1.partialSign(owner);
  tx1.partialSign(feePayer);

  // TX2: sweep SOL owner -> dest + Jito tip (tip dari feePayer)
  const tx2 = new Transaction();
  tx2.add(
    SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: dest, lamports: BigInt(sweepAmount.toString()) }),
    SystemProgram.transfer({ fromPubkey: feePayer.publicKey, toPubkey: chosenTip, lamports: CONFIG.JITO_TIP_LAMPORTS })
  );
  tx2.feePayer = feePayer.publicKey;
  tx2.recentBlockhash = blockhash;
  tx2.partialSign(owner);
  tx2.partialSign(feePayer);

  const b58 = [bs58.encode(tx1.serialize()), bs58.encode(tx2.serialize())];
  console.log("Mengirim bundle ke Jito…");
  const bundleId = await sendBundle(b58);
  console.log("Bundle ID:", bundleId);
  const status = await pollBundle(bundleId);
  console.log("✅ Selesai:", JSON.stringify(status));

  const after = await conn.getBalance(owner.publicKey, "confirmed");
  console.log("Saldo owner setelah:", after / LAMPORTS_PER_SOL, "SOL (sisa = buffer + selisih unwrap)");
})().catch((e) => { console.error("❌ ERROR:", e.message); process.exit(1); });