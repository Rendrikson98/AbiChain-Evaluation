// Recalcula, a partir dos dados salvos, os valores quantitativos citados no artigo. Não executa experimentos nem acessa a rede.
// Uso: node conferir.ts   (sai com código 1 se algum valor divergir)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const aqui = new URL('./', import.meta.url);
const texto = (f: string) => readFileSync(new URL(f, aqui), 'utf8');
const json = (f: string) => JSON.parse(texto(f));
const csv = (f: string) => {
  const [cab, ...ls] = texto(f).trim().split(/\r?\n/).map((l) => l.split(','));
  return ls.map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i]])));
};
const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), m = s.length / 2;
  return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2;
};
/** Só as medições publicadas: quem repetir os experimentos grava arquivos com outras datas. */
const publicada = (f: string) => /-2026-12-(16|22)T/.test(f);
let falhas = 0;
const confere = (o: string, artigo: unknown, dados: unknown) => {
  const ok = JSON.stringify(artigo) === JSON.stringify(dados);
  if (!ok) falhas++;
  console.log(`${ok ? 'ok       ' : 'DIVERGENTE'} ${o}: ${JSON.stringify(dados)}${ok ? '' : ` (artigo: ${JSON.stringify(artigo)})`}`);
};

// Conformidade
for (const a of ['viem', 'web3']) {
  const ls = json('conformidade/resultado.json').casos.filter((c: any) => c.adaptador === a);
  confere(`conformidade ${a}: aprovados/total`, [49, 49], [ls.filter((c: any) => c.status === 'passed').length, ls.length]);
}

// 4.1: as execuções completas (5 rodadas) dos dois dias. Diferença = mediana, entre rodadas, da diferença das medianas.
const dir1 = '4.1-overhead/results/';
const completas = readdirSync(new URL(dir1, aqui)).filter((f) => f.startsWith('meta-') && publicada(f) && json(dir1 + f).runs === 5);
confere('4.1 dias com execução completa', ['2026-12-16', '2026-12-22'], [...new Set(completas.map((f) => f.slice(5, 15)))].sort());
confere('4.1 leituras, transações e deploys por variante', [{ read: 200, write: 100, deploy: 20 }], [...new Set(completas.map((f) => JSON.stringify(json(dir1 + f).n)))].map((s) => JSON.parse(s)));
const difs = completas.flatMap((f) => {
  const ls = csv(dir1 + f.replace('meta-', 'raw-').replace('.json', '.csv')).filter((r) => r.op === 'write');
  return ['viem', 'web3'].map((adapter) => {
    const porRodada = (layer: string) => [0, 1, 2, 3, 4].map((run) =>
      mediana(ls.filter((r) => r.adapter === adapter && r.layer === layer && Number(r.run) === run).map((r) => Number(r.totalMs))));
    const d = porRodada('direto'), b = porRodada('biblioteca');
    return { adapter, ms: mediana(b.map((x, i) => x - d[i])), pct: (mediana(b) / mediana(d) - 1) * 100 };
  });
});
const maior = difs.reduce((a, b) => (b.ms > a.ms ? b : a));
confere('4.1 maior aumento da mediana por transação', ['viem', '0.88 ms', '24%'], [maior.adapter, `${maior.ms.toFixed(2)} ms`, `${maior.pct.toFixed(0)}%`]);
confere('4.1 transações com web3 mais rápidas com a biblioteca, em todas as execuções', true, difs.filter((d) => d.adapter === 'web3').every((d) => d.ms < 0));

// 4.3: mediana das 60 transações das três sessões juntas; uma operação repetida na mesma sessão substitui a anterior (mesma regra de tabelas.ts)
const grupos = new Map<string, Record<string, string>[]>();
const dir3 = '4.3-multirede/results/';
for (const f of readdirSync(new URL(dir3, aqui)).filter((n) => n.startsWith('raw-') && publicada(n) && n.includes('-sepolia-')).sort()) {
  const ls = csv(dir3 + f);
  for (const k of new Set(ls.map((r) => `${r.session} ${r.op}`))) grupos.set(k, ls.filter((r) => `${r.session} ${r.op}` === k));
}
const sessoes = [...new Set([...grupos.keys()].map((k) => k.split(' ')[0]))];
confere('4.3 sessões na Sepolia', 3, sessoes.length);
const variantes = ['biblioteca+viem', 'viem', 'biblioteca+web3', 'web3'];
const medianas = variantes.map((v) => mediana(sessoes.flatMap((s) => grupos.get(`${s} write`)!.filter((r) => r.variant === v).map((r) => Number(r.totalMs)))) / 1000);
confere('4.3 menor e maior mediana por transação (s)', ['11.7', '12.5'], [Math.min(...medianas).toFixed(1), Math.max(...medianas).toFixed(1)]);
const gas = (op: string) => [...new Set(sessoes.flatMap((s) => grupos.get(`${s} ${op}`)!.map((r) => Number(r.gasUsed))))];
confere('4.3 gas por transação, igual em todas as variantes', [27617], gas('write'));
confere('4.3 gas por deploy, igual em todas as variantes', [680927], gas('deploy'));

// 4.2
const patch = (f: string) => {
  const ls = execFileSync('git', ['apply', '--numstat', fileURLToPath(new URL(f, aqui))], { encoding: 'utf8' }).trim().split('\n').map((l) => l.split('\t'));
  return { arquivos: ls.length, mais: ls.reduce((s, l) => s + Number(l[0]), 0), menos: ls.reduce((s, l) => s + Number(l[1]), 0) };
};
confere('4.2 adoção', { arquivos: 5, mais: 51, menos: 87 }, patch('4.2-estudo-caso/results/adocao-web3.patch'));
confere('4.2 troca de web3 por viem', { arquivos: 2, mais: 6, menos: 6 }, patch('4.2-estudo-caso/results/troca-viem.patch'));
const funcoes = new Set([...texto('4.2-estudo-caso/run.ts').matchAll(/await c\.(\w+)\(/g)].map((m) => m[1]));
confere('4.2 funções de integração executadas', 7, funcoes.size);
// Valores de negócio: iguais, fora o status do recibo e a mensagem da operação inválida.
const negocio = (r: string) => JSON.stringify(json(`4.2-estudo-caso/results/${r}.json`).steps.map((s: any) => [s.step, s.ok, s.value]))
  .replaceAll('"status":"true"', '"status":"success"');
for (const r of ['depois-web3', 'depois-viem']) confere(`4.2 valores de negócio de ${r} iguais aos de antes`, true, negocio(r) === negocio('antes'));

// 4.4
const casos = (r: string): { caso: string; ok: boolean }[] => json(`4.4-migracao-ia/results/${r}.json`).casos;
const original = casos('original');
const regressoes = (r: string) => original.filter((c) => c.ok && !casos(r).find((x) => x.caso === c.caso)?.ok).length;
const correcoes = (r: string) => original.filter((c) => !c.ok && casos(r).find((x) => x.caso === c.caso)?.ok).length;
const migracoes = readdirSync(new URL('4.4-migracao-ia/migracoes/', aqui)).map((f) => f.slice(0, 3));
confere('4.4 casos da avaliação', 17, original.length);
confere('4.4 migrações e quantas sem regressão', [15, 5], [migracoes.length, migracoes.filter((r) => !regressoes(r)).length]);
const reparos = readdirSync(new URL('4.4-migracao-ia/correcoes/', aqui)).filter((f) => f.endsWith('.patch')).map((f) =>
  texto(`4.4-migracao-ia/correcoes/${f}`).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).length);
confere('4.4 reparos: quantidade, mínimo, máximo e mediana de linhas', [11, 1, 7, 3], [reparos.length, Math.min(...reparos), Math.max(...reparos), mediana(reparos)]);
for (const r of ['biblioteca-viem-gas-fixo', 'biblioteca-web3-gas-fixo']) confere(`4.4 ${r}: falhas corrigidas e saídas alteradas`, [3, 5], [correcoes(r), regressoes(r)]);

console.log(falhas ? `${falhas} valor(es) divergente(s)` : 'todos os valores conferem com o artigo');
process.exitCode = falhas ? 1 : 0;
