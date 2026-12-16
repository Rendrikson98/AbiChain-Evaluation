// Experimento 4.1 — overhead da camada.
// Mesmas operações (leitura, transação, deploy) com a biblioteca e com viem e web3 v1 diretos,
// sequenciais, no mesmo Anvil. Grava os tempos brutos e um resumo em results/.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { createChain } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';
import { ANVIL_KEYS, startAnvil } from '../lib/anvil.ts';
import { abi, bytecode, makeVariants, OPS, POLL_MS } from './variants.ts';

const N = { read: Number(process.env.READS ?? 200), write: Number(process.env.WRITES ?? 100), deploy: Number(process.env.DEPLOYS ?? 20) };
const WARMUP = Number(process.env.WARMUP ?? 5);
const PHASES = ['validate', 'call', 'estimate', 'fee', 'nonce', 'submit', 'receipt', 'normalize'] as const;
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.ceil(pos)] - s[lo]) * (pos - lo);
};
const fmt = (x: number) => x.toFixed(3);

async function main() {
  const anvil = await startAnvil();
  try {
    const setup = createChain({ networks: { local: { adapter: viemAdapter({ rpc: anvil.rpc, privateKey: ANVIL_KEYS[0] }) } } });
    const { address } = await setup.deploy({ abi, bytecode, args: [0n] }, 'local');

    const variants = makeVariants(() => anvil.rpc, address);

    const rows: string[] = [['variant', 'adapter', 'layer', 'op', 'i', 'totalMs', ...PHASES].join(',')];
    const samples = new Map<string, number[]>();
    let writes = 0;

    for (const op of OPS) {
      for (let i = -WARMUP; i < N[op]; i++) {
        // Ordem rotativa entre as variantes, para a deriva do Anvil não favorecer nenhuma.
        for (let k = 0; k < variants.length; k++) {
          const v = variants[(k + i + WARMUP) % variants.length];
          const t0 = performance.now();
          await v.run[op]();
          const ms = performance.now() - t0;
          if (op === 'write') writes++;
          if (i < 0) continue;
          const ev = v.last?.();
          rows.push([v.name, v.adapter, v.layer, op, i, fmt(ms), ...PHASES.map((p) => (ev ? fmt(ev.phases[p] ?? 0) : ''))].join(','));
          const key = `${v.adapter}|${op}|${v.layer}`;
          samples.set(key, [...(samples.get(key) ?? []), ms]);
        }
      }
    }

    // Checagem: todas as transações medidas foram de fato mineradas.
    const counter = await setup.contract(abi, { local: address }).on('local').counter();
    assert.equal(counter, BigInt(writes), `counter=${counter}, esperado ${writes}`);

    const summary = [['adapter', 'op', 'direto_mediana_ms', 'direto_p95_ms', 'biblioteca_mediana_ms', 'biblioteca_p95_ms', 'overhead_mediana_ms', 'overhead_pct'].join(',')];
    for (const adapter of ['viem', 'web3']) {
      for (const op of OPS) {
        const d = samples.get(`${adapter}|${op}|direto`)!;
        const b = samples.get(`${adapter}|${op}|biblioteca`)!;
        const dm = quantile(d, 0.5);
        const bm = quantile(b, 0.5);
        summary.push([adapter, op, fmt(dm), fmt(quantile(d, 0.95)), fmt(bm), fmt(quantile(b, 0.95)), fmt(bm - dm), ((bm / dm - 1) * 100).toFixed(1)].join(','));
      }
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dir = new URL('./results/', import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL(`raw-${stamp}.csv`, dir), rows.join('\n') + '\n');
    writeFileSync(new URL(`summary-${stamp}.csv`, dir), summary.join('\n') + '\n');
    writeFileSync(new URL(`meta-${stamp}.json`, dir), JSON.stringify({
      date: new Date().toISOString(), node: process.version, os: `${platform()} ${release()}`, cpu: cpus()[0]?.model,
      n: N, warmup: WARMUP, pollMs: POLL_MS, writesMined: writes,
    }, null, 2) + '\n');

    console.table(summary.slice(1).map((l) => Object.fromEntries(summary[0].split(',').map((h, j) => [h, l.split(',')[j]]))));
    console.log(`resultados em 4.1-overhead/results/*-${stamp}.*`);
  } finally {
    await anvil.stop();
  }
}

await main();
