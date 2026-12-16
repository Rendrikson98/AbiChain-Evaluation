# Avaliação da biblioteca

Experimentos do artigo. Fica fora do repositório da biblioteca e usa os pacotes de lá como dependência local (`file:../biblioteca-geração-contratos/packages/*`), sem publicar.

## Preparação

Requer Node 22.18 ou superior (roda `.ts` direto) e o Foundry (`anvil`, `forge`).

```powershell
npm run build --prefix ../biblioteca-geração-contratos
npm install
npm run compile
```

Os pacotes locais são consumidos pelo `dist`: depois de alterar a biblioteca, rode o build de novo.

## 4.1 Overhead da camada

```powershell
npm run overhead
```

Leitura, transação e deploy do contrato `Counter` com a biblioteca (adaptadores viem e web3 v1) e com viem e web3 v1 diretos, sequenciais, no mesmo Anvil. Cada variante usa uma conta própria e as variantes se alternam a cada iteração. O recibo é consultado a cada 10 ms nos quatro lados.

Quantidade por variante e rodada, configurável por variável de ambiente: `READS=200`, `WRITES=100`, `DEPLOYS=20`, `WARMUP=5`, `RUNS=5`. Cada rodada usa um Anvil novo.

Com `NO_FILL=1`, as quatro variantes passam por um proxy que recusa `eth_fillTransaction` ("method not found"), simulando nós públicos sem esse método. O proxy adiciona latência igual para todas, então compare as variantes entre si dentro do mesmo modo, não os tempos absolutos entre modos.

```powershell
$env:NO_FILL='1'; npm run overhead; Remove-Item Env:NO_FILL
```

Saída em `4.1-overhead/results/`:
- `raw-*.csv`: uma linha por operação, com o tempo total e, para a biblioteca, o tempo de cada fase da telemetria;
- `summary-*.csv`: por adaptador e operação, a mediana entre rodadas da mediana e do p95 de cada rodada, e a diferença biblioteca − direto (mediana e faixa mín–máx entre rodadas);
- `meta-*.json`: Node, sistema, CPU e parâmetros da execução.

Ao final, o script confere que o contador do contrato bate com o número de transações enviadas.

### Chamadas ao nó por operação

```powershell
node 4.1-overhead/rpc-count.ts
```

Repete as mesmas variantes através de um proxy (`lib/rpc-counter.ts`) que conta os métodos JSON-RPC de cada uma. Uma execução de aquecimento por variante fica de fora da média, porque algumas chamadas só acontecem no primeiro uso (ex.: nonce inicial). O proxy adiciona latência, então este script não mede tempo. Também aceita `NO_FILL=1`. Saída: `4.1-overhead/results/rpc-*.csv`, com as chamadas por operação, por variante e método (`REPS=10` por padrão).

### Resultado (2026-12-16)

Arquivos `*-anvil` e `*-sem-fill` de 11h50–11h52; as rodadas anteriores (11h23 e 11h37) são as de antes e depois da change `reduce-adapter-rpc-calls` da biblioteca, com uma rodada só.

Chamadas ao nó por transação (já com nonce e `chainId` em cache):

| | Anvil | sem `eth_fillTransaction` |
|---|---|---|
| viem direto | 3 | 6 |
| biblioteca+viem | 5 | 5 |
| biblioteca+web3 | 4 | 4 |
| web3 direto | 7 | 7 |

Diferença biblioteca − direto na transação (mediana de 5 rodadas, faixa entre rodadas):

| | Anvil | sem `eth_fillTransaction` |
|---|---|---|
| viem | +0,64 ms (+0,50 a +0,81) | −0,57 ms (−0,87 a −0,35) |
| web3 | −1,26 ms (−1,58 a −1,07) | −2,17 ms (−2,75 a −1,96) |

Na leitura, a diferença é de +0,02 ms no viem e +0,14 ms no web3. As fases do core (`validate`, `nonce`, `normalize`) somam menos de 0,1 ms em qualquer operação; o resto da diferença vem do número de chamadas ao nó.
