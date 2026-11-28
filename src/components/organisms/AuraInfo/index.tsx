import React, { useEffect, useState } from "react";
import { keyframes, styled } from "styled-components";
import { Box, Text, Button, SVG } from "../..";
import { useLocation } from "react-router-dom";

import Energia from "../../../assets/svg/energia.svg?react"
import Aura02 from "../../../assets/svg/aura02.svg?react"

interface AuraInfoProps {
  onClose: () => void;
  textColor?: string;
}

const fadeIn = keyframes` from { opacity: 0; } to { opacity: 1; }`;
const fadeOut = keyframes` from { opacity: 1; } to { opacity: 0; }`;
const scaleUp = keyframes` from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; }`;
const scaleDown = keyframes` from { transform: scale(1); opacity: 1; } to { transform: scale(0.95); opacity: 0; }`;

const AnimatedWrapper = styled(Box) <{ $isClosing: boolean }>`
  animation: ${({ $isClosing }) => ($isClosing ? fadeOut : fadeIn)} 0.3s
    ease-in-out forwards;
`;

const AnimatedContent = styled(Box) <{ $isClosing: boolean }>`
  animation: ${({ $isClosing }) => ($isClosing ? scaleDown : scaleUp)} 0.3s
    ease-in-out forwards;
`;

const AuraInfo: React.FC<AuraInfoProps> = ({ onClose, textColor }) => {
  const [isClosing, setIsClosing] = useState(false);
  const location = useLocation();
  const currentPath = location.pathname;

  const handleClose = () => {
    setIsClosing(true);
  };

  useEffect(() => {
    if (isClosing) {
      const timer = setTimeout(() => {
        onClose();
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [isClosing, onClose]);

  const color = textColor ? textColor : "#fff";

  const renderContentByRoute = () => {
    switch (currentPath) {
      case "/tarot":
        return (
          <Box $gap={"10px"}>
            <SVG $width="150px" $color={textColor}>
              <Aura02 />
            </SVG>
            <Text $fontSize="3rem" $textAlign="center" $color={color} $fontFamily={"Instrument Serif"}>
              Sua Carta
            </Text>
            <Text $fontSize="1.1rem" $textAlign="center" $color={color} $fontFamily={"Instrument Serif"}>
              Todos os dias, os 22 Arcanos Maiores se embaralham só para você. A carta que surge carrega uma cor, um significado e uma música escolhida para acompanhar a sua energia.<br></br><br></br>A carta é a mesma o dia inteiro. Amanhã, o baralho se mistura de novo.
            </Text>
          </Box>
        );

      default:
        return (
          <Box $gap={"10px"}>
            <SVG $width="150px" $color={textColor}>
              <Energia />
            </SVG>
            <Text $fontSize="3rem" $textAlign="center" $color={color} $fontFamily={"Instrument Serif"}>
              Compatibilidade
            </Text>
            <Text $fontSize="1.1rem" $textAlign="center" $color={color} $fontFamily={"Instrument Serif"}>
              Cada pessoa escolhe 5 músicas que são a sua cara. O Aura lê as cores de cada capa, compara as paletas das duas pessoas e soma os gêneros e artistas que vocês dividem.<br></br><br></br>Dessa mistura nasce a nota, a aura de vocês juntos e as duas músicas que vibram na mesma cor.<br></br><br></br>Tudo fica no link: nenhuma conta, nenhum login.
            </Text>
          </Box>
        );
    }
  };

  return (
    <AnimatedWrapper
      $position="fixed"
      $top="0"
      $left="0"
      $width="100dvw"
      $height="100dvh"
      $background={"rgba(0, 0, 0, 0.2)"}
      $backdropFilter="blur(40px)"
      $zIndex={1000}
      $isClosing={isClosing}
      $display="flex"
      $alignItems="center"
      $justifyContent="center"
    >
      <Box
        $width={"90%"}
        $position={"absolute"}
        $alignItems={"flex-start"}
        $top="40px"
        $left="30px"
        $zIndex={1}
      >
        <Button
          onClick={handleClose}
          $background="transparent"
          $padding={"10px"}
          $cursor={"pointer"}
        >
          <Text
            $fontFamily={"Instrument Serif"}
            $fontSize={"1.5rem"}
            $color={textColor ? textColor : "#dddcdc"}
          >
            X
          </Text>
        </Button>
      </Box>
      <AnimatedContent
        $width={"100%"}
        $position="relative"
        onClick={(e) => e.stopPropagation()}
        $isClosing={isClosing}
        $gap="20px"
        $display="flex"
        $flexDirection="column"
        $alignItems="center"
        $padding="0px 20px"
      >
        <Box
          $width={{ base: "90%", lg: "60%" }}
          $overflowY={"auto"}
          $justifyContent="flex-start"
          $alignItems="center"
          $gap="30px"
          $padding={{ base: "0 10px", md: "0 20px" }}
        >
          {renderContentByRoute()}
        </Box>
      </AnimatedContent>
    </AnimatedWrapper>
  );
};

export default AuraInfo;
