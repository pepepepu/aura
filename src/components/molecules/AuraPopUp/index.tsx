import React, { useEffect, useState } from "react";
import { keyframes, styled } from "styled-components";
import { Box, Text, Button } from "../..";

interface AuraPopUpProps {
  onClose: () => void;
}

const fadeIn = keyframes` from { opacity: 0; } to { opacity: 1; }`;
const fadeOut = keyframes` from { opacity: 1; } to { opacity: 0; }`;
const scaleUp = keyframes` from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; }`;
const scaleDown = keyframes` from { transform: scale(1); opacity: 1; } to { transform: scale(0.95); opacity: 0; }`;

const AnimatedWrapper = styled(Box)<{ $isClosing: boolean }>`
  animation: ${({ $isClosing }) => ($isClosing ? fadeOut : fadeIn)} 0.3s
    ease-in-out forwards;
`;

const AnimatedContent = styled(Box)<{ $isClosing: boolean }>`
  animation: ${({ $isClosing }) => ($isClosing ? scaleDown : scaleUp)} 0.3s
    ease-in-out forwards;
`;

const AuraPopUp: React.FC<AuraPopUpProps> = ({ onClose }) => {
  const [isClosing, setIsClosing] = useState(false);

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

  return (
    <AnimatedWrapper
      $position="fixed"
      $top="0"
      $left="0"
      $width="100dvw"
      $height="100dvh"
      $background="rgba(255, 255, 255, 0.068)"
      $backdropFilter="blur(8px)"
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
        $top={"50px"}
        $right={"0px"}
        $zIndex={1}
      >
        <Button
          onClick={handleClose}
          $background="transparent"
          $padding={"10px"}
          $cursor={"pointer"}
        >
          <Text
            $fontSize={"1.8rem"}
            $fontWeight={"800"}
            $fontFamily={"Instrument Serif"}
            $color={"#333"}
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
        $padding="20px"
      >
        <Text
          $fontFamily={"Instrument Serif"}
          $fontSize={"2.5rem"}
          $textAlign="center"
        >
          Ode ao que é Aura
        </Text>
        <Box
          $width={{ base: "90%", lg: "60%" }}
          $maxHeight={"60dvh"}
          $overflowY={"auto"}
          $justifyContent="flex-start"
          $alignItems="center"
          $gap="30px"
          $padding={{ base: "0 10px", md: "0 20px" }}
        >
          <Text
            $fontFamily={"Instrument Serif"}
            $fontSize={{ base: "1.2rem", md: "1.4rem" }}
            $fontWeight={"400"}
            $textAlign="center"
          >
            Para revelar sua aura, o Aura escuta com os olhos.
            <br />
            <br />
            Ele lê a alma visual de cada canção na sua <strong>capa</strong>.
            As cores mais vibrantes são extraídas e libertadas, transformando a
            arte que você vê na energia que você sente.
          </Text>

          <Box $width="100%" $alignItems="flex-start" $gap="15px">
            <Text
              $fontFamily={"Instrument Serif"}
              $fontSize={"1.5rem"}
              $textAlign="center"
            >
              O que você pode fazer
            </Text>
            <Text
              $textAlign={"justify"}
              style={{ textIndent: "-20px", marginLeft: "20px" }}
              $fontFamily="Instrument Serif"
            >
              <strong>Compatibilidade musical:</strong> escolha 5 músicas, mande o convite para alguém e descubra o quanto as auras de vocês combinam, qual é a cor de vocês juntos e as duas músicas que vibram na mesma frequência.
            </Text>
            <Text
              $textAlign={"justify"}
              style={{ textIndent: "-20px", marginLeft: "20px" }}
              $fontFamily="Instrument Serif"
            >
              <strong>Tarot do dia:</strong> tire uma carta dos Arcanos Maiores e receba uma cor, um significado e uma música para guiar o seu dia.
            </Text>
            <Text
              $textAlign={"justify"}
              style={{ textIndent: "-20px", marginLeft: "20px" }}
              $fontFamily="Instrument Serif"
            >
              <strong>Sem conta, sem login:</strong> tudo funciona direto no navegador, e os resultados vivem no próprio link.
            </Text>
          </Box>

          <Text
            $fontFamily={"Instrument Serif"}
            $fontSize={{ base: "1.2rem", md: "1.4rem" }}
            $fontWeight={"500"}
            $textAlign="center"
            style={{ opacity: 0.8 }}
          >
            É a sua essência musical, antes um eco sentido no peito, finalmente
            liberta para dançar no campo da sua visão.
          </Text>
        </Box>
      </AnimatedContent>
    </AnimatedWrapper>
  );
};

export default AuraPopUp;
