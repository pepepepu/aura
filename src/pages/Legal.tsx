import { TopBar } from "../ui/TopBar";

const TEXT: { title: string; body: string[] }[] = [
  {
    title: "Privacidade",
    body: [
      "O Aura não tem contas, não pede login e não guarda nada sobre quem usa.",
      "A análise da música acontece no seu próprio navegador. O áudio da prévia é lido ali e descartado quando você sai da página.",
      "Para buscar músicas, o Aura consulta o catálogo público do iTunes. Se faltar a duração de uma música, consulta a base aberta LRCLIB. As capas passam pelo servidor do Aura só para as cores poderem ser lidas.",
      "Esses serviços recebem apenas a busca ou os dados da música. Nenhum dado pessoal é enviado.",
      "O Aura não usa cookies de rastreamento nem anúncios.",
    ],
  },
  {
    title: "Termos",
    body: [
      "O Aura é um projeto pessoal e experimental, oferecido como está, sem garantias.",
      "As leituras são interpretações poéticas e automáticas do som e das cores da capa. Podem não coincidir com a intenção de quem compôs.",
      "As músicas, capas e prévias pertencem aos seus autores e gravadoras. O Aura não guarda nem distribui o áudio.",
      "Você pode compartilhar o link de qualquer aura.",
    ],
  },
];

export default function Legal() {
  return (
    <main className="legal">
      <TopBar />
      <div className="legal-scroll" role="region" aria-label="Privacidade e termos" tabIndex={0}>
        {TEXT.map((part) => (
          <section key={part.title}>
            <h1>{part.title}</h1>
            {part.body.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
