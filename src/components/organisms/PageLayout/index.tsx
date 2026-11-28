import React, { useState } from "react";
import { Box } from "../../atoms";
import { AuraBG, AuraHeader, Dropdown } from "../../molecules";
import AuraInfo from "../AuraInfo";

interface PageLayoutProps {
  title: string;
  colors: string[];
  backgroundColor: string;
  textColor: string;
  children: React.ReactNode;
}

/** O conteúdo some suavemente ao passar por baixo do cabeçalho. */
const fadeUnderHeader: React.CSSProperties = {
  maskImage: "linear-gradient(to bottom, transparent 0, transparent 85px, #000 125px)",
  WebkitMaskImage: "linear-gradient(to bottom, transparent 0, transparent 85px, #000 125px)",
};

/** Estrutura comum das telas: fundo de aura, cabeçalho, menu, ajuda e conteúdo rolável. */
const PageLayout: React.FC<PageLayoutProps> = ({ title, colors, backgroundColor, textColor, children }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <AuraBG
      width="100dvw"
      height="100dvh"
      colors={colors}
      backgroundColor={backgroundColor}
      interactive={false}
      grainy
    >
      <Dropdown
        textColor={textColor}
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        currentScreen={title}
      />
      <AuraHeader
        title={title}
        textColor={textColor}
        onMenuClick={() => setIsMenuOpen(true)}
        onHelpClick={() => setIsInfoOpen(true)}
      />
      {isInfoOpen && <AuraInfo onClose={() => setIsInfoOpen(false)} textColor={textColor} />}

      <Box
        $width="100%"
        $height="100%"
        $overflowY="auto"
        $hideScrollbar
        $justifyContent="flex-start"
        style={fadeUnderHeader}
      >
        <Box
          $width={{ base: "88%", md: "560px" }}
          $padding="120px 0 60px 0"
          $gap="22px"
          $justifyContent="flex-start"
          $minHeight="100%"
        >
          {children}
        </Box>
      </Box>
    </AuraBG>
  );
};

export default PageLayout;
