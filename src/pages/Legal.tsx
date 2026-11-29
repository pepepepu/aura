import { useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import { HOME, irisTo } from "../ui/atmosphere";
import { IconBack } from "../ui/Icons";

const TEXT: { title: string; body: string[] }[] = [
  {
    title: "Privacidade",
    body: [
      "O Aura não tem contas, não pede login e não guarda nada sobre quem usa.",
      "A análise da música acontece no seu próprio navegador. O áudio da prévia é lido ali e descartado quando você sai da página.",
      "Para buscar músicas, o Aura consulta o catálogo público do iTunes. Para entender a forma da música, consulta a base aberta de letras LRCLIB. As capas passam pelo servidor do Aura só para as cores poderem ser lidas.",
      "Esses serviços recebem apenas o nome da música buscada. Nenhum dado pessoal é enviado.",
      "Imagens e vídeos gerados ficam no seu aparelho. Só são compartilhados se você escolher compartilhar.",
      "O leitor de pôster usa a câmera só dentro do aparelho, para reconhecer o anel do código. Nenhuma imagem é enviada ou guardada.",
      "O Aura não usa cookies de rastreamento nem anúncios.",
    ],
  },
  {
    title: "Termos",
    body: [
      "O Aura é um projeto pessoal e experimental, oferecido como está, sem garantias.",
      "As leituras (tom, luz, textura, forma) são interpretações automáticas e podem não coincidir com a partitura ou com a intenção de quem compôs.",
      "As músicas, capas e prévias pertencem aos seus autores e gravadoras. O Aura não distribui o áudio: o vídeo gerado sai sem som, e a música pode ser adicionada pela própria rede social.",
      "Você pode usar as imagens geradas para fins pessoais, citando o Aura quando possível.",
    ],
  },
];

/**
 * Texto longo sem rolagem: o conteúdo é dividido em colunas do tamanho
 * da tela e a pessoa vira as páginas.
 */
export default function Legal() {
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);

  useLayoutEffect(() => {
    irisTo(HOME);
    const el = flow.current!;
    const measure = () => {
      const count = Math.max(1, Math.round(el.scrollWidth / el.clientWidth));
      setPages(count);
      setPage((p) => Math.min(p, count - 1));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    const ctx = gsap.context(() => {
      gsap.from(".legal-flow > *", { opacity: 0, y: 16, filter: "blur(6px)", duration: 1, stagger: 0.05, ease: "expo.out" });
    }, root);
    document.fonts?.ready.then(measure);
    return () => {
      observer.disconnect();
      ctx.revert();
    };
  }, []);

  useLayoutEffect(() => {
    const el = flow.current!;
    gsap.to(el, { x: -page * (el.clientWidth + parseFloat(getComputedStyle(el).columnGap || "0")), duration: 1, ease: "expo.inOut" });
  }, [page, pages]);

  return (
    <main ref={root} className="screen legal">
      <nav className="stage-bar">
        <button type="button" className="pill icon-only" onClick={() => navigate("/")} aria-label="Voltar">
          <IconBack />
        </button>
      </nav>
      <div className="legal-window">
        <div ref={flow} className="legal-flow">
          {TEXT.map((part) => (
            <section key={part.title}>
              <h2>{part.title}</h2>
              {part.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </section>
          ))}
        </div>
      </div>
      <footer className="legal-pager">
        <button type="button" className="link" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
          anterior
        </button>
        <span>
          {page + 1} / {pages}
        </span>
        <button type="button" className="link" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
          próxima
        </button>
      </footer>
    </main>
  );
}
