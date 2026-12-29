# ⚔️ Impérios

Jogo de estratégia online no navegador — **WAR + Civilization** — para 2 a 8 jogadores.
Regras completas: [`docs/GDD.md`](docs/GDD.md).

## Como rodar no seu computador (passo a passo)

1. **Instale o Node.js** (versão 20 ou mais nova): https://nodejs.org → botão "LTS".
2. **Abra esta pasta no VS Code** (Arquivo → Abrir Pasta…).
3. Abra o terminal do VS Code (menu **Terminal → Novo Terminal**) e rode, uma vez só:
   ```
   npm install
   ```
4. Para ligar o jogo:
   ```
   npm start
   ```
5. Abra **https://jogo.pestanastudios.com.br** no navegador.

**Para testar sozinho com "vários jogadores":** abra o jogo em 2 ou mais abas — cada aba é um jogador.
Ou crie uma sala e clique em **🤖 Adicionar robô**.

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
