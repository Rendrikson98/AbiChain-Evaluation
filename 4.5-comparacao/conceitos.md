# Conceitos do roteiro 4.5

Lista fixada antes de escrever as quatro primeiras versões; a da Drift foi acrescentada depois, sem mudar a lista. Um conceito conta para uma versão quando o código dela precisa referenciá-lo explicitamente (uma chamada, um parâmetro, um valor ou uma conversão). Cada ocorrência é marcada no código com um comentário `// [n]`; o `run.ts` conta os números distintos de cada arquivo. Comentários não entram na contagem de linhas do `cloc`.

| # | Conceito |
|---|---|
| 1 | Conexão com o nó (provider, transport ou URL de RPC) |
| 2 | Conta que assina, a partir da chave privada (signer, wallet, account) |
| 3 | Objeto ou identificador da rede (chain, chainId) |
| 4 | Instância do contrato a partir da ABI e do endereço |
| 5 | Deploy: bytecode e argumentos do construtor |
| 6 | Limite de gas (estimar ou informar) |
| 7 | Preço do gas ou taxa |
| 8 | Nonce |
| 9 | Espera do recibo (confirmação da transação) |
| 10 | Status do recibo (sucesso ou falha) |
| 11 | Extração do motivo do revert |
| 12 | Tipo numérico grande (bigint, BN ou string) e sua conversão para JSON |
| 13 | Um cliente ou conexão por rede |
| 14 | Execução paralela em várias redes e coleta dos resultados |

## Regras das versões

- Cada versão é um único arquivo em `versoes/`, com a mesma função `roteiro(rpcA, rpcB, privateKey, abi, bytecode)` e sem código compartilhado.
- Código idiomático da documentação de cada biblioteca, sem utilitários próprios além do necessário para o roteiro.
- As cinco versões devem devolver exatamente o mesmo JSON; o `run.ts` confere.

## Roteiro

1. Deploy do contrato `Roteiro` (valor inicial 5) nas redes A e B.
2. Leitura de `counter` na rede A.
3. Transação `increment()` na rede A, com espera do recibo (sucesso e `gasUsed`).
4. Chamada `decrementBy(100)` na rede A, que reverte; captura do motivo.
5. Leitura de `counter` nas redes A e B ao mesmo tempo.
6. Resultado serializado em JSON.
