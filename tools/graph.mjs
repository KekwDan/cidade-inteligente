#!/usr/bin/env node
/**
 * Gera second-brain/graph.html a partir dos wikilinks das notas .md.
 *
 *   bun run graph      (ou: node tools/graph.mjs)
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, basename, relative } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const cofre = join(aqui, "..", "second-brain");
const saida = join(cofre, "graph.html");
const modelo = join(aqui, "graph-template.html");

const chave = (s) => s.trim().normalize("NFC").toLowerCase();

function listarMd(dir) {
  const achados = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    if (entrada.name.startsWith(".")) continue;
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) achados.push(...listarMd(caminho));
    else if (entrada.name.toLowerCase().endsWith(".md")) achados.push(caminho);
  }
  return achados.sort();
}

const RE_LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;

/** links dentro de código são exemplos de sintaxe, não ligações do grafo */
const semCodigo = (texto) =>
  texto.replace(/^\s*```[\s\S]*?```/gm, "").replace(/`[^`\n]*`/g, "");

const notas = new Map();
for (const arquivo of listarMd(cofre)) {
  const titulo = basename(arquivo, ".md");
  const rel = relative(cofre, arquivo).split("\\").join("/");
  const pasta = rel.includes("/") ? rel.slice(0, rel.indexOf("/")) : "raiz";
  notas.set(chave(titulo), {
    chave: chave(titulo),
    titulo,
    grupo: pasta,
    caminho: rel,
    texto: readFileSync(arquivo, "utf8"),
    saidas: [],
    entradas: [],
  });
}

const pares = new Set();
const ausentes = new Map();

for (const nota of notas.values()) {
  const vistos = new Set();
  for (const match of semCodigo(nota.texto).matchAll(RE_LINK)) {
    const alvoChave = chave(match[1]);
    if (!alvoChave || alvoChave === nota.chave || vistos.has(alvoChave)) continue;
    vistos.add(alvoChave);

    if (!notas.has(alvoChave)) {
      if (!ausentes.has(alvoChave)) {
        ausentes.set(alvoChave, {
          chave: alvoChave,
          titulo: match[1].trim(),
          grupo: "ausente",
          caminho: "",
          texto: "Nota ainda não escrita — este link aponta para o vazio.",
          saidas: [],
          entradas: [],
        });
      }
      nota.saidas.push(alvoChave);
      ausentes.get(alvoChave).entradas.push(nota.chave);
      pares.add(`${nota.chave}\u0000${alvoChave}`);
      continue;
    }

    const alvo = notas.get(alvoChave);
    nota.saidas.push(alvoChave);
    alvo.entradas.push(nota.chave);
    pares.add(`${nota.chave}\u0000${alvoChave}`);
  }
}

for (const fantasma of ausentes.values()) notas.set(fantasma.chave, fantasma);

const listaNotas = [...notas.values()].map((n) => ({
  chave: n.chave,
  titulo: n.titulo,
  grupo: n.grupo,
  caminho: n.caminho,
  texto: n.texto,
  grau: n.saidas.length + n.entradas.length,
  saidas: n.saidas,
  entradas: [...new Set(n.entradas)],
}));

const arestas = [...pares].map((p) => {
  const [de, para] = p.split("\u0000");
  return { de, para };
});

const dados = {
  cofre: basename(cofre),
  geradoEm: new Date().toISOString(),
  notas: listaNotas.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")),
  arestas,
};

const html = readFileSync(modelo, "utf8").replace("/*__DADOS__*/", () =>
  JSON.stringify(dados),
);

writeFileSync(saida, html, "utf8");

const orfas = listaNotas.filter((n) => n.grau === 0 && n.grupo !== "ausente");
console.log(`✓ ${saida}`);
console.log(
  `  ${listaNotas.length} notas · ${arestas.length} ligações · ${ausentes.size} links quebrados`,
);
if (orfas.length) console.log(`  notas sem link: ${orfas.map((n) => n.titulo).join(", ")}`);
