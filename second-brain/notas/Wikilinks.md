---
tipo: nota
tags: [sintaxe, links]
---

# Wikilinks

Sintaxe de ligação entre arquivos `.md` sem caminho: `[[Nome da nota]]`. É o que transforma uma pasta de arquivos num grafo.

## Formas
```md
[[Nota Atômica]]                 → link simples
[[Nota Atômica|nota pequena]]    → texto exibido diferente
[[Nota Atômica#Densidade]]       → link para um cabeçalho
![[imagem.png]]                  → embutir arquivo
```

## O que o link carrega
O nome do arquivo é a chave. O texto ao redor é o motivo da ligação. Por isso `[[nota]]` solto numa lista vale menos que "isso é o oposto de [[Nota Atômica]]" no meio de um parágrafo.

## Convenções deste cofre
- Nome do arquivo em Maiúsculas Iniciais, sem `/` e sem `#` (reservados pela sintaxe).
- Um link só aponta para algo que existe — link quebrado vira dívida.
- Toda nota termina com um bloco "Ligado a".

## Efeito colateral bom
Ao escrever `[[` o editor sugere arquivos existentes, e isso me lembra de conexões que eu não tinha planejado. É [[Pensar por associação]] com autocomplete.

## Ligado a
[[Zettelkasten]] · [[Mapa de Conteúdo (MOC)]] · [[Como usar este cofre]]
