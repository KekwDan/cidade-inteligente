import { CITY, ISLAND } from '../config.js';
import { islandRadiusAt } from './islandShape.js';

// --- Malha viária ---------------------------------------------------------
// Grade explícita: todas as vias atravessam a cidade de ponta a ponta e se
// cruzam de verdade. As distâncias entre eixos variam por setor, o que dá
// quadras de 43 m a 95 m sem trechos secos nem ruas interrompidas.
const VERTICAL = [
  { offset: -160, width: 10, kind: 'street' },
  { offset: -80, width: 10, kind: 'street' },
  { offset: 0, width: 16, kind: 'avenue' }, // Avenida Central (viaduto)
  { offset: 80, width: 10, kind: 'street' },
  { offset: 160, width: 10, kind: 'street' },
];

const HORIZONTAL = [
  { offset: -160, width: 10, kind: 'street' },
  { offset: -80, width: 14, kind: 'avenue' }, // Avenida do Aeroporto
  { offset: 0, width: 10, kind: 'street' },
  { offset: 80, width: 10, kind: 'street' },
  { offset: 160, width: 16, kind: 'avenue' }, // Avenida do Porto -> ponte
  { offset: 216, width: 10, kind: 'street', to: 279 }, // desce até o cais do canal
];

// Malha da margem leste do canal, conectada pela ponte estaiada. O eixo da
// ponte desce até a praia, a Rua do Cais corre junto ao canal e a Rua da Praia
// fecha o bairro no sul: as três vias se encontram, então nenhuma rua termina
// em fundo de quadra nem no gramado.
const EAST_VERTICAL = [
  { offset: 322, width: 9, kind: 'street', from: 221, to: 267 }, // Rua do Cais
  { offset: 360, width: 14, kind: 'street', from: 160, to: 267 }, // eixo da ponte
];
const EAST_HORIZONTAL = [
  { offset: 216, width: 10, kind: 'street', from: 317.5, to: 420 }, // interna -> orla leste
  { offset: 263.5, width: 7, kind: 'street', from: 317.5, to: 367 }, // Rua da Praia
];

// Canal de maré no sudeste da ilha, entre o aeroporto (norte) e a margem
// leste (sul). A ponte estaiada o transpõe no eixo da Avenida do Porto.
export const CANAL = {
  minX: 288,
  maxX: 314,
  minZ: 140,
  maxZ: 262,
  waterY: 0.07,
};

export const BRIDGE = {
  z: 160,
  fromX: 260,
  toX: 353,
  towerX: 301,
  deckY: 4.4,
};

// Bairro da margem leste: quadras reais servidas pela rua da ponte.
export const EAST_BANK = { minX: 322, maxX: 398, minZ: 168, maxZ: 264 };

// Marcos urbanos ancorados em coordenadas, resolvidos para o quarteirão que
// os contém — sem depender da ordem em que a malha foi fatiada.
const LANDMARKS = [
  { key: 'portodigital', x: 212, z: 118 },
  { key: 'marcozero', x: 212, z: 240 },
  { key: 'mall', x: -41, z: -39 },
  { key: 'plaza', x: -120, z: 40 },
  { key: 'plaza', x: 41, z: 118 },
];

const WATERFRONT = { maxZ: 260, minZ: 221 };

function boundaryRadiusAt(x, z) {
  return islandRadiusAt(Math.atan2(z, x));
}

// Alcance do trecho de via que sai da malha e chega à esplanada costeira.
function boardwalkReach(originX, originZ, stepX, stepZ, halfWidth, margin) {
  const gapAt = (t, offset) => {
    const x = originX + stepX * t - stepZ * offset;
    const z = originZ + stepZ * t + stepX * offset;
    return Math.hypot(x, z) - boundaryRadiusAt(x, z);
  };
  const reachFor = (offset) => {
    let low = 0;
    let high = 4;
    while (gapAt(high, offset) < margin && high < 600) {
      low = high;
      high *= 2;
    }
    for (let step = 0; step < 28; step += 1) {
      const middle = (low + high) / 2;
      if (gapAt(middle, offset) < margin) low = middle;
      else high = middle;
    }
    return high;
  };
  return Math.max(reachFor(-halfWidth), reachFor(0), reachFor(halfWidth));
}

function pointInRect(x, z, rect, margin = 0) {
  return (
    x >= rect.minX - margin &&
    x <= rect.maxX + margin &&
    z >= rect.minZ - margin &&
    z <= rect.maxZ + margin
  );
}

// Zonas: cada quarteirão recebe uma função urbana clara. O centro tecnológico
// fica compacto, o comércio acompanha a Avenida do Porto, a orla vira parque
// linear e os bairros residenciais ocupam o oeste e o norte.
function zoneFor(block) {
  if (block.eastBank) {
    return block.quayFront ? 'plaza' : 'historic';
  }

  for (const mark of LANDMARKS) {
    if (pointInRect(mark.x, mark.z, block)) return mark.key;
  }

  const cx = block.centerX;
  const cz = block.centerZ;

  // Orla sul: parque linear e, a leste, o casario histórico à beira-mar.
  if (cz > WATERFRONT.minZ) {
    return cx >= 85 ? 'historic' : 'waterfront';
  }

  // Corredor de comércio e serviços da Avenida do Porto.
  if (cz >= 168) return 'commerce';

  // Núcleo tecnológico compacto no centro-norte (não alcança o extremo norte).
  if (cz > -170 && cz < 60 && Math.abs(cx) <= 80) return 'skyscrapers';

  // Comércio de rua acompanhando a Avenida Central no trecho sul do centro.
  if (Math.abs(cx) <= 80 && cz >= 85) return 'commerce';

  return 'residential';
}

export function createLayout(config = CITY) {
  const {
    seed,
    cityWidth,
    cityDepth,
    sidewalkWidth,
    curbHeight,
    cornerRadius,
    stubLength,
  } = config;

  const width = cityWidth;
  const depth = cityDepth;
  const minX = -width / 2;
  const minZ = -depth / 2;
  const maxX = minX + width;
  const maxZ = minZ + depth;

  const streets = [];
  const blocks = [];

  const verticals = VERTICAL.map((street) => ({ ...street, axis: 'z', from: minZ, to: maxZ }));
  const horizontals = HORIZONTAL.map((street) => ({
    ...street,
    axis: 'x',
    from: minX,
    to: street.to ?? maxX,
  }));

  // --- Eixos que saem da malha ------------------------------------------
  const southTheta = Math.PI / 2;
  const southStreet = verticals.find((street) => street.offset === 0);
  const southReach = Math.max(
    stubLength,
    boardwalkReach(southStreet.offset, maxZ, 0, 1, southStreet.width / 2, 3),
  );
  const amusementAnchor = {
    x: southStreet.offset,
    z: islandRadiusAt(southTheta) + ISLAND.boardwalkWidth,
  };

  // Acesso leste ao aeroporto, alinhado com a Avenida do Aeroporto.
  const airportStreet = horizontals.find((street) => street.offset === -80);
  const airportStub = 32;
  const airportAnchor = { x: maxX + airportStub, z: airportStreet.offset };

  // --- Quarteirões da malha principal ------------------------------------
  const columns = [-width / 2, ...VERTICAL.map((street) => street.offset), width / 2];
  const rows = [-depth / 2, ...HORIZONTAL.map((street) => street.offset), depth / 2];

  const addBlock = (rect, extra = {}) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    if (w < 8 || d < 8) return;

    const sidewalk = Math.min(sidewalkWidth, Math.min(w, d) * 0.2);
    const block = {
      id: blocks.length,
      minX: rect.minX,
      maxX: rect.maxX,
      minZ: rect.minZ,
      maxZ: rect.maxZ,
      centerX: (rect.minX + rect.maxX) / 2,
      centerZ: (rect.minZ + rect.maxZ) / 2,
      sidewalk,
      radius: Math.min(cornerRadius, Math.min(w, d) * 0.22),
      lot: {
        minX: rect.minX + sidewalk,
        maxX: rect.maxX - sidewalk,
        minZ: rect.minZ + sidewalk,
        maxZ: rect.maxZ - sidewalk,
      },
      zone: 'residential',
      ...extra,
    };
    block.zone = zoneFor(block);
    blocks.push(block);
  };

  // Recuo de cada célula até a borda do asfalto da via vizinha. A consulta é
  // feita no eixo certo, porque x = 0 e z = 0 têm larguras diferentes.
  const edgeBefore = (offset, axis) => {
    const specs = axis === 'z' ? VERTICAL : HORIZONTAL;
    const spec = specs.find((s) => s.offset === offset);
    return spec ? spec.width / 2 : 0;
  };
  const eastEdgeBefore = (offset, axis) => {
    const specs = axis === 'z' ? EAST_VERTICAL : EAST_HORIZONTAL;
    const spec = specs.find((s) => s.offset === offset);
    return spec ? spec.width / 2 : 0;
  };

  for (let c = 0; c < columns.length - 1; c += 1) {
    for (let r = 0; r < rows.length - 1; r += 1) {
      addBlock({
        minX: columns[c] + edgeBefore(columns[c], 'z'),
        maxX: columns[c + 1] - edgeBefore(columns[c + 1], 'z'),
        minZ: rows[r] + edgeBefore(rows[r], 'x'),
        maxZ: rows[r + 1] - edgeBefore(rows[r + 1], 'x'),
      });
    }
  }

  // --- Quarteirões da margem leste ---------------------------------------
  const eastColumns = [
    ...new Set([EAST_BANK.minX, ...EAST_VERTICAL.map((street) => street.offset), EAST_BANK.maxX]),
  ].sort((a, b) => a - b);
  const eastRows = [
    ...new Set([EAST_BANK.minZ, ...EAST_HORIZONTAL.map((street) => street.offset), EAST_BANK.maxZ]),
  ].sort((a, b) => a - b);

  for (let c = 0; c < eastColumns.length - 1; c += 1) {
    for (let r = 0; r < eastRows.length - 1; r += 1) {
      addBlock(
        {
          minX: eastColumns[c] + eastEdgeBefore(eastColumns[c], 'z'),
          maxX: eastColumns[c + 1] - eastEdgeBefore(eastColumns[c + 1], 'z'),
          minZ: eastRows[r] + eastEdgeBefore(eastRows[r], 'x'),
          maxZ: eastRows[r + 1] - eastEdgeBefore(eastRows[r + 1], 'x'),
        },
        { eastBank: true, quayFront: c === 0 },
      );
    }
  }

  // --- Ruas: todas contínuas dentro do seu setor -------------------------
  for (const street of verticals) {
    streets.push({
      axis: 'z',
      offset: street.offset,
      width: street.width,
      kind: street.kind,
      from: street.from,
      to: street.to,
    });
  }
  for (const street of horizontals) {
    streets.push({
      axis: 'x',
      offset: street.offset,
      width: street.width,
      kind: street.kind,
      from: street.from,
      to: street.to,
    });
  }
  for (const street of EAST_VERTICAL) {
    streets.push({
      axis: 'z',
      offset: street.offset,
      width: street.width,
      kind: street.kind,
      from: street.from ?? EAST_BANK.minZ,
      to: street.to ?? EAST_BANK.maxZ,
    });
  }
  for (const street of EAST_HORIZONTAL) {
    streets.push({
      axis: 'x',
      offset: street.offset,
      width: street.width,
      kind: street.kind,
      from: street.from ?? EAST_BANK.minX,
      to: street.to ?? EAST_BANK.maxX,
    });
  }

  // --- Asfalto sem sobreposição e cruzamentos reais ----------------------
  const roadRects = [];
  const roadSegments = [];
  const intersections = [];

  const crossingStreets = (street, axis) =>
    (axis === 'z' ? streets.filter((s) => s.axis === 'x') : streets.filter((s) => s.axis === 'z'))
      .filter(
        (other) =>
          other.offset > street.from &&
          other.offset < street.to &&
          street.offset >= other.from &&
          street.offset <= other.to,
      )
      .sort((a, b) => a.offset - b.offset);

  for (const street of streets.filter((s) => s.axis === 'z')) {
    const crossings = crossingStreets(street, 'z');
    let from = street.from;

    for (const other of crossings) {
      const start = other.offset - other.width / 2;
      const end = other.offset + other.width / 2;
      if (start - from > 0.01) {
        roadRects.push({ x: street.offset, z: (from + start) / 2, w: street.width, d: start - from });
        roadSegments.push({
          axis: 'z',
          offset: street.offset,
          from,
          to: start,
          width: street.width,
          kind: street.kind,
        });
      }
      roadRects.push({ x: street.offset, z: other.offset, w: street.width, d: other.width });
      intersections.push({
        x: street.offset,
        z: other.offset,
        w: street.width,
        d: other.width,
        vKind: street.kind,
        hKind: other.kind,
      });
      from = Math.max(from, end);
    }

    if (street.to - from > 0.01) {
      roadRects.push({ x: street.offset, z: (from + street.to) / 2, w: street.width, d: street.to - from });
      roadSegments.push({
        axis: 'z',
        offset: street.offset,
        from,
        to: street.to,
        width: street.width,
        kind: street.kind,
      });
    }
  }

  for (const street of streets.filter((s) => s.axis === 'x')) {
    const crossings = crossingStreets(street, 'x');
    let from = street.from;

    for (const other of crossings) {
      const start = other.offset - other.width / 2;
      const end = other.offset + other.width / 2;
      if (start - from > 0.01) {
        roadRects.push({ x: (from + start) / 2, z: street.offset, w: start - from, d: street.width });
        roadSegments.push({
          axis: 'x',
          offset: street.offset,
          from,
          to: start,
          width: street.width,
          kind: street.kind,
        });
      }
      from = Math.max(from, end);
    }

    if (street.to - from > 0.01) {
      roadRects.push({ x: (from + street.to) / 2, z: street.offset, w: street.to - from, d: street.width });
      roadSegments.push({
        axis: 'x',
        offset: street.offset,
        from,
        to: street.to,
        width: street.width,
        kind: street.kind,
      });
    }
  }

  // Trecho sul da Avenida Central até a esplanada (parque e píer).
  roadRects.push({ x: southStreet.offset, z: maxZ + southReach / 2, w: southStreet.width, d: southReach });
  roadSegments.push({
    axis: 'z',
    offset: southStreet.offset,
    from: maxZ,
    to: maxZ + southReach,
    width: southStreet.width,
    kind: 'avenue',
  });

  // Acesso leste ao aeroporto.
  roadRects.push({ x: maxX + airportStub / 2, z: airportStreet.offset, w: airportStub, d: airportStreet.width });
  roadSegments.push({
    axis: 'x',
    offset: airportStreet.offset,
    from: maxX,
    to: maxX + airportStub,
    width: airportStreet.width,
    kind: 'avenue',
  });

  // --- Travessias de pedestres: duas por aproximação de cruzamento -------
  const crossings = [];
  const covers = (street, at) => {
    const from = Math.min(street.from, street.to);
    const to = Math.max(street.from, street.to);
    return at >= from - 0.01 && at <= to + 0.01;
  };
  for (const node of intersections) {
    // A rua é eleita pela largura e pelo trecho que realmente contém o nó: há
    // eixos repetidos (z = 216) em setores diferentes.
    const vStreet = streets.find(
      (s) =>
        s.axis === 'z' &&
        Math.abs(s.offset - node.x) < 0.5 &&
        s.width === node.w &&
        covers(s, node.z),
    );
    const hStreet = streets.find(
      (s) =>
        s.axis === 'x' &&
        Math.abs(s.offset - node.z) < 0.5 &&
        s.width === node.d &&
        covers(s, node.x),
    );
    if (vStreet && node.d >= 5.5) {
      for (const dir of [-1, 1]) {
        const at = node.z + dir * (node.d / 2 + 3.4);
        // Faixa só entra no asfalto: junções em T não pintam listras no gramado.
        if (!covers(vStreet, at)) continue;
        crossings.push({ axis: 'z', offset: vStreet.offset, at, width: vStreet.width });
      }
    }
    if (hStreet && node.w >= 5.5) {
      for (const dir of [-1, 1]) {
        const at = node.x + dir * (node.w / 2 + 3.4);
        if (!covers(hStreet, at)) continue;
        crossings.push({ axis: 'x', offset: hStreet.offset, at, width: hStreet.width });
      }
    }
  }

  // --- Reservas de solo --------------------------------------------------
  const airportReserve = { minX: 278, maxX: 386, minZ: -132, maxZ: 132 };
  const amusementReserve = { minX: -40, maxX: 40, minZ: 250, maxZ: 320 };

  const landmarkExclusions = [
    { minX: CANAL.minX - 8, maxX: CANAL.maxX + 8, minZ: CANAL.minZ - 8, maxZ: CANAL.maxZ + 8 },
    { minX: BRIDGE.fromX - 2, maxX: BRIDGE.toX + 2, minZ: BRIDGE.z - 9, maxZ: BRIDGE.z + 9 },
    { minX: EAST_BANK.minX - 4, maxX: EAST_BANK.maxX + 4, minZ: EAST_BANK.minZ - 4, maxZ: EAST_BANK.maxZ + 4 },
    airportReserve,
    amusementReserve,
  ];

  return {
    config,
    width,
    depth,
    minX,
    minZ,
    maxX,
    maxZ,
    radius: Math.hypot(width, depth) / 2,
    sidewalkWidth,
    curbHeight,
    cornerRadius,
    trafficLane: config.trafficLane,
    streets,
    blocks,
    roadRects,
    roadSegments,
    intersections,
    crossings,
    amusementAnchor,
    airportAnchor,
    airportReserve,
    waterfront: { minX, maxX, minZ: WATERFRONT.minZ, maxZ },
    landmarks: {
      blocks: LANDMARKS,
      canal: CANAL,
      bridge: BRIDGE,
      eastBank: EAST_BANK,
    },
    landmarkExclusions,
  };
}
