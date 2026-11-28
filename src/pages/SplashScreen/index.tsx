import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { AuraBG, AuraPopUp, Box, Button, Text } from "../../components";
import { useRotatingTheme } from "../../hooks/useRotatingTheme";

const garamond = "EB Garamond";

const Option = styled.button`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 20px 24px;
  border-radius: 28px;
  border: 1px solid #141414;
  background: rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(14px);
  cursor: pointer;
  text-align: left;
  transition: transform 0.2s ease, background 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    background: rgba(255, 255, 255, 0.35);
  }

  &:focus-visible {
    outline: 2px solid #141414;
    outline-offset: 3px;
  }
`;

const SplashScreen: React.FC = () => {
  const theme = useRotatingTheme(10000);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <AuraBG
      width="100dvw"
      height="100dvh"
      colors={theme.colors}
      backgroundColor={theme.backgroundColor}
      interactive
      grainy
    >
      {isPopupOpen && <AuraPopUp onClose={() => setIsPopupOpen(false)} />}
      <Box $width="100dvw" $height="100dvh" $justifyContent="space-between" $padding="30px 0px 20px 0px">
        <Box $width="90%" $justifyContent="flex-end" $flexDirection="row">
          <Button onClick={() => setIsPopupOpen(true)}>
            <Text $fontFamily={garamond} $fontSize="1.2rem" $fontStyle="italic">
              o que é o aura?
            </Text>
          </Button>
        </Box>

        <Box $width="100%">
          <Text
            $fontFamily={garamond}
            $fontSize="4rem"
            $fontWeight="500"
            $fontStyle="italic"
            $letterSpacing="-3px"
            $lineHeight="45px"
          >
            aura
          </Text>
          <Text $fontFamily={garamond} $fontSize="1.3rem" $fontStyle="italic">
            sua música, sua energia
          </Text>
        </Box>

        <Box $width={{ base: "88%", md: "420px" }} $gap="12px" $margin="0 0 10px 0">
          <Option onClick={() => navigate("/compatibilidade")}>
            <Text $fontFamily="Instrument Serif" $fontSize="1.7rem" $lineHeight="1">
              Compatibilidade musical
            </Text>
            <Text $fontFamily={garamond} $fontSize="1.05rem" $fontStyle="italic">
              Escolha 5 músicas, chame alguém e descubra se as auras de vocês combinam.
            </Text>
          </Option>
          <Option onClick={() => navigate("/tarot")}>
            <Text $fontFamily="Instrument Serif" $fontSize="1.7rem" $lineHeight="1">
              Tarot do dia
            </Text>
            <Text $fontFamily={garamond} $fontSize="1.05rem" $fontStyle="italic">
              Tire sua carta e receba uma cor e uma música para guiar o seu dia.
            </Text>
          </Option>

          <Box $flexDirection="row" $gap="6px" $margin="8px 0 0 0" $flexWrap="wrap">
            <Button onClick={() => navigate("/terms-and-conditions")}>
              <Text $fontFamily={garamond} $fontSize="0.95rem" $textDecoration="underline">
                Termos e Condições
              </Text>
            </Button>
            <Text $fontFamily={garamond} $fontSize="0.95rem">
              ·
            </Text>
            <Button onClick={() => navigate("/privacy-policy")}>
              <Text $fontFamily={garamond} $fontSize="0.95rem" $textDecoration="underline">
                Política de Privacidade
              </Text>
            </Button>
          </Box>
        </Box>
      </Box>
    </AuraBG>
  );
};

export default SplashScreen;
