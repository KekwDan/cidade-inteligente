---
tipo: projeto
status: ativo
tags: [projeto, threejs, cidade]
---

# Projeto Cidade 3D

Ilha procedural renderizada em Three.js, com bairros, comércio e leitura visual do tecido urbano. É o estudo de caso de [[MOC - Aprendizado]] dentro de [[MOC - Projetos]].

## Objetivo
Uma cena navegável (orbitar e zoom) em que a forma dos quarteirões comunica a função do bairro — residencial denso, comércio de rua, área verde.

## Peças
- [[Three.js e Renderização]] — câmera, luz, instancing, orçamento de frame
- [[Bairros e Comércio]] — regras que geram a cidade
- Malha viária — grafo de ruas, ligando quarteirões

## Estado
- [x] ilha com contorno e terreno
- [x] bairros com densidade variável
- [x] comércio como camada de fachada
- [ ] fachadas com variação por rua
- [ ] HUD mínima de navegação

## Ideia em aberto
Tratar a cidade como grafo — igual ao grafo deste cofre, mas em 3D. Ver [[MOC - Ideias]]: nós = quarteirões, arestas = ruas, e o caminho mais curto vira animação de tráfego.

## Ligado a
[[MOC - Projetos]] · [[Three.js e Renderização]] · [[Bairros e Comércio]]
