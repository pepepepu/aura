# ✨ Aura ✨

<p align="center">
<img src="./src/assets/images/aura-cover.png" alt="Capa do Projeto Aura" width="100%"/>
</p>

> _"Sintonize sua alma com a melodia do seu eu. Qual é a cor da sua aura?"_

[![CI](https://github.com/pepepepu/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/pepepepu/aura/actions/workflows/ci.yml)

**✨ Experimente agora: [musical-aura.vercel.app](https://musical-aura.vercel.app)** (sem conta, sem login)

## 🔮 O que é o Aura?

A música que te habita não pede apenas para ser ouvida. Ela sussurra, arrepia, pulsa nas veias. Mas... e se você pudesse encará-la? Ver a cor da sua própria melancolia, a forma da sua euforia?

**Aura** lê a alma visual de cada canção na sua capa. As cores mais vibrantes são extraídas e libertadas, e viram a energia que você sente.

## 🎶 O que você pode fazer?

### 💞 Compatibilidade musical

Escolha 5 músicas que são a sua cara e mande o convite para alguém. Quando a outra pessoa escolher as dela, o Aura revela:

- a **nota de compatibilidade** de vocês e o que ela diz sobre a dupla;
- a **aura de cada um** e a **aura de vocês juntos**, misturando as cores;
- **o ponto de encontro**: as duas músicas, uma de cada pessoa, que vibram na mesma cor;
- os **gêneros e artistas** que vocês dividem.

Tudo vive no link. Não existe conta, login nem banco de dados.

### 🔮 Tarot do dia

Os 22 Arcanos Maiores se embaralham para você todos os dias. A carta que surge traz uma cor, um significado e uma música para guiar a sua energia, com um trecho para ouvir na hora.

## 🧠 Como funciona

```
Capa do álbum ──► canvas ──► paleta de cores (algoritmo próprio, contraste WCAG)
                                   │
5 músicas de cada pessoa ──────────┤
                                   ▼
                 distância perceptual entre as paletas (CIELAB, ΔE)
               + gêneros em comum + artistas e músicas em comum
                                   │
                                   ▼
                      nota de 40 a 99, aura misturada,
                    par de músicas com as cores mais próximas
```

- **Motor puro e testado.** A lógica fica em `src/core` (cores, compatibilidade, links, tarot), sem depender de React, e é coberta por testes com Vitest.
- **Funções serverless como fronteira.** `api/songs.ts` consulta o catálogo (iTunes Search API) e `api/cover.ts` repassa as capas pelo nosso domínio, para o canvas conseguir ler os pixels. Trocar de provedor de músicas mexe em um arquivo só.
- **Estado na URL.** O convite e o resultado são links (`/compatibilidade?na=Ana&a=…&nb=Bia&b=…`), então qualquer resultado pode ser compartilhado e reaberto.

> 📜 O Aura começou integrado ao Last.fm. Quando a API do Last.fm passou a exigir assinatura paga (dezembro de 2026) e o Spotify limitou apps em modo de desenvolvimento a 5 usuários, o projeto foi redesenhado para não depender de conta em plataforma nenhuma.

## 🚀 Por trás da mágica

- **React 19 + TypeScript** no front-end, com **Vite**.
- **Motion** e **styled-components** para as auras em movimento.
- **Vercel Serverless Functions** para a busca de músicas e o proxy das capas.
- **Vitest** para os testes e **GitHub Actions** para lint, testes e build a cada push.

## 🛠️ Quer sentir essa energia de perto?

Não precisa de nenhuma chave de API.

```bash
git clone https://github.com/pepepepu/aura.git
cd aura
npm install

# Front-end + funções de /api em http://localhost:5173
npm run dev

# Testes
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

---
