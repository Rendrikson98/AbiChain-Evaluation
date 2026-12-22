# Trabalhos relacionados

Levantamento feito em 2026-12-21. Buscas na web, no Crossref e no arXiv; versões e datas conferidas no npm e no GitHub na mesma data. Não é uma revisão sistemática: não houve string de busca fixa, critérios de inclusão nem consulta a IEEE Xplore, ACM DL ou Scopus.

## Resposta curta

- **Já existe API REST gerada a partir da ABI?** Sim, desde 2018 (`abi2api`), e há opção mantida hoje (Hyperledger FireFly). A geração de REST **não pode ser apresentada como contribuição inédita**.
- **Já existe biblioteca TypeScript que troca viem, web3 e ethers por adaptadores?** Sim: a **Drift**. A troca de adaptador, sozinha, também não é inédita.
- **O que não encontramos reunido em um só trabalho:** normalização de recibos e de erros verificada por uma suíte de conformidade única entre adaptadores, suporte a web3 v1 (código legado), nonce, teto de custo e telemetria no núcleo, e REST embutido na aplicação. "Não encontramos" vale para este levantamento; não prova ausência.

## 1. Acesso uniforme a contratos (literatura)

| Trabalho | O que propõe | Diferença para a biblioteca |
|---|---|---|
| Falazi et al., *Process-Based Composition of Permissioned and Permissionless Blockchain Smart Contracts*, IEEE EDOC 2019, [10.1109/edoc.2019.00019](https://doi.org/10.1109/edoc.2019.00019) | Composição de contratos de blockchains diferentes em processos de negócio | Outro nível: processo, não código da aplicação. Só o registro bibliográfico foi conferido |
| Lamparelli et al., *Smart Contract Locator (SCL) and Smart Contract Description Language (SCDL)*, LNCS, 2020, [10.1007/978-3-030-45989-5_16](https://doi.org/10.1007/978-3-030-45989-5_16) | Endereço (URL) e descrição em JSON de contratos, independentes da blockchain | Cria uma linguagem de descrição nova; a biblioteca usa a ABI, que já existe |
| Falazi et al., *Smart Contract Invocation Protocol (SCIP)*, LNCS, 2020, [10.1007/978-3-030-49435-3_9](https://doi.org/10.1007/978-3-030-49435-3_9) | Protocolo único para invocar funções e consultar ou assinar eventos, por meio de um gateway | Exige operar um gateway; a biblioteca roda dentro da aplicação |
| Falazi et al., *Unified Integration of Smart Contracts Through Service Orientation*, IEEE Software 37(4), 2020, [10.1109/MS.2020.2994040](https://doi.org/10.1109/MS.2020.2994040) | Junta SCL, SCDL e SCIP; protótipo com gateways JSON-RPC e adaptadores para Ethereum e Hyperledger Fabric | Cobre blockchains heterogêneas e eventos, que a biblioteca não cobre. Não trata de trocar a biblioteca cliente |

O problema descrito por esse grupo é o mesmo ponto de partida: APIs, formatos e autenticação próprios de cada blockchain, repetidos a cada rede. **São os trabalhos acadêmicos mais próximos e devem abrir a seção.** A diferença central é onde fica a abstração: eles a colocam entre a aplicação e a **blockchain** (gateway e protocolo); a biblioteca, entre a aplicação e a **biblioteca cliente**, restrita a redes EVM.

Invocação de contrato a contrato entre blockchains é outro problema e deve ser citada só para delimitar o escopo, por exemplo *Towards Cross-Blockchain Smart Contracts* ([arXiv:2010.07352](https://arxiv.org/abs/2010.07352)).

## 2. API REST a partir da ABI ou do contrato

| Ferramenta | Como funciona | Situação em 2026-12-21 |
|---|---|---|
| [abi2oas](https://www.npmjs.com/package/abi2oas) / [abi2api](https://github.com/Eximchain/abi2api) (Eximchain) | Gera, pela linha de comando, a especificação OpenAPI e um servidor Node.js com web3.js | Última versão no npm em 2018 |
| [web3j-openapi](https://github.com/LFDT-web3j/web3j-openapi) | Gera projeto servidor e cliente em Java a partir de Solidity, com Swagger UI | Ativo (último push em 2026-08) |
| [Hyperledger FireFly](https://github.com/hyperledger-firefly/firefly/blob/main/doc-site/docs/tutorials/custom_contracts/ethereum.md) | Recebe a ABI em tempo de execução e publica API HTTP, OpenAPI e Swagger UI do contrato; também trata eventos | Ativo (último push em 2026-12) |
| [thirdweb Engine](https://github.com/thirdweb-dev/engine) | Servidor HTTP para ler, escrever e implantar contratos | Repositório arquivado; a documentação aponta para a versão em nuvem |
| [Hyperledger Cacti](https://github.com/hyperledger-cacti/cacti) | Framework de interoperabilidade; o conector Ethereum tem API definida em OpenAPI | Ativo; API do conector, não uma rota por função do contrato |

Há ainda um pedido de patente nos EUA sobre gerar uma API REST específica do contrato a partir da ABI ([US 2021/0103582](https://patents.justia.com/patent/20210103582)). Visto só pelo resumo do buscador; ler antes de citar.

**Diferença do `@abichain/rest`:** é uma função `Request → Response` dentro da aplicação, sem servidor próprio nem código gerado, e recusa na criação a configuração insegura (escrita desligada por padrão, `authorize` obrigatório e teto de custo). FireFly é o equivalente mais completo, ao custo de operar a plataforma.

## 3. Bibliotecas agnósticas da biblioteca cliente

**Drift** ([`@gud/drift`](https://github.com/ryangoree/drift) 1.0.2, 2025-09-15; antes `@delvtech/drift`, sucessora do `evm-client`) é a concorrente direta: "write once, run anywhere" sobre viem, web3.js e ethers, com adaptadores em pacotes separados. Comparação pela leitura do README e do código publicado; o cache e o formato dos erros foram confirmados executando (ver o README da avaliação):

| Aspecto | Drift 1.0.2 | Biblioteca |
|---|---|---|
| Adaptadores | viem, web3 **v4** (`^4.16.0`), ethers v5 e v6 | viem, web3 **v1** |
| Recibo normalizado | Sim (`status`, gas em bigint) | Sim, mais `costWei` e rede |
| Espera do recibo | Separada (`waitForTransaction` ou `onMined`) | Embutida no envio |
| Nonce | Repassado pela aplicação à biblioteca cliente | Gerenciado no núcleo |
| Margem de gas, teto de custo | Não encontrado no código | Sim |
| Telemetria por fase | Não encontrado no código | Sim |
| Classificação de erros (revert, falta de gas, saldo…) | Não: o erro de revert chega no formato da biblioteca cliente e muda com o adaptador (confirmado com viem e ethers) | Sim (`kind`), igual entre adaptadores |
| Várias redes numa chamada (`all`) | Não encontrado | Sim |
| REST a partir da ABI | Não encontrado | Sim |
| Cache de leituras, mocks de teste | Sim | **Não** |
| Eventos, carteira de navegador | Sim | **Não** (fase 2) |

Outros:

- [CoW Protocol SDK](https://github.com/cowprotocol/cow-sdk): o mesmo padrão, com adaptadores viem e ethers v5/v6, para uso interno do SDK.
- [TypeChain](https://github.com/dethcrypto/TypeChain) (arquivado) e [ABIType](https://www.npmjs.com/package/abitype): tipos TypeScript a partir da ABI. Dão segurança de tipos, não troca de biblioteca.

## 4. Motivação: bibliotecas que saem de manutenção

A ChainSafe [encerrou o web3.js](https://blog.chainsafe.io/web3-js-sunset/) e o arquivou em março de 2025, recomendando viem e ethers. O [guia oficial de migração para o viem](https://docs.web3js.org/guides/migration_viem/) parte do web3 v4, não do v1. É o caso concreto que justifica isolar a biblioteca cliente e estudar código em web3 v1.

## 5. Migração de bibliotecas com LLMs (para o 4.4)

| Trabalho | Resultado conferido no resumo |
|---|---|
| Islam et al., *An Empirical Study of Python Library Migration Using Large Language Models*, [arXiv:2504.13272](https://arxiv.org/abs/2504.13272) | 321 migrações reais em Python. GPT-4o acerta 94% das mudanças de código, mas só 64% das migrações passam nos mesmos testes que a do desenvolvedor |
| Islam et al., *MigrateLib*, [arXiv:2510.08810](https://arxiv.org/abs/2510.08810) | Ferramenta com LLM e análises estática e dinâmica. 32% das migrações saem totalmente corretas |

Nosso 4.4 aponta na mesma direção: 5 de 15 migrações saíram sem regressão, e as outras exigiram poucas linhas. **Os números não são comparáveis diretamente:** linguagem, modelos, métrica e tamanho da amostra são outros, e o nosso é um único sistema. Não encontramos estudo desse tipo sobre bibliotecas de acesso a blockchain.

## Consequências para o artigo

1. Posicionar a contribuição na **combinação avaliada** (normalização guiada pela ABI, conformidade entre adaptadores, medições do 4.1 ao 4.4), não na troca de adaptador nem no REST isoladamente.
2. Citar a Drift como trabalho mais próximo na prática e o SCIP na literatura, e declarar o que elas têm e a biblioteca não: eventos, cache e blockchains não EVM.
3. A Drift entrou como quinta versão do roteiro do 4.5: 33 linhas e 11 conceitos, contra 23 e 9 da biblioteca. O argumento mais forte não é a contagem, e sim o erro de revert, que na Drift depende do adaptador escolhido.
4. Antes de submeter: ler por completo os quatro trabalhos do grupo de Stuttgart (aqui, lidos trechos de dois) e repetir a busca em IEEE Xplore, ACM DL e Scopus.
