# Tabelas do 4.3

Geradas por `npm run multirede:tabelas` a partir de `results/raw-*.csv`.

## Tempo por sessão na Sepolia (mediana e p95)

**Leitura (ms)**

| Variante | Manhã | Tarde | Noite | As três juntas | Anvil (ms) |
| --- | --- | --- | --- | --- | --- |
| biblioteca+viem | 163 / 351 | 164 / 320 | 165 / 230 | 164 / 242 | 0.9 |
| viem | 163 / 169 | 164 / 314 | 163 / 217 | 163 / 217 | 0.9 |
| biblioteca+web3 | 164 / 168 | 169 / 319 | 173 / 547 | 166 / 380 | 1.1 |
| web3 | 162 / 355 | 161 / 189 | 162 / 168 | 162 / 209 | 0.9 |

**Transação (s)**

| Variante | Manhã | Tarde | Noite | As três juntas | Anvil (ms) |
| --- | --- | --- | --- | --- | --- |
| biblioteca+viem | 12.4 / 24.0 | 12.2 / 23.1 | 12.3 / 23.7 | 12.3 / 24.0 | 5.8 |
| viem | 12.4 / 24.7 | 12.4 / 24.6 | 12.6 / 24.5 | 12.5 / 24.6 | 4.3 |
| biblioteca+web3 | 11.7 / 13.0 | 11.7 / 23.7 | 11.8 / 13.4 | 11.7 / 23.5 | 4.8 |
| web3 | 11.8 / 12.4 | 12.3 / 23.5 | 11.8 / 12.7 | 11.9 / 13.6 | 6.6 |

**Deploy (s)**

| Variante | Manhã | Tarde | Noite | As três juntas | Anvil (ms) |
| --- | --- | --- | --- | --- | --- |
| biblioteca+viem | 12.3 / 12.7 | 12.0 / 12.1 | 12.3 / 22.6 | 12.2 / 19.3 | 5.4 |
| viem | 11.4 / 11.8 | 12.5 / 13.1 | 12.5 / 34.9 | 12.4 / 27.7 | 4.0 |
| biblioteca+web3 | 11.5 / 11.9 | 11.6 / 11.8 | 11.5 / 12.0 | 11.5 / 12.0 | 4.7 |
| web3 | 12.0 / 13.1 | 12.1 / 12.4 | 12.0 / 22.8 | 12.0 / 19.7 | 8.7 |

## Gas e custo na Sepolia (média por transação)

Custo em gwei (1 gwei = 10⁻⁹ ETH).

| Operação | Variante | Gas | Manhã | Tarde | Noite |
| --- | --- | --- | --- | --- | --- |
| Transação | biblioteca+viem | 27617 | 7.93 | 16.5 | 25.0 |
| Transação | viem | 27617 | 7.93 | 16.7 | 24.7 |
| Transação | biblioteca+web3 | 27617 | 69050 | 69059 | 69068 |
| Transação | web3 | 27617 | 69051 | 69059 | 69068 |
| Deploy | biblioteca+viem | 680927 | 176 | 148 | 1228 |
| Deploy | viem | 680927 | 173 | 145 | 1197 |
| Deploy | biblioteca+web3 | 680927 | 1702491 | 1702468 | 1703553 |
| Deploy | web3 | 680927 | 1702495 | 1702464 | 1703565 |

## Onde o tempo da biblioteca é gasto na Sepolia (mediana, ms, três sessões)

| Operação | Variante | validate | call | estimate | fee | nonce | submit | receipt | normalize |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Leitura | biblioteca+viem | 0.01 | 163.76 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.01 |
| Leitura | biblioteca+web3 | 0.01 | 165.97 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.01 |
| Transação | biblioteca+viem | 0.01 | 0.00 | 253.16 | 253.33 | 0.01 | 167.82 | 11602.03 | 0.02 |
| Transação | biblioteca+web3 | 0.01 | 0.00 | 165.47 | 279.46 | 0.01 | 166.48 | 11037.81 | 0.03 |
| Deploy | biblioteca+viem | 0.13 | 0.00 | 251.75 | 245.23 | 0.01 | 167.43 | 11215.52 | 0.31 |
| Deploy | biblioteca+web3 | 0.12 | 0.00 | 171.25 | 177.57 | 0.01 | 167.88 | 10935.73 | 0.26 |

## Transações que passaram de 18 s (provável espera de mais um bloco)

| Variante | Manhã | Tarde | Noite | Total de 60 |
| --- | --- | --- | --- | --- |
| biblioteca+viem | 3 | 2 | 2 | 7 |
| viem | 2 | 3 | 5 | 10 |
| biblioteca+web3 | 1 | 2 | 1 | 4 |
| web3 | 0 | 3 | 0 | 3 |
