// =============================================================
// SERVIDOR — entrega os arquivos do site e cuida das salas online.
// Rode com:  npm start   (ou  npm run dev  para reiniciar sozinho ao salvar)
// =============================================================
import express from 'express';
import compression from 'compression';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { Salas } from './salas.js';

const PORTA = process.env.PORT || 3000;
const raiz = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

const app = express();
app.use(compression()); // envia os arquivos compactados (o mapa fica ~4x menor)
app.use(express.static(raiz('public')));
app.use('/shared', express.static(raiz('shared')));
app.get('/saude', (_req, res) => res.json({ ok: true, salas: salas.total() }));

const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' } });
const salas = new Salas(io);

io.on('connection', (socket) => {
  // Todas as mensagens respondem com { ok: true, ... } ou { ok: false, erro }
  const responder = (cb, fn) => {
    try { cb?.({ ok: true, ...(fn() || {}) }); }
    catch (e) { cb?.({ ok: false, erro: e.message }); }
  };

  socket.on('sala:criar', (dados, cb) => responder(cb, () => salas.criar(socket, dados)));
  socket.on('sala:entrar', (dados, cb) => responder(cb, () => salas.entrar(socket, dados)));
  socket.on('sala:reconectar', (dados, cb) => responder(cb, () => salas.reconectar(socket, dados)));
  socket.on('sala:config', (dados, cb) => responder(cb, () => salas.configurar(socket, dados)));
  socket.on('sala:bot', (_dados, cb) => responder(cb, () => salas.adicionarBot(socket)));
  socket.on('sala:remover', (dados, cb) => responder(cb, () => salas.remover(socket, dados)));
  socket.on('sala:iniciar', (_dados, cb) => responder(cb, () => salas.iniciar(socket)));
  socket.on('sala:sair', (_dados, cb) => responder(cb, () => salas.sair(socket)));
  socket.on('jogo:acao', (acao, cb) => responder(cb, () => salas.acao(socket, acao)));
  socket.on('chat', (texto, cb) => responder(cb, () => salas.chat(socket, texto)));
  socket.on('disconnect', () => salas.desconectou(socket));
});

http.listen(PORTA, () => {
  console.log(`⚔️  Impérios rodando em http://localhost:${PORTA}`);
});
