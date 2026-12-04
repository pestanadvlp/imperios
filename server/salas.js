// =============================================================
// SALAS — cada partida online é uma "sala" com um código de 4 letras.
// Guarda tudo na memória do servidor (se o servidor reiniciar, as
// partidas em andamento são perdidas — salvar em banco é um passo futuro).
// =============================================================
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as J from '../shared/jogo.js';
import { jogarTurnoBot } from '../shared/bot.js';

const mapa = J.indexarMapa(JSON.parse(readFileSync(new URL('../shared/mapa.json', import.meta.url))));
const NOMES_BOT = ['Robô Aníbal', 'Robô Cleópatra', 'Robô Gengis', 'Robô Joana', 'Robô Napoleão', 'Robô Ramsés', 'Robô Tomoe'];
const ATRASO_BOT_MS = 1200;
const LIMPAR_SALA_VAZIA_MS = 30 * 60 * 1000;

function gerarCodigo(existe) {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O para não confundir
  let c;
  do { c = Array.from(randomBytes(4), (b) => letras[b % letras.length]).join(''); } while (existe(c));
  return c;
}

export class Salas {
  constructor(io) {
    this.io = io;
    this.salas = new Map(); // codigo -> sala
  }

  total() { return this.salas.size; }

  // ---------- entrar / sair ----------
  criar(socket, { nome }) {
    const codigo = gerarCodigo((c) => this.salas.has(c));
    const sala = { codigo, jogo: J.criarJogo({ mapa }), hostId: null, tokens: new Map(), bots: new Set(), timer: null, prazo: null, limpeza: null, chat: [] };
    this.salas.set(codigo, sala);
    const r = this._novoJogador(socket, sala, nome);
    sala.hostId = r.jogadorId;
    this._enviar(sala);
    return r;
  }

  entrar(socket, { codigo, nome }) {
    const sala = this._sala(codigo);
    const r = this._novoJogador(socket, sala, nome);
    this._enviar(sala);
    return r;
  }

  reconectar(socket, { codigo, token }) {
    const sala = this._sala(codigo);
    const jogadorId = sala.tokens.get(token);
    if (!jogadorId) throw new Error('Não foi possível voltar para essa sala.');
    this._vincular(socket, sala, jogadorId);
    const j = J.jogadorPorId(sala.jogo, jogadorId);
    if (j) j.conectado = true;
    clearTimeout(sala.limpeza);
    this._enviar(sala);
    return { codigo: sala.codigo, jogadorId };
  }

  sair(socket) {
    const { sala, jogadorId } = this._contexto(socket);
    if (sala.jogo.fase === 'lobby') {
      J.removerJogador(sala.jogo, jogadorId);
      for (const [t, id] of sala.tokens) if (id === jogadorId) sala.tokens.delete(t);
      if (sala.hostId === jogadorId) sala.hostId = sala.jogo.jogadores.find((j) => !j.bot)?.id ?? null;
    } else if (sala.jogo.fase === 'jogando') {
      J.desistir(sala.jogo, jogadorId);
      this._depoisDaAcao(sala);
    }
    socket.leave(sala.codigo);
    socket.data = {};
    for (const [t, id] of sala.tokens) if (id === jogadorId && sala.jogo.fase !== 'lobby') sala.tokens.delete(t);
    const j = J.jogadorPorId(sala.jogo, jogadorId);
    if (j) j.conectado = false;
    this._enviar(sala);
    this._talvezLimpar(sala);
  }

  desconectou(socket) {
    const ctx = socket.data;
    if (!ctx?.codigo) return;
    const sala = this.salas.get(ctx.codigo);
    if (!sala) return;
    const j = J.jogadorPorId(sala.jogo, ctx.jogadorId);
    // ainda pode haver outra aba do mesmo jogador conectada
    const outra = [...(this.io.sockets.adapter.rooms.get(sala.codigo) || [])]
      .some((sid) => this.io.sockets.sockets.get(sid)?.data?.jogadorId === ctx.jogadorId);
    if (j && !outra) j.conectado = false;
    this._enviar(sala);
    this._talvezLimpar(sala);
  }

  // ---------- lobby (só o anfitrião) ----------
  configurar(socket, { vitoriaPct, tempoTurno, limiteRodadas, objetivos }) {
    const { sala } = this._contextoHost(socket);
    if (sala.jogo.fase !== 'lobby') throw new Error('A partida já começou.');
    const v = Number(vitoriaPct), t = Number(tempoTurno), l = Number(limiteRodadas);
    if (v >= 0.3 && v <= 1) sala.jogo.config.vitoriaPct = v;
    if (t === 0 || (t >= 30 && t <= 600)) sala.jogo.config.tempoTurno = t;
    if (l === 0 || (l >= 5 && l <= 100)) sala.jogo.config.limiteRodadas = l;
    if (typeof objetivos === 'boolean') sala.jogo.config.objetivos = objetivos;
    this._enviar(sala);
  }

  adicionarBot(socket) {
    const { sala } = this._contextoHost(socket);
    const usados = new Set(sala.jogo.jogadores.map((j) => j.nome));
    const nome = NOMES_BOT.find((n) => !usados.has(n)) ?? `Robô ${sala.jogo.jogadores.length + 1}`;
    const j = J.adicionarJogador(sala.jogo, { id: randomUUID(), nome });
    j.bot = true;
    sala.bots.add(j.id);
    this._enviar(sala);
  }

  remover(socket, { jogadorId }) {
    const { sala } = this._contextoHost(socket);
    if (jogadorId === sala.hostId) throw new Error('O anfitrião não pode se remover.');
    J.removerJogador(sala.jogo, jogadorId);
    sala.bots.delete(jogadorId);
    for (const [t, id] of sala.tokens) if (id === jogadorId) sala.tokens.delete(t);
    // avisa o jogador removido
    for (const sid of this.io.sockets.adapter.rooms.get(sala.codigo) || []) {
      const s = this.io.sockets.sockets.get(sid);
      if (s?.data?.jogadorId === jogadorId) { s.emit('removido'); s.leave(sala.codigo); s.data = {}; }
    }
    this._enviar(sala);
  }

  iniciar(socket) {
    const { sala } = this._contextoHost(socket);
    J.iniciarJogo(sala.jogo);
    this._depoisDaAcao(sala, true);
  }

  // ---------- partida ----------
  acao(socket, acao) {
    const { sala, jogadorId } = this._contexto(socket);
    const resultado = J.executarAcao(sala.jogo, jogadorId, acao);
    this._depoisDaAcao(sala);
    return acao?.tipo === 'atacar' ? { batalha: resultado } : {};
  }

  chat(socket, texto) {
    const { sala, jogadorId } = this._contexto(socket);
    texto = String(texto || '').trim().slice(0, 200);
    if (!texto) return;
    const j = J.jogadorPorId(sala.jogo, jogadorId);
    sala.chat.push({ t: Date.now(), jogadorId, nome: j?.nome, cor: j?.cor, texto });
    if (sala.chat.length > 100) sala.chat.shift();
    this._enviar(sala);
  }

  // ---------- turnos, tempo e robôs ----------
  _depoisDaAcao(sala, forcar = false) {
    const jogo = sala.jogo;
    if (jogo.fase !== 'jogando') { this._pararTimer(sala); this._enviar(sala); return; }
    const chave = `${jogo.turno.numero}`;
    if (forcar || sala.turnoAtual !== chave) {
      sala.turnoAtual = chave;
      this._pararTimer(sala);
      const daVez = J.jogadorDaVez(jogo);
      if (daVez.bot) {
        sala.prazo = null;
        sala.timer = setTimeout(() => {
          try { jogarTurnoBot(jogo); } catch (e) { console.error('Erro no robô:', e); J.tempoEsgotado(jogo); }
          this._depoisDaAcao(sala);
        }, ATRASO_BOT_MS);
      } else if (jogo.config.tempoTurno > 0) {
        // jogador desconectado tem só 20s; conectado tem o tempo configurado
        const segundos = daVez.conectado ? jogo.config.tempoTurno : Math.min(20, jogo.config.tempoTurno);
        sala.prazo = Date.now() + segundos * 1000;
        sala.timer = setTimeout(() => { J.tempoEsgotado(jogo); this._depoisDaAcao(sala); }, segundos * 1000);
      } else {
        sala.prazo = null;
      }
    }
    this._enviar(sala);
  }

  _pararTimer(sala) { clearTimeout(sala.timer); sala.timer = null; sala.prazo = null; }

  // ---------- ajudantes ----------
  _novoJogador(socket, sala, nome) {
    if (socket.data?.codigo) this.sair(socket);
    const jogadorId = randomUUID();
    J.adicionarJogador(sala.jogo, { id: jogadorId, nome });
    const token = randomBytes(16).toString('hex');
    sala.tokens.set(token, jogadorId);
    this._vincular(socket, sala, jogadorId);
    return { codigo: sala.codigo, jogadorId, token };
  }

  _vincular(socket, sala, jogadorId) {
    socket.join(sala.codigo);
    socket.data = { codigo: sala.codigo, jogadorId };
  }

  _sala(codigo) {
    const sala = this.salas.get(String(codigo || '').trim().toUpperCase());
    if (!sala) throw new Error('Sala não encontrada. Confira o código.');
    return sala;
  }

  _contexto(socket) {
    const { codigo, jogadorId } = socket.data || {};
    const sala = codigo && this.salas.get(codigo);
    if (!sala) throw new Error('Você não está em uma sala.');
    return { sala, jogadorId };
  }

  _contextoHost(socket) {
    const ctx = this._contexto(socket);
    if (ctx.sala.hostId !== ctx.jogadorId) throw new Error('Só o anfitrião pode fazer isso.');
    return ctx;
  }

  _enviar(sala) {
    const base = { codigo: sala.codigo, hostId: sala.hostId, prazo: sala.prazo, agora: Date.now(), chat: sala.chat.slice(-30) };
    // cada jogador recebe o estado com só o SEU objetivo visível
    for (const sid of this.io.sockets.adapter.rooms.get(sala.codigo) || []) {
      const s = this.io.sockets.sockets.get(sid);
      if (s) s.emit('estado', { ...base, jogo: J.estadoPublico(sala.jogo, s.data?.jogadorId) });
    }
  }

  _talvezLimpar(sala) {
    const alguem = sala.jogo.jogadores.some((j) => !j.bot && j.conectado && [...sala.tokens.values()].includes(j.id));
    clearTimeout(sala.limpeza);
    if (!alguem) {
      sala.limpeza = setTimeout(() => { this._pararTimer(sala); this.salas.delete(sala.codigo); }, sala.jogo.jogadores.length ? LIMPAR_SALA_VAZIA_MS : 0);
    }
  }
}
