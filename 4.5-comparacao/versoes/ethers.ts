import { ContractFactory, JsonRpcProvider, Wallet, type Contract } from 'ethers';

export async function roteiro(rpcA: string, rpcB: string, privateKey: string, abi: any[], bytecode: string) {
  const providers = { a: new JsonRpcProvider(rpcA), b: new JsonRpcProvider(rpcB) }; // [1] [13]
  const contratos: Record<string, Contract> = {};
  for (const [nome, provider] of Object.entries(providers)) {
    const wallet = new Wallet(privateKey, provider); // [2]
    const contrato = await new ContractFactory(abi, bytecode, wallet).deploy(5); // [5]
    await contrato.waitForDeployment(); // [9]
    contratos[nome] = contrato as Contract; // [4]
  }

  const leituraA = (await contratos.a.counter()).toString(); // [12]

  const tx = await contratos.a.increment();
  const recibo = await tx.wait(); // [9]
  const transacao = { sucesso: recibo.status === 1, gasUsed: recibo.gasUsed.toString() }; // [10] [12]

  let revert = '';
  try {
    await contratos.a.decrementBy(100);
  } catch (e: any) {
    revert = e.reason; // [11]
  }

  const [a, b] = await Promise.all([contratos.a.counter(), contratos.b.counter()]); // [14]
  for (const provider of Object.values(providers)) provider.destroy();
  return JSON.stringify({ leituraA, transacao, revert, leituraParalela: { a: a.toString(), b: b.toString() } }); // [12]
}
