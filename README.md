<div align="center">
 
# aura — A Luz de Cada Música
### **A música, por dentro.**
 
![Entrada](https://img.shields.io/badge/ENTRADA-PR%C3%89VIA_DE_30_S-15101F?style=for-the-badge&labelColor=15101F)
![Saída](https://img.shields.io/badge/SA%C3%8DDA-LEITURA_%C2%B7_CART%C3%83O_%C2%B7_V%C3%8DDEO-15101F?style=for-the-badge&labelColor=15101F)
![Conta](https://img.shields.io/badge/CONTA-SEM_LOGIN-15101F?style=for-the-badge&labelColor=15101F)
![Engine](https://img.shields.io/badge/ENGINE-WEB_AUDIO_%2B_CANVAS_2D-9FD8FF?style=for-the-badge&labelColor=15101F)
 
[![CI](https://github.com/pepepepu/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/pepepepu/aura/actions/workflows/ci.yml)
 
[Abrir o Aura](https://aaauraaa.vercel.app) · [Portfólio](https://ippod.vercel.app)
 
<p align="center">
  <i>"Escolha uma música, um encontro de duas ou um ritual de três e veja a aura: o som e as cores da capa viram luz viva e uma leitura poética."</i>
</p>
 
</div>
 
---
 
## 🎧 01. SOM & FORMA // O PROJETO
 
Visualizadores de música costumam pular junto com a batida. O **aura** faz outra coisa: escuta a prévia, lê as cores da capa e devolve **uma lâmina**, como uma carta de oráculo. Nela há um campo de luz granulada, um número, um arquétipo e uma leitura curta.
 
A mesma escolha gera sempre a mesma aura. Mude uma música, ou a ordem delas, e a aura já é outra.
 
O projeto começou integrado ao Last.fm e ao Spotify. Quando as duas plataformas fecharam o acesso, ele foi refeito para não depender de nenhuma.
 
---
 
## ⚡ 02. ANATOMIA DA AURA // FUNCIONALIDADES
 
<img src="docs/readme/telas.jpg" alt="Telas do Aura: a busca de um ritual, os três corpos de luz se reunindo, a aura do ritual e a aura de uma sinastria" width="100%" />
 
* **Três Caminhos:**
  * **Uma música:** a aura de uma única canção.
  * **Sinastria:** o encontro de duas músicas, com uma leitura sobre a relação entre elas.
  * **Ritual de 3:** início, centro e fim. Três músicas formam uma só aura.
* **Anatomia da Lâmina:** Cada parte vem da música:
  * **A luz:** as cores da capa, harmonizadas em um campo claro ou escuro.
  * **O movimento:** o pulso, o brilho e a textura do som. Com a prévia tocando, a luz respira junto.
  * **O número:** um entre doze, de 111 a 1212, escolhido pelo caráter sonoro.
  * **O arquétipo e a leitura:** um nome e uma ou duas frases poéticas.
  * **A gravura:** linhas celestes finas, que mudam com o clima da aura e com o número de músicas.
* **Interlúdio em Stop-Motion:** Antes da revelação, um, dois ou três corpos de luz se aproximam, se entrelaçam e se fundem, com traço e grão redesenhados a cada quadro.
* **Cartão de Tarô:** Tudo sai em 1080 × 1920, pronto para o Story:
  * **Frente:** número, arquétipo, leitura e músicas em uma imagem só.
  * **Verso:** uma gravura simétrica, diferente para uma, duas ou três músicas.
  * **Vídeo:** 8,5 segundos em loop, sem som. A luz se forma no verso, a carta vira e a frente se abre.
  * **Link:** `/musica/<id>`, `/sinastria/<ids>` e `/ritual/<ids>` abrem a mesma aura para quem receber.
* **Feito para o Celular:** Cada tela cabe inteira na altura do aparelho, com transições em GSAP. Quem prefere menos movimento recebe a versão parada.
 
<p align="center">
  <img src="docs/readme/compartilhar.jpg" alt="Frente e verso do cartão exportado pelo Aura" width="46%" />
</p>
 
---
 
## 🎛️ 03. CONTROLES & NAVEGAÇÃO
 
| Ação | Como fazer | O que acontece |
| :--- | :---: | :--- |
| **Escolher o caminho** | `Uma música`, `Sinastria` ou `Ritual de 3` | A bandeja e a luz da tela mudam com a escolha |
| **Buscar** | Digitar o nome de uma música ou de um artista | Os resultados aparecem em lista, com as capas em duotone |
| **Revelar** | Tocar na música, ou em `Revelar` com a bandeja completa | O Aura ouve as prévias enquanto os corpos de luz se fundem |
| **Pular o interlúdio** | Clique, `Enter` ou `Espaço` | A revelação se adianta, se a análise já terminou |
| **Ouvir** | `Ouvir` | A prévia toca e a aura se move com o som |
| **Virar o cartão** | Tocar no cartão, ou em `Frente` e `Verso` | A carta gira e o lado visível pode ser salvo em PNG |
| **Levar com você** | `Compartilhar` ou `Copiar link` | Sai como imagem, vídeo ou link |
 
---
 
## 🛡️ 04. PRIVACIDADE & CUIDADO TÉCNICO
 
1. **Sem contas:** Não há cadastro, login nem chave de API.
2. **Análise no navegador:** Volume, graves, médios, agudos, brilho, textura, pulso, tom e modo são extraídos da prévia ali mesmo.
3. **Cartões feitos no aparelho:** As imagens e o vídeo são desenhados e gravados no próprio navegador, sem passar por nenhum servidor.
4. **Motor puro e testado:** A análise de áudio (com FFT própria), o tom (Krumhansl-Schmuckler), a paleta, a harmonia de cores, o contraste, os símbolos e o desenho da aura e do cartão ficam em `src/core`, sem React, cobertos por testes com Vitest.
5. **Funções serverless como fronteira:** `api/songs.ts` (catálogo), `api/lyrics.ts` (duração, quando falta no catálogo) e `api/cover.ts` (capas pelo próprio domínio, para o canvas ler as cores).
6. **Texto sempre legível:** A tinta é calculada para cada aura e mantém contraste AA (4,5:1) sobre qualquer ponto da luz.
 
---
 
## 🛠️ 05. ESPECIFICAÇÕES TÉCNICAS // TECH STACK
 
* **Core:** React 19 + TypeScript 5 + Vite
* **Áudio & Imagem:** Web Audio + Canvas 2D + MediaRecorder
* **Motion:** GSAP 3
* **Integrações:** iTunes Search API (busca e prévias) + LRCLIB (duração da música, quando falta)
* **Qualidade:** Vitest + GitHub Actions
* **Deploy:** Vercel + Vercel Functions
 
### Do som à aura
 
```
busca (iTunes Search API) ──► prévia de 30 s ──► análise no navegador
                                                  volume, brilho, textura,
                                                  pulso, tom e modo
capa ──► paleta ──► harmonia clara ou escura ──► tinta sempre com contraste AA
                         │
                         ▼
              aura determinística (src/core/aura.ts)
              uma música · sinastria · ritual de 3
              ► número, arquétipo e leitura (src/core/symbols.ts)
              ► campo de luz vivo em canvas (src/core/auraRender.ts)
              ► interlúdio em stop-motion (src/core/interludeRender.ts)
              ► cartão: frente, verso e vídeo (src/core/cardRender.ts)
```
 
### Rodando localmente
 
```bash
git clone https://github.com/pepepepu/aura.git
cd aura
npm install
npm run dev        # app + funções de /api em http://localhost:5173
npm test
```
 
Para testar o compartilhamento no celular, use `npm run dev:https` e abra o endereço `https://` que aparecer, aceitando o aviso de certificado. Os navegadores só liberam o menu de compartilhar em endereços seguros.
 
---
 
## 🔒 06. LICENÇA & DIREITOS AUTORAIS
 
Este código e o projeto estão disponíveis apenas para visualização e avaliação de portfólio. **Todos os direitos são reservados a Pedro Paulo (2026).**
 
Sem autorização prévia e por escrito, **não é permitido**:
 
* Copiar, espelhar ou redistribuir o código, o layout, a direção de arte ou os assets;
* Modificar ou criar versões derivadas e templates a partir do projeto;
* Publicar ou hospedar o projeto, no todo ou em parte, para uso pessoal ou comercial.
 
**Pull Requests, issues e contribuições externas não são aceitos.**
 
---
 
<div align="center">
 
**Designed & Engineered by Pedro Paulo (Pepe) in Sergipe, Brazil**  
`Feito de um amor que vibra na mesma frequência da música.`
 
[![GitHub](https://img.shields.io/badge/GITHUB-pepepepu-9FD8FF?style=flat-square&logo=github&logoColor=9FD8FF&labelColor=15101F)](https://github.com/pepepepu)
[![LinkedIn](https://img.shields.io/badge/LINKEDIN-pp--oliveira-9FD8FF?style=flat-square&labelColor=15101F)](https://www.linkedin.com/in/pp-oliveira/)
[![E-mail](https://img.shields.io/badge/EMAIL-pedropaulo127oliveira%40gmail.com-9FD8FF?style=flat-square&logo=gmail&logoColor=9FD8FF&labelColor=15101F)](mailto:pedropaulo127oliveira@gmail.com)
 
<sub>As imagens deste README usam músicas fictícias de demonstração.</sub>
 
</div>
 