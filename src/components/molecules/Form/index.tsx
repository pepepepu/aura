import styled from "styled-components";

/** Campo de texto translúcido, no estilo do Aura. */
export const TextInput = styled.input<{ $color?: string }>`
  box-sizing: border-box;
  width: 100%;
  padding: 14px 20px;
  border-radius: 100px;
  border: 1px solid ${({ $color }) => $color ?? "#141414"};
  background: rgba(255, 255, 255, 0.25);
  backdrop-filter: blur(12px);
  color: ${({ $color }) => $color ?? "#141414"};
  font-family: "EB Garamond", serif;
  font-size: 1.15rem;
  outline: none;

  &::placeholder {
    color: ${({ $color }) => $color ?? "#141414"};
    opacity: 0.6;
    font-style: italic;
  }

  &:focus-visible {
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.5);
  }
`;

/** Botão principal em formato de pílula. */
export const PillButton = styled.button<{ $color?: string; $filled?: boolean }>`
  box-sizing: border-box;
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 28px;
  border-radius: 100px;
  border: 1px solid ${({ $color }) => $color ?? "#141414"};
  background: ${({ $filled, $color }) => ($filled ? $color ?? "#141414" : "transparent")};
  color: ${({ $filled, $color }) => ($filled ? "#f5f2ea" : $color ?? "#141414")};
  font-family: "EB Garamond", serif;
  font-size: 1.1rem;
  cursor: pointer;
  transition: transform 0.2s ease, opacity 0.2s ease;
  text-decoration: none;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ $color }) => $color ?? "#141414"};
    outline-offset: 3px;
  }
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
