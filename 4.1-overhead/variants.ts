// Variantes do experimento 4.1: a mesma operação com a biblioteca e com viem e web3 v1 diretos.
import { readFileSync } from 'node:fs';
import { createChain, type Hex, type TelemetryEvent } from '@abichain/core';
import { viemAdapter } from '@abichain/adapter-viem';
import { web3Adapter } from '@abichain/adapter-web3';
import { createPublicClient, createWalletClient, http, type Chain } from 'viem';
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

/** Rede e espera do recibo; o padrão é o do 4.1 (Anvil local, consulta a cada 10 ms). */
export interface VariantOptions {
  keys?: Hex[];
  chain?: Chain;
  pollMs?: number;
  timeoutMs?: number;
}

function libVariant(adapterName: 'viem' | 'web3', rpc: string, key: Hex, address: Hex, o: Required<VariantOptions>): Variant {
  let last: TelemetryEvent | undefined;
  const factory = adapterName === 'viem' ? viemAdapter : web3Adapter;
  const chain = createChain({
    networks: { local: { adapter: factory({ rpc, privateKey: key }), receiptPollingMs: o.pollMs, timeoutMs: o.timeoutMs } },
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

function viemVariant(rpc: string, key: Hex, address: Hex, o: Required<VariantOptions>): Variant {
  const account = privateKeyToAccount(key);
  const pub = createPublicClient({ chain: o.chain, transport: http(rpc) });
  const wallet = createWalletClient({ account, chain: o.chain, transport: http(rpc) });
  const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash, pollingInterval: o.pollMs, timeout: o.timeoutMs });
  return {
    name: 'viem', adapter: 'viem', layer: 'direto',
    run: {
      read: () => pub.readContract({ address, abi, functionName: 'counter' }),
      write: async () => wait(await wallet.writeContract({ address, abi, functionName: 'increment' })),
      deploy: async () => wait(await wallet.deployContract({ abi, bytecode, args: [0n] })),
    },
  };
}

function web3Variant(rpc: string, key: Hex, address: Hex, o: Required<VariantOptions>): Variant {
  const web3 = new Web3(rpc);
  web3.eth.transactionPollingInterval = o.pollMs;
  web3.eth.transactionPollingTimeout = o.timeoutMs / 1000;
  const { address: from } = web3.eth.accounts.wallet.add(key);
  const c = new web3.eth.Contract(abi, address);
  // web3 v1 não estima o gas sozinho ao assinar localmente: o uso típico estima e envia.
  // No deploy, send() resolve com o contrato; o evento entrega o recibo, de onde o 4.3 tira o custo.
  const send = async (m: any) => {
    let receipt: unknown;
    await m.send({ from, gas: await m.estimateGas({ from }) }).once('receipt', (r: unknown) => { receipt = r; });
    return receipt;
  };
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
export function makeVariants(rpcFor: (name: string) => string, address: Hex, opts: VariantOptions = {}): Variant[] {
  const o: Required<VariantOptions> = { keys: ANVIL_KEYS.slice(0, 4), chain: foundry, pollMs: POLL_MS, timeoutMs: 120_000, ...opts };
  return [
    libVariant('viem', rpcFor('biblioteca+viem'), o.keys[0], address, o),
    viemVariant(rpcFor('viem'), o.keys[1], address, o),
    libVariant('web3', rpcFor('biblioteca+web3'), o.keys[2], address, o),
    web3Variant(rpcFor('web3'), o.keys[3], address, o),
  ];
}
