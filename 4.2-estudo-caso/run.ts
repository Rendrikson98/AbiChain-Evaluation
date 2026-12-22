// Experimento 4.2 — executa a camada de integração do StreamingChain-Backend (ethController) contra o Anvil.
// Roda o código do branch que estiver ativo em ../StreamingChain-repositório; o banco e o monitor de recursos
// são substituídos por stubs que só registram o que recebem. BACKEND=<pasta src/> usa outra cópia. Uso: node 4.2-estudo-caso/run.ts <rótulo>
import Module, { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/cjs/api';
import { ANVIL_KEYS, rpcCall, startAnvil } from '../lib/anvil.ts';
import { privateKeyToAccount } from 'viem/accounts';

const label = process.argv[2] ?? 'execucao';
const BACKEND = process.env.BACKEND ?? fileURLToPath(new URL('../../StreamingChain-repositório/backend/src/', import.meta.url));
// O backend resolve web3 e @abichain/* a partir das dependências desta pasta (o backend não tem node_modules).
process.env.NODE_PATH = fileURLToPath(new URL('../node_modules', import.meta.url));
(Module as any)._initPaths();
register();
const require = createRequire(import.meta.url);

const log = { gasUsed: [] as string[], rows: [] as { identifier: unknown; contractAddress: string }[] };
function stub(relative: string, exports: object) {
  const file = join(BACKEND, relative);
  const m = new Module(file);
  Object.assign(m, { filename: file, loaded: true, exports });
  require.cache[file] = m;
}
// Mesmo comportamento do selectNetwork original (status-monitor.ts), sem o monitor de CPU e memória.
const networkEndpoint = { ganache: 'http://127.0.0.1:7545' };
stub('status-monitor.ts', {
  selectNetwork: (n: keyof typeof networkEndpoint) => {
    const Web3 = require('web3');
    return new Web3(new Web3.providers.HttpProvider(networkEndpoint[n])).eth;
  },
  setGasUsed: (g: unknown) => { if (g) log.gasUsed.push(String(g)); },
  interval: () => {},
  logger: () => {},
});
stub('middleware/StreamingChain/database/querys.js', {
  insertRow: async (identifier: unknown, contractAddress: string) => { log.rows.push({ identifier, contractAddress }); },
  selectAllContracts: async () => [],
  selectContract: async () => ({}),
});

const str = (v: unknown) => (v == null ? null : String(v));
const receipt = (r: any) => ({ status: str(r?.status), gasUsed: str(r?.gasUsed) });

const anvil = await startAnvil([], 7545); // porta do Ganache usada pelo backend
try {
  const { addressPlatform } = require(join(BACKEND, 'constants/contracts.js')).videoContract;
  await rpcCall(anvil.rpc, 'anvil_setBalance', [addressPlatform, '0x3635C9ADC5DEA00000']); // 1000 ETH
  const creator = privateKeyToAccount(ANVIL_KEYS[1]).address;
  const partner = privateKeyToAccount(ANVIL_KEYS[2]).address;

  const c = require(join(BACKEND, 'middleware/StreamingChain/Controller/ethController.ts'));
  const steps: { step: string; ok: boolean; value?: unknown; error?: string }[] = [];
  const run = async (step: string, fn: () => Promise<unknown>) => {
    try { steps.push({ step, ok: true, value: await fn() }); } catch (e) { steps.push({ step, ok: false, error: (e as Error).message }); }
  };
  const info = (v: any) => ({ totalViews: str(v.totalViews), retentionRate: str(v.retentionRate), totalViewingTime: str(v.totalViewingTime) });
  const transfers = (v: any[]) => v.map((t) => ({ accountAddress: t.accountAddress, percent: str(t.percent) }));

  await run('createVideo', async () => { await c.createVideo(creator, 100, 'video-1'); return log.rows.at(-1); });
  const video = log.rows.at(-1)?.contractAddress as string;
  await run('getInfoVideo inicial', async () => info(await c.getInfoVideo(video)));
  await run('updateInfo 30', async () => receipt(await c.updateInfo(video, 30)));
  await run('updateInfo 50', async () => receipt(await c.updateInfo(video, 50)));
  await run('getInfoVideo após 2 visualizações', async () => info(await c.getInfoVideo(video)));
  await run('addTransfer 10%', async () => receipt(await c.addTransfer(video, partner, 10)));
  await run('viewAccountsTransfer', async () => transfers(await c.viewAccountsTransfer(video)));
  await run('addTransfer 200% (revert)', async () => receipt(await c.addTransfer(video, creator, 200)));
  await run('removeTransfer', async () => receipt(await c.removeTransfer(video, partner)));
  await run('viewAccountsTransfer após remoção', async () => transfers(await c.viewAccountsTransfer(video)));
  await run('balanceOf', async () => str(await c.balanceOf(video)));

  const result = { label, date: new Date().toISOString(), steps, gasUsedReported: log.gasUsed, rows: log.rows };
  const dir = new URL('./results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`${label}.json`, dir), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
} finally {
  await anvil.stop();
}
// Conexões HTTP mantidas pelo web3 não deixam o processo terminar sozinho.
process.exit(0);
