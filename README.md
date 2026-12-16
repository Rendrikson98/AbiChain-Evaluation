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

## 4.2 Estudo de caso: StreamingChain-Backend

```powershell
node 4.2-estudo-caso/run.ts <rótulo>
```

O harness carrega o `ethController.ts` real do backend (CommonJS, via `tsx`), troca o banco SQLite e o monitor de status por stubs, sobe um Anvil na porta 7545 (a do Ganache no projeto) e executa as 7 funções da camada de integração num roteiro fixo: deploy de um vídeo, leituras, duas atualizações, inclusão e remoção de repasse, um repasse inválido que reverte e consulta de saldo. A saída vai para `4.2-estudo-caso/results/<rótulo>.json`.

A adoção foi feita no branch local `adocao-abichain` do repositório StreamingChain, sem commit nem push. Os patches estão em `results/adocao-web3.patch` (adoção) e `results/troca-viem.patch` (troca de adaptador).

### Resultado (2026-12-16)

| Rodada | Valores de negócio | Gas do deploy registrado | Revert |
|---|---|---|---|
| `antes` (web3 direto) | referência | 53 000 (estimativa de uma transação vazia: `contract.bytecode` é `undefined`) | tratador lança `TypeError` ao ler `reason`; motivo perdido |
| `depois-web3` | iguais | 1 429 380 (gas real do recibo) | motivo registrado: "A porcentagem nao pode ser maior que 100" |
| `depois-viem` | iguais a `depois-web3` | 1 429 380 | igual |

A única diferença nos valores é o status do recibo, de `"true"` (web3) para `"success"` (formato normalizado). Os dois bugs do original foram corrigidos pela adoção sem esforço dirigido a eles.

| Métrica | Valor |
|---|---|
| Arquivos alterados na adoção | 5 (4 alterados + `servers/chain.ts` novo), +51/−87 |
| Linhas de código da integração (`cloc`) | 325 → 297 |
| `ethController.ts` | 118 → 92 |
| `status-monitor.ts` (saída de `selectNetwork`) | 189 → 174 |
| `handlerasyncErrors.ts` | 18 → 19 |
| Troca web3 → viem | 2 arquivos, 6 linhas (`chain.ts`: import e 3 adaptadores; `package.json`: 2 dependências); controller intacto |

O `status-monitor.ts` inclui código de monitoramento que não muda; a conta usa os mesmos 4 arquivos antes e depois mais o `chain.ts`.

A adoção expôs uma limitação da biblioteca: os pacotes só declaravam `import` em `exports`, e o backend CommonJS não conseguia carregá-los. Corrigido na change `support-commonjs-consumers` da biblioteca (condição `default`, Node ≥ 22.12).

## 4.5 Comparação com bibliotecas existentes

```powershell
node 4.5-comparacao/run.ts
```

O mesmo roteiro (deploy em duas redes, leitura, transação com recibo, revert com motivo, leitura paralela nas duas redes e saída em JSON) escrito com web3 v1, ethers v6, viem e a biblioteca, em `4.5-comparacao/versoes/`. A lista de conceitos e as regras estão em [`4.5-comparacao/conceitos.md`](4.5-comparacao/conceitos.md), fixadas antes de escrever as versões. O script roda as quatro versões em Anvils novos, confere que devolvem o mesmo JSON e conta linhas de código (`cloc`) e conceitos (marcas `// [n]`). Saída: `4.5-comparacao/results/resultado.json`.

### Resultado (2026-12-16)

| Versão | Linhas de código | Conceitos | Quais |
|---|---|---|---|
| web3 v1 | 25 | 11 | 1 2 4 5 6 9 10 11 12 13 14 |
| ethers v6 | 24 | 10 | 1 2 4 5 9 10 11 12 13 14 |
| viem | 33 | 11 | 1 2 3 4 5 9 10 11 12 13 14 |
| biblioteca | 23 | 9 | 1 2 4 5 10 11 12 13 14 |

Neste roteiro a diferença é pequena: a biblioteca tira a espera do recibo (9) e o limite de gas (6) do código, mas ethers já esconde o gas e fica a uma linha. As versões foram escritas pela mesma pessoa que escreveu a biblioteca, o que é um viés a declarar no artigo. A extração do motivo do revert é o ponto mais frágil nas versões diretas: web3 depende do texto da mensagem do nó (`execution reverted: …`) e viem exige percorrer a cadeia de erros.
