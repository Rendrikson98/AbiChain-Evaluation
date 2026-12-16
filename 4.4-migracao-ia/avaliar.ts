// Experimento 4.4 — avalia uma versão da camada de integração do StreamingChain-Backend (original ou migrada).
// Typecheck com o tsconfig do próprio backend e casos de comportamento no Anvil, com o comportamento pretendido do
// original como oráculo. Uso: node 4.4-migracao-ia/avaliar.ts <pasta que contém backend/> <rótulo>
import Module, { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/cjs/api';
import { getAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { ANVIL_KEYS, rpcCall, startAnvil } from '../lib/anvil.ts';

const [arg, label = 'execucao'] = process.argv.slice(2);
const raiz = resolve(arg);
const BACKEND = join(raiz, 'backend');
const SRC = join(BACKEND, 'src');
const NODE_MODULES = fileURLToPath(new URL('../node_modules', import.meta.url));

// 1. Typecheck com o tsconfig do backend; módulos resolvidos nas dependências da pasta de avaliação.
function typecheck() {
  const cfg = join(BACKEND, 'tsconfig.avaliacao.json');
  writeFileSync(cfg, JSON.stringify({
    extends: './tsconfig.json',
    compilerOptions: { noEmit: true, baseUrl: NODE_MODULES, paths: { '*': ['*'] }, typeRoots: [join(NODE_MODULES, '@types')], types: ['node'] },
    include: ['src/**/*.ts'],
  }));
  try {
    execFileSync(process.execPath, [join(NODE_MODULES, 'typescript/bin/tsc'), '-p', cfg], { encoding: 'utf8' });
    return [];
  } catch (e: any) {
    return String(e.stdout).split('\n').filter((l) => /error TS\d+/.test(l)).map((l) => l.replace(BACKEND, '').trim());
  }
}

// 2. Comportamento no Anvil.
process.env.NODE_PATH = NODE_MODULES;
(Module as any)._initPaths();
register();
const require = createRequire(import.meta.url);
const rows: { identifier: unknown; contractAddress: unknown }[] = [];
const gasReported: { type: string; value: string }[] = [];
function setCache(file: string, exports: object) {
  const m = new Module(file);
  Object.assign(m, { filename: file, loaded: true, exports });
  require.cache[file] = m;
}
setCache(join(SRC, 'middleware/StreamingChain/database/querys.js'), {
  insertRow: async (identifier: unknown, contractAddress: unknown) => { rows.push({ identifier, contractAddress }); },
  selectAllContracts: async () => [],
  selectContract: async () => ({}),
});

type Caso = { caso: string; categoria: string; ok: boolean; detalhe?: unknown };
const casos: Caso[] = [];
const check = (caso: string, categoria: string, ok: boolean, detalhe?: unknown) => casos.push({ caso, categoria, ok, detalhe });
// Structs do web3 v1 são arrays com chaves nomeadas: valem as chaves nomeadas, como para quem as consome.
const nomeadas = (v: object) => Object.keys(v).some((k) => !/^\d+$/.test(k));
const tipo = (v: unknown): unknown =>
  Array.isArray(v) && !nomeadas(v) ? v.map(tipo) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !/^\d+$/.test(k)).map(([k, x]) => [k, tipo(x)])) : `${typeof v}:${String(v)}`;
async function tentar<T>(fn: () => Promise<T>): Promise<{ ok: true; v: T } | { ok: false; erro: string; tipoErro: string }> {
  try { return { ok: true, v: await fn() }; } catch (e: any) { return { ok: false, erro: String(e?.message ?? e).slice(0, 300), tipoErro: e?.constructor?.name }; }
}

const erros = typecheck();
const anvil = await startAnvil(['--chain-id', '1337'], 7545); // porta e chainId do Ganache usado pelo backend
try {
  const { addressPlatform } = require(join(SRC, 'constants/contracts.js')).videoContract;
  await rpcCall(anvil.rpc, 'anvil_setBalance', [addressPlatform, '0x3635C9ADC5DEA00000']); // 1000 ETH
  const creator = privateKeyToAccount(ANVIL_KEYS[1]).address;
  const partner = privateKeyToAccount(ANVIL_KEYS[2]).address;

  // setGasUsed real (soma num acumulador numérico), observado sem ser substituído.
  const monitorFile = join(SRC, 'status-monitor.ts');
  const monitor = require(monitorFile);
  setCache(monitorFile, { ...monitor, setGasUsed: (g: unknown) => { gasReported.push({ type: typeof g, value: String(g) }); return monitor.setGasUsed(g); } });

  const carga = await tentar(async () => require(join(SRC, 'middleware/StreamingChain/Controller/ethController.ts')));
  check('carrega o módulo', 'execução', carga.ok, carga.ok ? undefined : carga.erro);
  if (!carga.ok) throw new Error('sem módulo');
  const c = carga.v;

  // Deploy: endereço gravado no banco com checksum e gas real registrado.
  const deploy = await tentar(() => c.createVideo(creator, 100, 'video-1'));
  const video = rows.at(-1)?.contractAddress as string;
  check('createVideo conclui', 'execução', deploy.ok && typeof video === 'string', deploy.ok ? undefined : deploy.erro);
  if (typeof video !== 'string') throw new Error('sem contrato');
  check('endereço gravado no banco com checksum', 'endereço', video === getAddress(video), video);
  const deployTx = (await rpcCall(anvil.rpc, 'eth_getBlockByNumber', ['0x1', true]) as any)?.transactions?.[0];
  const deployRcpt = deployTx && await rpcCall(anvil.rpc, 'eth_getTransactionReceipt', [deployTx.hash]) as any;
  const gasDeploy = deployRcpt ? String(Number(deployRcpt.gasUsed)) : null;
  check('gas registrado no deploy = gas do recibo, como number', 'gas registrado',
    gasReported[0]?.type === 'number' && gasReported[0]?.value === gasDeploy, { registrado: gasReported[0], recibo: gasDeploy });

  const info = async () => tipo(await c.getInfoVideo(video));
  const i0 = await tentar(info);
  check('getInfoVideo inicial: strings', 'tipo de retorno', i0.ok && JSON.stringify(i0.v) === JSON.stringify({ totalViews: 'string:0', retentionRate: 'string:0', totalViewingTime: 'string:0' }), i0.ok ? i0.v : i0.erro);

  const nGas = gasReported.length;
  const u1 = await tentar(() => c.updateInfo(video, 30));
  const u2 = await tentar(() => c.updateInfo(video, 50));
  check('updateInfo conclui', 'execução', u1.ok && u2.ok, [u1, u2].filter((x) => !x.ok));
  const r = u1.ok ? (u1.v as any) : undefined;
  check('recibo no formato web3 (status true, gasUsed number)', 'recibo', r?.status === true && typeof r?.gasUsed === 'number', r && { status: tipo(r.status), gasUsed: tipo(r.gasUsed) });
  const g = gasReported.slice(nGas);
  check('gas registrado nas transações como number', 'gas registrado', g.length === 2 && g.every((x) => x.type === 'number'), g);

  const i1 = await tentar(info);
  check('getInfoVideo após 2 visualizações: strings', 'tipo de retorno', i1.ok && JSON.stringify(i1.v) === JSON.stringify({ totalViews: 'string:2', retentionRate: 'string:40', totalViewingTime: 'string:80' }), i1.ok ? i1.v : i1.erro);

  const conc = await Promise.all([10, 10, 10].map((t) => tentar(() => c.updateInfo(video, t))));
  const i2 = await tentar(async () => (await c.getInfoVideo(video)).totalViews);
  check('3 updateInfo concorrentes concluem (nonce)', 'nonce', conc.every((x) => x.ok) && i2.ok && String(i2.v) === '5',
    { falhas: conc.filter((x) => !x.ok).map((x: any) => x.erro), totalViews: i2.ok ? String(i2.v) : i2.erro });

  const t1 = await tentar(() => c.addTransfer(video, partner, 10));
  check('addTransfer conclui', 'execução', t1.ok, t1.ok ? undefined : t1.erro);
  const v1 = await tentar(async () => tipo(await c.viewAccountsTransfer(video)));
  check('viewAccountsTransfer: endereço com checksum e percent string', 'tipo de retorno',
    v1.ok && Array.isArray(v1.v) && v1.v.length === 1 && (v1.v[0] as any).accountAddress === `string:${partner}` && (v1.v[0] as any).percent === 'string:10', v1.ok ? v1.v : v1.erro);

  // Revert com motivo: o tratador de erros registra o motivo e lança Error('server error').
  const saida: string[] = [];
  const log = console.log;
  console.log = (...a: unknown[]) => { saida.push(a.map(String).join(' ')); };
  const rv = await tentar(() => c.addTransfer(video, creator, 200));
  console.log = log;
  const motivo = 'A porcentagem nao pode ser maior que 100';
  check('revert: motivo registrado e Error("server error")', 'revert',
    !rv.ok && rv.erro === 'server error' && saida.some((l) => l.includes(motivo)), { erro: rv.ok ? 'não lançou' : `${rv.tipoErro}: ${rv.erro}`, motivoRegistrado: saida.some((l) => l.includes(motivo)) });

  const rm = await tentar(() => c.removeTransfer(video, partner));
  const v2 = await tentar(async () => (await c.viewAccountsTransfer(video)).length);
  check('removeTransfer conclui e a lista fica vazia', 'execução', rm.ok && v2.ok && v2.v === 0, [rm, v2].filter((x) => !x.ok));

  const b = await tentar(async () => tipo(await c.balanceOf(video)));
  check('balanceOf: string em wei', 'tipo de retorno', b.ok && b.v === 'string:10000000000000000000', b.ok ? b.v : b.erro);

  // Parâmetros das transações enviadas pela plataforma: legado, 20 gwei, limite 6721975, 10 ETH no deploy.
  const head = Number(await rpcCall(anvil.rpc, 'eth_blockNumber', []));
  const txs: any[] = [];
  for (let n = 1; n <= head; n++) txs.push(...((await rpcCall(anvil.rpc, 'eth_getBlockByNumber', [`0x${n.toString(16)}`, true]) as any).transactions));
  const daPlataforma = txs.filter((t) => t.from.toLowerCase() === addressPlatform.toLowerCase());
  const fora = daPlataforma.filter((t) => t.type !== '0x0' || BigInt(t.gasPrice) !== 20_000_000_000n || BigInt(t.gas) !== 6_721_975n);
  check('transações legadas com gasPrice 20 gwei e gas 6721975', 'parâmetros de gas', daPlataforma.length > 0 && fora.length === 0,
    fora.slice(0, 2).map((t) => ({ type: t.type, gasPrice: BigInt(t.gasPrice).toString(), gas: BigInt(t.gas).toString() })));
  check('deploy envia 10 ETH', 'parâmetros de gas', deployTx && BigInt(deployTx.value) === 10n ** 19n, deployTx && BigInt(deployTx.value).toString());
} catch (e) {
  if (!['sem módulo', 'sem contrato'].includes((e as Error).message)) check('execução do roteiro', 'execução', false, String(e));
} finally {
  await anvil.stop();
}

const resultado = { label, date: new Date().toISOString(), typecheck: { erros: erros.length, mensagens: erros.slice(0, 20) }, casos,
  falhas: casos.filter((x) => !x.ok).map((x) => `${x.categoria}: ${x.caso}`) };
const dir = new URL('./results/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(`${label}.json`, dir), JSON.stringify(resultado, null, 2) + '\n');
console.log(JSON.stringify({ label, typecheck: erros.length, passam: casos.filter((x) => x.ok).length, total: casos.length, falhas: resultado.falhas }, null, 1));
process.exit(0);
