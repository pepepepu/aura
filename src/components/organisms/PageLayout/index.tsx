import React, { useState } from "react";
import styled from "styled-components";
import { AuraBG, AuraHeader, Dropdown } from "../../molecules";
import AuraInfo from "../AuraInfo";

const DESKTOP = "@media (min-width: 992px)";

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

const Content = styled.div`
  box-sizing: border-box;
  width: 88%;
  min-height: 100%;
  margin: 0 auto;
  padding: 120px 0 60px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 32px;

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

/** Uma coluna de informação: empilha no celular e fica lado a lado no desktop. */
export const Column = styled.div<{ $align?: "center" | "flex-start"; $grow?: number }>`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: ${({ $align }) => $align ?? "flex-start"};
  gap: 18px;

  ${DESKTOP} {
    flex: ${({ $grow }) => $grow ?? 1} 1 0;
    min-width: 0;
    max-height: 100%;
  }
`;

interface PageLayoutProps {
  title: string;
  colors: string[];
  backgroundColor: string;
  textColor: string;
  children: React.ReactNode;
}

/** Estrutura comum das telas: fundo de aura, cabeçalho, menu, ajuda e conteúdo. */
const PageLayout: React.FC<PageLayoutProps> = ({ title, colors, backgroundColor, textColor, children }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <AuraBG width="100dvw" height="100dvh" colors={colors} backgroundColor={backgroundColor} interactive={false} grainy>
      <Dropdown textColor={textColor} isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} currentScreen={title} />
      <AuraHeader
        title={title}
        textColor={textColor}
        onMenuClick={() => setIsMenuOpen(true)}
        onHelpClick={() => setIsInfoOpen(true)}
      />
      {isInfoOpen && <AuraInfo onClose={() => setIsInfoOpen(false)} textColor={textColor} />}

      <Viewport>
        <Content>{children}</Content>
      </Viewport>
    </AuraBG>
  );
};

export default PageLayout;
