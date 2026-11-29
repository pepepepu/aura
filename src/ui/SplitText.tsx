import type { ElementType } from "react";

/**
 * Texto dividido em letras (e palavras), para o GSAP animar cada uma.
 * Leitores de tela recebem o texto inteiro pelo aria-label.
 */
export function SplitText({ text, as: Tag = "span", className }: { text: string; as?: ElementType; className?: string }) {
  const words = text.split(" ");
  return (
    <Tag className={className} aria-label={text}>
      {words.map((word, w) => (
        <span className="word" aria-hidden="true" key={w}>
          {[...word].map((ch, i) => (
            <span className="ch" key={i}>
              {ch}
            </span>
          ))}
          {w < words.length - 1 ? <span className="ch space">{" "}</span> : null}
        </span>
      ))}
    </Tag>
  );
}
