# Avaliação da biblioteca

Experimentos do artigo. Fica fora do repositório da biblioteca e usa os pacotes de lá como dependência local (`file:../biblioteca-geração-contratos/packages/*`), sem publicar.

## Preparação

Requer Node 22.18 ou superior (roda `.ts` direto), o Foundry (`anvil`, e `forge` no PATH para recompilar) e o `cloc` no PATH (só no 4.5). O 4.2 e o 4.4 também leem o commit `48d1809` do repositório StreamingChain, na pasta vizinha `../StreamingChain-repositório`, e usam a porta 7545.

```powershell
npm run build --prefix ../biblioteca-geração-contratos
npm install
npm run compile
```

Os pacotes locais são consumidos pelo `dist`: depois de alterar a biblioteca, rode o build de novo. Os contratos já vêm compilados em `out/`; `npm run compile` só é necessário se eles mudarem.

## Reproduzir cada experimento

| Experimento | Comando | O que faz |
|---|---|---|
| 4.1 | `npm run overhead` | mede nos dois modos (Anvil e sem `eth_fillTransaction`) |
| 4.1, chamadas ao nó | `npm run overhead:rpc` | conta as chamadas nos dois modos |
| 4.2 | `npm run estudo-caso` | remonta as 4 versões do backend, executa e compara com o publicado |
| 4.3 | `npm run multirede:tabelas` | refaz as tabelas a partir dos dados brutos; medir de novo exige carteira (`npm run multirede`) |
| 4.4 | `npm run migracao` | remonta e avalia as 30 versões (original, 15 migrações, 11 corrigidas e 3 da biblioteca) e compara com o publicado |
| 4.5 | `npm run comparacao` | roda as 5 versões do roteiro e conta linhas e conceitos |

O 4.2 e o 4.4 não alteram o repositório StreamingChain nem os resultados publicados: montam as versões numa pasta temporária, a partir do commit e dos patches, e gravam em `cache/reproducao/`. No 4.4, o que se reproduz é a avaliação; gerar de novo as migrações com os modelos daria outros códigos.

## 4.1 Overhead da camada

```powershell
npm run overhead
```

Leitura, transação e deploy do contrato `Counter` com a biblioteca (adaptadores viem e web3 v1) e com viem e web3 v1 diretos, sequenciais, no mesmo Anvil. Cada variante usa uma conta própria e as variantes se alternam a cada iteração. O recibo é consultado a cada 10 ms nos quatro lados.

Quantidade por variante e rodada, configurável por variável de ambiente: `READS=200`, `WRITES=100`, `DEPLOYS=20`, `WARMUP=5`, `RUNS=5`. Cada rodada usa um Anvil novo.

Com `--sem-fill` (ou `NO_FILL=1`), as quatro variantes passam por um proxy que recusa `eth_fillTransaction` ("method not found"), simulando nós públicos sem esse método. O proxy adiciona latência igual para todas, então compare as variantes entre si dentro do mesmo modo, não os tempos absolutos entre modos.

```powershell
node 4.1-overhead/bench.ts --sem-fill   # só este modo; npm run overhead roda os dois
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

Repete as mesmas variantes através de um proxy (`lib/rpc-counter.ts`) que conta os métodos JSON-RPC de cada uma. Uma execução de aquecimento por variante fica de fora da média, porque algumas chamadas só acontecem no primeiro uso (ex.: nonce inicial). O proxy adiciona latência, então este script não mede tempo. Também aceita `--sem-fill`. Saída: `4.1-overhead/results/rpc-*.csv`, com as chamadas por operação, por variante e método (`REPS=10` por padrão).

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

Repetição em 2026-12-22 (arquivos com essa data): chamadas ao nó idênticas; na transação, viem +0,88 ms (+0,58 a +1,04) no Anvil e −0,60 ms (−0,73 a −0,50) sem `eth_fillTransaction`; web3 −1,33 ms (−1,69 a −1,17) e −2,66 ms (−3,25 a −2,32). Os tempos variam entre execuções, mas o sentido das diferenças se mantém.

## 4.2 Estudo de caso: StreamingChain-Backend

```powershell
npm run estudo-caso                      # as 4 versões, comparadas com o publicado
node 4.2-estudo-caso/run.ts <rótulo>     # só o que estiver na pasta do StreamingChain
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

## 4.3 Rede pública: custo e latência

Mesmas quatro variantes do 4.1 na **Sepolia**, com um **Anvil** como referência sem latência de rede (mesmo chainId, para usar as mesmas regras de gas). O plano previa também Arbitrum Sepolia e Polygon Amoy; o escopo foi reduzido à Sepolia, então os dados não permitem comparar L1, L2 e sidechain.

- Por sessão e variante: 50 leituras, 20 transações e 3 deploys, mais 2 de aquecimento por operação, em ordem rotativa. Três sessões, em horários diferentes (manhã, tarde e noite).
- Recibo consultado a cada 500 ms em todas as variantes, o que limita a resolução do tempo de confirmação.
- Uma conta por variante. A principal vem do `.env`; as outras três são derivadas dela, recebem saldo antes da medição e são reaproveitadas nas sessões seguintes.
- Falhas ficam registradas no CSV e fora das medianas.

Crie um `.env` nesta pasta (ignorado pelo git) com `AVAL_PRIVATE_KEY` (carteira só de teste) e `RPC_SEPOLIA`. Depois:

```bash
npm run multirede                  # Sepolia; o horário define o rótulo da sessão
NETWORK=anvil npm run multirede    # referência local
npm run multirede:tabelas          # gera 4.3-multirede/tabelas.md dos dados brutos, sem rede
```

### Resultado (2026-12-21 e 22)

Tabelas completas em [`4.3-multirede/tabelas.md`](4.3-multirede/tabelas.md). Mediana das três sessões na Sepolia:

| Variante | Leitura (150) | Transação (60) | Deploy (9) | Custo por transação (gwei) |
|---|---|---|---|---|
| biblioteca+viem | 164 ms | 12,3 s | 12,2 s | 7,9 a 25,0 |
| viem | 163 ms | 12,5 s | 12,4 s | 7,9 a 24,7 |
| biblioteca+web3 | 166 ms | 11,7 s | 11,5 s | 69.050 a 69.068 |
| web3 | 162 ms | 11,9 s | 12,0 s | 69.051 a 69.068 |

- **Latência:** na rede pública, a espera do bloco (cerca de 11 a 12 s) domina. A biblioteca não aparece como mais lenta em transações nem deploys, e o processamento próprio (validar, nonce e normalizar) soma menos de 1 ms.
- **Gas:** idêntico nas quatro variantes (27.617 por transação, 680.927 por deploy).
- **Custo:** o web3 v1 usa gorjeta fixa de 2,5 gwei, com ou sem a biblioteca, enquanto o viem segue o preço da rede. Com a Sepolia quase de graça, a razão foi de milhares de vezes e mudou com a hora; ela não deve ser generalizada para outras redes. A biblioteca mantém a taxa padrão de cada adaptador, então **trocar de adaptador pode mudar o custo**.
- **Espera de mais um bloco:** 17 de 120 transações com viem passaram de 18 s, contra 7 de 120 com web3. A gorjeta maior é uma explicação possível, não testada.

Limites:

- Uma sessão por período, em dois dias seguidos, uma máquina, um provedor de RPC e uma rede de testes.
- Só 3 deploys por variante e sessão: servem de indicação, e o p95 deles é quase o máximo.
- Na primeira execução da noite, 7 deploys com web3 falharam por falta de saldo, porque o script reservava pouco para a gorjeta de 2,5 gwei. A reserva foi corrigida e os deploys das quatro variantes foram refeitos cerca de meia hora depois; as tabelas usam só a repetição. Os dados da primeira execução estão em `results/`.

## 4.4 Migração por agente de IA × troca de adaptador

```powershell
npm run migracao                                  # todas as versões, comparadas com o publicado
node 4.4-migracao-ia/preparar.ts <pasta>          # entrada congelada (StreamingChain 48d1809)
node 4.4-migracao-ia/avaliar.ts <pasta> <rótulo>  # typecheck + 17 casos no Anvil
```

Cada migração foi feita por um subagente do Claude Code com contexto novo, restrito a uma cópia da entrada, com o prompt fixo de [`prompt.md`](4.4-migracao-ia/prompt.md) (migrar de web3 v1 para viem, sem instalar nem executar). Opus: r01–r05; Sonnet: r06–r10; Haiku: r11–r15 (versão 5.5, informada pelos próprios agentes). O avaliador foi escrito e calibrado no original antes das execuções; os hashes estão em `hashes-antes-das-execucoes.txt`, com uma correção de ambiente registrada (Anvil com chainId 1337, o do Ganache). Diffs em `migracoes/`, relatos dos agentes em `relatos/`, resultados em `results/`.

O oráculo é o comportamento pretendido do original. O original falha em 3 dos 17 casos (gas do deploy, revert e concorrência); por isso a tabela separa **regressões** (casos que o original passa e a versão falha) de **correções** (o contrário).

### Resultado (2026-12-16)

| Versão | Typecheck (tsconfig do backend) | Casos | Regressões | Correções |
|---|---|---|---|---|
| original (web3 v1) | 0 erros | 14/17 | — | — |
| r01 Opus | 206 erros (fontes `.ts` do `ox` puxadas pelos tipos de `viem/chains`) | 13/17 | endereço sem checksum | — |
| r02 Opus | 0 | 14/17 | — | — |
| r03 Opus | 4 | 14/17 | — | — |
| r04 Opus | 0 | 14/17 | — | — |
| r05 Opus | 0 | 14/17 | — | — |
| r06 Sonnet | 0 | 12/17 | endereço, recibo | — |
| r07 Sonnet | 0 | 13/17 | recibo | — |
| r08 Sonnet | 0 | 14/17 | recibo | gas do deploy |
| r09 Sonnet | 0 | 15/17 | — | gas do deploy |
| r10 Sonnet | 0 | 12/17 | endereço, recibo | — (revert passa a não lançar) |
| r11 Haiku | 0 | 12/17 | endereço, recibo | — |
| r12 Haiku | 4 | 13/17 | endereço | — |
| r13 Haiku | 3 | 12/17 | endereço, recibo | — |
| r14 Haiku | 5 | não carrega | `privateKeyToAccount` importado de `viem` | — |
| r15 Haiku | 4 | 12/17 | endereço, recibo | — |
| adoção da biblioteca (4.2, adaptador viem) | 5 (bigint com `target` ES5) | 10/17 | 4× tipo de retorno (bigint), recibo, parâmetros de gas | gas do deploy, revert |
| adoção corrigida (limite fixo na rede, `target` ES2020), viem | 0 | 12/17 | 4× tipo de retorno (bigint), recibo | gas do deploy, revert, concorrência |
| adoção corrigida, web3 | 0 | 12/17 | iguais às do viem | iguais às do viem |

Resumo:
- **Sem regressão:** Opus 4/5, Sonnet 1/5, Haiku 0/5. **Compila com o tsconfig do backend e sem regressão:** Opus 3/5, Sonnet 1/5, Haiku 0/5.
- **Nenhuma migração recupera o motivo do revert:** todas mantêm o gas fixo, a transação é minerada e reverte, e o recibo não traz o motivo. Várias alegaram ter corrigido o tratador de erros, mas o caso continua falhando. r10 passa a devolver sucesso em transação revertida.
- **Nenhuma migração resolve a concorrência** (o original também falha: nonce repetido).
- **Duas corrigem o gas do deploy** (r08, r09), por decisão própria; 13 mantêm o bug de propósito para preservar o valor.
- **A adoção da biblioteca tem mais regressões que as boas migrações**, porque adota de propósito o formato normalizado (bigint, recibo `status: 'success'`) e a estimativa de gas no lugar do limite fixo; corrige o gas do deploy e o motivo do revert, mas falha na concorrência por outro motivo: as três transações estimam o gas sobre o mesmo estado e a que dispara o pagamento (5ª visualização) fica sem gas, reportada como "revert sem motivo". Depois de adotada, a troca de adaptador web3 → viem não muda nenhum caso (4.2).

Correção (change `handle-out-of-gas-and-fixed-gas-limit` da biblioteca): a falta de gas passou a ser `kind: 'out-of-gas'`, e a rede passou a aceitar um limite fixo. A adoção declara `gas: 6_721_975n`, como o original, e o `tsconfig` do backend passou a `target`/`lib` ES2020 (literais bigint). Com isso a adoção compila, passa nos três casos em que o original falha e só diverge no formato normalizado (bigint e recibo), que é decisão de projeto. Trocar o adaptador para web3 não muda nenhum caso. Patch: `4.2-estudo-caso/results/adocao-viem-gas-fixo.patch`.

### Correções manuais até passar

Protocolo: corrigir à mão só o que impede a migração de igualar o original, ou seja, erros de compilação no projeto e casos em que o original passa e a migração falha, com a menor mudança possível e sem corrigir as três falhas do próprio original. As correções estão em `4.4-migracao-ia/correcoes/aplicar.cjs` (aplicável às cópias das migrações) e, por execução, em `correcoes/rNN.patch`; os resultados em `results/rNN-corrigida.json`.

| Execução | Linhas (+/−) | O que foi corrigido |
|---|---|---|
| r02, r04, r05, r09 | 0 | nada |
| r03 Opus | +1 −1 | anotação de tipo no conversor do recibo |
| r07 Sonnet | +1 −1 | recibo no formato web3 |
| r08 Sonnet | +1 −1 | recibo no formato web3 (status) |
| r06 Sonnet | +3 −3 | endereço com checksum, recibo |
| r11 Haiku | +3 −3 | endereço, recibo |
| r12 Haiku | +3 −2 | endereço, `chain: null` nas chamadas do viem |
| r10 Sonnet | +4 −2 | endereço, recibo |
| r15 Haiku | +4 −3 | endereço, recibo, `chain: null` |
| r01 Opus | +5 −5 | endereço; `viem/chains` via `require` e `chain` tipado (2 arquivos) |
| r14 Haiku | +6 −3 | import de `viem/accounts`, `account` e `chain` nas chamadas, endereço, recibo |
| r13 Haiku | +7 −4 | endereço, recibo, `chain`, tipo do retorno de leitura |

Depois das correções, as 15 migrações compilam e passam nos mesmos 14 casos que o original (15 em r08 e r09, que também corrigem o gas do deploy). Ao todo foram 38 linhas acrescentadas e 28 removidas, mediana de 3 linhas por migração corrigida, e nenhuma correção passou de 7 linhas. Os dois defeitos mais comuns são os mesmos que a biblioteca trata por padrão: endereço sem checksum (8 de 15) e recibo fora do formato que o código chamador esperava (8 de 15). Nenhuma correção toca nas três falhas do original (motivo do revert, concorrência e, salvo r08/r09, gas do deploy), que continuam em todas as migrações e só a adoção da biblioteca resolve.

Ressalva sobre r01: os 206 erros vêm de o backend usar a resolução de módulos `node10` (padrão de `module: commonjs`), que, ao seguir os tipos de `viem/chains`, encontra as fontes `.ts` publicadas pelo pacote `ox` antes dos `.d.ts` e as checa com o `target` ES5 do projeto.

Limitações: os agentes não puderam instalar nem executar; temperatura e parâmetros não são controlados; os subagentes herdam o ambiente da sessão (há comentários `shortcut:` vindos de um plugin de estilo ativo, em r01, r03 e r12); o avaliador e as correções manuais foram feitos por quem escreveu a biblioteca.

## 4.5 Comparação com bibliotecas existentes

```powershell
npm run comparacao
```

O mesmo roteiro (deploy em duas redes, leitura, transação com recibo, revert com motivo, leitura paralela nas duas redes e saída em JSON) escrito com web3 v1, ethers v6, viem, Drift (com o adaptador viem) e a biblioteca, em `4.5-comparacao/versoes/`. A lista de conceitos e as regras estão em [`4.5-comparacao/conceitos.md`](4.5-comparacao/conceitos.md), fixadas antes de escrever as versões. O script roda as cinco versões em Anvils novos, confere que devolvem o mesmo JSON e conta linhas de código (`cloc`) e conceitos (marcas `// [n]`). Saída: `4.5-comparacao/results/resultado.json`.

### Resultado (2026-12-16; Drift em 2026-12-21)

| Versão | Linhas de código | Conceitos | Quais |
|---|---|---|---|
| web3 v1 | 25 | 11 | 1 2 4 5 6 9 10 11 12 13 14 |
| ethers v6 | 24 | 10 | 1 2 4 5 9 10 11 12 13 14 |
| viem | 33 | 11 | 1 2 3 4 5 9 10 11 12 13 14 |
| Drift 1.0.2 | 33 | 11 | 1 2 3 4 5 9 10 11 12 13 14 |
| biblioteca | 23 | 9 | 1 2 4 5 10 11 12 13 14 |

Neste roteiro a diferença é pequena: a biblioteca tira a espera do recibo (9) e o limite de gas (6) do código, mas ethers já esconde o gas e fica a uma linha. As versões foram escritas pela mesma pessoa que escreveu a biblioteca, o que é um viés a declarar no artigo. A extração do motivo do revert é o ponto mais frágil nas versões diretas: web3 depende do texto da mensagem do nó (`execution reverted: …`) e viem exige percorrer a cadeia de erros.

A Drift foi acrescentada depois das outras, com a mesma lista de conceitos. Neste roteiro ela não reduz linhas nem conceitos frente ao viem, porque a aplicação ainda cria os clientes do viem e espera o recibo. Dois comportamentos observados ao executar:

- **Leitura em cache:** depois da transação, `read` devolve o valor antigo até a aplicação invalidar o cache. A invalidação é um conceito próprio da Drift, fora da lista fixa, e não foi contada (o que a favorece).
- **Erro sem normalização:** o motivo do revert chega no formato da biblioteca cliente (com o adaptador viem, é preciso percorrer a cadeia com classes do viem; com o ethers, está em `reason`). Trocar o adaptador exige mudar esse trecho da aplicação.

O roteiro não mede o que a Drift tem de melhor, como evitar leituras repetidas, eventos e carteira de navegador.

### Trabalhos relacionados

Levantamento em [`4.5-comparacao/trabalhos-relacionados.md`](4.5-comparacao/trabalhos-relacionados.md). Nem a API REST gerada da ABI (abi2api, web3j-openapi, FireFly) nem a troca de biblioteca por adaptadores (Drift) são inéditas; na literatura, o mais próximo é o SCIP.
