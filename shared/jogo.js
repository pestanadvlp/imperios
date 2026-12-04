// =============================================================
// MOTOR DO JOGO — regras "puras", sem rede e sem tela.
// O servidor chama estas funções; o navegador só usa as de leitura
// (como calcularRenda) para mostrar previsões.
// Toda ação inválida lança um Error com mensagem em português.
// =============================================================
import {
  RECURSOS, RECURSOS_INICIAIS, TERRENOS, UNIDADES, TIPOS_UNIDADE, CONSTRUCOES,
  CAPITAL, BONUS_CONTINENTE_POR_REGIAO, COMBATE, SAQUE_ELIMINACAO, CONFIG_PADRAO,
  CORES_JOGADORES, ETAPAS, SUSTENTO_GRATIS_POR_REGIAO,
} from './regras.js';

// ---------- utilidades ----------
const vazioUnidades = () => Object.fromEntries(TIPOS_UNIDADE.map((t) => [t, 0]));
const vazioRecursos = () => Object.fromEntries(RECURSOS.map((r) => [r, 0]));
export const totalUnidades = (u) => TIPOS_UNIDADE.reduce((s, t) => s + (u?.[t] || 0), 0);
const somar = (alvo, extra, mult = 1) => { for (const [k, v] of Object.entries(extra || {})) alvo[k] = (alvo[k] || 0) + v * mult; return alvo; };
const podePagar = (recursos, custo, qtd = 1) => Object.entries(custo).every(([k, v]) => (recursos[k] || 0) >= v * qtd);
function falha(msg) { throw new Error(msg); }

function embaralhar(lista, rng) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function indexarMapa(mapa) {
  const porId = Object.fromEntries(mapa.regioes.map((r) => [r.id, r]));
  return { ...mapa, porId };
}

// ---------- criação ----------
export function criarJogo({ mapa, config = {} }) {
  return {
    fase: 'lobby',
    config: { ...CONFIG_PADRAO, ...config },
    jogadores: [],
    regioes: {},
    turno: null,
    log: [],
    vencedor: null,
    ultimaBatalha: null,
    _mapa: mapa, // não vai para o navegador (veja estadoPublico)
  };
}

export function adicionarJogador(jogo, { id, nome }) {
  if (jogo.fase !== 'lobby') falha('A partida já começou.');
  if (jogo.jogadores.length >= jogo.config.maxJogadores) falha('Sala cheia.');
  nome = String(nome || '').trim().slice(0, 20) || `Jogador ${jogo.jogadores.length + 1}`;
  if (jogo.jogadores.some((j) => j.nome.toLowerCase() === nome.toLowerCase())) falha('Já existe um jogador com esse nome.');
  const corLivre = CORES_JOGADORES.find((c) => !jogo.jogadores.some((j) => j.cor === c));
  const jogador = { id, nome, cor: corLivre, recursos: { ...RECURSOS_INICIAIS }, vivo: true, conectado: true, capital: null };
  jogo.jogadores.push(jogador);
  return jogador;
}

export function removerJogador(jogo, id) {
  if (jogo.fase !== 'lobby') falha('Só é possível sair da sala antes de começar.');
  jogo.jogadores = jogo.jogadores.filter((j) => j.id !== id);
}

export function iniciarJogo(jogo, rng = Math.random) {
  if (jogo.fase !== 'lobby') falha('A partida já começou.');
  if (jogo.jogadores.length < 2) falha('São necessários pelo menos 2 jogadores.');
  const mapa = jogo._mapa;

  jogo.jogadores = embaralhar(jogo.jogadores, rng); // ordem dos turnos
  const ids = embaralhar(mapa.regioes.map((r) => r.id), rng);
  ids.forEach((rid, i) => {
    const dono = jogo.jogadores[i % jogo.jogadores.length].id;
    jogo.regioes[rid] = { dono, unidades: { ...vazioUnidades(), infantaria: 1 }, construcoes: [], capital: false, chegaram: vazioUnidades() };
  });

  // capital: região sorteada de cada jogador vira cidade com tropas extras
  for (const j of jogo.jogadores) {
    const minhas = ids.filter((rid) => jogo.regioes[rid].dono === j.id);
    const rid = minhas[Math.floor(rng() * minhas.length)];
    const reg = jogo.regioes[rid];
    reg.capital = true;
    reg.construcoes.push('cidade');
    reg.unidades.infantaria += CAPITAL.unidadesIniciais;
    j.capital = rid;
  }

  jogo.fase = 'jogando';
  jogo.turno = { numero: 1, rodada: 1, jogadorIdx: 0, etapa: 'producao', inicioEm: Date.now() };
  registrar(jogo, `🎲 A partida começou! Ordem: ${jogo.jogadores.map((j) => j.nome).join(' → ')}`);
  iniciarTurnoDe(jogo, rng);
}

// ---------- economia ----------
export function rendaDaRegiao(regiao, info) {
  const r = vazioRecursos();
  somar(r, TERRENOS[info.terreno].producao);
  for (const c of regiao.construcoes) somar(r, CONSTRUCOES[c].producao);
  if (regiao.capital) somar(r, CAPITAL.producao);
  return r;
}

export function continentesDominados(jogo, jogadorId) {
  const mapa = jogo._mapa;
  return mapa.continentes.filter((c) =>
    mapa.regioes.filter((r) => r.continente === c.id).every((r) => jogo.regioes[r.id]?.dono === jogadorId));
}

export function bonusContinente(continente) {
  return continente.regioes * BONUS_CONTINENTE_POR_REGIAO;
}

export function manutencao(jogo, jogadorId) {
  const m = vazioRecursos();
  let regioes = 0;
  for (const reg of Object.values(jogo.regioes)) {
    if (reg.dono !== jogadorId) continue;
    regioes++;
    for (const t of TIPOS_UNIDADE) somar(m, UNIDADES[t].manutencao, reg.unidades[t]);
  }
  // desconta o sustento gratuito de cada região (nunca abaixo de zero)
  for (const [k, v] of Object.entries(SUSTENTO_GRATIS_POR_REGIAO)) m[k] = Math.max(0, m[k] - v * regioes);
  return m;
}

/** Renda bruta, manutenção e saldo por turno de um jogador */
export function calcularRenda(jogo, jogadorId) {
  const mapa = jogo._mapa;
  const bruta = vazioRecursos();
  for (const info of mapa.regioes) {
    const reg = jogo.regioes[info.id];
    if (reg?.dono === jogadorId) somar(bruta, rendaDaRegiao(reg, info));
  }
  const continentes = continentesDominados(jogo, jogadorId);
  for (const c of continentes) bruta.ouro += bonusContinente(c);
  const custo = manutencao(jogo, jogadorId);
  const saldo = vazioRecursos();
  for (const k of RECURSOS) saldo[k] = bruta[k] - custo[k];
  return { bruta, manutencao: custo, saldo, continentes: continentes.map((c) => c.id) };
}

function iniciarTurnoDe(jogo, rng) {
  const j = jogadorDaVez(jogo);
  const { bruta, manutencao: custo } = calcularRenda(jogo, j.id);
  somar(j.recursos, bruta);
  // paga manutenção; se faltar, unidades desertam
  let desertores = 0;
  while (RECURSOS.some((k) => j.recursos[k] < custo[k])) {
    const regs = Object.entries(jogo.regioes).filter(([, r]) => r.dono === j.id && totalUnidades(r.unidades) > 0)
      .sort((a, b) => totalUnidades(b[1].unidades) - totalUnidades(a[1].unidades));
    if (!regs.length) break;
    const [, reg] = regs[0];
    // remove a unidade que mais pesa no recurso que está faltando
    const falta = RECURSOS.filter((k) => j.recursos[k] < custo[k]);
    const tipo = [...TIPOS_UNIDADE].filter((t) => reg.unidades[t] > 0)
      .sort((a, b) => falta.reduce((s, k) => s + (UNIDADES[b].manutencao[k] || 0) - (UNIDADES[a].manutencao[k] || 0), 0))[0];
    reg.unidades[tipo]--;
    somar(custo, UNIDADES[tipo].manutencao, -1);
    desertores++;
  }
  for (const k of RECURSOS) j.recursos[k] = Math.max(0, j.recursos[k] - custo[k]);
  for (const reg of Object.values(jogo.regioes)) reg.chegaram = vazioUnidades();
  jogo.turno.etapa = 'producao';
  jogo.turno.inicioEm = Date.now();
  registrar(jogo, `▶️ Vez de ${j.nome} (rodada ${jogo.turno.rodada}).`);
  if (desertores) registrar(jogo, `⚠️ Faltou comida/ouro: ${desertores} unidade(s) de ${j.nome} desertaram.`);
}

// ---------- consultas ----------
export const jogadorDaVez = (jogo) => jogo.jogadores[jogo.turno.jogadorIdx];
export const jogadorPorId = (jogo, id) => jogo.jogadores.find((j) => j.id === id);
const nomeRegiao = (jogo, id) => jogo._mapa.porId[id].nome;

function exigirVez(jogo, jogadorId, etapa) {
  if (jogo.fase !== 'jogando') falha('A partida não está em andamento.');
  if (jogadorDaVez(jogo).id !== jogadorId) falha('Não é a sua vez.');
  if (etapa && jogo.turno.etapa !== etapa) falha(`Isso só pode ser feito na etapa de ${etapa}.`);
}

function exigirRegiaoPropria(jogo, jogadorId, rid) {
  const reg = jogo.regioes[rid];
  if (!reg) falha('Região inexistente.');
  if (reg.dono !== jogadorId) falha('Essa região não é sua.');
  return reg;
}

function lerUnidades(pedido) {
  const u = vazioUnidades();
  for (const t of TIPOS_UNIDADE) {
    const n = Math.floor(Number(pedido?.[t] || 0));
    if (n < 0 || !Number.isFinite(n)) falha('Quantidade inválida.');
    u[t] = n;
  }
  if (totalUnidades(u) < 1) falha('Escolha pelo menos uma unidade.');
  return u;
}

// ---------- ações ----------
export function construir(jogo, jogadorId, { regiao, construcao }) {
  exigirVez(jogo, jogadorId, 'producao');
  const reg = exigirRegiaoPropria(jogo, jogadorId, regiao);
  const c = CONSTRUCOES[construcao];
  if (!c) falha('Construção desconhecida.');
  const info = jogo._mapa.porId[regiao];
  if (c.terrenos && !c.terrenos.includes(info.terreno)) falha(`${c.nome} não pode ser construída em ${TERRENOS[info.terreno].nome}.`);
  if (reg.construcoes.includes(construcao)) falha(`Já existe ${c.nome} em ${info.nome}.`);
  const j = jogadorPorId(jogo, jogadorId);
  if (!podePagar(j.recursos, c.custo)) falha('Recursos insuficientes.');
  somar(j.recursos, c.custo, -1);
  reg.construcoes.push(construcao);
  registrar(jogo, `${c.icone} ${j.nome} construiu ${c.nome} em ${info.nome}.`);
}

export function recrutar(jogo, jogadorId, { regiao, unidade, quantidade = 1 }) {
  exigirVez(jogo, jogadorId, 'producao');
  const reg = exigirRegiaoPropria(jogo, jogadorId, regiao);
  const u = UNIDADES[unidade];
  if (!u) falha('Unidade desconhecida.');
  const qtd = Math.floor(Number(quantidade));
  if (!(qtd >= 1 && qtd <= 99)) falha('Quantidade inválida.');
  if (!reg.construcoes.some((c) => CONSTRUCOES[c].recruta)) falha('Só é possível recrutar em regiões com Cidade.');
  const j = jogadorPorId(jogo, jogadorId);
  if (!podePagar(j.recursos, u.custo, qtd)) falha('Recursos insuficientes.');
  somar(j.recursos, u.custo, -qtd);
  reg.unidades[unidade] += qtd;
  registrar(jogo, `${u.icone} ${j.nome} recrutou ${qtd} ${u.nome} em ${nomeRegiao(jogo, regiao)}.`);
}

export function avancarEtapa(jogo, jogadorId, rng = Math.random) {
  exigirVez(jogo, jogadorId);
  const i = ETAPAS.indexOf(jogo.turno.etapa);
  if (i < ETAPAS.length - 1) jogo.turno.etapa = ETAPAS[i + 1];
  else encerrarTurno(jogo, jogadorId, rng);
}

export function encerrarTurno(jogo, jogadorId, rng = Math.random) {
  exigirVez(jogo, jogadorId);
  passarVez(jogo, rng);
}

function passarVez(jogo, rng) {
  if (jogo.fase !== 'jogando') return;
  const n = jogo.jogadores.length;
  let idx = jogo.turno.jogadorIdx;
  for (let k = 0; k < n; k++) {
    idx = (idx + 1) % n;
    if (idx === 0) jogo.turno.rodada++;
    if (jogo.jogadores[idx].vivo) break;
  }
  jogo.turno.jogadorIdx = idx;
  jogo.turno.numero++;
  iniciarTurnoDe(jogo, rng);
}

/** Retira unidades de uma região, exigindo deixar pelo menos 1 para trás */
function retirar(reg, unidades) {
  for (const t of TIPOS_UNIDADE) if (unidades[t] > reg.unidades[t]) falha(`Você não tem ${unidades[t]} ${UNIDADES[t].nome} aí.`);
  if (totalUnidades(reg.unidades) - totalUnidades(unidades) < 1) falha('Deixe pelo menos 1 unidade na região de origem.');
  for (const t of TIPOS_UNIDADE) reg.unidades[t] -= unidades[t];
}

export function mover(jogo, jogadorId, { de, para, unidades }) {
  exigirVez(jogo, jogadorId, 'movimento');
  const origem = exigirRegiaoPropria(jogo, jogadorId, de);
  const destino = exigirRegiaoPropria(jogo, jogadorId, para);
  if (!jogo._mapa.porId[de].vizinhos.includes(para)) falha('As regiões não são vizinhas.');
  const u = lerUnidades(unidades);
  // unidades que já se moveram neste turno não podem se mover de novo
  for (const t of TIPOS_UNIDADE) {
    const livres = origem.unidades[t] - origem.chegaram[t];
    if (u[t] > livres) falha(`Só ${livres} ${UNIDADES[t].nome} podem se mover (as outras já se moveram).`);
  }
  retirar(origem, u);
  for (const t of TIPOS_UNIDADE) { destino.unidades[t] += u[t]; destino.chegaram[t] += u[t]; }
  registrar(jogo, `🚶 ${jogadorPorId(jogo, jogadorId).nome} moveu ${totalUnidades(u)} unidade(s) de ${nomeRegiao(jogo, de)} para ${nomeRegiao(jogo, para)}.`);
}

export function bonusDefesa(jogo, rid) {
  const reg = jogo.regioes[rid];
  let b = TERRENOS[jogo._mapa.porId[rid].terreno].defesa || 0;
  for (const c of reg.construcoes) b += CONSTRUCOES[c].defesa || 0;
  if (reg.capital) b += CAPITAL.defesa;
  return b;
}

// lista "achatada" de unidades, da mais forte para a mais fraca
function fileira(unidades, campo) {
  const lista = [];
  for (const t of TIPOS_UNIDADE) for (let i = 0; i < unidades[t]; i++) lista.push(t);
  return lista.sort((a, b) => UNIDADES[b][campo] - UNIDADES[a][campo]);
}
// a perda é sempre a unidade mais barata
const valor = (t) => Object.values(UNIDADES[t].custo).reduce((s, v) => s + v, 0);
function perder(unidades) {
  const t = TIPOS_UNIDADE.filter((k) => unidades[k] > 0).sort((a, b) => valor(a) - valor(b))[0];
  unidades[t]--;
  return t;
}

export function atacar(jogo, jogadorId, { de, para, unidades }, rng = Math.random) {
  exigirVez(jogo, jogadorId, 'ataque');
  const origem = exigirRegiaoPropria(jogo, jogadorId, de);
  const alvo = jogo.regioes[para];
  if (!alvo) falha('Região inexistente.');
  if (alvo.dono === jogadorId) falha('Você não pode atacar a si mesmo.');
  if (!jogo._mapa.porId[de].vizinhos.includes(para)) falha('As regiões não são vizinhas.');
  const atk = lerUnidades(unidades);
  retirar(origem, atk);

  const atacante = jogadorPorId(jogo, jogadorId);
  const defensor = jogadorPorId(jogo, alvo.dono);
  const def = alvo.unidades;
  const bonusDef = bonusDefesa(jogo, para);
  const d6 = () => 1 + Math.floor(rng() * 6);
  const rodadas = [];
  const perdas = { atacante: vazioUnidades(), defensor: vazioUnidades() };

  while (totalUnidades(atk) > 0 && totalUnidades(def) > 0 && rodadas.length < 500) {
    const fa = fileira(atk, 'ataque').slice(0, COMBATE.maxDadosAtaque);
    const fd = fileira(def, 'defesa').slice(0, COMBATE.maxDadosDefesa);
    const da = fa.map((t) => ({ t, v: d6() + UNIDADES[t].ataque })).sort((a, b) => b.v - a.v);
    const dd = fd.map((t) => ({ t, v: d6() + UNIDADES[t].defesa + bonusDef })).sort((a, b) => b.v - a.v);
    const rodada = { ataque: da.map((d) => d.v), defesa: dd.map((d) => d.v), perdasAtk: 0, perdasDef: 0 };
    for (let i = 0; i < Math.min(da.length, dd.length); i++) {
      if (da[i].v > dd[i].v) { perdas.defensor[perder(def)]++; rodada.perdasDef++; } // empate favorece a defesa
      else { perdas.atacante[perder(atk)]++; rodada.perdasAtk++; }
    }
    rodadas.push(rodada);
  }

  const conquistou = totalUnidades(def) === 0;
  const nomeAlvo = nomeRegiao(jogo, para);
  if (conquistou) {
    alvo.dono = jogadorId;
    alvo.unidades = { ...atk };
    alvo.chegaram = vazioUnidades();
    let msgCapital = '';
    if (alvo.capital) {
      alvo.capital = false; // a capital capturada vira uma cidade comum
      if (defensor) defensor.capital = null;
      msgCapital = ' A capital caiu!';
    }
    registrar(jogo, `⚔️ ${atacante.nome} conquistou ${nomeAlvo} de ${defensor?.nome ?? '???'}.${msgCapital}`);
    verificarEliminacao(jogo, defensor, atacante);
  } else {
    for (const t of TIPOS_UNIDADE) origem.unidades[t] += atk[t]; // sobreviventes voltam
    registrar(jogo, `🛡️ ${defensor?.nome ?? '???'} defendeu ${nomeAlvo} do ataque de ${atacante.nome}.`);
  }

  jogo.ultimaBatalha = {
    id: (jogo.ultimaBatalha?.id || 0) + 1,
    de, para, atacante: jogadorId, defensor: defensor?.id, conquistou, bonusDef, rodadas, perdas,
  };
  verificarVitoria(jogo);
  return jogo.ultimaBatalha;
}

function verificarEliminacao(jogo, perdedor, vencedor) {
  if (!perdedor || !perdedor.vivo) return;
  if (Object.values(jogo.regioes).some((r) => r.dono === perdedor.id)) return;
  perdedor.vivo = false;
  for (const k of RECURSOS) {
    const saque = Math.floor(perdedor.recursos[k] * SAQUE_ELIMINACAO);
    vencedor.recursos[k] += saque;
    perdedor.recursos[k] = 0;
  }
  registrar(jogo, `💀 ${perdedor.nome} foi eliminado por ${vencedor.nome}, que saqueou seus recursos.`);
}

export function desistir(jogo, jogadorId, rng = Math.random) {
  if (jogo.fase !== 'jogando') falha('A partida não está em andamento.');
  const j = jogadorPorId(jogo, jogadorId);
  if (!j?.vivo) return;
  // as regiões viram "neutras" — ficam com o próprio jogador, mas inativo
  j.vivo = false;
  registrar(jogo, `🏳️ ${j.nome} desistiu.`);
  const eraVez = jogadorDaVez(jogo).id === jogadorId;
  verificarVitoria(jogo);
  if (eraVez) passarVez(jogo, rng);
}

function verificarVitoria(jogo) {
  if (jogo.fase !== 'jogando') return;
  const vivos = jogo.jogadores.filter((j) => j.vivo);
  const total = jogo._mapa.regioes.length;
  let vencedor = vivos.length === 1 ? vivos[0] : null;
  if (!vencedor) {
    for (const j of vivos) {
      const n = Object.values(jogo.regioes).filter((r) => r.dono === j.id).length;
      if (n / total >= jogo.config.vitoriaPct) { vencedor = j; break; }
    }
  }
  if (vencedor) {
    jogo.fase = 'fim';
    jogo.vencedor = vencedor.id;
    registrar(jogo, `🏆 ${vencedor.nome} venceu a partida!`);
  }
}

/** Executa uma ação recebida do navegador */
export function executarAcao(jogo, jogadorId, acao, rng = Math.random) {
  switch (acao?.tipo) {
    case 'construir': return construir(jogo, jogadorId, acao);
    case 'recrutar': return recrutar(jogo, jogadorId, acao);
    case 'atacar': return atacar(jogo, jogadorId, acao, rng);
    case 'mover': return mover(jogo, jogadorId, acao);
    case 'avancar': return avancarEtapa(jogo, jogadorId, rng);
    case 'encerrar': return encerrarTurno(jogo, jogadorId, rng);
    case 'desistir': return desistir(jogo, jogadorId, rng);
    default: falha('Ação desconhecida.');
  }
}

/** Chamado pelo servidor quando o tempo do turno acaba */
export function tempoEsgotado(jogo, rng = Math.random) {
  if (jogo.fase !== 'jogando') return;
  registrar(jogo, `⏰ O tempo de ${jogadorDaVez(jogo).nome} acabou.`);
  passarVez(jogo, rng);
}

function registrar(jogo, texto) {
  jogo.log.push({ t: Date.now(), texto });
  if (jogo.log.length > 200) jogo.log.splice(0, jogo.log.length - 200);
}

/** O que é enviado aos navegadores (sem o mapa, que é carregado à parte) */
export function estadoPublico(jogo) {
  const { _mapa, ...resto } = jogo;
  return resto;
}
