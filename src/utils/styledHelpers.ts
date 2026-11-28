import { css } from "styled-components";

export type Size = string | number;

export const breakpoints = {
  sm: "576px",
  md: "768px",
  lg: "992px",
  xl: "1200px",
};

export type ResponsiveProp<T> =
  | T
  | {
      base?: T;
      sm?: T;
      md?: T;
      lg?: T;
      xl?: T;
    };

export const formatSize = (value?: Size): string => {
  if (typeof value === "number") return `${value}px`;
  return value || "auto";
};

type Breakpoint = keyof typeof breakpoints;
const BREAKPOINT_ORDER: Breakpoint[] = ["sm", "md", "lg", "xl"];

/**
 * Gera o CSS de uma propriedade que pode ser um valor único
 * ou um objeto por breakpoint ({ base, sm, md, lg, xl }).
 */
export const handleResponsiveProp = <T,>(
  cssProperty: string,
  value: ResponsiveProp<T> | undefined,
  formatter: (v: T) => string = (v) => String(v)
) => {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return css`
      ${String.raw`${cssProperty}: ${formatter(value as T)};`}
    `;
  }
  const responsive = value as { base?: T } & Partial<Record<Breakpoint, T>>;
  const base =
    responsive.base !== undefined ? `${cssProperty}: ${formatter(responsive.base)};` : "";
  const media = BREAKPOINT_ORDER.filter((bp) => responsive[bp] !== undefined)
    .map(
      (bp) =>
        `@media (min-width: ${breakpoints[bp]}) { ${cssProperty}: ${formatter(responsive[bp] as T)}; }`
    )
    .join("\n");
  return css`
    ${base}
    ${media}
  `;
};
