// =============================================================
// APP — conecta ao servidor, troca de telas e desenha a interface.
// =============================================================
import { RECURSOS, RECURSO_INFO, UNIDADES, TIPOS_UNIDADE, CONSTRUCOES, TERRENOS, ETAPAS, ETAPA_INFO } from '/shared/regras.js';
import { indexarMapa, calcularRenda, rendaDaRegiao, bonusDefesa, totalUnidades, progressoObjetivo, descreverObjetivo, pontuacao, recrutasPorTurno, metaDominacao } from '/shared/jogo.js';
import { criarMapa } from './mapa.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- estado do navegador ----------
const socket = io();
let mapa = null; // carregado em paralelo, para os botões já funcionarem
const mapaPronto = fetch('/shared/mapa.json').then((r) => r.json()).then((m) => { mapa = indexarMapa(m); });
const st = {
  sala: null,          // último estado recebido do servidor
  eu: null,            // meu jogadorId
  selecionada: null,   // região selecionada no mapa
  qtd: {},             // quantidade escolhida para recrutar, por tipo
  aba: 'regiao',
  difRelogio: 0,       // diferença entre o relógio do servidor e o meu
  ultimaBatalhaVista: 0,
  ultimoTurnoVisto: 0,
  chatVisto: 0,
};
const SESSAO = 'imperios:sessao';
// sessionStorage: cada aba é um jogador diferente (bom para testar com várias abas)
const sessao = sessionStorage;
const jogoLocal = () => ({ ...st.sala.jogo, _mapa: mapa });
const eu = () => st.sala?.jogo.jogadores.find((j) => j.id === st.eu);
const daVez = () => { const j = st.sala?.jogo; return j?.turno ? j.jogadores[j.turno.jogadorIdx] : null; };
const minhaVez = () => st.sala?.jogo.fase === 'jogando' && daVez()?.id === st.eu;
const etapa = () => st.sala?.jogo.turno?.etapa;

// ---------- mensagens ao servidor ----------
function enviar(evento, dados) {
  return new Promise((ok) => socket.emit(evento, dados, (r) => {
    if (!r?.ok) avisar(r?.erro || 'Algo deu errado.', true);
    ok(r);
  }));
}
const acao = (dados) => enviar('jogo:acao', dados);

let avisoTimer;
function avisar(texto, erro = false) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.toggle('erro-aviso', erro);
  a.classList.add('mostrar');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => a.classList.remove('mostrar'), 2800);
}

function mostrarTela(id) {
  $$('.tela').forEach((t) => t.classList.toggle('ativa', t.id === id));
}

// ---------- tela inicial ----------
$('#inp-nome').value = localStorage.getItem('imperios:nome') || '';
const codigoUrl = new URLSearchParams(location.search).get('sala');
if (codigoUrl) $('#inp-codigo').value = codigoUrl.toUpperCase();

function pegarNome() {
  const nome = $('#inp-nome').value.trim();
  if (!nome) { $('#erro-inicio').textContent = 'Digite seu nome.'; $('#inp-nome').focus(); return null; }
  localStorage.setItem('imperios:nome', nome);
  st.saiu = false;
  $('#erro-inicio').textContent = '';
  return nome;
}
function entrouNaSala(r) {
  if (!r?.ok) { $('#erro-inicio').textContent = r?.erro || ''; return; }
  st.eu = r.jogadorId;
  if (r.token) sessao.setItem(SESSAO, JSON.stringify({ codigo: r.codigo, token: r.token }));
  history.replaceState(null, '', `?sala=${r.codigo}`);
  // o estado da sala pode ter chegado antes desta resposta: redesenha já sabendo quem sou eu
  if (st.sala) mapaPronto.then(() => aplicarEstado(st.sala));
}
$('#btn-criar').onclick = async () => { const nome = pegarNome(); if (nome) entrouNaSala(await enviar('sala:criar', { nome })); };
$('#btn-entrar').onclick = async () => {
  const nome = pegarNome(); if (!nome) return;
  const codigo = $('#inp-codigo').value.trim().toUpperCase();
  if (codigo.length !== 4) { $('#erro-inicio').textContent = 'O código tem 4 letras.'; return; }
  entrouNaSala(await enviar('sala:entrar', { codigo, nome }));
};
$('#inp-codigo').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-entrar').click(); });

function voltarAoInicio() {
  if (st.eu) socket.emit('sala:sair', null, () => {}); // sai da sala no servidor (silencioso)
  st.saiu = true;
  sessao.removeItem(SESSAO);
  st.sala = null; st.eu = null; st.selecionada = null; st.fimVisto = false;
  history.replaceState(null, '', location.pathname);
  fecharModal();
  mostrarTela('tela-inicio');
}

// reconecta automaticamente (ex.: recarregou a página ou a internet caiu)
async function reconectar() {
  const salvo = JSON.parse(sessao.getItem(SESSAO) || 'null');
  if (!salvo) return;
  const r = await new Promise((ok) => socket.emit('sala:reconectar', salvo, ok));
  if (r?.ok) { st.eu = r.jogadorId; if (st.sala) mapaPronto.then(() => aplicarEstado(st.sala)); }
  else sessao.removeItem(SESSAO);
}
socket.on('connect', reconectar);
if (socket.connected) reconectar(); // a conexão pode ter aberto enquanto o mapa carregava
socket.on('removido', () => { st.eu = null; voltarAoInicio(); avisar('Você foi removido da sala.', true); });
socket.on('disconnect', () => avisar('Conexão perdida… tentando reconectar.', true));

// ---------- recebendo o estado ----------
socket.on('estado', async (s) => {
  if (st.saiu) return; // já saí da sala
  await mapaPronto;
  st.difRelogio = s.agora - Date.now();
  aplicarEstado(s);
});

// desenha a tela certa para o estado recebido
function aplicarEstado(s) {
  st.sala = s;
  const fase = s.jogo.fase;
  if (fase === 'lobby') { mostrarTela('tela-lobby'); desenharLobby(); return; }
  mostrarTela('tela-jogo');
  if (!mapaUI) iniciarMapaUI();
  notificar();
  desenharJogo();
  if (fase === 'jogando') mostrarObjetivoInicial();
  if (fase === 'fim' && !st.fimVisto) { st.fimVisto = true; mostrarFim(); }
}

// ---------- sala de espera ----------
function desenharLobby() {
  const { jogo, hostId, codigo } = st.sala;
  const souHost = hostId === st.eu;
  $('#lobby-codigo').textContent = codigo;
  $('#lobby-qtd').textContent = `(${jogo.jogadores.length}/${jogo.config.maxJogadores})`;
  $('#lobby-jogadores').innerHTML = jogo.jogadores.map((j) => `
    <li>
      <span class="ponto" style="background:${j.cor}"></span>
      <span class="nome">${esc(j.nome)}${j.id === st.eu ? ' (você)' : ''}</span>
      <span class="tag">${j.id === hostId ? '👑 anfitrião' : j.bot ? '🤖 robô' : j.conectado ? '' : 'offline'}</span>
      ${souHost && j.id !== hostId ? `<button data-remover="${j.id}" title="Remover">✕</button>` : ''}
    </li>`).join('');
  $('#lobby-host').classList.toggle('oculto', !souHost);
  $('#lobby-aguarde').classList.toggle('oculto', souHost);
  $('#cfg-vitoria').value = String(jogo.config.vitoriaPct);
  $('#cfg-tempo').value = String(jogo.config.tempoTurno);
  $('#cfg-rodadas').value = String(jogo.config.limiteRodadas);
  $('#cfg-objetivos').checked = !!jogo.config.objetivos;
  $('#btn-iniciar').disabled = jogo.jogadores.length < 2;
  $('#btn-iniciar').textContent = jogo.jogadores.length < 2 ? 'Precisa de pelo menos 2 jogadores' : 'Iniciar partida';
  $('#btn-bot').disabled = jogo.jogadores.length >= jogo.config.maxJogadores;
}
$('#lobby-jogadores').onclick = (e) => { const id = e.target.dataset.remover; if (id) enviar('sala:remover', { jogadorId: id }); };
$('#btn-bot').onclick = () => enviar('sala:bot');
$('#btn-iniciar').onclick = () => enviar('sala:iniciar');
$('#cfg-vitoria').onchange = $('#cfg-tempo').onchange = $('#cfg-rodadas').onchange = $('#cfg-objetivos').onchange = () =>
  enviar('sala:config', {
    vitoriaPct: $('#cfg-vitoria').value, tempoTurno: $('#cfg-tempo').value,
    limiteRodadas: $('#cfg-rodadas').value, objetivos: $('#cfg-objetivos').checked,
  });
$('#btn-sair-lobby').onclick = () => voltarAoInicio();
$('#btn-copiar').onclick = async () => {
  const link = `${location.origin}/?sala=${st.sala.codigo}`;
  const texto = `Bora jogar Impérios! Entre na sala ${st.sala.codigo}: ${link}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Impérios', text: texto });
    else { await navigator.clipboard.writeText(texto); avisar('Convite copiado!'); }
  } catch { /* usuário cancelou */ }
};

// ---------- partida ----------
let mapaUI = null;
function iniciarMapaUI() {
  mapaUI = criarMapa($('#mapa'), mapa, { aoClicar: clicouRegiao });
  $('#btn-zoom-mais').onclick = () => mapaUI.zoom(1 / 1.3);
  $('#btn-zoom-menos').onclick = () => mapaUI.zoom(1.3);
  $('#btn-zoom-reset').onclick = () => mapaUI.reset();
  $('#btn-modo').onclick = () => avisar(mapaUI.alternarModo() === 'terreno' ? 'Mostrando terrenos' : 'Mostrando donos');
  const minha = eu()?.capital;
  if (minha && innerWidth < 820) mapaUI.focar(minha);
}

function alvosDaSelecao() {
  const alvos = {};
  const sel = st.selecionada;
  if (!sel || !minhaVez()) return alvos;
  const reg = st.sala.jogo.regioes[sel];
  if (reg.dono !== st.eu || totalUnidades(reg.unidades) < 2) return alvos;
  for (const v of mapa.porId[sel].vizinhos) {
    const dono = st.sala.jogo.regioes[v].dono;
    if (etapa() === 'ataque' && dono !== st.eu) alvos[v] = 'ataque';
    if (etapa() === 'movimento' && dono === st.eu) alvos[v] = 'mover';
  }
  return alvos;
}

function clicouRegiao(id) {
  const alvos = alvosDaSelecao();
  if (id && alvos[id] === 'ataque') return abrirAtaque(st.selecionada, id);
  if (id && alvos[id] === 'mover') return abrirMover(st.selecionada, id);
  st.selecionada = id === st.selecionada ? null : id;
  st.qtd = {};
  if (id) trocarAba('regiao');
  if (id && $('#painel').classList.contains('recolhido')) $('#painel').classList.remove('recolhido');
  desenharJogo();
}

function desenharJogo() {
  if (!st.sala || !mapaUI) return;
  mapaUI.atualizar(st.sala.jogo, { selecionada: st.selecionada, alvos: alvosDaSelecao() });
  desenharBarra();
  desenharRegiao();
  desenharJogadores();
  desenharLog();
  desenharChat();
}

const fmtCusto = (custo, qtd = 1, recursos = null) => Object.entries(custo)
  .map(([k, v]) => `<span class="${recursos && recursos[k] < v * qtd ? 'falta' : ''}">${RECURSO_INFO[k].icone}${v * qtd}</span>`).join(' ');
const fmtProd = (p) => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `${RECURSO_INFO[k].icone}+${v}`).join(' ') || '—';
const pode = (rec, custo, q = 1) => Object.entries(custo).every(([k, v]) => rec[k] >= v * q);

function desenharBarra() {
  const j = eu();
  const jogo = st.sala.jogo;
  if (j) {
    const { saldo } = calcularRenda(jogoLocal(), j.id);
    $('#recursos').innerHTML = RECURSOS.map((k) => `
      <div class="recurso" title="${RECURSO_INFO[k].nome}">${RECURSO_INFO[k].icone} ${j.recursos[k]}
        <small class="${saldo[k] >= 0 ? 'pos' : 'neg'}">${saldo[k] >= 0 ? '+' : ''}${saldo[k]}</small></div>`).join('');
  }
  const vez = daVez();
  if (jogo.fase === 'jogando' && vez) {
    $('#turno-info').innerHTML = `<span class="ponto" style="background:${vez.cor}"></span>
      <span>${vez.id === st.eu ? 'Sua vez' : esc(vez.nome)}</span>
      <span class="rodada">R${jogo.turno.rodada}${jogo.config.limiteRodadas ? `/${jogo.config.limiteRodadas}` : ''}</span>
      <span class="etapas">${ETAPAS.map((e) => `<span class="${e === etapa() ? 'atual' : ''}">${ETAPA_INFO[e].nome}</span>`).join('')}</span>`;
  } else $('#turno-info').textContent = 'Fim de jogo';
  const btn = $('#btn-avancar');
  btn.classList.toggle('oculto', !minhaVez());
  btn.textContent = etapa() === 'movimento' ? 'Encerrar turno ✓' : `Ir para ${ETAPA_INFO[ETAPAS[ETAPAS.indexOf(etapa()) + 1]]?.nome} ➜`;
  let dica = '';
  if (minhaVez()) {
    dica = ETAPA_INFO[etapa()].dica;
    const sel = st.selecionada && st.sala.jogo.regioes[st.selecionada];
    if (etapa() === 'ataque' && sel?.dono === st.eu && Object.keys(alvosDaSelecao()).length) dica = 'Toque numa região em vermelho para atacar.';
    if (etapa() === 'movimento' && sel?.dono === st.eu && Object.keys(alvosDaSelecao()).length) dica = 'Toque numa região em verde para mover tropas.';
    if (etapa() !== 'producao' && !sel) dica += ' Comece tocando numa região sua.';
  } else if (jogo.fase === 'jogando') dica = `Aguardando ${vez?.nome}…`;
  $('#dica-etapa').textContent = dica;
}
$('#btn-avancar').onclick = async () => {
  st.selecionada = null;
  await acao({ tipo: 'avancar' });
};

setInterval(() => {
  const prazo = st.sala?.prazo;
  const el = $('#turno-tempo');
  if (!prazo || st.sala.jogo.fase !== 'jogando') { el.textContent = ''; return; }
  const s = Math.max(0, Math.ceil((prazo - (Date.now() + st.difRelogio)) / 1000));
  el.textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  el.classList.toggle('urgente', s <= 15);
}, 250);

// ---------- objetivo secreto ----------
function caixaObjetivo(j) {
  if (!j.objetivo) return '';
  const p = progressoObjetivo(jogoLocal(), j.id);
  return `<div class="caixa objetivo"><h4>🎯 Seu objetivo secreto</h4>
    <div class="titulo-objetivo">${esc(p.texto)}</div>
    <div class="barra-progresso"><span style="width:${Math.round(p.pct * 100)}%"></span></div>
    <div class="custo">${p.detalhe ? esc(p.detalhe) : `${p.atual} / ${p.meta}`}${j.objetivo.substituiu ? ' · objetivo trocado (o alvo saiu do jogo)' : ''}</div>
  </div>`;
}

function mostrarObjetivoInicial() {
  const j = eu();
  if (!j?.objetivo || st.objetivoMostrado === st.sala.codigo) return;
  st.objetivoMostrado = st.sala.codigo;
  const jogo = st.sala.jogo;
  abrirModal(`<h2>🎯 Sua missão</h2>
    <p class="custo">Só você conhece este objetivo. Cumpra antes dos outros para vencer na hora!</p>
    ${caixaObjetivo(j)}
    <p class="custo">Também vence quem dominar ${Math.round(metaDominacao(jogoLocal()) * 100)}% do mapa${jogo.config.limiteRodadas ? `, ou quem tiver mais pontos ao fim da rodada ${jogo.config.limiteRodadas}` : ''}.</p>
    <div class="botoes-modal"><button class="btn btn-ouro" id="m-ok-obj">Entendido!</button></div>`);
  $('#m-ok-obj').onclick = fecharModal;
}

// ---------- painel: região ----------
function desenharRegiao() {
  const caixa = $('#aba-regiao');
  const jogo = st.sala.jogo;
  const rid = st.selecionada;
  const j = eu();
  if (!rid) {
    const minhas = Object.entries(jogo.regioes).filter(([, r]) => r.dono === st.eu);
    const renda = j ? calcularRenda(jogoLocal(), j.id) : null;
    caixa.innerHTML = `
      ${j ? caixaObjetivo(j) : ''}
      <p class="vazio">Toque numa região do mapa para ver detalhes e agir.</p>
      ${j ? `<div class="caixa"><h4>Seu império · ${pontuacao(jogoLocal(), j.id).total} pontos</h4>
        <div class="chips">
          <span class="chip">🗺️ ${minhas.length} regiões</span>
          <span class="chip">🏙️ ${minhas.filter(([, r]) => r.construcoes.includes('cidade')).length} cidade(s)</span>
          <span class="chip">⚔️ ${minhas.reduce((s, [, r]) => s + totalUnidades(r.unidades), 0)} unidades</span>
        </div>
        <div class="custo">Renda por turno: ${fmtProd(renda.bruta)}</div>
        <div class="custo">📯 Recrutas grátis: +${recrutasPorTurno(jogoLocal(), j.id)} infantaria por turno na capital (1 a cada 3 regiões)</div>
        <div class="custo">Manutenção do exército (cada região alimenta 1 tropa de graça): ${Object.entries(renda.manutencao).filter(([, v]) => v).map(([k, v]) => `${RECURSO_INFO[k].icone}-${v}`).join(' ') || '—'}</div>
        ${renda.continentes.length ? `<div class="custo">Continentes dominados: ${renda.continentes.map((c) => mapa.continentes.find((x) => x.id === c).nome).join(', ')}</div>` : ''}
        ${j.capital ? `<button class="btn btn-fantasma" id="btn-ir-capital">👑 Ir para a capital</button>` : '<div class="custo">⚠️ Você perdeu sua capital.</div>'}
      </div>` : ''}
      <div class="caixa"><h4>Como jogar</h4>
        <div class="custo">1. <b>Produção</b>: construa e recrute em cidades.<br>2. <b>Ataque</b>: toque numa região sua e depois num vizinho inimigo.<br>3. <b>Movimento</b>: leve tropas para a fronteira.<br>Comida alimenta o exército: se faltar, tropas desertam.</div>
      </div>`;
    $('#btn-ir-capital')?.addEventListener('click', () => { mapaUI.focar(j.capital); clicouRegiao(j.capital); });
    return;
  }

  const info = mapa.porId[rid];
  const reg = jogo.regioes[rid];
  const dono = jogo.jogadores.find((x) => x.id === reg.dono);
  const minha = reg.dono === st.eu;
  const prod = rendaDaRegiao(reg, info);
  const def = bonusDefesa(jogoLocal(), rid);
  let html = `
    <div class="cab-regiao">
      <span class="ponto" style="background:${dono?.cor}"></span>
      <div><h2>${reg.capital ? '👑 ' : ''}${esc(info.nome)}</h2>
      <div class="sub">${mapa.continentes.find((c) => c.id === info.continente).nome} · ${TERRENOS[info.terreno].icone} ${TERRENOS[info.terreno].nome} · ${minha ? 'sua' : esc(dono?.nome)}</div></div>
    </div>
    <div class="caixa"><h4>Tropas ${def ? `· defesa +${def}` : ''}</h4>
      <div class="chips">${TIPOS_UNIDADE.map((t) => `<span class="chip">${UNIDADES[t].icone} ${reg.unidades[t]} ${UNIDADES[t].nome}</span>`).join('')}</div>
    </div>
    <div class="caixa"><h4>Produz por turno</h4><div>${fmtProd(prod)}</div>
      <div class="chips">${reg.construcoes.map((c) => `<span class="chip">${CONSTRUCOES[c].icone} ${CONSTRUCOES[c].nome}</span>`).join('') || '<span class="vazio">Sem construções</span>'}</div>
    </div>`;

  if (minha && minhaVez() && etapa() === 'producao') {
    const temCidade = reg.construcoes.some((c) => CONSTRUCOES[c].recruta);
    html += `<div class="caixa"><h4>Recrutar</h4>${temCidade ? TIPOS_UNIDADE.map((t) => {
      const u = UNIDADES[t]; const q = st.qtd[t] || 1;
      return `<div class="item-acao">
        <div class="info"><div class="titulo">${u.icone} ${u.nome}</div>
          <div class="custo">${fmtCusto(u.custo, q, j.recursos)} · ataque +${u.ataque} defesa +${u.defesa}</div></div>
        <div class="qtd"><button data-menos="${t}">−</button><span>${q}</span><button data-mais="${t}">+</button></div>
        <button class="btn btn-ouro" data-recrutar="${t}" ${pode(j.recursos, u.custo, q) ? '' : 'disabled'}>OK</button>
      </div>`;
    }).join('') : '<p class="vazio">Só é possível recrutar em regiões com 🏙️ Cidade.</p>'}</div>`;

    const obras = Object.entries(CONSTRUCOES).filter(([k, c]) => !reg.construcoes.includes(k) && (!c.terrenos || c.terrenos.includes(info.terreno)));
    html += `<div class="caixa"><h4>Construir</h4>${obras.map(([k, c]) => `
      <div class="item-acao">
        <div class="info"><div class="titulo">${c.icone} ${c.nome}</div>
          <div class="custo">${fmtCusto(c.custo, 1, j.recursos)}${Object.keys(c.producao).length ? ` → ${fmtProd(c.producao)}` : ''}${c.recruta ? ' · permite recrutar' : ''}${c.defesa ? ` · defesa +${c.defesa}` : ''}</div></div>
        <button class="btn" data-construir="${k}" ${pode(j.recursos, c.custo) ? '' : 'disabled'}>Construir</button>
      </div>`).join('') || '<p class="vazio">Nada mais para construir aqui.</p>'}</div>`;
  }

  if (minha && minhaVez() && (etapa() === 'ataque' || etapa() === 'movimento')) {
    const alvos = Object.entries(alvosDaSelecao());
    const tipo = etapa() === 'ataque' ? 'ataque' : 'mover';
    html += `<div class="caixa"><h4>${tipo === 'ataque' ? 'Atacar' : 'Mover para'}</h4>${alvos.length ? alvos.map(([v]) => {
      const r = jogo.regioes[v]; const d = jogo.jogadores.find((x) => x.id === r.dono);
      return `<div class="item-acao"><span class="ponto" style="background:${d.cor}"></span>
        <div class="info"><div class="titulo">${esc(mapa.porId[v].nome)}</div><div class="custo">${totalUnidades(r.unidades)} tropas${tipo === 'ataque' ? ` · ${esc(d.nome)}` : ''}</div></div>
        <button class="btn ${tipo === 'ataque' ? 'btn-perigo' : 'btn-ok'}" data-alvo="${v}">${tipo === 'ataque' ? '⚔️' : '➜'}</button></div>`;
    }).join('') : `<p class="vazio">${totalUnidades(reg.unidades) < 2 ? 'Precisa de pelo menos 2 tropas (1 fica para trás).' : 'Nenhum vizinho disponível.'}</p>`}</div>`;
  }
  caixa.innerHTML = html;
}

$('#aba-regiao').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const rid = st.selecionada;
  if (b.dataset.mais) { st.qtd[b.dataset.mais] = Math.min(99, (st.qtd[b.dataset.mais] || 1) + 1); desenharRegiao(); }
  if (b.dataset.menos) { st.qtd[b.dataset.menos] = Math.max(1, (st.qtd[b.dataset.menos] || 1) - 1); desenharRegiao(); }
  if (b.dataset.recrutar) {
    const r = await acao({ tipo: 'recrutar', regiao: rid, unidade: b.dataset.recrutar, quantidade: st.qtd[b.dataset.recrutar] || 1 });
    if (r.ok) { avisar(`${UNIDADES[b.dataset.recrutar].nome} recrutada!`); st.qtd = {}; }
  }
  if (b.dataset.construir) {
    const r = await acao({ tipo: 'construir', regiao: rid, construcao: b.dataset.construir });
    if (r.ok) avisar(`${CONSTRUCOES[b.dataset.construir].nome} construída!`);
  }
  if (b.dataset.alvo) clicouRegiao(b.dataset.alvo);
});

// ---------- janelas de ataque e movimento ----------
function abrirModal(html) { $('#modal-conteudo').innerHTML = html; $('#modal').classList.remove('oculto'); }
function fecharModal() { $('#modal').classList.add('oculto'); }
$('#modal-fechar').onclick = fecharModal;
$('#modal').onclick = (e) => { if (e.target.id === 'modal') fecharModal(); };

function seletorUnidades(reg, livres) {
  // por padrão manda tudo, menos 1 unidade (a mais barata) que fica para trás
  const sel = { ...livres };
  const sobra = totalUnidades(reg.unidades) - totalUnidades(sel);
  if (sobra < 1) { const t = TIPOS_UNIDADE.find((k) => sel[k] > 0); sel[t]--; }
  return sel;
}

function janelaUnidades({ titulo, de, para, livres, rotuloBotao, classeBotao, extra, aoConfirmar }) {
  const jogo = st.sala.jogo;
  const reg = jogo.regioes[de];
  const sel = seletorUnidades(reg, livres);
  const tipos = TIPOS_UNIDADE.filter((t) => livres[t] > 0);
  abrirModal(`
    <h2>${titulo}</h2>
    <p class="custo">${esc(mapa.porId[de].nome)} ➜ ${esc(mapa.porId[para].nome)}</p>
    ${extra || ''}
    ${tipos.map((t) => `<div class="seletor-unidade">
      <span class="nome">${UNIDADES[t].icone} ${UNIDADES[t].nome}</span>
      <input type="range" min="0" max="${livres[t]}" value="${sel[t]}" data-tipo="${t}" />
      <span class="valor" id="v-${t}">${sel[t]}/${livres[t]}</span></div>`).join('')}
    <p class="erro" id="erro-modal"></p>
    <div class="botoes-modal">
      <button class="btn btn-fantasma" id="m-cancelar">Cancelar</button>
      <button class="btn ${classeBotao}" id="m-ok">${rotuloBotao}</button>
    </div>`);
  const validar = () => {
    const total = totalUnidades(sel), fica = totalUnidades(reg.unidades) - total;
    const erro = total < 1 ? 'Escolha pelo menos uma unidade.' : fica < 1 ? 'Deixe pelo menos 1 unidade para trás.' : '';
    $('#erro-modal').textContent = erro;
    $('#m-ok').disabled = !!erro;
  };
  $$('#modal-conteudo input[type=range]').forEach((inp) => inp.oninput = () => {
    sel[inp.dataset.tipo] = Number(inp.value);
    $(`#v-${inp.dataset.tipo}`).textContent = `${inp.value}/${livres[inp.dataset.tipo]}`;
    validar();
  });
  $('#m-cancelar').onclick = fecharModal;
  $('#m-ok').onclick = () => aoConfirmar(sel);
  validar();
}

function abrirAtaque(de, para) {
  const jogo = st.sala.jogo;
  const alvo = jogo.regioes[para];
  const defensor = jogo.jogadores.find((x) => x.id === alvo.dono);
  const def = bonusDefesa(jogoLocal(), para);
  janelaUnidades({
    titulo: '⚔️ Atacar', de, para, livres: { ...jogo.regioes[de].unidades },
    rotuloBotao: '⚔️ Atacar!', classeBotao: 'btn-perigo',
    extra: `<div class="caixa"><h4>Defensor: ${esc(defensor.nome)}</h4>
      <div class="chips">${TIPOS_UNIDADE.filter((t) => alvo.unidades[t]).map((t) => `<span class="chip">${UNIDADES[t].icone} ${alvo.unidades[t]}</span>`).join('') || '<span class="vazio">Sem tropas!</span>'}
      ${def ? `<span class="chip">🛡️ defesa +${def}</span>` : ''}</div></div>`,
    aoConfirmar: async (unidades) => {
      $('#m-ok').disabled = true;
      const r = await acao({ tipo: 'atacar', de, para, unidades });
      if (r.ok) { st.ultimaBatalhaVista = r.batalha.id; mostrarBatalha(r.batalha); if (r.batalha.conquistou) st.selecionada = para; desenharJogo(); }
      else fecharModal();
    },
  });
}

function abrirMover(de, para) {
  const reg = st.sala.jogo.regioes[de];
  const livres = Object.fromEntries(TIPOS_UNIDADE.map((t) => [t, reg.unidades[t] - reg.chegaram[t]]));
  if (totalUnidades(livres) < 1) return avisar('As tropas daqui já se moveram neste turno.', true);
  janelaUnidades({
    titulo: '➜ Mover tropas', de, para, livres,
    rotuloBotao: 'Mover', classeBotao: 'btn-ok',
    aoConfirmar: async (unidades) => {
      const r = await acao({ tipo: 'mover', de, para, unidades });
      if (r.ok) fecharModal();
    },
  });
}

function mostrarBatalha(b) {
  const jogo = st.sala.jogo;
  const nome = (id) => esc(jogo.jogadores.find((x) => x.id === id)?.nome);
  const souAtacante = b.atacante === st.eu;
  const venci = souAtacante ? b.conquistou : !b.conquistou;
  const perdas = (p) => TIPOS_UNIDADE.filter((t) => p[t]).map((t) => `${UNIDADES[t].icone}${p[t]}`).join(' ') || 'nenhuma';
  abrirModal(`
    <h2>Batalha em ${esc(mapa.porId[b.para].nome)}</h2>
    <div class="resultado ${venci ? 'vitoria' : 'derrota'}">${b.conquistou ? `🏴 ${nome(b.atacante)} conquistou!` : `🛡️ ${nome(b.defensor)} resistiu!`}</div>
    <div class="versus">
      <div class="lado"><div class="custo">${nome(b.atacante)} (ataque)</div><div>Perdas: ${perdas(b.perdas.atacante)}</div></div>
      <div>⚔️</div>
      <div class="lado"><div class="custo">${nome(b.defensor)} (defesa${b.bonusDef ? ` +${b.bonusDef}` : ''})</div><div>Perdas: ${perdas(b.perdas.defensor)}</div></div>
    </div>
    <h4 class="custo">Dados por rodada (ataque × defesa)</h4>
    <div class="dados">${b.rodadas.map((r, i) => `<div class="rodada"><span>#${i + 1}</span><span>🎲 ${r.ataque.join(' ')}</span><span>×</span><span>${r.defesa.join(' ')} 🎲</span><span>${'💥'.repeat(r.perdasDef)}${'✖'.repeat(r.perdasAtk)}</span></div>`).join('')}</div>
    <div class="botoes-modal"><button class="btn btn-ouro" id="m-fechar2">OK</button></div>`);
  $('#m-fechar2').onclick = fecharModal;
}

// ---------- avisos de turno e de ataques sofridos ----------
function notificar() {
  const jogo = st.sala.jogo;
  if (jogo.turno && jogo.turno.numero !== st.ultimoTurnoVisto) {
    st.ultimoTurnoVisto = jogo.turno.numero;
    if (minhaVez()) { avisar('🎺 Sua vez de jogar!'); navigator.vibrate?.(200); st.selecionada = null; }
  }
  const b = jogo.ultimaBatalha;
  if (b && b.id !== st.ultimaBatalhaVista) {
    st.ultimaBatalhaVista = b.id;
    if (b.defensor === st.eu) mostrarBatalha(b);
  }
}

// ---------- painel: jogadores, registro e chat ----------
function desenharJogadores() {
  const jogo = st.sala.jogo;
  const vez = daVez();
  const total = mapa.regioes.length;
  const meta = metaDominacao(jogoLocal());
  $('#aba-jogadores').innerHTML = `<p class="custo">Como vencer: 🎯 cumprir seu objetivo secreto, dominar ${Math.round(meta * 100)}% do mapa (${Math.ceil(meta * total)} regiões), ser o último de pé${jogo.config.limiteRodadas ? ` ou ter mais pontos ao fim da rodada ${jogo.config.limiteRodadas}` : ''}.</p>` +
    jogo.jogadores.map((j) => {
      const regs = Object.values(jogo.regioes).filter((r) => r.dono === j.id);
      const tropas = regs.reduce((s, r) => s + totalUnidades(r.unidades), 0);
      return `<div class="jogador-linha ${vez?.id === j.id ? 'davez' : ''} ${j.vivo ? '' : 'morto'}">
        <span class="ponto" style="background:${j.cor}"></span>
        <span class="nome">${esc(j.nome)}${j.id === st.eu ? ' (você)' : ''} ${j.bot ? '🤖' : j.conectado ? '' : '📴'}</span>
        <span class="stats">⭐ ${pontuacao(jogoLocal(), j.id).total} pts · 🗺️ ${regs.length} · ⚔️ ${tropas}<br>${j.capital ? '👑 capital' : 'sem capital'}${j.objetivo && j.id !== st.eu ? ' · 🎯 secreto' : ''}</span>
      </div>`;
    }).join('') +
    `<button class="btn btn-fantasma pequeno" id="btn-desistir">🏳️ Desistir da partida</button>`;
  $('#btn-desistir').onclick = () => {
    abrirModal(`<h2>Desistir?</h2><p>Suas regiões continuam no mapa, mas você não joga mais.</p>
      <div class="botoes-modal"><button class="btn btn-fantasma" id="m-nao">Continuar jogando</button><button class="btn btn-perigo" id="m-sim">Desistir</button></div>`);
    $('#m-nao').onclick = fecharModal;
    $('#m-sim').onclick = () => voltarAoInicio();
  };
}

function desenharLog() {
  $('#aba-log').innerHTML = st.sala.jogo.log.slice(-80).reverse().map((l) => `<div class="log-item">${esc(l.texto)}</div>`).join('');
}

function desenharChat() {
  const msgs = st.sala.chat || [];
  const caixa = $('#chat-msgs');
  caixa.innerHTML = msgs.map((m) => `<div class="msg"><b style="color:${m.cor}">${esc(m.nome)}:</b>${esc(m.texto)}</div>`).join('') || '<p class="vazio">Diga olá aos seus rivais 👋</p>';
  caixa.scrollTop = caixa.scrollHeight;
  const ultima = msgs.at(-1)?.t || 0;
  if (st.aba === 'chat') st.chatVisto = ultima;
  $('#chat-novo').classList.toggle('oculto', ultima <= st.chatVisto);
}
$('#chat-form').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#chat-inp').value.trim();
  if (t) enviar('chat', t);
  $('#chat-inp').value = '';
};

function trocarAba(aba) {
  st.aba = aba;
  $$('.abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
  $$('.aba-conteudo').forEach((c) => c.classList.toggle('ativa', c.id === `aba-${aba}`));
  if (aba === 'chat' && st.sala) desenharChat();
}
$$('.abas button').forEach((b) => b.onclick = () => { trocarAba(b.dataset.aba); $('#painel').classList.remove('recolhido'); });

// alça do painel no celular: recolhido → normal → expandido
$('#alca').onclick = () => {
  const p = $('#painel');
  if (p.classList.contains('recolhido')) p.classList.remove('recolhido');
  else if (p.classList.contains('expandido')) { p.classList.remove('expandido'); p.classList.add('recolhido'); }
  else p.classList.add('expandido');
};

// ---------- fim de jogo ----------
function mostrarFim() {
  const jogo = st.sala.jogo;
  const v = jogo.jogadores.find((j) => j.id === jogo.vencedor);
  const ranking = [...jogo.jogadores].map((j) => ({ j, p: pontuacao(jogoLocal(), j.id).total })).sort((a, b) => (b.j.id === jogo.vencedor) - (a.j.id === jogo.vencedor) || b.p - a.p);
  abrirModal(`
    <h2>🏆 Fim de jogo</h2>
    <div class="resultado ${v?.id === st.eu ? 'vitoria' : 'derrota'}">${v?.id === st.eu ? 'Você venceu!' : `${esc(v?.nome)} venceu!`}</div>
    <p class="custo" style="text-align:center">${esc(jogo.motivo || '')}</p>
    ${ranking.map(({ j, p }, i) => `<div class="jogador-linha"><b>${i + 1}º</b><span class="ponto" style="background:${j.cor}"></span>
      <span class="nome">${esc(j.nome)}${j.objetivo ? `<br><small class="custo">🎯 ${esc(descreverObjetivo(jogoLocal(), j.objetivo))}</small>` : ''}</span><span class="stats">⭐ ${p} pts</span></div>`).join('')}
    <div class="botoes-modal"><button class="btn btn-fantasma" id="m-ver">Ver mapa</button><button class="btn btn-ouro" id="m-novo">Nova partida</button></div>`);
  $('#m-ver').onclick = fecharModal;
  $('#m-novo').onclick = voltarAoInicio;
}

// ---------- app instalável (PWA) ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
let pedidoInstalacao = null;

// Android / computador: o navegador avisa quando o app pode ser instalado
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pedidoInstalacao = e;
  $('#btn-instalar').classList.remove('oculto');
});
addEventListener('appinstalled', () => { $('#btn-instalar').classList.add('oculto'); avisar('App instalado! 🎉'); });

// iPhone: não tem botão automático, então mostramos o passo a passo
if (ehIOS && !instalado) $('#btn-instalar').classList.remove('oculto');

$('#btn-instalar').onclick = async () => {
  if (pedidoInstalacao) {
    pedidoInstalacao.prompt();
    await pedidoInstalacao.userChoice;
    pedidoInstalacao = null;
    $('#btn-instalar').classList.add('oculto');
    return;
  }
  abrirModal(`<h2>📲 Instalar no iPhone</h2>
    <p>1. Abra este site no <b>Safari</b>.</p>
    <p>2. Toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).</p>
    <p>3. Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</p>
    <p class="custo">O Impérios vai aparecer como um app, com ícone próprio e em tela cheia.</p>
    <div class="botoes-modal"><button class="btn btn-ouro" id="m-ok-ios">Entendi</button></div>`);
  $('#m-ok-ios').onclick = fecharModal;
};
