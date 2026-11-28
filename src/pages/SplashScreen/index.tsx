import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { AuraBG, AuraPopUp, Box, LinkButton, PillButton, Text } from "../../components";
import { useRotatingTheme } from "../../hooks/useRotatingTheme";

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

const SplashScreen: React.FC = () => {
  const theme = useRotatingTheme(10000);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <AuraBG width="100dvw" height="100dvh" colors={theme.colors} backgroundColor={theme.backgroundColor} interactive grainy>
      {isPopupOpen && <AuraPopUp onClose={() => setIsPopupOpen(false)} />}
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
    </AuraBG>
  );
};

export default SplashScreen;
