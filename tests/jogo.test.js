// Testes automáticos do motor do jogo. Rode com:  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as J from '../shared/jogo.js';
import { jogarTurnoBot } from '../shared/bot.js';
import { UNIDADES } from '../shared/regras.js';

const mapa = J.indexarMapa(JSON.parse(readFileSync(new URL('../shared/mapa.json', import.meta.url))));

function rngSemente(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function novoJogo(n, seed = 1) {
  const jogo = J.criarJogo({ mapa });
  for (let i = 0; i < n; i++) J.adicionarJogador(jogo, { id: `p${i}`, nome: `Jogador ${i}` });
  J.iniciarJogo(jogo, rngSemente(seed));
  return jogo;
}

test('mapa: regiões do mundo real, vizinhança simétrica', () => {
  assert.ok(mapa.regioes.length >= 80);
  for (const r of mapa.regioes) assert.ok(r.caminho && r.vizinhos.length > 0, r.id);
  for (const r of mapa.regioes) for (const v of r.vizinhos) assert.ok(mapa.porId[v].vizinhos.includes(r.id), `${r.id}-${v}`);
});

test('início: todas as regiões distribuídas e uma capital por jogador', () => {
  const jogo = novoJogo(8);
  assert.equal(Object.keys(jogo.regioes).length, mapa.regioes.length);
  for (const j of jogo.jogadores) {
    assert.ok(j.capital);
    assert.equal(jogo.regioes[j.capital].dono, j.id);
    assert.ok(jogo.regioes[j.capital].construcoes.includes('cidade'));
  }
});

test('recrutar: 50 comida + 10 ouro = 1 infantaria', () => {
  const jogo = novoJogo(2);
  const eu = J.jogadorDaVez(jogo);
  const antes = { ...eu.recursos };
  const unidadesAntes = jogo.regioes[eu.capital].unidades.infantaria;
  J.recrutar(jogo, eu.id, { regiao: eu.capital, unidade: 'infantaria', quantidade: 1 });
  assert.equal(eu.recursos.comida, antes.comida - UNIDADES.infantaria.custo.comida);
  assert.equal(eu.recursos.ouro, antes.ouro - UNIDADES.infantaria.custo.ouro);
  assert.equal(jogo.regioes[eu.capital].unidades.infantaria, unidadesAntes + 1);
});

test('recrutar: recusa sem recursos e fora de cidade', () => {
  const jogo = novoJogo(2);
  const eu = J.jogadorDaVez(jogo);
  assert.throws(() => J.recrutar(jogo, eu.id, { regiao: eu.capital, unidade: 'infantaria', quantidade: 99 }), /insuficientes/);
  const semCidade = Object.keys(jogo.regioes).find((r) => jogo.regioes[r].dono === eu.id && r !== eu.capital);
  assert.throws(() => J.recrutar(jogo, eu.id, { regiao: semCidade, unidade: 'infantaria' }), /Cidade/);
});

test('turnos: só joga quem está na vez, e etapas em ordem', () => {
  const jogo = novoJogo(3);
  const outro = jogo.jogadores[1];
  assert.throws(() => J.avancarEtapa(jogo, outro.id), /vez/);
  const eu = J.jogadorDaVez(jogo);
  J.avancarEtapa(jogo, eu.id); assert.equal(jogo.turno.etapa, 'ataque');
  J.avancarEtapa(jogo, eu.id); assert.equal(jogo.turno.etapa, 'movimento');
  J.avancarEtapa(jogo, eu.id); assert.equal(J.jogadorDaVez(jogo).id, outro.id);
  assert.equal(jogo.turno.etapa, 'producao');
});

test('ataque: precisa deixar 1 unidade e ser vizinho', () => {
  const jogo = novoJogo(2);
  const eu = J.jogadorDaVez(jogo);
  J.avancarEtapa(jogo, eu.id);
  const cap = mapa.porId[eu.capital];
  const inimigo = cap.vizinhos.find((v) => jogo.regioes[v].dono !== eu.id);
  if (inimigo) {
    const n = jogo.regioes[eu.capital].unidades.infantaria;
    assert.throws(() => J.atacar(jogo, eu.id, { de: eu.capital, para: inimigo, unidades: { infantaria: n } }), /pelo menos 1/);
    const b = J.atacar(jogo, eu.id, { de: eu.capital, para: inimigo, unidades: { infantaria: n - 1 } });
    assert.ok(b.rodadas.length > 0);
  }
  const longe = mapa.regioes.find((r) => jogo.regioes[r.id].dono !== eu.id && !cap.vizinhos.includes(r.id));
  assert.throws(() => J.atacar(jogo, eu.id, { de: eu.capital, para: longe.id, unidades: { infantaria: 1 } }));
});

test('renda: inclui terreno, capital e manutenção', () => {
  const jogo = novoJogo(2);
  const eu = jogo.jogadores[1];
  const r = J.calcularRenda(jogo, eu.id);
  assert.ok(r.bruta.comida > 0 && r.bruta.ouro >= 5);
  assert.ok(r.manutencao.comida > 0);
});

for (const n of [2, 4, 8]) {
  test(`partida completa entre ${n} bots termina sem erros`, () => {
    for (const seed of [1, 2, 3]) {
      const jogo = novoJogo(n, seed * 100 + n);
      jogo.config.vitoriaPct = 0.6;
      const rng = rngSemente(seed);
      let turnos = 0;
      while (jogo.fase === 'jogando' && turnos < 3000) {
        const antes = jogo.turno.numero;
        jogarTurnoBot(jogo, rng);
        if (jogo.fase === 'jogando') assert.ok(jogo.turno.numero > antes, 'o bot deve terminar o turno');
        turnos++;
        // nenhuma região com número negativo de unidades
        for (const reg of Object.values(jogo.regioes)) for (const v of Object.values(reg.unidades)) assert.ok(v >= 0);
        for (const j of jogo.jogadores) for (const v of Object.values(j.recursos)) assert.ok(v >= 0);
      }
      assert.equal(jogo.fase, 'fim', `a partida deveria terminar (turnos: ${turnos})`);
      assert.ok(J.jogadorPorId(jogo, jogo.vencedor));
    }
  });
}
