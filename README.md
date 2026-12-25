<div align="center">

<img src="docs/readme/banner.png" alt="aura em itálico no centro de um medalhão gravado, sobre um gradiente de lilás e azul" width="100%" />

# aura — A Luz de Cada Música
### **A música, por dentro.**

![Entrada](https://img.shields.io/badge/ENTRADA-1_%C2%B7_2_%C2%B7_3_M%C3%9ASICAS-B3A8E0?style=for-the-badge&labelColor=20182F)
![Saída](https://img.shields.io/badge/SA%C3%8DDA-LEITURA_%C2%B7_PNG_%C2%B7_V%C3%8DDEO-A7B3EE?style=for-the-badge&labelColor=20182F)
![Engine](https://img.shields.io/badge/ENGINE-WEB_AUDIO_%2B_CANVAS_2D-B9C3EA?style=for-the-badge&labelColor=20182F)
![Conta](https://img.shields.io/badge/CONTA-SEM_LOGIN-BAD5F2?style=for-the-badge&labelColor=20182F)

[Abrir o Aura](https://aaauraaa.vercel.app) · [Portfólio](https://ippod.vercel.app)

<p align="center">
  <i>"Escolha uma música, um encontro de duas ou um ritual de três: o som e as cores da capa viram luz viva e uma leitura poética."</i>
</p>

</div>

---

## 🎧 01. SOM & LUZ // O PROJETO

Visualizadores de música costumam pular junto com a batida. O **aura** faz outra coisa: escuta a prévia, lê as cores da capa e devolve **uma lâmina**, como uma carta de oráculo.

Nela cabem um campo de luz granulada, um número, um arquétipo e uma leitura curta. A mesma escolha gera sempre a mesma aura. Mude uma música, ou a ordem delas, e a aura já é outra.

O projeto começou integrado ao Last.fm e ao Spotify. Quando as duas plataformas fecharam o acesso, ele foi refeito para não depender de nenhuma.

A linguagem visual junta luz e gravura: nenhuma caixa, traço fino e grão de película por cima de tudo. A marca segue o verso do cartão, com lilás `#B0A3DE`, azul-pervinca `#A7B3EE`, azul-céu `#BAD5F2` e tinta índigo `#20182F`.

---

## ⚡ 02. LEITURA & CARTÃO // FUNCIONALIDADES

* **Três Caminhos:** Uma música, uma sinastria entre duas ou um ritual de três, com início, centro e fim.
* **Luz da Capa:** As cores da capa se harmonizam em um campo claro ou escuro, sempre com três ou quatro tons.
* **Movimento do Som:** Pulso, brilho e textura definem como a luz se move. Com a prévia tocando, ela respira junto.
* **Número & Arquétipo:** Um entre doze números, de 111 a 1212, escolhido pelo caráter sonoro, com um nome e uma leitura breve.
* **Gravura Celeste:** Linhas finas que mudam com o clima da aura e com o número de músicas.
* **Interlúdio em Stop-Motion:** Um, dois ou três corpos de luz se aproximam, se entrelaçam e se fundem antes da revelação.
* **Cartão de Tarô:** Frente e verso em 1080 × 1920, no tamanho do Story:
  * **Imagem:** A frente traz número, arquétipo, leitura e músicas. O verso traz uma gravura simétrica, diferente para uma, duas ou três músicas.
  * **Vídeo:** `Só frente`, com 6 segundos, ou `Com verso`, com 9,4 segundos e a virada da carta. Os dois em loop e sem som.
* **Links que Abrem a Mesma Aura:** `/musica/<id>`, `/sinastria/<ids>` e `/ritual/<ids>` levam quem receber direto para a leitura.
* **Feito para o Celular:** Instala na tela inicial, e cada tela cabe inteira na altura do aparelho, com alvos de toque de pelo menos 44 px e respeito à área segura do iOS. Quem prefere menos movimento recebe a versão parada.

---

## 🎛️ 03. CONTROLES & NAVEGAÇÃO

| Ação | Como fazer | O que acontece |
| :--- | :---: | :--- |
| **Escolher o caminho** | `Uma música`, `Sinastria` ou `Ritual de 3` | A bandeja e a luz da tela mudam com a escolha |
| **Buscar** | Digitar uma música ou um artista | Os resultados aparecem em lista, com as capas em duotone |
| **Trocar uma música** | Tocar na capa dela, na bandeja | O lugar fica livre para outra escolha |
| **Revelar** | Tocar na música, ou em `Revelar` com a bandeja completa | O Aura ouve as prévias enquanto os corpos de luz se fundem |
| **Pular o interlúdio** | Clique, `Enter` ou `Espaço` | A revelação se adianta, se a análise já terminou |
| **Ouvir** | `Ouvir` | A prévia toca e a aura se move com o som |
| **Virar o cartão** | Tocar no cartão, ou em `Frente` e `Verso` | A carta gira, e o lado visível pode ser salvo |
| **Compartilhar** | `Compartilhar` ou `Copiar link` | A aura sai como imagem, vídeo ou link |

---

## 🛡️ 04. PRIVACIDADE & CUIDADO TÉCNICO

1. **Sem contas:** Não há cadastro, login nem chave de API.
2. **Análise no navegador:** Volume, graves, médios, agudos, brilho, textura, pulso, tom e modo são extraídos da prévia de 30 segundos ali mesmo.
3. **Cartões feitos no aparelho:** As imagens e o vídeo são desenhados e gravados no próprio navegador, sem passar por nenhum servidor.
4. **Fonte junto com o app:** A Libre Caslon Condensed é servida pelo próprio site, sem chamadas a serviços externos de fontes.
5. **Texto sempre legível:** A tinta é calculada para cada aura e mantém contraste de 4,5:1 sobre qualquer ponto da luz.
6. **Erros sem surpresa:** Se a busca, a prévia ou o cartão não carregarem, o app avisa e deixa tentar de novo.

---

## 🛠️ 05. ESPECIFICAÇÕES TÉCNICAS // TECH STACK

* **Core:** React 19 + TypeScript 5 + Vite 7
* **Áudio:** Web Audio com FFT própria e detecção de tom por Krumhansl-Schmuckler
* **Imagem & Vídeo:** Canvas 2D na tela, no PNG e no vídeo + MediaRecorder
* **Motion:** GSAP 3 nas transições entre telas
* **Integrações:** iTunes Search API para busca e prévias + LRCLIB para a duração, quando falta no catálogo
* **Qualidade:** Motor em `src/core`, sem React, testado com Vitest + ESLint 9 + GitHub Actions
* **Instalação & Deploy:** Web App Manifest + Vercel + Vercel Functions

---

## 🔒 06. LICENÇA & DIREITOS AUTORAIS

Este código e o projeto estão disponíveis apenas para visualização e avaliação de portfólio. **Todos os direitos são reservados a Pedro Paulo (2026).**

Sem autorização prévia e por escrito, **não é permitido**:

* Copiar, clonar, espelhar ou redistribuir o código, o layout, a direção de arte ou os assets;
* Modificar ou criar versões derivadas e templates a partir do projeto;
* Publicar ou hospedar o projeto, no todo ou em parte, para uso pessoal ou comercial.

**Pull Requests, issues e contribuições externas não são aceitos.**

---

<div align="center">

**Designed & Engineered by Pedro Paulo (Pepe) in Sergipe, Brazil**  
`Feito de um amor que vibra na mesma frequência da música.`

[![GitHub](https://img.shields.io/badge/GITHUB-pepepepu-B3A8E0?style=flat-square&logo=github&logoColor=B3A8E0&labelColor=20182F)](https://github.com/pepepepu)
[![LinkedIn](https://img.shields.io/badge/LINKEDIN-pp--oliveira-A7B3EE?style=flat-square&labelColor=20182F)](https://www.linkedin.com/in/pp-oliveira/)
[![E-mail](https://img.shields.io/badge/EMAIL-pedropaulo127oliveira%40gmail.com-BAD5F2?style=flat-square&logo=gmail&logoColor=BAD5F2&labelColor=20182F)](mailto:pedropaulo127oliveira@gmail.com)

</div>
