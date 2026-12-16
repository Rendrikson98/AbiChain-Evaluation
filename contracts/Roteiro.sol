// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// Contrato do experimento 4.5: uma leitura, uma escrita e um revert com mensagem.
contract Roteiro {
    uint256 public counter;

    constructor(uint256 start) { counter = start; }

    function increment() external { counter += 1; }

    function decrementBy(uint256 n) external {
        require(n <= counter, "valor maior que o contador");
        counter -= n;
    }
}
