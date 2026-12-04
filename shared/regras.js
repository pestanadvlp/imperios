// =============================================================
// REGRAS DO JOGO — todos os números de balanceamento ficam aqui.
// Quer mudar o preço de uma unidade? Mude só neste arquivo.
// Este arquivo é usado pelo servidor E pelo navegador.
// =============================================================

export const RECURSOS = ['comida', 'ouro', 'madeira', 'ferro'];

export const RECURSO_INFO = {
  comida:  { nome: 'Comida',  icone: '🌾' },
  ouro:    { nome: 'Ouro',    icone: '💰' },
  madeira: { nome: 'Madeira', icone: '🌲' },
  ferro:   { nome: 'Ferro',   icone: '⛏️' },
};

// Recursos com que cada jogador começa a partida
export const RECURSOS_INICIAIS = { comida: 150, ouro: 100, madeira: 100, ferro: 40 };

// Cada região tem um terreno, que define o que ela produz por turno
export const TERRENOS = {
  planicie: { nome: 'Planície', icone: '🌾', cor: '#a8c66c', producao: { comida: 3 } },
  floresta: { nome: 'Floresta', icone: '🌲', cor: '#5e9150', producao: { madeira: 3, comida: 1 } },
  colinas:  { nome: 'Colinas',  icone: '⛰️', cor: '#c2a96b', producao: { ferro: 2, ouro: 1 } },
  montanha: { nome: 'Montanha', icone: '🏔️', cor: '#9a958d', producao: { ferro: 3 }, defesa: 1 },
  deserto:  { nome: 'Deserto',  icone: '🏜️', cor: '#e3cc8c', producao: { ouro: 3 } },
  tundra:   { nome: 'Tundra',   icone: '❄️', cor: '#d5dde0', producao: { comida: 1, madeira: 2 } },
};

// Unidades militares
//  ataque/defesa = bônus somado ao dado (d6) em cada rodada de combate
//  manutencao    = quanto cada unidade consome por turno
export const UNIDADES = {
  infantaria: {
    nome: 'Infantaria', icone: '🛡️', sigla: 'I',
    custo: { comida: 50, ouro: 10 },
    ataque: 0, defesa: 0,
    manutencao: { comida: 1 },
  },
  cavalaria: {
    nome: 'Cavalaria', icone: '🐎', sigla: 'C',
    custo: { comida: 30, ouro: 25, ferro: 30 },
    ataque: 1, defesa: 0,
    manutencao: { comida: 1, ouro: 1 },
  },
  artilharia: {
    nome: 'Artilharia', icone: '💣', sigla: 'A',
    custo: { comida: 20, ouro: 30, ferro: 50, madeira: 30 },
    ataque: 2, defesa: 1,
    manutencao: { ouro: 2 },
  },
};
export const TIPOS_UNIDADE = Object.keys(UNIDADES);

// Construções (no máximo uma de cada tipo por região)
//  terrenos: onde pode ser construída (null = qualquer terreno)
//  recruta:  permite recrutar unidades na região
export const CONSTRUCOES = {
  fazenda:  { nome: 'Fazenda',  icone: '🚜', custo: { madeira: 40, ouro: 20 }, producao: { comida: 4 }, terrenos: ['planicie', 'floresta', 'colinas', 'tundra'] },
  serraria: { nome: 'Serraria', icone: '🏭', custo: { comida: 30, ouro: 20 }, producao: { madeira: 4 }, terrenos: ['floresta', 'tundra', 'colinas'] },
  mina:     { nome: 'Mina',     icone: '⚒️', custo: { madeira: 50, ouro: 30 }, producao: { ferro: 3, ouro: 2 }, terrenos: ['colinas', 'montanha', 'deserto'] },
  mercado:  { nome: 'Mercado',  icone: '🏪', custo: { madeira: 60, comida: 40 }, producao: { ouro: 5 }, terrenos: null },
  muralha:  { nome: 'Muralha',  icone: '🧱', custo: { madeira: 40, ferro: 60, ouro: 20 }, producao: {}, defesa: 1, terrenos: null },
  cidade:   { nome: 'Cidade',   icone: '🏙️', custo: { comida: 60, madeira: 80, ouro: 60, ferro: 40 }, producao: { comida: 2, ouro: 2 }, defesa: 1, recruta: true, terrenos: null },
};

// A capital é uma cidade especial: produz mais e defende melhor
export const CAPITAL = { producao: { comida: 5, ouro: 5 }, defesa: 1, unidadesIniciais: 3 };

// Cada região sustenta de graça esta manutenção (ex.: 1 comida = 1 infantaria por região)
export const SUSTENTO_GRATIS_POR_REGIAO = { comida: 1 };

// Bônus por dominar um continente inteiro (ouro extra por turno)
export const BONUS_CONTINENTE_POR_REGIAO = 2; // ouro extra por região do continente

// Combate (estilo WAR): atacante rola até 3 dados, defensor até 2
export const COMBATE = { maxDadosAtaque: 3, maxDadosDefesa: 2 };

// Ao eliminar um jogador, o vencedor saqueia essa fração dos recursos dele
export const SAQUE_ELIMINACAO = 0.5;

export const CONFIG_PADRAO = {
  maxJogadores: 8,
  vitoriaPct: 0.6,     // controlar 60% das regiões vence (dominação)
  tempoTurno: 150,     // segundos por turno (0 = sem limite)
  limiteRodadas: 15,   // ao fim desta rodada vence quem tiver mais pontos (0 = sem limite)
  objetivos: true,     // cartas de objetivo secretas
};

// Recrutas: todo início de turno a população se alista de graça na capital
// (como os exércitos do WAR): 1 infantaria a cada N regiões, com um mínimo
export const RECRUTAS = { regioesPorRecruta: 3, minimo: 3 };

// Pontuação (usada quando a partida acaba por limite de rodadas)
export const PONTOS = { regiao: 1, cidade: 3, capitalOriginal: 5, continente: 5, objetivoPct: 20 };

// ---------- CARTAS DE OBJETIVO (secretas, uma por jogador) ----------
// tipos: continentes (com 'extra' = continentes à sua escolha), regioes, cidades, capitais, eliminar
export const OBJETIVOS = [
  { id: 'asia-sul', tipo: 'continentes', continentes: ['asia', 'sul'] },
  { id: 'asia-africa', tipo: 'continentes', continentes: ['asia', 'africa'] },
  { id: 'norte-africa', tipo: 'continentes', continentes: ['norte', 'africa'] },
  { id: 'norte-oceania', tipo: 'continentes', continentes: ['norte', 'oceania'] },
  { id: 'europa-sul-mais1', tipo: 'continentes', continentes: ['europa', 'sul'], extra: 1 },
  { id: 'europa-oceania-mais1', tipo: 'continentes', continentes: ['europa', 'oceania'], extra: 1 },
  { id: 'regioes-34', tipo: 'regioes', quantidade: 34 },
  { id: 'regioes-28x2', tipo: 'regioes', quantidade: 28, minTropas: 2 },
  { id: 'cidades-7', tipo: 'cidades', quantidade: 7 },
  { id: 'capitais-3', tipo: 'capitais', quantidade: 3, minJogadores: 3 },
];
// Se o seu alvo for eliminado por outro jogador (ou desistir), seu objetivo vira este:
export const OBJETIVO_RESERVA = { id: 'reserva', tipo: 'regioes', quantidade: 34 };

export const CORES_JOGADORES = [
  '#e53935', '#1e88e5', '#43a047', '#fdd835',
  '#8e24aa', '#fb8c00', '#00acc1', '#ec407a',
];

export const ETAPAS = ['producao', 'ataque', 'movimento'];
export const ETAPA_INFO = {
  producao:  { nome: 'Produção',  dica: 'Construa e recrute unidades nas suas cidades.' },
  ataque:    { nome: 'Ataque',    dica: 'Ataque regiões inimigas vizinhas.' },
  movimento: { nome: 'Movimento', dica: 'Reposicione tropas entre regiões suas vizinhas.' },
};
