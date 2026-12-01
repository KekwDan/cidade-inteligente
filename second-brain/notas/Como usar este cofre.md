---
tipo: nota
tags: [guia, cofre]
---

# Como usar este cofre

Manual curto do próprio segundo cérebro. Se uma regra aqui não estiver sendo seguida na prática, a regra está errada — não a prática.

## Estrutura
```
second-brain/
├── 00 - Início.md        → porta de entrada
├── mocs/                 → mapas de conteúdo (índices com curadoria)
├── notas/                → notas atômicas e permanentes
├── projetos/             → notas de trabalho em andamento
└── graph.html            → grafo gerado (não editar à mão)
```

## Abrir no Obsidian
1. *Open folder as vault* → escolher `second-brain`.
2. O grafo nativo fica no ícone de rede lateral.
3. `Ctrl+O` navega por nome; `[[` autocompleta links.

## Regenerar o grafo
Na raiz do projeto:
```bash
bun run graph      # ou: node tools/graph.mjs
```
O script lê todos os `.md`, extrai os `[[wikilinks]]`, e reescreve `second-brain/graph.html` com nós, arestas e o texto renderizado de cada nota.

## Convenções
- Nome de arquivo sem `/` nem `#` ([[Wikilinks]] reserva esses caracteres).
- Frontmatter com `tipo` e `tags`.
- Toda nota termina com "## Ligado a" e pelo menos dois links.
- Nota órfã é tarefa pendente, não nota.

## Ligado a
[[MOC - Método]] · [[Second Brain (PARA)]] · [[Mapa de Conteúdo (MOC)]]
