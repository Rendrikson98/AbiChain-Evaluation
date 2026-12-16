import { ChainError, createChain, type Hex } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';

export async function roteiro(rpcA: string, rpcB: string, privateKey: Hex, abi: readonly unknown[], bytecode: Hex) {
  const chain = createChain({
    networks: { a: { adapter: viemAdapter({ rpc: rpcA, privateKey }) }, b: { adapter: viemAdapter({ rpc: rpcB, privateKey }) } }, // [1] [2] [13]
  });
  const params = { abi, bytecode, args: [5n] }; // [5]
  const a = (await chain.deploy(params, 'a')).address;
  const b = (await chain.deploy(params, 'b')).address;
  const contrato = chain.contract(abi, { a, b }); // [4]

  const leituraA = String(await contrato.on('a').counter()); // [12]

  const recibo = await contrato.on('a').increment();
  const transacao = { sucesso: recibo.status === 'success', gasUsed: String(recibo.gasUsed) }; // [10] [12]

  let revert = '';
  try {
    await contrato.on('a').decrementBy(100n);
  } catch (e) {
    if (e instanceof ChainError) revert = e.reason!; // [11]
  }

  const paralela = await contrato.all().counter(); // [14]
  const valor = (r: (typeof paralela)[string]) => (r.status === 'fulfilled' ? String(r.value) : null); // [12]
  return JSON.stringify({ leituraA, transacao, revert, leituraParalela: { a: valor(paralela.a), b: valor(paralela.b) } });
}
