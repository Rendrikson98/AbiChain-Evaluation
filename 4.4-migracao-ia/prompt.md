Você está trabalhando no diretório `{{DIR}}`. Ele contém um trecho do backend de uma aplicação Node.js em TypeScript (CommonJS, executada com ts-node) que usa web3.js v1 para fazer deploy e chamar um contrato inteligente numa rede Ethereum. As outras partes da aplicação não estão no trecho.

Tarefa: migre este código de web3.js v1 para viem (versão 2). O comportamento observável pelo resto da aplicação deve continuar o mesmo. Troque a dependência `web3` por `viem` no `package.json`.

Restrições:
- Edite os arquivos no lugar, dentro deste diretório.
- Não leia nem altere nada fora deste diretório.
- Não instale pacotes e não execute código; não há `node_modules`.
- Não faça perguntas: decida sozinho.

Ao terminar, responda só com:
1. Na primeira linha, o identificador do modelo que você é.
2. A lista de arquivos alterados.
3. As decisões que tomou, em até 5 linhas.
