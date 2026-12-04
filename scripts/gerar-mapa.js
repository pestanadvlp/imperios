// =============================================================
// GERADOR DO MAPA — cria shared/mapa.json a partir do MAPA-MÚNDI REAL
// (fronteiras dos países do projeto Natural Earth, pacote "world-atlas").
//
// Rode com:  npm run gerar-mapa
//
// Cada região do jogo = um ou mais países. Países grandes (EUA, Canadá,
// Rússia, Brasil, China, Austrália...) são "recortados" por caixas de
// longitude/latitude:  [oeste, leste, sul, norte]  em graus.
// Quer mudar uma região? Edite a lista REGIOES abaixo e rode de novo.
// =============================================================
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import polygonClipping from 'polygon-clipping';

const require = createRequire(import.meta.url);
const mundo = require('world-atlas/countries-50m.json');
const LARGURA = 2000;
const LAT_NORTE = 84, LAT_SUL = -56;

const CONTINENTES = [
  { id: 'norte', nome: 'América do Norte', cor: '#f4a261' },
  { id: 'sul', nome: 'América do Sul', cor: '#2a9d8f' },
  { id: 'europa', nome: 'Europa', cor: '#457b9d' },
  { id: 'africa', nome: 'África', cor: '#e9c46a' },
  { id: 'asia', nome: 'Ásia', cor: '#e76f51' },
  { id: 'oceania', nome: 'Oceania', cor: '#9b5de5' },
];

// [id, nome, continente, terreno, partes]
// partes: 'País'  ou  ['País', [oeste, leste, sul, norte], [outra caixa]...]
const REGIOES = [
  // ---------------- AMÉRICA DO NORTE ----------------
  ['alasca', 'Alasca', 'norte', 'tundra', [['United States of America', [-180, -129, 50, 90]]]],
  ['yukon', 'Yukon', 'norte', 'tundra', [['Canada', [-142, -102, 60, 90]]]],
  ['nunavut', 'Nunavut', 'norte', 'tundra', [['Canada', [-102, -50, 60, 90]]]],
  ['groenlandia', 'Groenlândia', 'norte', 'tundra', ['Greenland']],
  ['alberta', 'Colúmbia Britânica', 'norte', 'floresta', [['Canada', [-142, -110, 40, 60]]]],
  ['manitoba', 'Manitoba', 'norte', 'planicie', [['Canada', [-110, -89, 40, 60]]]],
  ['ontario', 'Ontário', 'norte', 'floresta', [['Canada', [-89, -79.5, 40, 60]]]],
  ['quebec', 'Quebec', 'norte', 'floresta', [['Canada', [-79.5, -50, 40, 60]], 'St. Pierre and Miquelon']],
  ['california', 'Califórnia', 'norte', 'planicie', [['United States of America', [-130, -114, 15, 50]]]],
  ['rochosas', 'Montanhas Rochosas', 'norte', 'montanha', [['United States of America', [-114, -102, 15, 50]]]],
  ['meio-oeste', 'Meio-Oeste', 'norte', 'planicie', [['United States of America', [-102, -84, 37, 50]]]],
  ['texas', 'Texas', 'norte', 'deserto', [['United States of America', [-102, -88, 15, 37]]]],
  ['nova-york', 'Nova York', 'norte', 'colinas', [['United States of America', [-84, -60, 37, 50]]]],
  ['florida', 'Flórida', 'norte', 'planicie', [['United States of America', [-88, -60, 15, 37]]]],
  ['mexico', 'México', 'norte', 'deserto', ['Mexico']],
  ['america-central', 'América Central', 'norte', 'floresta', ['Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama']],
  ['caribe', 'Caribe', 'norte', 'planicie', ['Cuba', 'Jamaica', 'Haiti', 'Dominican Rep.', 'Puerto Rico', 'Bahamas']],

  // ---------------- AMÉRICA DO SUL ----------------
  ['colombia', 'Colômbia', 'sul', 'floresta', ['Colombia']],
  ['venezuela', 'Venezuela', 'sul', 'planicie', ['Venezuela', 'Guyana', 'Suriname', ['France', [-60, -50, -10, 10]]]],
  ['peru', 'Peru', 'sul', 'montanha', ['Peru', ['Ecuador', [-82, -70, -6, 3]]]],
  ['bolivia', 'Bolívia', 'sul', 'colinas', ['Bolivia', 'Paraguay']],
  ['chile', 'Chile', 'sul', 'montanha', [['Chile', [-80, -60, -60, -15]]]],
  ['pampa', 'Pampa', 'sul', 'planicie', [['Argentina', [-80, -50, -39, -20]], 'Uruguay']],
  ['patagonia', 'Patagônia', 'sul', 'tundra', [['Argentina', [-80, -50, -60, -39]], 'Falkland Is.']],
  ['amazonia', 'Amazônia', 'sul', 'floresta', [['Brazil', [-75, -47, -10, 6]]]],
  ['nordeste', 'Nordeste', 'sul', 'colinas', [['Brazil', [-47, -30, -15, 6]]]],
  ['centro-oeste', 'Centro-Oeste', 'sul', 'planicie', [['Brazil', [-75, -47, -20, -10]]]],
  ['sudeste', 'Sul e Sudeste', 'sul', 'planicie', [['Brazil', [-75, -30, -35, -20], [-47, -30, -20, -15]]]],

  // ---------------- EUROPA ----------------
  ['islandia', 'Islândia', 'europa', 'tundra', ['Iceland', 'Faeroe Is.']],
  ['britania', 'Ilhas Britânicas', 'europa', 'planicie', ['United Kingdom', 'Ireland', 'Isle of Man', 'Guernsey', 'Jersey']],
  ['escandinavia', 'Escandinávia', 'europa', 'floresta', ['Norway', 'Sweden', 'Denmark']],
  ['baltico', 'Báltico', 'europa', 'floresta', ['Finland', 'Åland', 'Estonia', 'Latvia', 'Lithuania', ['Russia', [19, 23, 54, 56]]]],
  ['franca', 'França', 'europa', 'planicie', [['France', [-6, 10, 41, 52]], 'Monaco']],
  ['iberia', 'Ibéria', 'europa', 'colinas', ['Spain', 'Portugal', 'Andorra']],
  ['alemanha', 'Alemanha', 'europa', 'planicie', ['Germany', ['Netherlands', [-10, 30, 40, 60]], 'Belgium', 'Luxembourg', 'Switzerland', 'Austria', 'Liechtenstein']],
  ['italia', 'Itália', 'europa', 'colinas', ['Italy', 'San Marino', 'Vatican', 'Malta']],
  ['polonia', 'Polônia', 'europa', 'planicie', ['Poland', 'Czechia', 'Slovakia', 'Hungary']],
  ['balcas', 'Bálcãs', 'europa', 'montanha', ['Slovenia', 'Croatia', 'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Kosovo', 'Albania', 'Macedonia', 'Greece', 'Bulgaria', 'Romania']],
  ['ucrania', 'Ucrânia', 'europa', 'planicie', ['Ukraine', 'Belarus', 'Moldova']],
  ['moscou', 'Moscou', 'europa', 'floresta', [['Russia', [23, 60, 40, 90]]]],

  // ---------------- ÁFRICA ----------------
  ['marrocos', 'Marrocos', 'africa', 'colinas', ['Morocco', 'W. Sahara']],
  ['argelia', 'Argélia', 'africa', 'deserto', ['Algeria', 'Tunisia']],
  ['libia', 'Líbia', 'africa', 'deserto', ['Libya']],
  ['egito', 'Egito', 'africa', 'deserto', ['Egypt']],
  ['sudao', 'Sudão', 'africa', 'deserto', ['Sudan', 'S. Sudan']],
  ['sahel', 'Sahel', 'africa', 'deserto', ['Mauritania', 'Mali', 'Niger', 'Chad', 'Burkina Faso']],
  ['africa-ocidental', 'África Ocidental', 'africa', 'floresta', ['Senegal', 'Gambia', 'Guinea-Bissau', 'Guinea', 'Sierra Leone', 'Liberia', "Côte d'Ivoire", 'Ghana', 'Togo', 'Benin', 'Nigeria']],
  ['chifre', 'Chifre da África', 'africa', 'montanha', ['Ethiopia', 'Eritrea', 'Djibouti', 'Somalia', 'Somaliland']],
  ['congo', 'Congo', 'africa', 'floresta', ['Dem. Rep. Congo', 'Congo', 'Gabon', 'Eq. Guinea', 'Central African Rep.', 'Cameroon']],
  ['africa-oriental', 'África Oriental', 'africa', 'planicie', ['Kenya', 'Uganda', 'Tanzania', 'Rwanda', 'Burundi']],
  ['angola', 'Angola', 'africa', 'planicie', ['Angola', 'Zambia']],
  ['mocambique', 'Moçambique', 'africa', 'floresta', ['Mozambique', 'Zimbabwe', 'Malawi']],
  ['africa-do-sul', 'África do Sul', 'africa', 'colinas', ['South Africa', 'Namibia', 'Botswana', 'Lesotho', 'eSwatini']],
  ['madagascar', 'Madagascar', 'africa', 'floresta', ['Madagascar']],

  // ---------------- ÁSIA ----------------
  ['anatolia', 'Anatólia', 'asia', 'colinas', ['Turkey', 'Cyprus', 'N. Cyprus', 'Georgia', 'Armenia', 'Azerbaijan']],
  ['oriente-medio', 'Oriente Médio', 'asia', 'deserto', ['Iraq', 'Syria', 'Jordan', 'Lebanon', 'Israel', 'Palestine', 'Kuwait']],
  ['arabia', 'Arábia', 'asia', 'deserto', ['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Bahrain']],
  ['persia', 'Pérsia', 'asia', 'montanha', ['Iran']],
  ['cazaquistao', 'Cazaquistão', 'asia', 'planicie', ['Kazakhstan']],
  ['asia-central', 'Ásia Central', 'asia', 'deserto', ['Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan']],
  ['afeganistao', 'Afeganistão', 'asia', 'montanha', ['Afghanistan', 'Pakistan', 'Siachen Glacier']],
  ['india', 'Índia', 'asia', 'planicie', ['India', 'Nepal', 'Bhutan', 'Bangladesh', 'Sri Lanka']],
  ['urais', 'Urais', 'asia', 'floresta', [['Russia', [60, 80, 40, 90]]]],
  ['siberia', 'Sibéria', 'asia', 'tundra', [['Russia', [80, 110, 40, 90]]]],
  ['yakutia', 'Yakutia', 'asia', 'tundra', [['Russia', [110, 140, 40, 90]]]],
  ['kamchatka', 'Kamchatka', 'asia', 'tundra', [['Russia', [140, 180, 40, 90]]]],
  ['mongolia', 'Mongólia', 'asia', 'deserto', ['Mongolia']],
  ['tibete', 'Tibete', 'asia', 'montanha', [['China', [70, 100, 20, 50]]]],
  ['pequim', 'Pequim', 'asia', 'planicie', [['China', [100, 115, 33, 55], [115, 125, 33, 41]]]],
  ['manchuria', 'Manchúria', 'asia', 'floresta', [['China', [115, 135, 41, 55]]]],
  ['cantao', 'Cantão', 'asia', 'colinas', [['China', [100, 125, 15, 33]], 'Taiwan', 'Hong Kong', 'Macao']],
  ['coreia', 'Coreia', 'asia', 'colinas', ['North Korea', 'South Korea']],
  ['japao', 'Japão', 'asia', 'colinas', ['Japan']],
  ['indochina', 'Indochina', 'asia', 'floresta', ['Myanmar', 'Thailand', 'Laos', 'Cambodia', 'Vietnam']],

  // ---------------- OCEANIA ----------------
  ['sumatra', 'Sumatra', 'oceania', 'floresta', [['Indonesia', [94, 106, -11, 7]], ['Malaysia', [99, 105, 0, 8]], 'Singapore']],
  ['borneu', 'Bornéu', 'oceania', 'floresta', [['Indonesia', [106, 119, -11, 7]], ['Malaysia', [105, 120, 0, 8]], 'Brunei']],
  ['nova-guine', 'Nova Guiné', 'oceania', 'floresta', [['Indonesia', [119, 142, -11, 7]], 'Papua New Guinea', 'Timor-Leste']],
  ['filipinas', 'Filipinas', 'oceania', 'floresta', ['Philippines']],
  ['australia-ocidental', 'Austrália Ocidental', 'oceania', 'deserto', [['Australia', [110, 129, -45, -9]]]],
  ['outback', 'Outback', 'oceania', 'deserto', [['Australia', [129, 141, -45, -9]]]],
  ['queensland', 'Queensland', 'oceania', 'planicie', [['Australia', [141, 155, -29, -9]]]],
  ['nova-gales', 'Nova Gales do Sul', 'oceania', 'planicie', [['Australia', [141, 155, -45, -29]]]],
  ['nova-zelandia', 'Nova Zelândia', 'oceania', 'colinas', ['New Zealand']],
  ['melanesia', 'Melanésia', 'oceania', 'floresta', ['Solomon Is.', 'Vanuatu', ['Fiji', [170, 180, -25, -10]], 'New Caledonia']],
];

// Rotas marítimas (estreitos e travessias, como no WAR)
const ROTAS = [
  ['alasca', 'kamchatka', true], // dá a volta no mapa
  ['groenlandia', 'nunavut'], ['groenlandia', 'quebec'], ['groenlandia', 'islandia'],
  ['islandia', 'britania'], ['britania', 'franca'], ['britania', 'escandinavia'],
  ['florida', 'caribe'], ['mexico', 'caribe'], ['caribe', 'venezuela'],
  ['nordeste', 'africa-ocidental'], ['iberia', 'marrocos'], ['italia', 'argelia'], ['balcas', 'egito'],
  ['arabia', 'chifre'], ['madagascar', 'mocambique'], ['madagascar', 'africa-oriental'],
  ['india', 'sumatra'], ['sumatra', 'borneu'], ['borneu', 'filipinas'], ['filipinas', 'cantao'],
  ['japao', 'coreia'], ['japao', 'kamchatka'], ['japao', 'cantao'],
  ['nova-guine', 'queensland'], ['borneu', 'australia-ocidental'], ['nova-gales', 'nova-zelandia'],
  ['melanesia', 'nova-guine'], ['melanesia', 'queensland'], ['melanesia', 'nova-zelandia'],
];

// Territórios não listados acima entram na região mais próxima (se estiverem perto)
const IGNORAR = new Set(['Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.', 'S. Geo. and the Is.',
  // ilhas do Pacífico muito pequenas e espalhadas
  'Kiribati', 'Fr. Polynesia', 'Micronesia', 'Marshall Is.', 'N. Mariana Is.', 'Guam', 'Palau', 'Nauru', 'American Samoa', 'Samoa', 'Tonga', 'Niue', 'Cook Is.', 'Wallis and Futuna Is.']);
const DISTANCIA_MAX_AUTO = 12; // graus

// ---------- projeção de Miller (parecida com a dos atlas escolares) ----------
const rad = Math.PI / 180;
const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * rad));
const yTopo = millerY(LAT_NORTE), yBase = millerY(LAT_SUL);
const ESCALA = LARGURA / 360;
const ALTURA = Math.round(((yTopo - yBase) / rad) * ESCALA);
const projetar = ([lon, lat]) => [
  (lon + 180) * ESCALA,
  ((yTopo - millerY(Math.max(LAT_SUL, Math.min(LAT_NORTE, lat)))) / rad) * ESCALA,
];

// ---------- países ----------
const paises = new Map();
for (const f of feature(mundo, mundo.objects.countries).features) {
  const g = f.geometry;
  if (!g) continue;
  const polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  // anéis que cruzam a linha de data (180°) ficam "do lado direito" (lon > 180)
  for (const poli of polis) for (const anel of poli) {
    const lons = anel.map((p) => p[0]);
    if (Math.max(...lons) - Math.min(...lons) > 180) for (const p of anel) if (p[0] < 0) p[0] += 360;
  }
  paises.set(f.properties.name, polis);
}

const caixaPoligono = ([o, l, s, n]) => [[[o, s], [l, s], [l, n], [o, n], [o, s]]];
const usados = new Set();
const regioes = REGIOES.map(([id, nome, continente, terreno, partes]) => {
  let geometria = [];
  for (const parte of partes) {
    const [pais, ...caixas] = Array.isArray(parte) ? parte : [parte];
    const g = paises.get(pais);
    if (!g) throw new Error(`País não encontrado: "${pais}" (região ${id})`);
    usados.add(pais);
    const pedaco = caixas.length ? polygonClipping.intersection(g, polygonClipping.union(...caixas.map(caixaPoligono))) : g;
    if (!pedaco.length) throw new Error(`O recorte de "${pais}" em ${id} ficou vazio`);
    geometria = geometria.length ? polygonClipping.union(geometria, pedaco) : pedaco;
  }
  return { id, nome, continente, terreno, geometria };
});

// centro aproximado (lon/lat) para encaixar territórios pequenos
const centroLonLat = (geo) => {
  let sx = 0, sy = 0, n = 0;
  for (const poli of geo) for (const [x, y] of poli[0]) { sx += x; sy += y; n++; }
  return [sx / n, sy / n];
};
const pontosDe = (geo) => geo.flatMap((p) => p[0]);
for (const [pais, g] of paises) {
  if (usados.has(pais) || IGNORAR.has(pais)) continue;
  const [cx, cy] = centroLonLat(g);
  let melhor = null;
  for (const r of regioes) for (const [x, y] of pontosDe(r.geometria)) {
    const d = Math.hypot(x - cx, y - cy);
    if (!melhor || d < melhor.d) melhor = { d, r };
  }
  if (melhor.d <= DISTANCIA_MAX_AUTO) {
    melhor.r.geometria = polygonClipping.union(melhor.r.geometria, g);
    console.log(`  + ${pais} → ${melhor.r.nome}`);
  } else console.log(`  - ${pais} (longe demais, fica fora do mapa)`);
}

// ---------- vizinhos por terra: regiões que compartilham pontos de fronteira ----------
const chave = ([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`;
const dono = new Map();
const vizinhos = Object.fromEntries(regioes.map((r) => [r.id, new Set()]));
for (const r of regioes) {
  for (const poli of r.geometria) for (const anel of poli) for (const p of anel) {
    const k = chave(p);
    const outro = dono.get(k);
    if (outro && outro !== r.id) { vizinhos[r.id].add(outro); vizinhos[outro].add(r.id); }
    else dono.set(k, r.id);
  }
}

// recortes retos (linhas de longitude/latitude) podem não ter pontos em comum:
// regiões que dividem um trecho da mesma linha reta também são vizinhas
const trechos = new Map(); // 'v:-47' / 'h:60' -> [{id, a, b}]
for (const r of regioes) {
  for (const poli of r.geometria) for (const anel of poli) for (let i = 0; i < anel.length - 1; i++) {
    const [[x1, y1], [x2, y2]] = [anel[i], anel[i + 1]];
    let k = null, a, b;
    if (Math.abs(x1 - x2) < 1e-9 && Math.abs(y1 - y2) > 1e-6) { k = `v:${x1.toFixed(4)}`; [a, b] = [Math.min(y1, y2), Math.max(y1, y2)]; }
    if (Math.abs(y1 - y2) < 1e-9 && Math.abs(x1 - x2) > 1e-6) { k = `h:${y1.toFixed(4)}`; [a, b] = [Math.min(x1, x2), Math.max(x1, x2)]; }
    if (!k) continue;
    if (!trechos.has(k)) trechos.set(k, []);
    trechos.get(k).push({ id: r.id, a, b });
  }
}
for (const lista of trechos.values()) for (const s of lista) for (const t of lista) {
  if (s.id !== t.id && Math.min(s.b, t.b) - Math.max(s.a, t.a) > 0.01) { vizinhos[s.id].add(t.id); vizinhos[t.id].add(s.id); }
}

// ---------- desenho (caminho SVG), centro para o rótulo e caixa ----------
function areaAnel(a) { let s = 0; for (let i = 0; i < a.length - 1; i++) s += a[i][0] * a[i + 1][1] - a[i + 1][0] * a[i][1]; return s / 2; }
function dentro([x, y], anel) {
  let c = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distSegmento([x, y], [x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
// ponto "mais no meio" do maior pedaço (bom lugar para a ficha de tropas)
function melhorCentro(poli) {
  const [ext, ...buracos] = poli;
  const xs = ext.map((p) => p[0]), ys = ext.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let melhor = null;
  const N = 40;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
    if (!dentro(p, ext) || buracos.some((b) => dentro(p, b))) continue;
    let d = Infinity;
    for (const anel of poli) for (let k = 0; k < anel.length - 1; k++) d = Math.min(d, distSegmento(p, anel[k], anel[k + 1]));
    if (!melhor || d > melhor.d) melhor = { d, p };
  }
  return melhor ? melhor.p : [(x0 + x1) / 2, (y0 + y1) / 2];
}

function simplificar(anel) {
  const out = [];
  for (const p of anel) {
    const q = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
    const u = out[out.length - 1];
    if (!u || Math.hypot(u[0] - q[0], u[1] - q[1]) >= 0.9) out.push(q);
  }
  return out;
}

const saida = regioes.map((r) => {
  const polis = r.geometria
    .map((poli) => poli.map((anel) => simplificar(anel.map(projetar))))
    .filter((poli) => poli[0].length >= 4 && Math.abs(areaAnel(poli[0])) >= 3); // ilhas minúsculas saem
  const maior = polis.reduce((a, b) => (Math.abs(areaAnel(b[0])) > Math.abs(areaAnel(a[0])) ? b : a));
  const caminho = polis.map((poli) => poli.map((anel) => 'M' + anel.slice(0, -1).map((p) => p.join(',')).join('L') + 'Z').join('')).join('');
  const todos = polis.flatMap((p) => p[0]);
  const xs = todos.map((p) => p[0]), ys = todos.map((p) => p[1]);
  return {
    id: r.id, nome: r.nome, continente: r.continente, terreno: r.terreno,
    centro: melhorCentro(maior).map(Math.round),
    caixa: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round),
    caminho,
    _pontos: todos,
    vizinhos: vizinhos[r.id],
  };
});
const porId = Object.fromEntries(saida.map((r) => [r.id, r]));

// rotas marítimas: liga os pontos mais próximos das duas regiões
const rotas = [];
for (const [a, b, volta = false] of ROTAS) {
  if (!porId[a] || !porId[b]) throw new Error(`Rota com região inexistente: ${a}-${b}`);
  porId[a].vizinhos.add(b); porId[b].vizinhos.add(a);
  let linha = null;
  if (!volta) {
    let melhor = Infinity;
    const pa = porId[a]._pontos.filter((_, i) => i % 3 === 0), pb = porId[b]._pontos.filter((_, i) => i % 3 === 0);
    for (const p of pa) for (const q of pb) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < melhor) { melhor = d; linha = [...p, ...q].map(Math.round); }
    }
  }
  rotas.push({ a, b, volta, linha });
}

// checagens
const final = saida.map(({ _pontos, vizinhos: v, ...r }) => ({ ...r, vizinhos: [...v].sort() }));
const vis = new Set([final[0].id]); const fila = [final[0].id];
const pid = Object.fromEntries(final.map((r) => [r.id, r]));
while (fila.length) for (const v of pid[fila.shift()].vizinhos) if (!vis.has(v)) { vis.add(v); fila.push(v); }
const soltas = final.filter((r) => !vis.has(r.id)).map((r) => r.nome);
if (soltas.length) throw new Error(`Regiões sem ligação com o resto: ${soltas.join(', ')}`);
for (const r of final) if (!r.vizinhos.length) throw new Error(`${r.nome} não tem vizinhos`);

const resultado = {
  versao: 2,
  fonte: 'Natural Earth (world-atlas 50m), projeção de Miller',
  largura: LARGURA,
  altura: ALTURA,
  continentes: CONTINENTES.map((c) => ({ ...c, regioes: final.filter((r) => r.continente === c.id).length })),
  regioes: final,
  rotas,
};
writeFileSync(new URL('../shared/mapa.json', import.meta.url), JSON.stringify(resultado));
const kb = Math.round(JSON.stringify(resultado).length / 1024);
console.log(`Mapa gerado: ${final.length} regiões, ${CONTINENTES.length} continentes, ${rotas.length} rotas marítimas (${kb} KB).`);
