// Experimento 4.3 — custo e latência numa rede pública (Sepolia) e no Anvil como referência.
// As mesmas quatro variantes do 4.1 (biblioteca+viem, biblioteca+web3, viem e web3 diretos), sequenciais, em ordem rotativa.
// Uma sessão por execução: NETWORK=sepolia|anvil, SESSAO=manha|tarde|noite (rótulo; padrão pela hora local).
// Sepolia lê do .env (nunca versionado): AVAL_PRIVATE_KEY (carteira só de teste) e RPC_SEPOLIA.
// Cada variante usa uma conta própria (o nonce em memória da biblioteca não pode concorrer com outro remetente):
// a variante 0 usa a chave do .env; as outras três são derivadas dela de forma determinística e recebem saldo dela.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { concat, createPublicClient, createWalletClient, encodeDeployData, formatEther, http, keccak256, toHex, type Chain, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { ANVIL_KEYS, startAnvil } from '../lib/anvil.ts';
import { abi, bytecode, makeVariants, OPS, type Op } from '../4.1-overhead/variants.ts';

const env = new URL('../.env', import.meta.url);
if (existsSync(env)) process.loadEnvFile(env);

const NETWORK = process.env.NETWORK ?? 'sepolia';
const N: Record<Op, number> = { read: Number(process.env.READS ?? 50), write: Number(process.env.WRITES ?? 20), deploy: Number(process.env.DEPLOYS ?? 3) };
const WARMUP = Number(process.env.WARMUP ?? 2);
// Mesmo intervalo nos quatro lados e nas duas redes; 500 ms não sobrecarrega o RPC público e dá resolução suficiente frente a blocos de 12 s.
const POLL_MS = Number(process.env.POLL_MS ?? 500);
const TIMEOUT_MS = 180_000;
const HOUR = new Date().getHours();
const SESSAO = process.env.SESSAO ?? (HOUR < 12 ? 'manha' : HOUR < 18 ? 'tarde' : 'noite');
const PHASES = ['validate', 'call', 'estimate', 'fee', 'nonce', 'submit', 'receipt', 'normalize'] as const;
// Teto por increment (medido: 27 617). O deploy é estimado na própria rede: varia muito com as regras de gas de cada uma.
const WRITE_GAS = 40_000n;
// Piso do preço na reserva de saldo: o web3 v1 paga gorjeta fixa de 2,5 gwei, mesmo com a taxa base perto de zero.
const PRICE_FLOOR = 4_000_000_000n;

const quantile = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.ceil(pos)] - s[lo]) * (pos - lo);
};
const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : '');

/** Custo e gas do recibo devolvido por qualquer variante (biblioteca, viem ou web3). */
function receiptOf(result: any): { gasUsed?: bigint; costWei?: bigint; block?: bigint } {
  const r = result?.receipt ?? result;
  if (!r || r.gasUsed === undefined) return {};
  const gasUsed = BigInt(r.gasUsed);
  const costWei = r.costWei !== undefined ? BigInt(r.costWei) : gasUsed * BigInt(r.effectiveGasPrice ?? 0);
  return { gasUsed, costWei, block: r.blockNumber !== undefined ? BigInt(r.blockNumber) : undefined };
}

async function network(): Promise<{ rpc: string; chain: Chain; keys: Hex[]; stop: () => Promise<void> }> {
  if (NETWORK === 'anvil') {
    // Mesmo chainId da Sepolia: o Anvil escolhe por ele as regras de gas, e o custo fica comparável.
    const a = await startAnvil(['--chain-id', String(sepolia.id)]);
    return { rpc: a.rpc, chain: sepolia, keys: [...ANVIL_KEYS], stop: () => a.stop() };
  }
  if (NETWORK !== 'sepolia') throw new Error(`NETWORK desconhecida: ${NETWORK}`);
  // A MetaMask exporta a chave sem 0x.
  const key = process.env.AVAL_PRIVATE_KEY?.trim().replace(/^(?!0x)/, '0x') as Hex | undefined;
  const rpc = process.env.RPC_SEPOLIA;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error('defina AVAL_PRIVATE_KEY (64 hex, com ou sem 0x) no .env da pasta de avaliação');
  if (!rpc) throw new Error('defina RPC_SEPOLIA no .env da pasta de avaliação');
  const derived = [1, 2, 3].map((i) => keccak256(concat([key, toHex(i, { size: 32 })])));
  return { rpc, chain: sepolia, keys: [key, ...derived], stop: async () => {} };
}

async function main() {
  const net = await network();
  const pub = createPublicClient({ chain: net.chain, transport: http(net.rpc) });
  const accounts = net.keys.map((k) => privateKeyToAccount(k));
  try {
    const chainId = await pub.getChainId();
    if (chainId !== net.chain.id) throw new Error(`RPC respondeu chainId ${chainId}, esperado ${net.chain.id}`);

    // Saldo: cada variante precisa cobrir o gas da sessão ao dobro do preço máximo atual (ou ao piso); a principal ainda financia as outras.
    const { maxFeePerGas } = await pub.estimateFeesPerGas();
    const price = maxFeePerGas * 2n > PRICE_FLOOR ? maxFeePerGas * 2n : PRICE_FLOOR;
    const deployGas = await pub.estimateGas({ account: accounts[0].address, data: encodeDeployData({ abi, bytecode, args: [0n] }) });
    const need = ((BigInt(N.write + WARMUP) * WRITE_GAS + BigInt(N.deploy + WARMUP) * deployGas) * 12n / 10n) * price;
    const balances = await Promise.all(accounts.map((a) => pub.getBalance({ address: a.address })));
    const missing = balances.slice(1).map((b) => (b < need ? need - b : 0n));
    const mainNeed = need + missing.reduce((a, b) => a + b, 0n) + (3n * 21_000n + deployGas * 12n / 10n) * price;
    console.log(`rede ${NETWORK} (chainId ${chainId}), sessão ${SESSAO}, maxFeePerGas ${Number(maxFeePerGas) / 1e9} gwei`);
    console.log(`por variante ${formatEther(need)} ETH; conta principal tem ${formatEther(balances[0])} e precisa de ${formatEther(mainNeed)}`);
    if (balances[0] < mainNeed) throw new Error('saldo insuficiente na conta principal para esta sessão; espere o gas baixar ou adicione saldo');

    const wallet = createWalletClient({ account: accounts[0], chain: net.chain, transport: http(net.rpc) });
    for (let i = 1; i < accounts.length; i++) {
      if (missing[i - 1] === 0n) continue;
      const hash = await wallet.sendTransaction({ to: accounts[i].address, value: missing[i - 1] });
      await pub.waitForTransactionReceipt({ hash, pollingInterval: POLL_MS, timeout: TIMEOUT_MS });
      console.log(`conta ${i} recebeu ${formatEther(missing[i - 1])} ETH`);
    }

    // Contrato medido, implantado fora da medição.
    const setupHash = await wallet.deployContract({ abi, bytecode, args: [0n] });
    const setup = await pub.waitForTransactionReceipt({ hash: setupHash, pollingInterval: POLL_MS, timeout: TIMEOUT_MS });
    const address = setup.contractAddress!;
    const firstBlock = setup.blockNumber;

    const variants = makeVariants(() => net.rpc, address, { keys: net.keys, chain: net.chain, pollMs: POLL_MS, timeoutMs: TIMEOUT_MS });
    const rows = [['network', 'session', 'variant', 'adapter', 'layer', 'op', 'i', 'totalMs', 'ok', 'gasUsed', 'costWei', 'block', 'error', ...PHASES].join(',')];
    const samples = new Map<string, number[]>();
    const costs = new Map<string, bigint[]>();
    let writesOk = 0;
    let failures = 0;
    const started = Date.now();
    for (const op of OPS) {
      for (let i = -WARMUP; i < N[op]; i++) {
        for (let k = 0; k < variants.length; k++) {
          const v = variants[(k + i + WARMUP) % variants.length];
          const t0 = performance.now();
          let result: unknown;
          let error = '';
          try { result = await v.run[op](); } catch (e: any) { error = String(e?.kind ?? e?.name ?? 'erro') + ': ' + String(e?.reason ?? e?.shortMessage ?? e?.message).slice(0, 120); }
          const ms = performance.now() - t0;
          if (op === 'write' && !error) writesOk++;
          if (error) { failures++; console.warn(`falha ${v.name} ${op} #${i}: ${error}`); }
          if (i < 0) continue;
          const rc = receiptOf(result);
          const ev = v.last?.();
          rows.push([NETWORK, SESSAO, v.name, v.adapter, v.layer, op, i, fmt(ms), error ? 0 : 1, rc.gasUsed ?? '', rc.costWei ?? '', rc.block ?? '',
            error.replace(/[\r\n,"]/g, ' '), ...PHASES.map((p) => (ev && !error ? fmt(ev.phases[p] ?? 0) : ''))].join(','));
          if (error) continue;
          const key = `${v.name}|${op}`;
          samples.set(key, [...(samples.get(key) ?? []), ms]);
          if (rc.costWei !== undefined) costs.set(key, [...(costs.get(key) ?? []), rc.costWei]);
        }
      }
      console.log(`${op}: concluído (${Math.round((Date.now() - started) / 1000)} s)`);
    }

    const counter = await pub.readContract({ address, abi, functionName: 'counter' });
    const lastBlock = await pub.getBlockNumber();

    const header = ['network', 'session', 'variant', 'op', 'n', 'mediana_ms', 'p95_ms', 'min_ms', 'max_ms', 'custo_medio_wei'];
    const summary = [header.join(',')];
    for (const v of variants) {
      for (const op of OPS) {
        const xs = samples.get(`${v.name}|${op}`) ?? [];
        const cs = costs.get(`${v.name}|${op}`) ?? [];
        const avg = cs.length ? cs.reduce((a, b) => a + b, 0n) / BigInt(cs.length) : '';
        summary.push([NETWORK, SESSAO, v.name, op, xs.length, fmt(quantile(xs, 0.5)), fmt(quantile(xs, 0.95)), fmt(Math.min(...xs)), fmt(Math.max(...xs)), avg].join(','));
      }
    }

    const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${NETWORK}-${SESSAO}`;
    const dir = new URL('./results/', import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL(`raw-${stamp}.csv`, dir), rows.join('\n') + '\n');
    writeFileSync(new URL(`summary-${stamp}.csv`, dir), summary.join('\n') + '\n');
    // Sem chave nem URL do RPC (a URL costuma levar a chave de API do provedor).
    writeFileSync(new URL(`meta-${stamp}.json`, dir), JSON.stringify({
      date: new Date().toISOString(), network: NETWORK, chainId, session: SESSAO, node: process.version, os: `${platform()} ${release()}`,
      cpu: cpus()[0]?.model, n: N, warmup: WARMUP, pollMs: POLL_MS, timeoutMs: TIMEOUT_MS, maxFeePerGasAtStart: maxFeePerGas.toString(), deployGasEstimate: deployGas.toString(),
      contract: address, accounts: accounts.map((a) => a.address), blocks: [firstBlock.toString(), lastBlock.toString()],
      durationS: Math.round((Date.now() - started) / 1000), writesOk, counter: String(counter), failures,
    }, null, 2) + '\n');

    console.table(summary.slice(1).map((l) => Object.fromEntries(header.map((h, j) => [h, l.split(',')[j]]))));
    console.log(`transações confirmadas ${writesOk}, contador ${counter}, falhas ${failures}`);
    console.log(`resultados em 4.3-multirede/results/*-${stamp}.*`);
  } finally {
    await net.stop();
  }
}

await main();
