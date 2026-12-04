// =============================================================
// MAPA — desenha o mundo em SVG, com arrastar e zoom (mouse e toque)
// =============================================================
import { TERRENOS } from '/shared/regras.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, pai) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  pai?.appendChild(e);
  return e;
};

function misturar(c1, c2, t) {
  const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16);
  const ch = (n, s) => (n >> s) & 255;
  const m = (s) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t);
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}

export function criarMapa(svg, mapa, { aoClicar }) {
  const W = mapa.largura, H = mapa.altura;
  let vb = { x: 0, y: 0, w: W, h: H };
  let modo = 'donos';
  const aplicarVB = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  aplicarVB();

  // ---------- camadas fixas ----------
  svg.innerHTML = '';
  const porId = Object.fromEntries(mapa.regioes.map((r) => [r.id, r]));
  const gRotas = el('g', {}, svg);
  const gRegioes = el('g', {}, svg);
  const gNomes = el('g', {}, svg);
  const gFichas = el('g', {}, svg);

  for (const rota of mapa.rotas) {
    const a = porId[rota.a], b = porId[rota.b];
    if (!rota.volta) {
      // a linha liga os pontos de costa mais próximos das duas regiões
      const [x1, y1, x2, y2] = rota.linha || [...a.centro, ...b.centro];
      el('line', { x1, y1, x2, y2, class: 'rota' }, gRotas);
    } else {
      // rota que "dá a volta" no mundo: sai pela borda esquerda e entra pela direita
      const [oeste, leste] = a.centro[0] < b.centro[0] ? [a, b] : [b, a];
      el('line', { x1: oeste.centro[0], y1: oeste.centro[1], x2: 0, y2: oeste.centro[1], class: 'rota' }, gRotas);
      el('line', { x1: leste.centro[0], y1: leste.centro[1], x2: W, y2: leste.centro[1], class: 'rota' }, gRotas);
      const t1 = el('text', { x: 14, y: oeste.centro[1] - 10, class: 'rotulo-regiao', 'text-anchor': 'start' }, gNomes);
      t1.textContent = `← ${leste.nome}`;
      const t2 = el('text', { x: W - 14, y: leste.centro[1] - 10, class: 'rotulo-regiao', 'text-anchor': 'end' }, gNomes);
      t2.textContent = `${oeste.nome} →`;
    }
  }

  const caminhos = {};
  for (const r of mapa.regioes) {
    const p = el('path', { d: r.caminho, class: 'regiao', 'data-id': r.id }, gRegioes);
    caminhos[r.id] = p;
    const t = el('text', { x: r.centro[0], y: r.centro[1] + 26, class: 'rotulo-regiao' }, gNomes);
    t.textContent = r.nome;
  }

  // ---------- atualização a cada estado ----------
  let ultimo = null;
  function atualizar(jogo, { selecionada = null, alvos = {} } = {}) {
    ultimo = { jogo, selecionada, alvos };
    const cores = Object.fromEntries(jogo.jogadores.map((j) => [j.id, j.cor]));
    const destaque = selecionada !== null;
    for (const r of mapa.regioes) {
      const reg = jogo.regioes[r.id];
      const p = caminhos[r.id];
      const terreno = TERRENOS[r.terreno].cor;
      const dono = reg ? cores[reg.dono] : null;
      p.setAttribute('fill', modo === 'terreno' || !dono ? terreno : misturar(dono, terreno, 0.3));
      p.classList.toggle('selecionada', r.id === selecionada);
      p.classList.toggle('alvo-ataque', alvos[r.id] === 'ataque');
      p.classList.toggle('alvo-mover', alvos[r.id] === 'mover');
      p.classList.toggle('apagada', destaque && r.id !== selecionada && !alvos[r.id]);
    }
    // fichas com o número de tropas
    gFichas.innerHTML = '';
    for (const r of mapa.regioes) {
      const reg = jogo.regioes[r.id];
      if (!reg) continue;
      const total = Object.values(reg.unidades).reduce((s, v) => s + v, 0);
      const g = el('g', { class: 'ficha', transform: `translate(${r.centro[0]},${r.centro[1]})` }, gFichas);
      el('circle', { r: total >= 100 ? 17 : 14, fill: cores[reg.dono] || '#666' }, g);
      const t = el('text', {}, g);
      t.textContent = total;
      if (reg.capital || reg.construcoes.includes('cidade')) {
        const i = el('text', { y: -21, class: 'icone' }, g);
        i.textContent = reg.capital ? '👑' : '🏙️';
      }
    }
  }

  // ---------- arrastar, zoom e clique ----------
  const ponteiros = new Map();
  let inicio = null; // { x, y, alvo, moveu }
  let pinca = null;

  function paraSvg(px, py) {
    const rect = svg.getBoundingClientRect();
    const s = Math.max(vb.w / rect.width, vb.h / rect.height);
    const ox = (rect.width - vb.w / s) / 2, oy = (rect.height - vb.h / s) / 2;
    return { x: vb.x + (px - rect.left - ox) * s, y: vb.y + (py - rect.top - oy) * s, s };
  }

  function zoomEm(fator, px, py) {
    const antes = paraSvg(px, py);
    const novoW = Math.min(W * 1.3, Math.max(260, vb.w * fator));
    const f = novoW / vb.w;
    vb = { x: antes.x - (antes.x - vb.x) * f, y: antes.y - (antes.y - vb.y) * f, w: vb.w * f, h: vb.h * f };
    limitar(); aplicarVB();
  }

  function limitar() {
    const folga = 200;
    vb.x = Math.min(W - vb.w / 2 + folga, Math.max(-vb.w / 2 - folga, vb.x));
    vb.y = Math.min(H - vb.h / 2 + folga, Math.max(-vb.h / 2 - folga, vb.y));
  }

  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ponteiros.size === 1) inicio = { x: e.clientX, y: e.clientY, alvo: e.target.closest?.('.regiao')?.dataset.id, moveu: false };
    if (ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      pinca = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
      if (inicio) inicio.moveu = true;
    }
  });

  svg.addEventListener('pointermove', (e) => {
    if (!ponteiros.has(e.pointerId)) return;
    const antes = ponteiros.get(e.pointerId);
    const agora = { x: e.clientX, y: e.clientY };
    ponteiros.set(e.pointerId, agora);
    if (ponteiros.size === 2 && pinca) {
      const [a, b] = [...ponteiros.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomEm(pinca.dist / dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinca.dist = dist;
      return;
    }
    if (inicio && Math.hypot(agora.x - inicio.x, agora.y - inicio.y) > 8) { inicio.moveu = true; svg.classList.add('arrastando'); }
    if (inicio?.moveu) {
      const { s } = paraSvg(0, 0);
      vb.x -= (agora.x - antes.x) * s;
      vb.y -= (agora.y - antes.y) * s;
      limitar(); aplicarVB();
    }
  });

  const soltar = (e) => {
    ponteiros.delete(e.pointerId);
    if (ponteiros.size < 2) pinca = null;
    if (ponteiros.size === 0) {
      svg.classList.remove('arrastando');
      if (inicio && !inicio.moveu && e.type === 'pointerup') aoClicar(inicio.alvo ?? null);
      inicio = null;
    }
  };
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomEm(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
  }, { passive: false });

  const centro = () => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  return {
    atualizar,
    zoom: (f) => zoomEm(f, ...centro()),
    reset: () => { vb = { x: 0, y: 0, w: W, h: H }; aplicarVB(); },
    alternarModo: () => { modo = modo === 'donos' ? 'terreno' : 'donos'; if (ultimo) atualizar(ultimo.jogo, ultimo); return modo; },
    focar: (id) => {
      const r = porId[id];
      if (!r) return;
      const w = Math.min(vb.w, 700), h = w * (H / W);
      vb = { x: r.centro[0] - w / 2, y: r.centro[1] - h / 2, w, h };
      limitar(); aplicarVB();
    },
  };
}
