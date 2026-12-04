// =============================================================
// BOT simples — joga um turno inteiro sozinho.
// Usado nos testes automáticos e para os jogadores "Robô" na sala.
// =============================================================
import { UNIDADES, CONSTRUCOES, TIPOS_UNIDADE } from './regras.js';
import { executarAcao, jogadorDaVez, totalUnidades, calcularRenda } from './jogo.js';

const podePagar = (rec, custo, q = 1) => Object.entries(custo).every(([k, v]) => rec[k] >= v * q);

export function jogarTurnoBot(jogo, rng = Math.random) {
  const eu = jogadorDaVez(jogo);
  const id = eu.id;
  const mapa = jogo._mapa;
  const minhas = () => mapa.regioes.filter((r) => jogo.regioes[r.id].dono === id);
  const tentar = (acao) => { try { return executarAcao(jogo, id, acao, rng) ?? true; } catch { return false; } };
  const fronteira = (r) => r.vizinhos.some((v) => jogo.regioes[v].dono !== id);

  // 1) PRODUÇÃO: economia primeiro, depois tropas
  // comida é o "limite de população": se a renda de comida está baixa, faz fazendas
  const saldo = calcularRenda(jogo, id).saldo;
  const ordemObras = saldo.comida < 15 ? ['fazenda', 'fazenda', 'mina', 'serraria'] : ['fazenda', 'mina', 'serraria', 'mercado'];
  for (const r of minhas().sort(() => rng() - 0.5).slice(0, 6)) {
    for (const c of ordemObras) {
      if (podePagar(eu.recursos, CONSTRUCOES[c].custo) && rng() < 0.6) tentar({ tipo: 'construir', regiao: r.id, construcao: c });
    }
  }
  const cidades = minhas().filter((r) => jogo.regioes[r.id].construcoes.includes('cidade'));
  if (cidades.length < 3 && podePagar(eu.recursos, CONSTRUCOES.cidade.custo) && rng() < 0.4) {
    const alvo = minhas().find((r) => !jogo.regioes[r.id].construcoes.includes('cidade'));
    if (alvo) tentar({ tipo: 'construir', regiao: alvo.id, construcao: 'cidade' });
  }
  // ferro sobrando vira muralha nas cidades de fronteira
  for (const c of cidades.filter(fronteira)) {
    if (podePagar(eu.recursos, CONSTRUCOES.muralha.custo) && eu.recursos.ferro > 120) tentar({ tipo: 'construir', regiao: c.id, construcao: 'muralha' });
  }
  const onde = cidades.find(fronteira) || cidades[0];
  if (onde) {
    for (const t of ['artilharia', 'cavalaria', 'infantaria']) {
      let q = 0;
      while (podePagar(eu.recursos, UNIDADES[t].custo, q + 1) && q < 20) q++;
      if (t !== 'infantaria') q = Math.min(q, 2);
      if (q > 0) tentar({ tipo: 'recrutar', regiao: onde.id, unidade: t, quantidade: q });
    }
  }
  tentar({ tipo: 'avancar' });

  // 2) ATAQUE: ataca o vizinho mais fraco quando tem vantagem
  for (let i = 0; i < 12 && jogo.fase === 'jogando'; i++) {
    let melhor = null;
    for (const r of minhas()) {
      const n = totalUnidades(jogo.regioes[r.id].unidades);
      if (n < 3) continue;
      for (const v of r.vizinhos) {
        const alvo = jogo.regioes[v];
        if (alvo.dono === id) continue;
        const razao = n / (totalUnidades(alvo.unidades) + 1);
        // com o tempo o bot fica mais agressivo (evita empates eternos)
        const coragem = Math.max(0.6, 1.5 - jogo.turno.rodada / 80);
        if (razao >= coragem && (!melhor || razao > melhor.razao)) melhor = { de: r.id, para: v, razao };
      }
    }
    if (!melhor) break;
    const u = { ...jogo.regioes[melhor.de].unidades };
    // deixa 1 infantaria (ou 1 unidade qualquer) para trás
    const fica = TIPOS_UNIDADE.find((t) => u[t] > 0 && t === 'infantaria') || TIPOS_UNIDADE.find((t) => u[t] > 0);
    u[fica]--;
    if (!tentar({ tipo: 'atacar', de: melhor.de, para: melhor.para, unidades: u })) break;
  }
  if (jogo.fase !== 'jogando') return;
  tentar({ tipo: 'avancar' });

  // 3) MOVIMENTO: leva tropas do interior em direção ao inimigo mais próximo
  const dist = {};
  const fila = [];
  for (const r of minhas()) if (fronteira(r)) { dist[r.id] = 0; fila.push(r.id); }
  while (fila.length) {
    const atual = fila.shift();
    for (const v of mapa.porId[atual].vizinhos) {
      if (jogo.regioes[v].dono !== id || dist[v] !== undefined) continue;
      dist[v] = dist[atual] + 1; fila.push(v);
    }
  }
  for (const r of minhas().sort((a, b) => (dist[b.id] ?? 0) - (dist[a.id] ?? 0))) {
    if (!dist[r.id]) continue; // já está na fronteira
    const reg = jogo.regioes[r.id];
    const destino = r.vizinhos.find((v) => dist[v] !== undefined && dist[v] < dist[r.id]);
    if (!destino) continue;
    const u = {};
    for (const t of TIPOS_UNIDADE) u[t] = reg.unidades[t] - reg.chegaram[t];
    if (totalUnidades(reg.unidades) - totalUnidades(u) < 1) {
      const fica = TIPOS_UNIDADE.find((t) => u[t] > 0);
      if (!fica) continue;
      u[fica]--;
    }
    if (totalUnidades(u) >= 1) tentar({ tipo: 'mover', de: r.id, para: destino, unidades: u });
  }
  tentar({ tipo: 'encerrar' });
}
