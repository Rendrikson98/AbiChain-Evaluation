import { createDrift } from '@gud/drift';
import { viemAdapter } from '@gud/drift-viem';
import { BaseError, ContractFunctionRevertedError, createPublicClient, createWalletClient, http, type Abi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';

export async function roteiro(rpcA: string, rpcB: string, privateKey: Hex, abi: Abi, bytecode: Hex) {
  const account = privateKeyToAccount(privateKey); // [2]
  const contratos: Record<string, any> = {};
  const redes: Record<string, any> = {};
  for (const [nome, rpc] of Object.entries({ a: rpcA, b: rpcB })) {
    const publicClient = createPublicClient({ chain: foundry, transport: http(rpc) }); // [1] [3] [13]
    const walletClient = createWalletClient({ account, chain: foundry, transport: http(rpc) }); // [1] [2] [3]
    const drift = createDrift({ adapter: viemAdapter({ publicClient, walletClient }) });
    const hash = await drift.deploy({ abi, bytecode, args: { start: 5n } }); // [5]
    const recibo = await drift.waitForTransaction({ hash }); // [9]
    redes[nome] = drift;
    contratos[nome] = drift.contract({ abi, address: recibo!.contractAddress! }); // [4]
  }

  const leituraA = String(await contratos.a.read('counter')); // [12]

  const hash = await contratos.a.write('increment');
  const recibo = await redes.a.waitForTransaction({ hash }); // [9]
  const transacao = { sucesso: recibo.status === 'success', gasUsed: String(recibo.gasUsed) }; // [10] [12]
  await contratos.a.cache.invalidateRead('counter'); // cache de leituras da Drift: fora da lista de conceitos, não contado

  let revert = '';
  try {
    await contratos.a.write('decrementBy', { n: 100n });
  } catch (e) {
    const causa = (e as BaseError).walk((x) => x instanceof ContractFunctionRevertedError); // [11]
    revert = (causa as ContractFunctionRevertedError).reason!;
  }

  const [a, b] = await Promise.all([contratos.a.read('counter'), contratos.b.read('counter')]); // [14]
  return JSON.stringify({ leituraA, transacao, revert, leituraParalela: { a: String(a), b: String(b) } }); // [12]
}
