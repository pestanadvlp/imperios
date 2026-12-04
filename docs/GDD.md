# Impérios — Documento de Design (v0.1)

> Jogo de estratégia por turnos no navegador, misturando a conquista do **WAR** com a economia do **Civilization**.
> 2 a 8 jogadores online (ou contra robôs), sem instalar nada.

## 1. Visão em uma frase
Cada jogador começa com regiões espalhadas pelo mundo e uma capital; usa os recursos das suas terras para construir e recrutar exércitos, e vence quem dominar o mapa.

## 2. O mapa
- **Mapa-múndi real** (fronteiras dos países do Natural Earth, projeção de Miller — a dos atlas escolares).
- **84 regiões** em **6 continentes** (o WAR tem 42). Cada região é um país ou grupo de países;
  os países gigantes são divididos: EUA (6), Canadá (6), Rússia (5 + Kaliningrado no Báltico),
  Brasil (4: Amazônia, Nordeste, Centro-Oeste, Sul e Sudeste), China (4), Austrália (4), Argentina (2), Indonésia (3).

| Continente | Regiões |
|---|---|
| América do Norte | 17 |
| América do Sul | 11 |
| Europa | 12 |
| África | 14 |
| Ásia | 20 |
| Oceania | 10 |

- Cada região tem um **terreno**, que define o que ela produz por turno:

| Terreno   | Produz              | Especial       |
|-----------|---------------------|----------------|
| Planície  | 🌾 3                |                |
| Floresta  | 🪵 3 + 🌾 1         |                |
| Colinas   | ⛏️ 2 + 🪙 1         |                |
| Montanha  | ⛏️ 3                | defesa +1      |
| Deserto   | 🪙 3                |                |
| Tundra    | 🌾 1 + 🪵 2         |                |

- Regiões vizinhas são as que fazem **fronteira de verdade**. Estreitos e oceanos são cruzados por **30 rotas marítimas** (linhas tracejadas), incluindo Alasca ↔ Kamchatka, que "dá a volta" no mundo.
- **Bônus de continente**: dominar um continente inteiro rende **2 🪙 por região dele** a cada turno.
- O mapa é gerado por `scripts/gerar-mapa.js`: para mudar uma região, edite a lista `REGIOES` (quais países e recortes) e rode `npm run gerar-mapa`.

## 3. Economia — 4 recursos
🌾 Comida · 🪙 Ouro · 🪵 Madeira · ⛏️ Ferro

- No início do seu turno você **coleta** a produção de todas as suas regiões.
- Depois **paga a manutenção** do exército. **Cada região alimenta 1 tropa de graça** (1 🌾).
- Se faltar comida/ouro para a manutenção, **tropas desertam** até o saldo fechar.
- Recursos iniciais: 🌾150 🪙60 🪵80 ⛏️30.

### Construções (1 de cada tipo por região)
| Construção | Custo             | Produz      | Onde                          |
|------------|-------------------|-------------|-------------------------------|
| Fazenda    | 🪵40 🪙20         | 🌾 +4       | planície, floresta, colinas, tundra |
| Serraria   | 🌾30 🪙20         | 🪵 +4       | floresta, tundra, colinas     |
| Mina       | 🪵50 🪙30         | ⛏️ +3 🪙 +2 | colinas, montanha, deserto    |
| Mercado    | 🪵60 🌾40         | 🪙 +4       | qualquer                      |
| Cidade     | 🌾80 🪵100 🪙80 ⛏️30 | 🌾 +2 🪙 +2, **permite recrutar**, defesa +1 | qualquer |

**Capital**: cada jogador começa com uma (uma cidade com 🌾+5 🪙+5 extras e defesa +1). Se for conquistada, vira uma cidade comum do conquistador.

## 4. Unidades
| Unidade     | Custo                    | Ataque | Defesa | Manutenção  |
|-------------|--------------------------|--------|--------|-------------|
| Infantaria  | 🌾50 🪙10                | +0     | +0     | 🌾1         |
| Cavalaria   | 🌾40 🪙30 ⛏️20           | +1     | +0     | 🌾2         |
| Artilharia  | 🌾20 🪙40 ⛏️40 🪵30      | +2     | +1     | 🌾1 🪙1     |

Só se recruta em regiões com **Cidade**.

## 5. O turno (3 etapas)
1. **Produção** — construir e recrutar.
2. **Ataque** — atacar regiões inimigas vizinhas (quantas vezes quiser).
3. **Movimento** — mover tropas entre regiões suas vizinhas (cada tropa só se move 1 vez por turno).

Sempre fica **pelo menos 1 tropa** na região de origem. Há um **tempo limite por turno** (configurável).

## 6. Combate (estilo WAR, com bônus)
- Atacante rola até **3 dados**, defensor até **2**. Cada dado = d6 + bônus da unidade.
- Defensor soma bônus de **terreno** (montanha), **cidade** e **capital**.
- Compara do maior para o menor: quem tirar mais vence o par; **empate favorece a defesa**.
- Quem perde o par perde a unidade **mais barata**.
- A batalha segue até um lado acabar. Se o defensor zerar, o atacante **conquista** a região e ocupa com os sobreviventes (as construções ficam para ele).

## 7. Vitória e eliminação
- Vence quem **dominar X% do mapa** (padrão 60%, configurável) ou for o **último de pé**.
- Ao eliminar alguém, você **saqueia 50%** dos recursos dele.

## 8. Multiplayer
- Salas com **código de 4 letras** e link de convite.
- O anfitrião pode **adicionar robôs**, escolher % de vitória e tempo por turno.
- Recarregou a página ou a internet caiu? Volta para a mesma partida automaticamente.
- Jogador desconectado na vez dele tem só 20 s antes do turno passar.

## 9. Roteiro (próximas partes a modificar)
| Fase | O quê |
|------|-------|
| ✅ 0.1 | Projeto completo jogável: mapa, economia, combate, salas online, robôs, celular |
| 0.2 | Balanceamento (partidas de 8 estão longas: ~60 rodadas nos testes com robôs) |
| ✅ 0.2a | Mapa-múndi real com 84 regiões |
| 0.3 | Mapa: ajustes finos de regiões, terrenos reais por região, escolha de mapa |
| 0.4 | Civilization: tecnologias, maravilhas, felicidade/ordem, diplomacia e alianças |
| 0.5 | Cartas de objetivo (como no WAR), névoa de guerra |
| 0.6 | Contas e ranking, salvar partidas em banco de dados (Supabase) |
| 1.0 | Publicar online (Render/Railway) com domínio próprio |
