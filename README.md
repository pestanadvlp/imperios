> 🎮 **Jogue agora:** https://jogo.pestanastudios.com.br

## O que é esse jogo?

**Impérios** é um jogo de estratégia por turnos, multiplayer e direto no navegador, que mistura a
**conquista de território do WAR** com a **economia do Civilization**. Funciona no computador e no
celular, e pode ser instalado como app (PWA), sem precisar baixar nada de loja.

Cada jogador começa com regiões espalhadas pelo mapa e uma capital. A cada turno você coleta
recursos das suas terras, transforma esses recursos em exércitos e parte para a conquista.

### Destaques
- 🌍 **Mapa-múndi real** com 84 regiões em 6 continentes, desenhado a partir das fronteiras
  verdadeiras dos países (Natural Earth).
- 💰 **Economia com 4 recursos** (🌾 comida, 💰 ouro, 🌲 madeira, ⛏️ ferro): cada terreno produz
  algo diferente, e o exército precisa ser alimentado.
- ⚔️ **3 tipos de unidade** (Infantaria, Cavalaria e Artilharia) e **combate com dados** no estilo
  WAR, com bônus de terreno, cidades e muralhas.
- 🏗️ **Construções**: fazendas, minas, serrarias, mercados, muralhas e cidades.
- 🎯 **Objetivos secretos**: cada jogador recebe uma missão, como conquistar dois continentes,
  ter 7 cidades ou eliminar um rival. Quem cumprir a sua primeiro vence.
- ⏱️ **Partidas com limite de rodadas**: ao final, vence quem tiver mais pontos.
- 👥 **2 a 8 jogadores online** em salas com código de 4 letras, ou contra **robôs**.

### Modos de jogo
| Modo | Mapa | Jogadores | Estilo |
|---|---|---|---|
| **Mundo** | 84 regiões, mapa-múndi completo | 2 a 8 | Partida completa, com economia e construções |
| **Américas** | 28 regiões, só as Américas | 3 | Partida rápida (~7 rodadas), economia turbinada e sem construções |

### Como é feito
- **Node.js + Express + Socket.IO** para o servidor e a comunicação em tempo real.
- **HTML, CSS e JavaScript puro** no navegador, com o mapa desenhado em SVG.
- O **servidor manda nas regras**: ele confere cada jogada e rola os dados, então ninguém trapaceia.
- Hospedado no **Render**, com publicação automática a cada commit.

Feito por **[Pestana Studios](https://www.pestanastudios.com.br)**.

_____________________________________________________________________________________________________________________

**Para jogar com alguém na mesma rede Wi-Fi:** descubra o IP do seu computador
(Windows: `ipconfig`, procure "IPv4") e a outra pessoa abre `http://SEU-IP:3000` no celular.

## Comandos

| Comando              | O que faz                                                      |
|----------------------|----------------------------------------------------------------|
| `npm start`          | Liga o servidor do jogo                                        |
| `npm run dev`        | Liga e **reinicia sozinho** quando você salva um arquivo       |
| `npm test`           | Roda os testes automáticos (inclui partidas inteiras de robôs) |
| `npm run gerar-mapa` | Gera de novo o `shared/mapa.json` a partir do mapa-múndi real  |

## Organização das pastas

```
imperios/
├── shared/            ← usado pelo servidor E pelo navegador
│   ├── regras.js      ← TODOS os números do jogo (custos, produção, bônus). Balanceie aqui!
│   ├── jogo.js        ← o motor: turnos, economia, combate, vitória
│   ├── bot.js         ← os robôs
│   └── mapa.json      ← o mapa-múndi gerado (84 regiões)
├── server/
│   ├── index.js       ← liga o site e o Socket.IO (comunicação em tempo real)
│   └── salas.js       ← salas, anfitrião, tempo de turno, robôs, reconexão
├── public/            ← o que aparece no navegador
│   ├── index.html     ← telas: início, sala de espera, partida
│   ├── estilo.css     ← visual (cores no topo do arquivo)
│   └── js/
│       ├── app.js     ← interface: painel, botões, janelas de ataque
│       └── mapa.js    ← desenho do mapa, zoom e arrastar
├── scripts/gerar-mapa.js
├── tests/             ← testes automáticos
└── docs/GDD.md        ← documento de design (regras)
```

## Como funciona (resumo técnico)

- O **servidor manda em tudo**: o navegador só pede ações ("atacar de A para B"); o servidor confere
  as regras em `shared/jogo.js`, rola os dados e envia o novo estado para todos da sala. Assim ninguém trapaceia.
- A comunicação é por **Socket.IO** (tempo real).
- As partidas ficam na **memória** do servidor: se ele reiniciar, as partidas em andamento acabam.

## Instalar como app (PWA)

O jogo é um **PWA**: no celular, abra o site e toque em **📲 Instalar o app** (Android) ou use
**Compartilhar → Adicionar à Tela de Início** (iPhone). Arquivos envolvidos: `public/manifest.webmanifest`,
`public/sw.js` e `public/icones/`.

## Publicar na internet

O Netlify não serve para este projeto (ele não mantém um servidor ligado). Use um serviço que roda Node.js
continuamente, como **Render** ou **Railway**: comando de build `npm install`, comando de start `npm start`.
