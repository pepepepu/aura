import styled from "styled-components";

const INK = "#141414";

/** Campo de texto: mesmo traço dos botões, com cantos retos. */
export const TextInput = styled.input<{ $color?: string }>`
  box-sizing: border-box;
  width: 100%;
  padding: 13px 18px;
  border-radius: 0;
  border: 1px solid ${INK};
  background: transparent;
  color: ${INK};
  font-family: "Instrument Sans", sans-serif;
  font-size: 1.05rem;
  outline: none;

  &::placeholder {
    color: ${INK};
    opacity: 0.55;
  }

  &:focus-visible {
    outline: 2px solid ${INK};
    outline-offset: 2px;
  }
`;

/** Botão do Aura: sem fundo, só a borda preta, em formato de pílula. */
export const PillButton = styled.button<{ $color?: string }>`
  box-sizing: border-box;
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 26px;
  border-radius: 100px;
  border: 1px solid ${INK};
  background: transparent;
  color: ${INK};
  font-family: "Instrument Sans", sans-serif;
  font-size: 1rem;
  cursor: pointer;
  text-decoration: none;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${INK};
    outline-offset: 3px;
  }
`;

/** Botão que é só texto sublinhado. */
export const LinkButton = styled.button`
  border: none;
  background: none;
  padding: 0;
  color: ${INK};
  font-family: "Instrument Sans", sans-serif;
  font-size: 0.95rem;
  text-decoration: underline;
  cursor: pointer;
`;

/** Bolinha de cor usada para mostrar uma aura. */
export const ColorDot = styled.span<{ $color: string; $size?: number }>`
  display: inline-block;
  width: ${({ $size }) => $size ?? 28}px;
  height: ${({ $size }) => $size ?? 28}px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  box-shadow: 0 0 18px ${({ $color }) => $color}aa;
  border: 1px solid rgba(255, 255, 255, 0.4);
`;

export const Cover = styled.img<{ $size?: number }>`
  width: ${({ $size }) => $size ?? 48}px;
  height: ${({ $size }) => $size ?? 48}px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
`;
