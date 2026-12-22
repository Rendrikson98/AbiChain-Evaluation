// Experimento 4.5 — o mesmo roteiro em web3 v1, ethers v6, viem, Drift e a biblioteca.
// Confere que as cinco versões devolvem o mesmo JSON e conta linhas (cloc) e conceitos (marcas // [n]).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ANVIL_KEYS, startAnvil } from '../lib/anvil.ts';

const VERSOES = ['web3', 'ethers', 'viem', 'drift', 'abichain'] as const;
const art = JSON.parse(readFileSync(new URL('../out/Roteiro.sol/Roteiro.json', import.meta.url), 'utf8'));
const arquivo = (v: string) => fileURLToPath(new URL(`./versoes/${v}.ts`, import.meta.url));

const saidas: Record<string, unknown> = {};
for (const v of VERSOES) {
  const [a, b] = await Promise.all([startAnvil(), startAnvil()]);
  try {
    const { roteiro } = await import(`./versoes/${v}.ts`);
    saidas[v] = JSON.parse(await roteiro(a.rpc, b.rpc, ANVIL_KEYS[0], art.abi, art.bytecode.object));
  } finally {
    await Promise.all([a.stop(), b.stop()]);
  }
}
// Checagem: as cinco versões fazem a mesma coisa.
for (const v of VERSOES) assert.deepEqual(saidas[v], saidas.web3, `${v} diverge de web3`);

// Caminhos relativos: o cloc no Windows altera nomes com acento em caminhos absolutos.
const cloc = execFileSync('cloc', ['--quiet', '--csv', '--by-file', ...VERSOES.map((v) => `${v}.ts`)], {
  encoding: 'utf8', cwd: fileURLToPath(new URL('./versoes/', import.meta.url)),
});
const linhas = Object.fromEntries(
  cloc.trim().split('\n').slice(1).filter((l) => !l.startsWith('SUM')).map((l) => {
    const [, file, , , code] = l.split(',');
    return [file.replace(/^.*[\/]/, '').replace('.ts', ''), Number(code.trim())];
  }),
);
const conceitos = Object.fromEntries(VERSOES.map((v) => {
  const marcas = [...readFileSync(arquivo(v), 'utf8').matchAll(/\/\/.*$/gm)].flatMap((m) => [...m[0].matchAll(/\[(\d+)\]/g)].map((x) => Number(x[1])));
  return [v, [...new Set(marcas)].sort((x, y) => x - y)];
}));

const tabela = VERSOES.map((v) => ({ versao: v, linhas: linhas[v], conceitos: conceitos[v].length, lista: conceitos[v].join(' ') }));
console.table(tabela);
console.log('saída comum:', JSON.stringify(saidas.web3));
mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
writeFileSync(new URL('./results/resultado.json', import.meta.url), JSON.stringify({ date: new Date().toISOString(), tabela, saida: saidas.web3 }, null, 2) + '\n');
process.exit(0);
