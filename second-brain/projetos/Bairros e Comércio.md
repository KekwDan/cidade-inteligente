---
tipo: projeto
tags: [cidade, simulacao]
---

# Bairros e Comércio

Camada de simulação do [[Projeto Cidade 3D]]: como um conjunto de regras simples vira tecido urbano legível.

## Regras
1. Cada bairro tem densidade (0–1) e vocação (residencial, misto, comercial).
2. Quarteirão herda a densidade do bairro com ruído — vizinhos parecidos, nunca idênticos.
3. Comércio ocupa os andares térreos das vias principais; o miolo do quarteirão é residencial.
4. Área verde aparece onde a densidade cai abaixo de um limiar.

## Leitura visual
Altura comunica densidade, cor comunica vocação, e a fachada comercial cria uma linha contínua que o olho segue — o equivalente urbano de um [[Wikilinks|link]] entre quarteirões.

## O que ainda não funciona
Bairros isolados parecem dioramas separados. Falta a **aresta**: uma via de ligação com fluxo visível. É o mesmo problema de um cofre com grupos sem ponte — ver [[Pensar por associação]].

## Ligado a
[[Projeto Cidade 3D]] · [[Three.js e Renderização]] · [[MOC - Ideias]]
