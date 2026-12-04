// Teste de ponta a ponta: sobe o servidor e conecta 2 jogadores + 1 robô.
// Rode com:  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const PORTA = 3999;
const URL_SERVIDOR = `http://localhost:${PORTA}`;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function cliente() {
  const s = io(URL_SERVIDOR, { transports: ['websocket'], forceNew: true });
  s.estado = null;
  s.on('estado', (e) => { s.estado = e; });
  s.pedir = (ev, dados) => new Promise((ok) => s.emit(ev, dados, ok));
  return s;
}

test('multiplayer: criar sala, entrar, robô, jogar turnos', async () => {
  const servidor = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: PORTA }, stdio: 'pipe' });
  await new Promise((ok) => servidor.stdout.on('data', (d) => String(d).includes('rodando') && ok()));
  const a = cliente(), b = cliente();
  try {
    const ra = await a.pedir('sala:criar', { nome: 'Ana' });
    assert.ok(ra.ok, ra.erro);
    assert.match(ra.codigo, /^[A-Z]{4}$/);

    const rb = await b.pedir('sala:entrar', { codigo: ra.codigo.toLowerCase(), nome: 'Beto' });
    assert.ok(rb.ok, rb.erro);
    assert.equal((await b.pedir('sala:entrar', { codigo: 'ZZZZ', nome: 'X' })).ok, false);

    assert.equal((await b.pedir('sala:bot')).ok, false, 'só o anfitrião adiciona robô');
    assert.ok((await a.pedir('sala:bot')).ok);
    assert.ok((await a.pedir('sala:config', { vitoriaPct: 0.75, tempoTurno: 60 })).ok);
    await esperar(100);
    assert.equal(a.estado.jogo.jogadores.length, 3);
    assert.equal(a.estado.jogo.config.vitoriaPct, 0.75);

    assert.ok((await a.pedir('sala:iniciar')).ok);
    await esperar(100);
    assert.equal(a.estado.jogo.fase, 'jogando');
    assert.ok(a.estado.prazo || a.estado.jogo.jogadores[a.estado.jogo.turno.jogadorIdx].bot);

    // joga várias rodadas: humanos só avançam etapas; o robô joga sozinho
    for (let i = 0; i < 12; i++) {
      const e = a.estado.jogo;
      if (e.fase !== 'jogando') break;
      const vez = e.jogadores[e.turno.jogadorIdx];
      const sock = vez.id === ra.jogadorId ? a : vez.id === rb.jogadorId ? b : null;
      if (sock) {
        const outro = sock === a ? b : a;
        assert.equal((await outro.pedir('jogo:acao', { tipo: 'avancar' })).ok, false, 'fora da vez');
        // recruta 1 infantaria na capital
        const eu = e.jogadores.find((j) => j.id === vez.id);
        const r = await sock.pedir('jogo:acao', { tipo: 'recrutar', regiao: eu.capital, unidade: 'infantaria', quantidade: 1 });
        if (eu.capital && eu.recursos.comida >= 50 && eu.recursos.ouro >= 10) assert.ok(r.ok, r.erro);
        for (let k = 0; k < 3; k++) assert.ok((await sock.pedir('jogo:acao', { tipo: 'avancar' })).ok);
      } else {
        await esperar(1600); // espera o robô
      }
      await esperar(80);
    }
    assert.ok(a.estado.jogo.turno.numero >= 6, `turno ${a.estado.jogo.turno.numero}`);

    // reconexão com o token
    const c = cliente();
    const rc = await c.pedir('sala:reconectar', { codigo: ra.codigo, token: ra.token });
    assert.ok(rc.ok);
    assert.equal(rc.jogadorId, ra.jogadorId);
    c.close();

    assert.ok((await a.pedir('chat', 'gg')).ok);
    await esperar(80);
    assert.equal(b.estado.chat.at(-1).texto, 'gg');
  } finally {
    a.close(); b.close(); servidor.kill();
  }
});
