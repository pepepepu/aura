import React, { useMemo, useState } from "react";
import styled from "styled-components";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { lightenForInk } from "../../../core/color";
import { AuraBG, AuraHeader, Dropdown } from "../../molecules";
import AuraInfo from "../AuraInfo";

const DESKTOP = "@media (min-width: 992px)";

/** Curva suave, que desacelera devagar no fim. */
const AURA_EASE = [0.22, 1, 0.36, 1] as const;

/** Celular: conteúdo rola. Desktop: tudo em linha, sem rolagem. */
const Viewport = styled.div`
  width: 100%;
  height: 100%;
  overflow-y: auto;
  scrollbar-width: none;
  /* O conteúdo some suavemente ao passar por baixo do cabeçalho. */
  mask-image: linear-gradient(to bottom, transparent 0, transparent 85px, #000 125px);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, transparent 85px, #000 125px);

  &::-webkit-scrollbar {
    display: none;
  }

  ${DESKTOP} {
    overflow: hidden;
    mask-image: none;
    -webkit-mask-image: none;
  }
`;

const Content = styled(motion.div)`
  box-sizing: border-box;
  width: 88%;
  min-height: 100%;
  margin: 0 auto;
  padding: 120px 0 60px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 32px;

  /* Um halo claro atrás das letras garante leitura sobre qualquer cor da aura. */
  p,
  a,
  button,
  input {
    text-shadow: 0 0 18px rgba(255, 255, 255, 0.75), 0 0 2px rgba(255, 255, 255, 0.6);
  }

  ${DESKTOP} {
    width: min(1240px, 90%);
    height: 100%;
    min-height: 0;
    padding: 110px 0 48px 0;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 64px;
  }
`;

const contentVariants: Variants = {
  hidden: { opacity: 0, filter: "blur(14px)" },
  show: {
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 1.1, ease: AURA_EASE, staggerChildren: 0.22, delayChildren: 0.1 },
  },
  exit: { opacity: 0, filter: "blur(14px)", transition: { duration: 0.6, ease: "easeIn" } },
};

const columnVariants: Variants = {
  hidden: { opacity: 0, y: 14, filter: "blur(10px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 1.2, ease: AURA_EASE } },
};

const ColumnBox = styled(motion.div)<{ $align?: "center" | "flex-start"; $grow?: number }>`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: ${({ $align }) => $align ?? "flex-start"};
  gap: 18px;

  ${DESKTOP} {
    flex: ${({ $grow }) => $grow ?? 1} 1 0;
    min-width: 0;
    max-height: 100%;
    transition: flex-grow 1.2s ease;
  }
`;

/** Uma coluna de informação: empilha no celular e fica lado a lado no desktop. Surge com um leve desfoque. */
export const Column: React.FC<{
  $align?: "center" | "flex-start";
  $grow?: number;
  children: React.ReactNode;
}> = ({ children, ...props }) => (
  <ColumnBox variants={columnVariants} {...props}>
    {children}
  </ColumnBox>
);

interface PageLayoutProps {
  title: string;
  colors: string[];
  backgroundColor: string;
  textColor: string;
  /** Muda quando a tela troca de etapa, para o conteúdo se dissolver e reaparecer. */
  stepKey?: string;
  children: React.ReactNode;
}

/** Estrutura comum das telas: fundo de aura, cabeçalho, menu, ajuda e conteúdo. */
const PageLayout: React.FC<PageLayoutProps> = ({ title, colors, backgroundColor, textColor, stepKey = "default", children }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  // Cores claras o bastante para o texto preto nunca sumir.
  const safeColors = useMemo(() => colors.map((c) => lightenForInk(c, 0.32)), [colors]);
  const safeBackground = useMemo(() => lightenForInk(backgroundColor), [backgroundColor]);

  return (
    <AuraBG width="100dvw" height="100dvh" colors={safeColors} backgroundColor={safeBackground} interactive={false} grainy>
      <Dropdown textColor={textColor} isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} currentScreen={title} />
      <AuraHeader
        title={title}
        textColor={textColor}
        onMenuClick={() => setIsMenuOpen(true)}
        onHelpClick={() => setIsInfoOpen(true)}
      />
      {isInfoOpen && <AuraInfo onClose={() => setIsInfoOpen(false)} textColor={textColor} />}

      <Viewport>
        <AnimatePresence mode="wait">
          <Content key={stepKey} variants={contentVariants} initial="hidden" animate="show" exit="exit">
            {children}
          </Content>
        </AnimatePresence>
      </Viewport>
    </AuraBG>
  );
};

export default PageLayout;
