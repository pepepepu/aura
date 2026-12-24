<div align="center">
 
# aura — O DNA de Cada Música
### **A música, por dentro.**
 
![Entrada](https://img.shields.io/badge/ENTRADA-PR%C3%89VIA_DE_30_S-15101F?style=for-the-badge&labelColor=15101F)
![Saída](https://img.shields.io/badge/SA%C3%8DDA-STORY_%C2%B7_IMAGEM_%C2%B7_WALLPAPER-15101F?style=for-the-badge&labelColor=15101F)
![Conta](https://img.shields.io/badge/CONTA-SEM_LOGIN-15101F?style=for-the-badge&labelColor=15101F)
![Engine](https://img.shields.io/badge/ENGINE-WEB_AUDIO_%2B_CANVAS_2D-9FD8FF?style=for-the-badge&labelColor=15101F)
 
[![CI](https://github.com/pepepepu/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/pepepepu/aura/actions/workflows/ci.yml)
 
[Abrir o Aura](https://aaauraaa.vercel.app) · [Portfólio](https://ippod.vercel.app)
 
<p align="center">
  <i>"Busque uma música e veja o DNA dela: um desenho único, feito do som, da harmonia e da forma de cada canção."</i>
</p>
 
</div>
 
---
 
## 🎧 01. SOM & FORMA // O PROJETO
 
Visualizadores de música costumam pular junto com a batida. O **aura** faz o contrário: escuta a música e devolve **uma imagem parada** que mostra o que ela é, como uma impressão digital ou o corte de um tronco de árvore.
 
A mesma música gera sempre o mesmo desenho. Duas músicas nunca geram o mesmo.
 
O projeto começou integrado ao Last.fm e ao Spotify. Quando as duas plataformas fecharam o acesso, ele foi refeito para não depender de nenhuma.
 
---
 
## ⚡ 02. ANATOMIA DO DNA // FUNCIONALIDADES
 
<img src="docs/readme/telas.jpg" alt="Telas do Aura: busca em discos, o DNA se formando e o DNA pronto" width="100%" />
 
* **DNA da Música:** Cada parte do desenho representa algo da canção:
  * **Do centro para fora:** o tempo, do primeiro ao último segundo.
  * **A volta de cada anel:** a harmonia, no ciclo de quintas.
  * **A espessura:** a intensidade.
  * **O tremor:** a textura e a dinâmica.
  * **As linhas finas:** onde a música muda de parte: intro, verso, refrão, ponte.
  * **As cores:** o tom (cromestesia de Scriabin), cada trecho e a capa.
* **Leitura da Canção:** Tom, luz, textura e forma aparecem junto do desenho.
* **DNA de um Álbum Inteiro:** Cada faixa ocupa a sua parte dos anéis.
* **Compartilhamento:**
  * **Story:** Vídeo vertical 9:16 com o DNA se formando. A música entra pelo adesivo do Instagram.
  * **Imagem:** O DNA com o nome da música e as leituras.
  * **Wallpaper:** Só o desenho, sem texto, para a tela do celular.
  * **Link:** `/dna/<id>` abre o DNA para quem receber.
* **Código no Anel Externo:** Quase invisível, ele guarda o código da música e permite que a câmera reconheça o DNA.
* **Feito para o Celular:** Nenhuma tela rola. Tudo se ajusta à altura e à largura disponíveis, com transições em GSAP.
 
<p align="center">
  <img src="docs/readme/compartilhar.jpg" alt="Story e wallpaper exportados pelo Aura" width="46%" />
</p>
 
---
 
## 🎛️ 03. CONTROLES & NAVEGAÇÃO
 
| Ação | Como fazer | O que acontece |
| :--- | :---: | :--- |
| **Buscar** | Procurar uma música | Os resultados aparecem como discos |
| **Revelar** | Escolher um disco | O Aura ouve a prévia e os anéis nascem do centro para fora, no ritmo da música |
| **Ler** | Observar o DNA pronto | Tom, luz, textura e forma aparecem junto do desenho |
| **Levar com você** | Exportar o DNA | Sai como story, imagem, wallpaper ou link |
| **Ler um DNA** | Apontar a câmera para um story, um wallpaper ou a tela de outro celular | O Aura reconhece o código e abre aquele DNA |
 
---
 
## 🛡️ 04. PRIVACIDADE & CUIDADO TÉCNICO
 
1. **Sem contas:** Não há cadastro, login nem chave de API.
2. **Leitura no aparelho:** O reconhecimento pela câmera acontece todo no próprio celular.
3. **Análise no navegador:** Volume, brilho, textura, notas, tom e modo são extraídos da prévia ali mesmo.
4. **Motor puro e testado:** A análise de áudio (com FFT própria), o tom (Krumhansl-Schmuckler), a forma pela letra, a paleta, o contraste, o DNA e o código do anel ficam em `src/core`, sem React, cobertos por testes com Vitest.
5. **Funções serverless como fronteira:** `api/songs.ts` (catálogo), `api/lyrics.ts` (letras, com cache) e `api/cover.ts` (capas pelo próprio domínio, para o canvas ler as cores).
6. **Texto sempre legível:** A paleta sai da capa, e o texto mantém contraste AA.
 
---
 
## 🛠️ 05. ESPECIFICAÇÕES TÉCNICAS // TECH STACK
 
* **Core:** React 19 + TypeScript 5 + Vite
* **Áudio & Imagem:** Web Audio + Canvas 2D + MediaRecorder
* **Motion:** GSAP 3
* **Integrações:** iTunes Search API (busca e prévias) + LRCLIB (letras sincronizadas)
* **Qualidade:** Vitest + GitHub Actions
* **Deploy:** Vercel + Vercel Functions
 
### Do som ao desenho
 
```
busca (iTunes Search API) ──► prévia de 30 s ──► análise no navegador
                                                  volume, brilho, textura,
                                                  croma das 12 notas, tom e modo
letra sincronizada (LRCLIB) ──► forma da música inteira
                                intro, versos, refrões (linhas que se repetem),
                                trechos instrumentais, final
capa ──► paleta (fundo + cores vivas) ──► texto sempre com contraste AA
                         │
                         ▼
              DNA determinístico (src/core/dna.ts)
              ► canvas na tela, story, vídeo e wallpaper
```
 
### Rodando localmente
 
```bash
git clone https://github.com/pepepepu/aura.git
cd aura
npm install
npm run dev        # app + funções de /api em http://localhost:5173
npm test
```
 
Para testar a câmera (**ler um DNA**) no celular, use `npm run dev:https` e abra o endereço `https://` que aparecer, aceitando o aviso de certificado. Os navegadores só liberam a câmera em endereços seguros.
 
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
 