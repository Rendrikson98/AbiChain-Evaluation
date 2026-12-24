# AbiChain evaluation

Scripts, raw data, and results of the experiments that evaluate [AbiChain](https://github.com/Rendrikson98/AbiChain), a TypeScript library that isolates blockchain applications from their client libraries. The evaluated version is **1.0.0**.

| Folder | Experiment |
|---|---|
| [`4.1-overhead`](4.1-overhead) | Execution overhead on a local network |
| [`4.2-estudo-caso`](4.2-estudo-caso) | Adoption in an existing application (StreamingChain backend) |
| [`4.3-multirede`](4.3-multirede) | Latency and cost on the Sepolia public testnet |
| [`4.4-migracao-ia`](4.4-migracao-ia) | Migration from web3.js to viem by AI agents, compared with replacing the adapter |
| [`4.5-comparacao`](4.5-comparacao) | The same script written with five libraries |
| [`conformidade`](conformidade) | Results of the AbiChain conformance suite for each adapter |

File names, code comments, and data labels are in Portuguese. In the data, *biblioteca* means AbiChain, *antes* and *depois* mean before and after adoption, *corrigida* means repaired, and *manha*, *tarde*, and *noite* are the morning, afternoon, and evening sessions.

## Setup

Requirements: Node.js 22.18 or later, [Foundry](https://getfoundry.sh) (`anvil`), Git, and, only for experiment 4.5, [`cloc`](https://github.com/AlDanial/cloc) in the `PATH`. Experiments 4.2 and 4.4 use port 7545.

The scripts expect three sibling folders with these exact names:

```sh
git clone https://github.com/Rendrikson98/AbiChain.git biblioteca-geração-contratos
git clone https://github.com/Rendrikson98/repositorio-streamingChain.git StreamingChain-repositório
git clone https://github.com/Rendrikson98/AbiChain-evaluation.git

cd biblioteca-geração-contratos
npm install
npm run build

cd ../AbiChain-evaluation
npm install
```

StreamingChain is needed only for experiments 4.2 and 4.4, which read its commit `48d1809` and do not change that repository. The contracts are already compiled in `out/`; run `npm run compile` only after changing them.

## Reproducing the experiments

| Experiment | Command | What it does |
|---|---|---|
| 4.1 | `npm run overhead` | Measures again, with and without `eth_fillTransaction` |
| 4.1 | `npm run overhead:rpc` | Counts the calls to the node |
| 4.2 | `npm run estudo-caso` | Rebuilds four versions of the backend, runs them, and compares them with the published results |
| 4.3 | `npm run multirede:tabelas` | Rebuilds the tables from the raw data, without network access |
| 4.4 | `npm run migracao` | Rebuilds and evaluates 30 versions and compares them with the published results |
| 4.5 | `npm run comparacao` | Runs the five versions and counts lines and concepts |
| All | `npm run conferir` | Recomputes the values reported in the article from the saved data and fails if any of them differs |

Experiments 4.2 and 4.4 write to `cache/reproducao/` and keep the published results. The others write new files to their `results/` folder, or replace `resultado.json` (4.5) and `tabelas.md` (4.3). Measured times vary with the machine.

## Conformance suite

AbiChain has a suite of 49 test cases that every adapter must pass. Both adapters of version 1.0.0 pass all of them:

| Group | Cases | viem | web3.js |
|---|---|---|---|
| Normalized reads | 28 | 28 | 28 |
| Transactions | 8 | 8 | 8 |
| Normalized errors | 9 | 9 | 9 |
| Telemetry | 3 | 3 | 3 |
| Calls to the node | 1 | 1 | 1 |
| **Total** | **49** | **49** | **49** |

The result of each case is in [`conformidade/resultado.json`](conformidade/resultado.json). To run the suite again, use this command in the AbiChain folder:

```sh
npx vitest run packages/conformance/test/viem.test.ts packages/conformance/test/web3.test.ts
```

## 4.1 Execution overhead

Reads, transactions, and deployments of the `Counter` contract, sequentially, on the same Anvil node, with AbiChain (viem and web3.js adapters) and with each client library used directly. Each variant has its own account, and the variants alternate at every iteration. All of them poll the receipt every 10 ms. Each round uses a new node: 200 reads, 100 transactions, and 20 deployments per variant, in five rounds.

Public nodes may not support `eth_fillTransaction`, which viem uses. The `--sem-fill` mode simulates them through a proxy that refuses this method. The proxy adds the same latency to all variants, so times should be compared only within the same mode.

Difference between AbiChain and direct use in a transaction (median of five rounds, range between rounds):

| Date | Client | Anvil | Without `eth_fillTransaction` |
|---|---|---|---|
| 2026-12-16 | viem | +0.64 ms (+0.50 to +0.81) | −0.57 ms (−0.87 to −0.35) |
| 2026-12-16 | web3.js | −1.26 ms (−1.58 to −1.07) | −2.17 ms (−2.75 to −1.96) |
| 2026-12-22 | viem | +0.88 ms (+0.58 to +1.04) | −0.60 ms (−0.73 to −0.50) |
| 2026-12-22 | web3.js | −1.33 ms (−1.69 to −1.17) | −2.66 ms (−3.25 to −2.32) |

Calls to the node per transaction, identical on both dates:

| Variant | Anvil | Without `eth_fillTransaction` |
|---|---|---|
| viem | 3 | 6 |
| AbiChain with viem | 5 | 5 |
| web3.js | 7 | 7 |
| AbiChain with web3.js | 4 | 4 |

Files in `results/`: `raw-*.csv` has one line per operation, `summary-*.csv` has the medians and p95, `rpc-*.csv` has the calls to the node, and `meta-*.json` has the environment and parameters. The files from 11:23 and 11:37 on 2026-12-16 are single-round runs from before and after an optimization in the library and are not used in the tables.

## 4.2 Case study: StreamingChain backend

The script loads the original `ethController.ts` of the backend, replaces the SQLite database and the status monitor with stubs, starts Anvil, and runs the seven functions of the integration layer in a fixed sequence, including an invalid operation that reverts.

| Version | Business values | Gas reported for the deployment | Reversion |
|---|---|---|---|
| `antes` (web3.js directly) | reference | 53,000 (estimate of an empty transaction) | reason lost: the handler throws a `TypeError` |
| `depois-web3` (AbiChain with web3.js) | same | 1,429,380 (from the receipt) | reason recorded |
| `depois-viem` (AbiChain with viem) | same as `depois-web3` | 1,429,380 | reason recorded |

The receipt status changed from `"true"` to `"success"`, the normalized format.

| Metric | Value |
|---|---|
| Files changed in the adoption | 5 (one of them new), +51/−87 lines |
| Lines of integration code (`cloc`) | 325 → 297 |
| Replacing web3.js with viem afterwards | 6 lines in 2 files, without changes to the controller |

The adoption is in `results/adocao-web3.patch` and the replacement in `results/troca-viem.patch`. `results/adocao-viem-gas-fixo.patch` is the revised adoption, with a fixed gas limit, evaluated in experiment 4.4.

## 4.3 Public testnet

The four variants of experiment 4.1 on Sepolia, in three sessions at different times of day, with 50 reads, 20 transactions, and 3 deployments per variant in each session. The receipt was polled every 500 ms, which limits the resolution of the confirmation time. A local Anvil session serves as a reference. Median of the samples of the three sessions together:

| Variant | Read (150) | Transaction (60) | Deployment (9) | Cost per transaction (gwei) |
|---|---|---|---|---|
| AbiChain with viem | 164 ms | 12.3 s | 12.2 s | 7.9 to 25.0 |
| viem | 163 ms | 12.5 s | 12.4 s | 7.9 to 24.7 |
| AbiChain with web3.js | 166 ms | 11.7 s | 11.5 s | 69,050 to 69,068 |
| web3.js | 162 ms | 11.9 s | 12.0 s | 69,051 to 69,068 |

- The wait for the block dominates the time of transactions and deployments.
- Gas was identical in the four variants: 27,617 per transaction and 680,927 per deployment.
- web3.js 1.x uses a fixed priority fee of 2.5 gwei, while viem follows the network price. AbiChain keeps the default fee of each client, so **replacing the adapter may change the cost**. The ratio observed here should not be generalized to other networks.
- In the first evening run, seven web3.js deployments failed because the script reserved too little balance for the fee. After the correction, the deployments of all variants were repeated about half an hour later, and the tables use the repetition. The data of the first run are also in `results/`.

All tables are in [`tabelas.md`](4.3-multirede/tabelas.md). Measuring again requires a `.env` file in the root folder, ignored by Git, with `AVAL_PRIVATE_KEY` (a wallet used only for tests) and `RPC_SEPOLIA`, followed by `npm run multirede`. With the environment variable `NETWORK=anvil`, the same script runs locally, without a wallet.

## 4.4 Migration by AI agents

Fifteen agents migrated the StreamingChain backend from web3.js to viem, each with a new context, a copy of the same input, and the fixed prompt in [`prompt.md`](4.4-migracao-ia/prompt.md). They were Claude Code subagents with the models Opus (r01–r05), Sonnet (r06–r10), and Haiku (r11–r15), version 5.5 as reported by the agents. They could not install packages or run code.

The evaluator runs the type check and 17 cases on Anvil. It was written and calibrated with the original version before the migrations; the hashes and one later environment correction are in `hashes-antes-das-execucoes.txt`. The original version fails 3 of the 17 cases (deployment gas, reversion reason, and concurrency). A **regression** is a case that the original passes and the evaluated version fails.

| Version | Type errors | Cases passed | Regressions | Lines added in the repair |
|---|---|---|---|---|
| Original (web3.js) | 0 | 14/17 | – | – |
| r01 Opus | 206 | 13/17 | address | 5 |
| r02 Opus | 0 | 14/17 | – | 0 |
| r03 Opus | 4 | 14/17 | – | 1 |
| r04 Opus | 0 | 14/17 | – | 0 |
| r05 Opus | 0 | 14/17 | – | 0 |
| r06 Sonnet | 0 | 12/17 | address, receipt | 3 |
| r07 Sonnet | 0 | 13/17 | receipt | 1 |
| r08 Sonnet | 0 | 14/17 | receipt | 1 |
| r09 Sonnet | 0 | 15/17 | – | 0 |
| r10 Sonnet | 0 | 12/17 | address, receipt | 4 |
| r11 Haiku | 0 | 12/17 | address, receipt | 3 |
| r12 Haiku | 4 | 13/17 | address | 3 |
| r13 Haiku | 3 | 12/17 | address, receipt | 7 |
| r14 Haiku | 5 | does not load | wrong import | 6 |
| r15 Haiku | 4 | 12/17 | address, receipt | 4 |
| AbiChain, first adoption (viem) | 5 | 10/17 | return type (4), receipt, gas parameters | – |
| AbiChain, revised adoption (viem) | 0 | 12/17 | return type (4), receipt | – |
| AbiChain, revised adoption (web3.js) | 0 | 12/17 | return type (4), receipt | – |

- Five of the 15 migrations had no regression.
- The repairs changed only what prevented a migration from matching the original: 38 lines added and 28 removed, with a median of 3 lines added in the 11 migrations that needed them.
- r08 and r09 also corrected the deployment gas. No migration recovered the reversion reason or solved the concurrency failure.
- The first adoption of AbiChain failed the concurrency case, because concurrent transactions estimated gas from the same state. The library was then changed to accept a fixed gas limit per network and to report exhausted gas as its own error.
- The revised adoption passes the three cases in which the original fails. Its five regressions come from the normalized format (`bigint` values and receipt status), which requires adjustments in the consumers.

Folders: `migracoes/` has the change made by each agent, `relatos/` the report written by each agent, `correcoes/` the manual repairs, and `results/` the output of the evaluator. Generating the migrations again would produce different code; what can be reproduced is their evaluation.

Limitations: model parameters were not controlled; the agents inherited the session environment, which left comments from a style plugin in r01, r03, and r12; the evaluator and the repairs were made by the author of the library.

## 4.5 Comparison with other libraries

The same script (deployment on two networks, read, transaction with receipt, reversion with reason, parallel read, and JSON output) written with five libraries. The list of concepts and the counting rules are in [`conceitos.md`](4.5-comparacao/conceitos.md) and were fixed before the versions were written. Drift was added later, with the same list.

| Version | Lines of code | Concepts |
|---|---|---|
| web3.js 1.x | 25 | 11 |
| ethers 6 | 24 | 10 |
| viem 2 | 33 | 11 |
| Drift 1.0.2 (viem adapter) | 33 | 11 |
| AbiChain | 23 | 9 |

The difference is small and does not support a claim of code reduction. The versions were written by the author of the library. In the Drift version, the reversion reason arrives in the format of the client library, and the read cache must be invalidated after a transaction; this step was not counted as a concept. The script does not exercise features that Drift offers and AbiChain does not, such as read caching to avoid repeated calls and event queries.

## License

[MIT](LICENSE). The patches of experiments 4.2 and 4.4 contain excerpts of the [StreamingChain](https://github.com/Rendrikson98/repositorio-streamingChain) backend.
