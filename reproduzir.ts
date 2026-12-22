// Reproduz os experimentos 4.2 e 4.4: remonta cada versão do backend a partir do commit congelado e dos patches
// salvos, executa e compara com o resultado publicado em results/ (que não é alterado).
// Uso: node reproduzir.ts 4.2|4.4 [rótulo…]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { preparar } from './4.4-migracao-ia/preparar.ts';

const [exp, ...filtro] = process.argv.slice(2);
if (exp !== '4.2' && exp !== '4.4') throw new Error('uso: node reproduzir.ts 4.2|4.4 [rótulo…]');
const aqui = fileURLToPath(new URL('./', import.meta.url));
const estudo = join(aqui, '4.2-estudo-caso/results'), ia = join(aqui, '4.4-migracao-ia');
const [web3, troca, fixo] = ['adocao-web3', 'troca-viem', 'adocao-viem-gas-fixo'].map((p) => join(estudo, `${p}.patch`));

const paraWeb3 = (pasta: string) => {
  const f = join(pasta, 'backend/src/servers/chain.ts');
  writeFileSync(f, readFileSync(f, 'utf8').replaceAll('viemAdapter', 'web3Adapter').replaceAll('adapter-viem', 'adapter-web3'));
};
type Versao = { rotulo: string; patches: string[]; ajuste?: (pasta: string) => void };
const versoes: Versao[] = exp === '4.2'
  ? [
    { rotulo: 'antes', patches: [] },
    { rotulo: 'depois-web3', patches: [web3] },
    { rotulo: 'depois-viem', patches: [web3, troca] },
    { rotulo: 'depois-viem-gas-fixo', patches: [fixo] },
  ]
  : [
    { rotulo: 'original', patches: [] },
    ...Array.from({ length: 15 }, (_, i) => `r${String(i + 1).padStart(2, '0')}`).flatMap((r) => {
      const migracao = join(ia, `migracoes/${r}.patch`), correcao = join(ia, `correcoes/${r}.patch`);
      return [{ rotulo: r, patches: [migracao] }, ...(existsSync(correcao) ? [{ rotulo: `${r}-corrigida`, patches: [migracao, correcao] }] : [])];
    }),
    { rotulo: 'biblioteca-viem', patches: [web3, troca] },
    { rotulo: 'biblioteca-viem-gas-fixo', patches: [fixo] },
    { rotulo: 'biblioteca-web3-gas-fixo', patches: [fixo], ajuste: paraWeb3 },
  ];

// Só o que o artigo usa: mensagens, datas e detalhes ficam fora.
const resumo = (r: any) => exp === '4.2'
  ? { passos: r.steps, gas: r.gasUsedReported, banco: r.rows }
  : { typecheck: r.typecheck.erros, casos: r.casos.map((c: any) => `${c.ok ? 'ok' : 'falha'}: ${c.caso}`) };
const ler = (f: string) => resumo(JSON.parse(readFileSync(f, 'utf8')));

const saida = join(aqui, 'cache/reproducao', exp); // cache/ é ignorado pelo git
mkdirSync(saida, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'abichain-'));
let diferentes = 0;
try {
  for (const v of versoes.filter((x) => !filtro.length || filtro.includes(x.rotulo))) {
    const pasta = join(tmp, v.rotulo), novo = join(saida, `${v.rotulo}.json`);
    preparar(pasta);
    // As correções foram salvas com diff --no-prefix.
    for (const p of v.patches) execFileSync('git', ['apply', '--whitespace=nowarn', p.includes('correcoes') ? '-p0' : '-p1', p], { cwd: pasta });
    v.ajuste?.(pasta);
    rmSync(novo, { force: true });
    // Os scripts gravam em results/<rótulo>.json; o rótulo relativo desvia a saída para cache/.
    const rotulo = `../../cache/reproducao/${exp}/${v.rotulo}`;
    const args = exp === '4.2' ? ['4.2-estudo-caso/run.ts', rotulo] : ['4.4-migracao-ia/avaliar.ts', pasta, rotulo];
    execFileSync(process.execPath, args, { cwd: aqui, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, BACKEND: join(pasta, 'backend/src/') } });
    const a = ler(join(exp === '4.2' ? estudo : join(ia, 'results'), `${v.rotulo}.json`)), b = ler(novo);
    const igual = isDeepStrictEqual(a, b);
    if (!igual) diferentes++;
    console.log(`${igual ? 'igual    ' : 'DIFERENTE'} ${v.rotulo}${igual ? '' : `  (compare com ${novo})`}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(diferentes ? `${diferentes} resultado(s) diferente(s) do publicado` : 'todos iguais ao publicado');
process.exitCode = diferentes ? 1 : 0;
