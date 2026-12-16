// Variantes do experimento 4.1: a mesma operação com a biblioteca e com viem e web3 v1 diretos.
import { readFileSync } from 'node:fs';
import { createChain, type Hex, type TelemetryEvent } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';
import { web3Adapter } from '@abichain/adapter-web3';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';
import Web3 from 'web3';
import { ANVIL_KEYS } from '../lib/anvil.ts';

// Mesmo intervalo de consulta do recibo nos quatro lados, para não medir a configuração de polling.
export const POLL_MS = 10;
export const OPS = ['read', 'write', 'deploy'] as const;
export type Op = (typeof OPS)[number];

const art = JSON.parse(readFileSync(new URL('../out/Counter.sol/Counter.json', import.meta.url), 'utf8'));
export const abi = art.abi as any[];
export const bytecode = art.bytecode.object as Hex;

export interface Variant {
  name: string;
  adapter: 'viem' | 'web3';
  layer: 'biblioteca' | 'direto';
  run: Record<Op, () => Promise<unknown>>;
  last?: () => TelemetryEvent | undefined;
}

function libVariant(adapterName: 'viem' | 'web3', rpc: string, key: Hex, address: Hex): Variant {
  let last: TelemetryEvent | undefined;
  const factory = adapterName === 'viem' ? viemAdapter : web3Adapter;
  const chain = createChain({
    networks: { local: { adapter: factory({ rpc, privateKey: key }), receiptPollingMs: POLL_MS } },
    onTelemetry: (e) => { last = e; },
  });
  const c = chain.contract(abi, { local: address }).on('local') as any;
  return {
    name: `biblioteca+${adapterName}`, adapter: adapterName, layer: 'biblioteca', last: () => last,
    run: {
      read: () => c.counter(),
      write: () => c.increment(),
      deploy: () => chain.deploy({ abi, bytecode, args: [0n] }, 'local'),
    },
  };
}

function viemVariant(rpc: string, key: Hex, address: Hex): Variant {
  const account = privateKeyToAccount(key);
  const pub = createPublicClient({ chain: foundry, transport: http(rpc) });
  const wallet = createWalletClient({ account, chain: foundry, transport: http(rpc) });
  const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash, pollingInterval: POLL_MS });
  return {
    name: 'viem', adapter: 'viem', layer: 'direto',
    run: {
      read: () => pub.readContract({ address, abi, functionName: 'counter' }),
      write: async () => wait(await wallet.writeContract({ address, abi, functionName: 'increment' })),
      deploy: async () => wait(await wallet.deployContract({ abi, bytecode, args: [0n] })),
    },
  };
}

function web3Variant(rpc: string, key: Hex, address: Hex): Variant {
  const web3 = new Web3(rpc);
  web3.eth.transactionPollingInterval = POLL_MS;
  const { address: from } = web3.eth.accounts.wallet.add(key);
  const c = new web3.eth.Contract(abi, address);
  // web3 v1 não estima o gas sozinho ao assinar localmente: o uso típico estima e envia.
  const send = async (m: any) => m.send({ from, gas: await m.estimateGas({ from }) });
  return {
    name: 'web3', adapter: 'web3', layer: 'direto',
    run: {
      read: () => c.methods.counter().call(),
      write: () => send(c.methods.increment()),
      deploy: () => send(new web3.eth.Contract(abi).deploy({ data: bytecode, arguments: ['0'] })),
    },
  };
}

/** Uma conta por variante: o nonce em memória da biblioteca não pode concorrer com outro remetente. */
export function makeVariants(rpcFor: (name: string) => string, address: Hex): Variant[] {
  return [
    libVariant('viem', rpcFor('biblioteca+viem'), ANVIL_KEYS[0], address),
    viemVariant(rpcFor('viem'), ANVIL_KEYS[1], address),
    libVariant('web3', rpcFor('biblioteca+web3'), ANVIL_KEYS[2], address),
    web3Variant(rpcFor('web3'), ANVIL_KEYS[3], address),
  ];
}
