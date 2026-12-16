// Correções manuais mínimas do 4.4: só regressões frente ao original e erros de compilação do projeto.
const fs = require('fs');
const base = process.argv[2];
const FILE = 'backend/src/middleware/StreamingChain/Controller/ethController.ts';
const MONITOR = 'backend/src/status-monitor.ts';
const fixes = {
  r01: [
    ["import { Abi, Address, Hex, getContract,", "import { Abi, Address, Hex, getAddress, getContract,"],
    ["db.insertRow(idenfierContent, contractAddress);", "db.insertRow(idenfierContent, getAddress(contractAddress));"],
    // os tipos de viem/chains puxam fontes .ts do ox sob o moduleResolution do backend
    [MONITOR, "import { avalancheFuji, fantomTestnet, ganache } from 'viem/chains';", "const { avalancheFuji, fantomTestnet, ganache } = require('viem/chains');"],
    [MONITOR, "import { createPublicClient, createWalletClient, http } from 'viem';", "import { type Chain, createPublicClient, createWalletClient, http } from 'viem';"],
    [MONITOR, "  const chain = { ganache,", "  const chain: Chain = { ganache,"],
  ],
  r03: [["const toWeb3Receipt = (receipt: any) => {", "const toWeb3Receipt = (receipt: any): any => {"]],
  r06: [
    ["import { Address, Hex, parseEther } from 'viem';", "import { Address, Hex, getAddress, parseEther } from 'viem';"],
    ["db.insertRow(idenfierContent, receipt.contractAddress);", "db.insertRow(idenfierContent, getAddress(receipt.contractAddress));"],
    ["setGasUsed(Number(receipt.gasUsed)); //gás usado na requisição\n\n  return receipt;", "setGasUsed(Number(receipt.gasUsed)); //gás usado na requisição\n\n  return { ...receipt, status: true, gasUsed: Number(receipt.gasUsed) };"],
  ],
  r07: [
    ["setGasUsed(Number(receipt.gasUsed)); //gás usado na requisição\n\n  return receipt;", "setGasUsed(Number(receipt.gasUsed)); //gás usado na requisição\n\n  return { ...receipt, status: true, gasUsed: Number(receipt.gasUsed) };"],
  ],
  r08: [["return plain(await waitReceipt(hash));", "return { ...plain(await waitReceipt(hash)), status: true };"]],
  r10: [
    ["import { privateKeyToAccount } from 'viem/accounts';", "import { getAddress } from 'viem';\nimport { privateKeyToAccount } from 'viem/accounts';"],
    ["_address: receipt.contractAddress };", "_address: getAddress(receipt.contractAddress!) };"],
    ["  return publicClient.waitForTransactionReceipt({ hash });", "  const r = await publicClient.waitForTransactionReceipt({ hash });\n  return { ...r, status: r.status === 'success', gasUsed: Number(r.gasUsed) };"],
  ],
  r11: [
    ["import type { Address, Hex } from 'viem';", "import { getAddress, type Address, type Hex } from 'viem';"],
    ["db.insertRow(idenfierContent, contractAddress);", "db.insertRow(idenfierContent, getAddress(contractAddress));"],
    ["\n  return response;\n};\n\nconst createVideo", "\n  return { ...response, status: true, gasUsed: Number(response.gasUsed) };\n};\n\nconst createVideo"],
  ],
  r12: [
    ["import { Abi, Address, Hex, parseEther,", "import { Abi, Address, Hex, getAddress, parseEther,"],
    ["  type: 'legacy' as const,\n};", "  type: 'legacy' as const,\n  chain: null,\n};"],
    ["db.insertRow(idenfierContent, receipt.contractAddress);", "db.insertRow(idenfierContent, getAddress(receipt.contractAddress!));"],
  ],
  r13: [
    ["import type { Hex } from 'viem';", "import { getAddress, type Hex } from 'viem';"],
    ["const gasPrice = BigInt('20000000000');", "const gasPrice = BigInt('20000000000');\nconst chain = null;"],
    ["    gas,\n    gasPrice,\n  });\n  const receipt", "    gas,\n    gasPrice,\n    chain,\n  });\n  const receipt"],
    ["    const hash = await walletClient.deployContract({\n      account,", "    const hash = await walletClient.deployContract({\n      chain,\n      account,"],
    ["return toJson(receipt, 'number');", "return { ...toJson(receipt, 'number'), status: true };"],
    ["{ _address: receipt.contractAddress };", "{ _address: getAddress(receipt.contractAddress!) };"],
    ["    return data.toString();", "    return (data as bigint).toString();"],
  ],
  r14: [
    ["import { type Abi, type Address, type Hex, parseEther, privateKeyToAccount } from 'viem';", "import { type Abi, type Address, type Hex, getAddress, parseEther } from 'viem';\nimport { privateKeyToAccount } from 'viem/accounts';"],
    ["const txOptions = {\n  gas: BigInt(6721975),", "const txOptions = {\n  account: platformAccount,\n  chain: null,\n  gas: BigInt(6721975),"],
    ["db.insertRow(idenfierContent, receipt.contractAddress);", "db.insertRow(idenfierContent, getAddress(receipt.contractAddress!));"],
    ["      args: [BigInt(assistedTime)],\n      ...txOptions,\n    });\n    const response = await waitReceipt(hash);\n    setGasUsed(Number(response.gasUsed)); //gás usado na requisição\n\n    return response;", "      args: [BigInt(assistedTime)],\n      ...txOptions,\n    });\n    const response = await waitReceipt(hash);\n    setGasUsed(Number(response.gasUsed)); //gás usado na requisição\n\n    return { ...response, status: true, gasUsed: Number(response.gasUsed) };"],
  ],
  r15: [
    ["import { parseEther, type Address,", "import { getAddress, parseEther, type Address,"],
    ["const txOptions = { gas: BigInt(6721975),", "const txOptions = { chain: null, gas: BigInt(6721975),"],
    ["  status: receipt.status === 'success',\n});", "  status: receipt.status === 'success',\n  gasUsed: Number(receipt.gasUsed),\n});"],
    ["_address: receipt.contractAddress };", "_address: getAddress(receipt.contractAddress!) };"],
  ],
};
for (const [run, list] of Object.entries(fixes).filter(([r]) => !process.argv[3] || r === process.argv[3])) {
  for (const fix of list) {
    const [file, a, b] = fix.length === 3 ? fix : [FILE, ...fix];
    const f = `${base}/${run}/${file}`;
    const s = fs.readFileSync(f, 'utf8');
    if (s.split(a).length !== 2) throw new Error(`${run}: trecho não encontrado uma única vez: ${a.slice(0, 60)}`);
    fs.writeFileSync(f, s.replace(a, b));
  }
}
console.log('ok');
