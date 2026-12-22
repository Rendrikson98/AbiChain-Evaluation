// Experimento 4.1 — overhead da camada.
// Mesmas operações (leitura, transação, deploy) com a biblioteca e com viem e web3 v1 diretos,
// sequenciais, no mesmo Anvil. Repete em RUNS rodadas, cada uma com um Anvil novo.
// NO_FILL=1 ou --sem-fill: todas as variantes passam por um proxy que recusa eth_fillTransaction, como muitos nós públicos.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { createChain } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';
import { ANVIL_KEYS, startAnvil } from '../lib/anvil.ts';
import { startRpcCounter } from '../lib/rpc-counter.ts';
import { abi, bytecode, makeVariants, OPS, POLL_MS, type Op } from './variants.ts';

const N = { read: Number(process.env.READS ?? 200), write: Number(process.env.WRITES ?? 100), deploy: Number(process.env.DEPLOYS ?? 20) };
const WARMUP = Number(process.env.WARMUP ?? 5);
const RUNS = Number(process.env.RUNS ?? 5);
const NO_FILL = process.env.NO_FILL === '1' || process.argv.includes('--sem-fill');
const MODE = NO_FILL ? 'sem-fill' : 'anvil';
const PHASES = ['validate', 'call', 'estimate', 'fee', 'nonce', 'submit', 'receipt', 'normalize'] as const;
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.ceil(pos)] - s[lo]) * (pos - lo);
};
const median = (xs: number[]) => quantile(xs, 0.5);
const fmt = (x: number) => x.toFixed(3);

/** Uma rodada completa num Anvil novo; devolve as linhas brutas e as amostras por adaptador|op|camada. */
async function runOnce(run: number) {
  const anvil = await startAnvil();
  const proxy = NO_FILL ? await startRpcCounter(anvil.rpc, { reject: ['eth_fillTransaction'] }) : undefined;
  try {
    const setup = createChain({ networks: { local: { adapter: viemAdapter({ rpc: anvil.rpc, privateKey: ANVIL_KEYS[0] }) } } });
    const { address } = await setup.deploy({ abi, bytecode, args: [0n] }, 'local');
    const variants = makeVariants((name) => proxy?.url(name) ?? anvil.rpc, address);

    const rows: string[] = [];
    const samples = new Map<string, number[]>();
    let writes = 0;
    for (const op of OPS) {
      for (let i = -WARMUP; i < N[op as Op]; i++) {
        // Ordem rotativa entre as variantes, para a deriva do Anvil não favorecer nenhuma.
        for (let k = 0; k < variants.length; k++) {
          const v = variants[(k + i + WARMUP) % variants.length];
          const t0 = performance.now();
          await v.run[op]();
          const ms = performance.now() - t0;
          if (op === 'write') writes++;
          if (i < 0) continue;
          const ev = v.last?.();
          rows.push([run, v.name, v.adapter, v.layer, op, i, fmt(ms), ...PHASES.map((p) => (ev ? fmt(ev.phases[p] ?? 0) : ''))].join(','));
          const key = `${v.adapter}|${op}|${v.layer}`;
          samples.set(key, [...(samples.get(key) ?? []), ms]);
        }
      }
    }

    // Checagem: todas as transações medidas foram de fato mineradas.
    const counter = await setup.contract(abi, { local: address }).on('local').counter();
    assert.equal(counter, BigInt(writes), `counter=${counter}, esperado ${writes}`);
    return { rows, samples, writes };
  } finally {
    await proxy?.stop();
    await anvil.stop();
  }
}

async function main() {
  const rows = [['run', 'variant', 'adapter', 'layer', 'op', 'i', 'totalMs', ...PHASES].join(',')];
  const perRun: Map<string, number[]>[] = [];
  let writesMined = 0;
  for (let r = 0; r < RUNS; r++) {
    const res = await runOnce(r);
    rows.push(...res.rows);
    perRun.push(res.samples);
    writesMined += res.writes;
    console.log(`rodada ${r + 1}/${RUNS} concluída`);
  }

  // Estatística por rodada (mediana e p95), resumida entre rodadas: mediana das medianas e faixa mín–máx.
  const runStat = (key: string, q: number) => perRun.map((s) => quantile(s.get(key)!, q));
  const header = ['adapter', 'op', 'direto_mediana_ms', 'direto_p95_ms', 'biblioteca_mediana_ms', 'biblioteca_p95_ms',
    'overhead_mediana_ms', 'overhead_min_ms', 'overhead_max_ms', 'overhead_pct'];
  const summary = [header.join(',')];
  for (const adapter of ['viem', 'web3']) {
    for (const op of OPS) {
      const d = runStat(`${adapter}|${op}|direto`, 0.5);
      const b = runStat(`${adapter}|${op}|biblioteca`, 0.5);
      const diff = b.map((x, i) => x - d[i]);
      summary.push([adapter, op, fmt(median(d)), fmt(median(runStat(`${adapter}|${op}|direto`, 0.95))), fmt(median(b)),
        fmt(median(runStat(`${adapter}|${op}|biblioteca`, 0.95))), fmt(median(diff)), fmt(Math.min(...diff)), fmt(Math.max(...diff)),
        ((median(b) / median(d) - 1) * 100).toFixed(1)].join(','));
    }
  }

  const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${MODE}`;
  const dir = new URL('./results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`raw-${stamp}.csv`, dir), rows.join('\n') + '\n');
  writeFileSync(new URL(`summary-${stamp}.csv`, dir), summary.join('\n') + '\n');
  writeFileSync(new URL(`meta-${stamp}.json`, dir), JSON.stringify({
    date: new Date().toISOString(), node: process.version, os: `${platform()} ${release()}`, cpu: cpus()[0]?.model,
    mode: MODE, runs: RUNS, n: N, warmup: WARMUP, pollMs: POLL_MS, writesMined,
  }, null, 2) + '\n');

  console.table(summary.slice(1).map((l) => Object.fromEntries(header.map((h, j) => [h, l.split(',')[j]]))));
  console.log(`resultados em 4.1-overhead/results/*-${stamp}.*`);
}

await main();
