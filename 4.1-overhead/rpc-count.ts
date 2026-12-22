// Experimento 4.1 — chamadas JSON-RPC por operação em cada variante.
// Complementa o bench.ts: explica a diferença de tempo pelo número de idas ao nó.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createChain } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';
import { ANVIL_KEYS, startAnvil } from '../lib/anvil.ts';
import { startRpcCounter } from '../lib/rpc-counter.ts';
import { abi, bytecode, makeVariants, OPS } from './variants.ts';

const REPS = Number(process.env.REPS ?? 10);
// NO_FILL=1 ou --sem-fill: o proxy recusa eth_fillTransaction, como muitos nós públicos.
const NO_FILL = process.env.NO_FILL === '1' || process.argv.includes('--sem-fill');

const anvil = await startAnvil();
const proxy = await startRpcCounter(anvil.rpc, { reject: NO_FILL ? ['eth_fillTransaction'] : [] });
try {
  const setup = createChain({ networks: { local: { adapter: viemAdapter({ rpc: anvil.rpc, privateKey: ANVIL_KEYS[0] }) } } });
  const { address } = await setup.deploy({ abi, bytecode, args: [0n] }, 'local');
  const variants = makeVariants(proxy.url, address);

  // Uma execução de aquecimento por variante: descarta chamadas feitas só na primeira vez (ex.: chainId).
  for (const v of variants) for (const op of OPS) await v.run[op]();
  const firstUse = new Map(variants.map((v) => [v.name, proxy.take(v.name)]));

  const rows = [['variant', 'op', 'method', 'calls_per_op'].join(',')];
  const totals: Record<string, Record<string, number>> = {};
  for (const op of OPS) {
    for (const v of variants) {
      for (let i = 0; i < REPS; i++) await v.run[op]();
      const m = proxy.take(v.name);
      let total = 0;
      for (const [method, n] of [...m].sort()) {
        rows.push([v.name, op, method, n / REPS].join(','));
        total += n / REPS;
      }
      (totals[v.name] ??= {})[op] = total;
    }
  }

  // Checagem: leitura tem de usar só eth_call; o resto sairia do nó por outro caminho.
  for (const v of variants) assert.equal(totals[v.name].read, 1, `${v.name}: leitura com ${totals[v.name].read} chamadas`);

  const dir = new URL('./results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  writeFileSync(new URL(`rpc-${stamp}-${NO_FILL ? 'sem-fill' : 'anvil'}.csv`, dir), rows.join('\n') + '\n');

  console.table(totals);
  for (const v of variants) {
    const first = [...firstUse.get(v.name)!].map(([k, n]) => `${k}×${n}`).join(' ');
    console.log(`${v.name}, primeiro uso (leitura+transação+deploy): ${first}`);
  }
  console.log(rows.slice(1).filter((r) => !r.includes(',read,')).join('\n'));
  console.log(`resultados em 4.1-overhead/results/rpc-${stamp}.csv`);
} finally {
  await proxy.stop();
  await anvil.stop();
}
