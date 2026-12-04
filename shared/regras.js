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
export const RECURSOS_INICIAIS = { comida: 150, ouro: 60, madeira: 80, ferro: 30 };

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
    custo: { comida: 40, ouro: 30, ferro: 20 },
    ataque: 1, defesa: 0,
    manutencao: { comida: 2 },
  },
  artilharia: {
    nome: 'Artilharia', icone: '💣', sigla: 'A',
    custo: { comida: 20, ouro: 40, ferro: 40, madeira: 30 },
    ataque: 2, defesa: 1,
    manutencao: { comida: 1, ouro: 1 },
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
  mercado:  { nome: 'Mercado',  icone: '🏪', custo: { madeira: 60, comida: 40 }, producao: { ouro: 4 }, terrenos: null },
  cidade:   { nome: 'Cidade',   icone: '🏙️', custo: { comida: 80, madeira: 100, ouro: 80, ferro: 30 }, producao: { comida: 2, ouro: 2 }, defesa: 1, recruta: true, terrenos: null },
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
  vitoriaPct: 0.6,     // controlar 60% das regiões vence
  tempoTurno: 150,     // segundos por turno (0 = sem limite)
};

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
