---
tipo: projeto
tags: [threejs, render, tecnica]
---

# Three.js e Renderização

Decisões técnicas do [[Projeto Cidade 3D]]: o que custa frame e o que é barato.

## Orçamento
| Recurso | Alvo | Motivo |
| --- | --- | --- |
| draw calls | < 150 | cada material novo é uma chamada |
| triângulos | < 500k | GPU de notebook comum |
| texturas | < 40 MB | carregamento em rede doméstica |
| frame | 16,6 ms | 60 fps com margem |

## Instancing é a alavanca principal
Prédios repetem geometria e diferem em escala, cor e posição. `InstancedMesh` resolve milhares de caixas com uma draw call — é o que permite a densidade descrita em [[Bairros e Comércio]] sem derrubar o frame.

## Luz
Uma direcional com sombra + ambiente assado é suficiente. Sombras dinâmicas em cena grande custam caro; alternativa é oclusão pintada na cor do material.

## Câmera
Orbital, com limites de zoom e ângulo para não revelar o vazio além da ilha. Sem controle livre total: a cena é uma maquete, não um mundo.

## Ligado a
[[Projeto Cidade 3D]] · [[MOC - Projetos]] · [[MOC - Ideias]]
