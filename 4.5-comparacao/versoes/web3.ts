import Web3 from 'web3';

export async function roteiro(rpcA: string, rpcB: string, privateKey: string, abi: any[], bytecode: string) {
  const redes: Record<string, Web3> = { a: new Web3(rpcA), b: new Web3(rpcB) }; // [1] [13]
  const contratos: Record<string, any> = {};
  let from = '';
  for (const [nome, web3] of Object.entries(redes)) {
    from = web3.eth.accounts.wallet.add(privateKey).address; // [2]
    const deploy = new web3.eth.Contract(abi).deploy({ data: bytecode, arguments: [5] }); // [5]
    const gas = await deploy.estimateGas({ from }); // [6]
    contratos[nome] = await deploy.send({ from, gas }); // [4] [9]
  }

  const leituraA = await contratos.a.methods.counter().call(); // [12]: devolve string

  const increment = contratos.a.methods.increment();
  const recibo = await increment.send({ from, gas: await increment.estimateGas({ from }) }); // [6] [9]
  const transacao = { sucesso: recibo.status === true, gasUsed: String(recibo.gasUsed) }; // [10] [12]

  let revert = '';
  try {
    const falha = contratos.a.methods.decrementBy(100);
    await falha.send({ from, gas: await falha.estimateGas({ from }) }); // [6]
  } catch (e) {
    revert = (e as Error).message.split('execution reverted: ')[1]; // [11]
  }

  const [a, b] = await Promise.all([contratos.a.methods.counter().call(), contratos.b.methods.counter().call()]); // [14]
  return JSON.stringify({ leituraA, transacao, revert, leituraParalela: { a, b } });
}
