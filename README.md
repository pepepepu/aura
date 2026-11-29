# aura · o DNA da música

> Busque uma música e veja o DNA dela.

[![CI](https://github.com/pepepepu/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/pepepepu/aura/actions/workflows/ci.yml)

**Experimente: [musical-aura.vercel.app](https://musical-aura.vercel.app)** (sem conta, sem login)

## O que é

Visualizadores de música costumam pular junto com a batida. O Aura faz outra coisa: escuta a música inteira de uma vez e devolve uma imagem parada, única, que mostra o que ela **é**. Como uma impressão digital, ou um corte de tronco de árvore.

- **Do centro para fora** está o tempo, do primeiro ao último segundo.
- **A volta de cada anel** é a harmonia, no ciclo de quintas.
- **A espessura** é a intensidade; **o tremor** é a textura e a dinâmica.
- **Linhas finas** marcam onde a música muda de parte (intro, verso, refrão, ponte).
- **As cores** vêm do tom (a cromestesia de Scriabin), de cada trecho e da capa.

A mesma música gera sempre o mesmo desenho. Ele pode virar um vídeo vertical para o story (sem o áudio; a música entra pelo adesivo do Instagram), uma imagem 9:16, um wallpaper só com o desenho ou um link (`/dna/<id>`). O anel externo guarda o código da música: a câmera do Aura (`/ler`) reconhece um story, um wallpaper ou a tela de outro celular e abre o DNA. Também há o DNA de um álbum inteiro (`/album/<id>`).

## Como funciona

```
busca (iTunes Search API) ──► prévia de 30 s ──► análise no navegador
                                                  volume, brilho, textura,
                                                  croma das 12 notas, tom e modo
letra sincronizada (LRCLIB) ──► forma da música inteira
                                intro, versos, refrões (linhas que se repetem),
                                trechos instrumentais, final
capa ──► paleta (fundo + cores vivas) ──► cor do texto sempre com contraste AA
                         │
                         ▼
              DNA determinístico (src/core/dna.ts)
              ► canvas na tela, story, vídeo e wallpaper
```

- **Motor puro e testado.** Análise de áudio (FFT própria), tom (Krumhansl-Schmuckler), forma pela letra, paleta, contraste e o DNA ficam em `src/core`, sem React, cobertos por testes com Vitest.
- **Nada de contas.** O Aura começou integrado ao Last.fm e ao Spotify. Quando a API do Last.fm passou a exigir assinatura (dezembro de 2026) e o Spotify limitou apps em modo de desenvolvimento, o projeto foi refeito para não depender de plataforma nenhuma.
- **Funções serverless como fronteira.** `api/songs.ts` (catálogo), `api/lyrics.ts` (letras, com cache) e `api/cover.ts` (capas pelo nosso domínio, para o canvas ler as cores).
- **Sem rolagem.** Toda tela se ajusta à altura e à largura disponíveis; no desktop, o conteúdo fica em linha.

## Tecnologia

React 19, TypeScript, Vite, GSAP, Canvas 2D, Web Audio, MediaRecorder, Vercel Functions, Vitest e GitHub Actions.

## Rodando localmente

Não precisa de chave de API.

```bash
git clone https://github.com/pepepepu/aura.git
cd aura
npm install
npm run dev   # front-end + funções de /api em http://localhost:5173
npm test
```

Em desenvolvimento, um plugin do Vite (`vite.config.ts`) executa as funções de `api/` no mesmo servidor, então não é preciso instalar a CLI da Vercel.

## 💌 Bora trocar uma ideia?

Nascido da transmutação da essência em código, e de um amor que vibra na mesma frequência da música.
Criado pela alma de **Pedro Paulo (PP)**. Desenvolvedor, um ser musical e catalisador de experiências que dão corpo à energia sonora.

- 📧 **E-mail:** [spedrobreno.2012@hotmail.com](mailto:spedrobreno.2012@hotmail.com)
- 💼 **LinkedIn:** [linkedin.com/in/pp-oliveira](https://www.linkedin.com/in/pp-oliveira/)

---

Se essa vibração ressoou em você, deixe um rastro de luz com sua estrela ⭐. Compartilhe essa sintonia com outras almas musicais e vamos, juntos, manifestar o espectro visível do som.
