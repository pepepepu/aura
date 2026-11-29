import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { AuraBG, AuraPopUp, Box, LinkButton, PillButton, Text } from "../../components";
import { useRotatingTheme } from "../../hooks/useRotatingTheme";
import { lightenForInk } from "../../core/color";

const font = "Instrument Serif";

/** Opções lado a lado no desktop e empilhadas no celular. */
const Options = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  width: 80%;
  max-width: 320px;

  @media (min-width: 992px) {
    flex-direction: row;
    width: auto;
    max-width: none;
  }
`;

/** Halo claro atrás das letras e entrada suave da tela. */
const Stage = styled(motion.div)`
  width: 100dvw;
  height: 100dvh;

  p,
  button {
    text-shadow:
      0 0 18px rgba(255, 255, 255, 0.75),
      0 0 2px rgba(255, 255, 255, 0.6);
  }
`;

const SplashScreen: React.FC = () => {
  const theme = useRotatingTheme(10000);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const navigate = useNavigate();
  const colors = useMemo(() => theme.colors.map((c) => lightenForInk(c, 0.32)), [theme]);
  const background = useMemo(() => lightenForInk(theme.backgroundColor), [theme]);

  return (
    <AuraBG width="100dvw" height="100dvh" colors={colors} backgroundColor={background} interactive grainy>
      {isPopupOpen && <AuraPopUp onClose={() => setIsPopupOpen(false)} />}
      <Stage
        initial={{ opacity: 0, filter: "blur(16px)" }}
        animate={{ opacity: 1, filter: "blur(0px)" }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <Box $width="100dvw" $height="100dvh" $justifyContent="space-between" $padding="30px 0px 24px 0px">
          <Box $width="90%" $justifyContent="flex-end" $flexDirection="row">
            <LinkButton onClick={() => setIsPopupOpen(true)}>o que é o aura?</LinkButton>
          </Box>

          <Box $width="100%">
            <Text $fontFamily={font} $fontSize="4.5rem" $fontStyle="italic" $letterSpacing="-2px" $lineHeight="1">
              aura
            </Text>
            <Text $fontFamily={font} $fontSize="1.35rem" $fontStyle="italic">
              sua música, sua energia
            </Text>
          </Box>

          <Box $width="100%" $gap="22px">
            <Options>
              <PillButton onClick={() => navigate("/compatibilidade")}>Compatibilidade musical</PillButton>
              <PillButton onClick={() => navigate("/tarot")}>Tarot do dia</PillButton>
            </Options>
            <Box $flexDirection="row" $gap="16px" $flexWrap="wrap">
              <LinkButton onClick={() => navigate("/terms-and-conditions")}>Termos e Condições</LinkButton>
              <LinkButton onClick={() => navigate("/privacy-policy")}>Política de Privacidade</LinkButton>
            </Box>
          </Box>
        </Box>
      </Stage>
    </AuraBG>
  );
};

export default SplashScreen;
