// Tabelas do 4.3 a partir dos CSV brutos de results/. Não acessa a rede.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

type Linha = Record<string, string>;
const dir = new URL('./results/', import.meta.url);
const VARIANTES = ['biblioteca+viem', 'viem', 'biblioteca+web3', 'web3'];
const SESSOES = ['manha', 'tarde', 'noite'];
const FASES = ['validate', 'call', 'estimate', 'fee', 'nonce', 'submit', 'receipt', 'normalize'];

// Uma operação repetida na mesma sessão substitui a anterior inteira (nomes ordenados por data):
// na noite, os deploys das quatro variantes foram refeitos depois de faltar saldo nas contas do web3.
const grupos = new Map<string, Linha[]>();
for (const f of readdirSync(dir).filter((n) => n.startsWith('raw-')).sort()) {
  const [cab, ...linhas] = readFileSync(new URL(f, dir), 'utf8').trim().split('\n').map((l) => l.split(','));
  const novos = new Map<string, Linha[]>();
  for (const l of linhas) {
    const r = Object.fromEntries(cab.map((c, i) => [c, l[i]]));
    const k = `${r.network} ${r.session} ${r.op}`;
    novos.set(k, [...(novos.get(k) ?? []), r]);
  }
  for (const [k, v] of novos) grupos.set(k, v);
}
const pega = (rede: string, sessao: string, op: string, v: string) =>
  (grupos.get(`${rede} ${sessao} ${op}`) ?? []).filter((r) => r.variant === v);
const quantil = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b), p = (s.length - 1) * q, i = Math.floor(p);
  return s[i] + (p - i) * ((s[i + 1] ?? s[i]) - s[i]);
};
const tempos = (rs: Linha[]) => rs.map((r) => Number(r.totalMs));
const med = (rs: Linha[]) => quantil(tempos(rs), 0.5);

for (const s of SESSOES) for (const [op, n] of [['read', 50], ['write', 20], ['deploy', 3]] as const) for (const v of VARIANTES) {
  const rs = pega('sepolia', s, op, v);
  assert.equal(rs.length, n, `${s} ${op} ${v}: ${rs.length} de ${n}`);
  assert(rs.every((r) => r.ok === '1'), `falha em ${s} ${op} ${v}`);
}

const tab = (cab: string[], ls: (string | number)[][]) => [cab, cab.map(() => '---'), ...ls].map((l) => `| ${l.join(' | ')} |`).join('\n');
const todas = (op: string, v: string) => SESSOES.flatMap((s) => pega('sepolia', s, op, v));
const un = (op: string) => (op === 'read' ? { d: 1, c: 0, u: 'ms' } : { d: 1000, c: 1, u: 's' });
const nomes: Record<string, string> = { read: 'Leitura', write: 'Transação', deploy: 'Deploy' };
let md = '# Tabelas do 4.3\n\nGeradas por `npm run multirede:tabelas` a partir de `results/raw-*.csv`.\n';

md += '\n## Tempo por sessão na Sepolia (mediana e p95)\n';
for (const op of ['read', 'write', 'deploy']) {
  const { d, c, u } = un(op), f = (x: number) => (x / d).toFixed(c);
  md += `\n**${nomes[op]} (${u})**\n\n` + tab(['Variante', 'Manhã', 'Tarde', 'Noite', 'As três juntas', 'Anvil (ms)'], VARIANTES.map((v) => [v,
    ...SESSOES.map((s) => { const x = pega('sepolia', s, op, v); return `${f(med(x))} / ${f(quantil(tempos(x), 0.95))}`; }),
    `${f(med(todas(op, v)))} / ${f(quantil(tempos(todas(op, v)), 0.95))}`,
    med(pega('anvil', 'noite', op, v)).toFixed(1)])) + '\n';
}

md += '\n## Gas e custo na Sepolia (média por transação)\n\nCusto em gwei (1 gwei = 10⁻⁹ ETH).\n\n';
const custo = (rs: Linha[]) => rs.reduce((a, r) => a + Number(r.costWei), 0) / rs.length / 1e9;
const sig = (x: number) => (x >= 1000 ? x.toFixed(0) : x.toPrecision(3));
md += tab(['Operação', 'Variante', 'Gas', 'Manhã', 'Tarde', 'Noite'], ['write', 'deploy'].flatMap((op) => VARIANTES.map((v) => [nomes[op], v,
  [...new Set(todas(op, v).map((r) => r.gasUsed))].join(' a '), ...SESSOES.map((s) => sig(custo(pega('sepolia', s, op, v))))]))) + '\n';

md += '\n## Onde o tempo da biblioteca é gasto na Sepolia (mediana, ms, três sessões)\n\n';
md += tab(['Operação', 'Variante', ...FASES], ['read', 'write', 'deploy'].flatMap((op) => VARIANTES.filter((v) => v.startsWith('bib')).map((v) => [nomes[op], v,
  ...FASES.map((p) => { const x = todas(op, v).map((r) => r[p]).filter((t) => t !== ''); return x.length ? quantil(x.map(Number), 0.5).toFixed(2) : '–'; })]))) + '\n';

md += '\n## Transações que passaram de 18 s (provável espera de mais um bloco)\n\n';
md += tab(['Variante', 'Manhã', 'Tarde', 'Noite', 'Total de 60'], VARIANTES.map((v) => {
  const n = SESSOES.map((s) => tempos(pega('sepolia', s, 'write', v)).filter((t) => t > 18_000).length);
  return [v, ...n, n.reduce((a, b) => a + b, 0)];
})) + '\n';

writeFileSync(new URL('./tabelas.md', import.meta.url), md);
console.log(md);
