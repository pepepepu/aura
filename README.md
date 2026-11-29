<div align="center">

# aura

### *a música, por dentro*

Busque uma música e veja o DNA dela: um desenho único, feito do som, da harmonia e da forma de cada canção.

**[musical-aura.vercel.app](https://musical-aura.vercel.app)** · sem conta, sem login

[![CI](https://github.com/pepepepu/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/pepepepu/aura/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-15101f?logo=react&logoColor=9fd8ff)
![TypeScript](https://img.shields.io/badge/TypeScript-5-15101f?logo=typescript&logoColor=9fd8ff)
![GSAP](https://img.shields.io/badge/GSAP-3-15101f?logo=greensock&logoColor=9fd8ff)
![Vercel](https://img.shields.io/badge/Vercel-deploy-15101f?logo=vercel&logoColor=9fd8ff)

<br />

<img src="docs/readme/dna.jpg" alt="Três DNAs gerados pelo Aura, em vermelho, verde e azul" width="100%" />

</div>

<br />

## ✦ A ideia

Visualizadores de música costumam pular junto com a batida. O Aura faz o contrário: escuta a música e devolve **uma imagem parada** que mostra o que ela é, como uma impressão digital ou o corte de um tronco de árvore.

A mesma música gera sempre o mesmo desenho. Duas músicas nunca geram o mesmo.

<table>
<tr><td>⏳ <b>Do centro para fora</b></td><td>o tempo, do primeiro ao último segundo</td></tr>
<tr><td>🎼 <b>A volta de cada anel</b></td><td>a harmonia, no ciclo de quintas</td></tr>
<tr><td>🔊 <b>A espessura</b></td><td>a intensidade</td></tr>
<tr><td>🌫️ <b>O tremor</b></td><td>a textura e a dinâmica</td></tr>
<tr><td>〰️ <b>As linhas finas</b></td><td>onde a música muda de parte: intro, verso, refrão, ponte</td></tr>
<tr><td>🎨 <b>As cores</b></td><td>o tom (cromestesia de Scriabin), cada trecho e a capa</td></tr>
</table>

<br />

## ✦ A experiência

<img src="docs/readme/telas.jpg" alt="Telas do Aura: busca em discos, o DNA se formando e o DNA pronto" width="100%" />

1. **Busque** uma música. Os resultados aparecem como discos.
2. **Revele.** O Aura ouve a prévia e os anéis nascem do centro para fora, no ritmo da música.
3. **Leia.** Tom, luz, textura e forma da canção aparecem junto do desenho.
4. **Leve com você** como story, imagem, wallpaper ou link.

Também dá para ver o **DNA de um álbum inteiro**, com cada faixa ocupando a sua parte dos anéis.

<br />

## ✦ Compartilhe e leia

<table>
<tr>
<td width="46%"><img src="docs/readme/compartilhar.jpg" alt="Story e wallpaper exportados pelo Aura" /></td>
<td>

- **Story**: vídeo vertical 9:16 com o DNA se formando. A música entra pelo adesivo do Instagram.
- **Imagem**: o DNA com o nome da música e as leituras.
- **Wallpaper**: só o desenho, sem texto, para a tela do celular.
- **Link**: `/dna/<id>` abre o DNA para quem receber.

O anel externo, quase invisível, guarda o código da música. Em **ler um DNA**, a câmera reconhece um story, um wallpaper ou a tela de outro celular e abre aquele DNA. A leitura acontece toda no aparelho.

</td>
</tr>
</table>

<br />

## ✦ Por dentro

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

- **Motor puro e testado.** A análise de áudio (com FFT própria), o tom (Krumhansl-Schmuckler), a forma pela letra, a paleta, o contraste, o DNA e o código do anel ficam em `src/core`, sem React, cobertos por testes com Vitest.
- **Sem contas.** O Aura começou integrado ao Last.fm e ao Spotify. Quando as duas plataformas fecharam o acesso, ele foi refeito para não depender de nenhuma.
- **Funções serverless como fronteira.** `api/songs.ts` (catálogo), `api/lyrics.ts` (letras, com cache) e `api/cover.ts` (capas pelo próprio domínio, para o canvas ler as cores).
- **Feito para o celular.** Nenhuma tela rola: tudo se ajusta à altura e à largura disponíveis, e as transições são todas em GSAP.

**Tecnologia:** React 19 · TypeScript · Vite · GSAP · Canvas 2D · Web Audio · MediaRecorder · Vercel Functions · Vitest · GitHub Actions

<br />

## ✦ Rodando localmente

Não precisa de chave de API.

```bash
git clone https://github.com/pepepepu/aura.git
cd aura
npm install
npm run dev        # app + funções de /api em http://localhost:5173
npm test
```

Para testar a câmera (**ler um DNA**) no celular, use `npm run dev:https` e abra o endereço `https://` que aparecer, aceitando o aviso de certificado. Os navegadores só liberam a câmera em endereços seguros.

<sub>As imagens deste README usam músicas fictícias de demonstração.</sub>

<br />

## 💌 Bora trocar uma ideia?

Nascido da transmutação da essência em código, e de um amor que vibra na mesma frequência da música.
Criado pela alma de **Pedro Paulo (PP)**. Desenvolvedor, um ser musical e catalisador de experiências que dão corpo à energia sonora.

- 📧 **E-mail:** [spedrobreno.2012@hotmail.com](mailto:spedrobreno.2012@hotmail.com)
- 💼 **LinkedIn:** [linkedin.com/in/pp-oliveira](https://www.linkedin.com/in/pp-oliveira/)

---

Se essa vibração ressoou em você, deixe um rastro de luz com sua estrela ⭐. Compartilhe essa sintonia com outras almas musicais e vamos, juntos, manifestar o espectro visível do som.
