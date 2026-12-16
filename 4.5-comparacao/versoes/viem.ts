import { BaseError, ContractFunctionRevertedError, createPublicClient, createWalletClient, http, type Abi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';

export async function roteiro(rpcA: string, rpcB: string, privateKey: Hex, abi: Abi, bytecode: Hex) {
  const account = privateKeyToAccount(privateKey); // [2]
  const redes = { a: rpcA, b: rpcB };
  const clientes: Record<string, any> = {};
  const enderecos: Record<string, Hex> = {};
  for (const [nome, rpc] of Object.entries(redes)) {
    const publico = createPublicClient({ chain: foundry, transport: http(rpc) }); // [1] [3] [13]
    const carteira = createWalletClient({ account, chain: foundry, transport: http(rpc) }); // [1] [2] [3]
    const hash = await carteira.deployContract({ abi, bytecode, args: [5n] }); // [5]
    const recibo = await publico.waitForTransactionReceipt({ hash }); // [9]
    clientes[nome] = { publico, carteira };
    enderecos[nome] = recibo.contractAddress!;
  }
  const a = { address: enderecos.a, abi }; // [4]

  const leituraA = String(await clientes.a.publico.readContract({ ...a, functionName: 'counter' })); // [12]

  const hash = await clientes.a.carteira.writeContract({ ...a, functionName: 'increment' });
  const recibo = await clientes.a.publico.waitForTransactionReceipt({ hash }); // [9]
  const transacao = { sucesso: recibo.status === 'success', gasUsed: String(recibo.gasUsed) }; // [10] [12]

  let revert = '';
  try {
    await clientes.a.carteira.writeContract({ ...a, functionName: 'decrementBy', args: [100n] });
  } catch (e) {
    const causa = (e as BaseError).walk((x) => x instanceof ContractFunctionRevertedError); // [11]
    revert = (causa as ContractFunctionRevertedError).reason!;
  }

  const [la, lb] = await Promise.all( // [14]
    (['a', 'b'] as const).map((n) => clientes[n].publico.readContract({ address: enderecos[n], abi, functionName: 'counter' })), // [4]
  );
  return JSON.stringify({ leituraA, transacao, revert, leituraParalela: { a: String(la), b: String(lb) } }); // [12]
}
