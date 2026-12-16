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

Quantidade por variante, configurável por variável de ambiente: `READS=200`, `WRITES=100`, `DEPLOYS=20`, `WARMUP=5`.

Saída em `4.1-overhead/results/`:
- `raw-*.csv`: uma linha por operação, com o tempo total e, para a biblioteca, o tempo de cada fase da telemetria;
- `summary-*.csv`: mediana e p95 por adaptador e operação, e a diferença biblioteca − direto;
- `meta-*.json`: Node, sistema, CPU e parâmetros da execução.

Ao final, o script confere que o contador do contrato bate com o número de transações enviadas.

### Chamadas ao nó por operação

```powershell
node 4.1-overhead/rpc-count.ts
```

Repete as mesmas variantes através de um proxy (`lib/rpc-counter.ts`) que conta os métodos JSON-RPC de cada uma. Uma execução de aquecimento por variante fica de fora da média, porque algumas chamadas só acontecem no primeiro uso (ex.: nonce inicial). O proxy adiciona latência, então este script não mede tempo. Saída: `4.1-overhead/results/rpc-*.csv`, com as chamadas por operação, por variante e método (`REPS=10` por padrão).
