// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// Contrato mínimo dos experimentos: uma leitura e uma escrita com custo estável.
contract Counter {
    uint256 public counter;

    constructor(uint256 start) { counter = start; }

    function increment() external { counter += 1; }
}
