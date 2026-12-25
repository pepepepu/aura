export type Family = "weight" | "body" | "air" | "rough" | "soft" | "swing";
export type Voice = "bass" | "mid" | "treble" | "balance";
export type Gesture = "floating" | "wide" | "running" | "walking" | "resting";
export type Temperature = "warm" | "cool" | "neutral";
type Level = "low" | "mid" | "high";
type Bondage = "convergence" | "passage" | "contrast";
type Aspect = "light" | "motion" | "weight" | "grain" | "harmony";
type Direction = "up" | "down";

export const NOUNS: Record<Family, string[]> = {
  weight: ["Raiz", "Maré", "Gruta", "Trovão", "Âncora", "Montanha", "Poço", "Basalto", "Sino", "Tambor", "Baobá", "Abismo", "Falésia", "Bigorna", "Moinho", "Cisterna", "Rochedo", "Galeão", "Jequitibá", "Cripta", "Monólito", "Pilão", "Lastro", "Represa"],
  body: ["Fogueira", "Colmeia", "Ninho", "Lareira", "Romã", "Cântaro", "Quintal", "Jangada", "Figueira", "Tear", "Morada", "Alaúde", "Varanda", "Celeiro", "Moringa", "Alpendre", "Pomar", "Canoa", "Rede", "Fornalha", "Rabeca", "Cerâmica", "Clareira", "Jabuticaba"],
  air: ["Asa", "Constelação", "Cometa", "Andorinha", "Pluma", "Sopro", "Libélula", "Pólen", "Flauta", "Vaga-lume", "Cristal", "Gaivota", "Pipa", "Catavento", "Nuvem", "Garça", "Móbile", "Cigarra", "Satélite", "Balão", "Colibri", "Carrilhão", "Harpa", "Filigrana"],
  rough: ["Brasa", "Tempestade", "Labareda", "Ferrugem", "Cacto", "Cinza", "Vulcão", "Espinho", "Duna", "Granito", "Faísca", "Lobo", "Mandacaru", "Cascalho", "Salitre", "Fagulha", "Farpa", "Estilhaço", "Corisco", "Fuligem", "Lava", "Recife", "Sargaço", "Arame"],
  soft: ["Névoa", "Orvalho", "Lago", "Véu", "Musgo", "Seda", "Pérola", "Lírio", "Nenúfar", "Mariposa", "Garoa", "Magnólia", "Bruma", "Alfazema", "Penugem", "Casulo", "Cambraia", "Jasmim", "Paina", "Remanso", "Avenca", "Organza", "Hortênsia", "Espuma"],
  swing: ["Onda", "Relâmpago", "Farol", "Eclipse", "Pêndulo", "Cascata", "Miragem", "Espiral", "Trapézio", "Penhasco", "Clarão", "Balanço", "Redemoinho", "Carrossel", "Ciranda", "Gangorra", "Cachoeira", "Ressaca", "Sanfona", "Labirinto", "Vendaval", "Solstício", "Caleidoscópio", "Ribanceira"],
};

export const EPITHETS: Record<Level, { slow: string[]; fast: string[] }> = {
  low: {
    slow: ["da Madrugada", "de Inverno", "em Silêncio", "sob a Neve", "de Veludo", "à Meia-Luz", "de Ardósia", "de Água Funda", "atrás da Porta", "de Nanquim", "do Porão", "sem Testemunha", "de Vigília", "no Breu", "de Ébano", "de Sono Leve", "de Chá Preto", "na Sombra", "de Lua Nova", "do Último Trem", "de Sete Chaves", "antes do Galo", "de Vinho Tinto", "em Segredo"],
    fast: ["de Meia-Noite", "sem Lua", "de Asfalto", "em Fuga", "de Carvão", "na Contramão", "de Obsidiana", "do Subsolo", "de Aço Frio", "entre Sombras", "de Tinta Preta", "à Queima-Roupa", "de Túnel", "de Beco", "sem Freio", "no Apagão", "de Garagem", "de Farol Baixo", "de Couro Preto", "da Última Hora", "de Ônix", "de Petróleo", "de Rua Vazia", "no Escuro"],
  },
  mid: {
    slow: ["de Outono", "de Sal", "de Âmbar", "de Papel", "ao Entardecer", "de Argila", "à Deriva", "de Canela", "de Incenso", "de Chuva Fina", "de Tamarindo", "em Suspensão", "de Abril", "de Cedro", "à Beira-Rio", "de Folha Seca", "de Mel Escuro", "de Pão Quente", "de Barro", "de Lenha", "de Sépia", "de Alecrim", "de Quintal", "da Vizinhança"],
    fast: ["em Travessia", "de Cobre", "em Órbita", "de Estrada", "de Pólvora", "na Ventania", "de Açafrão", "do Cais", "em Revoada", "de Vinil", "da Fronteira", "de Terra Vermelha", "de Feira", "da Rodoviária", "em Cortejo", "de Poeira", "na Correnteza", "de Páprica", "de Trem", "em Rodopio", "de Gengibre", "de Praça", "de Ladeira", "de Urucum"],
  },
  high: {
    slow: ["da Manhã", "de Vidro", "de Domingo", "de Leite", "de Porcelana", "ao Sol", "de Giz", "de Marfim", "de Primavera", "à Janela", "de Madrepérola", "de Linho Branco", "de Orvalho", "de Maresia", "de Céu Limpo", "na Varanda", "de Pêssego", "de Areia Clara", "de Gelo Fino", "de Claraboia", "de Cal", "de Varal", "de Açúcar", "em Flor"],
    fast: ["de Meio-Dia", "de Verão", "de Ouro", "em Festa", "de Carnaval", "de Girassol", "de Fósforo", "de Limão", "em Chamas", "de Confete", "de Mercúrio", "no Auge", "de Purpurina", "de Janeiro", "de Fogos", "de Serpentina", "de Laranja", "de Pimenta", "em Ebulição", "de Lantejoula", "de Frevo", "de Maracujá", "de Estreia", "a Céu Aberto"],
  },
};

export const KINDRED: string[][] = [
  ["Orvalho", "Garoa", "Névoa", "Bruma", "Lago", "Cascata", "Cachoeira", "Onda", "Maré", "Poço", "Cisterna", "Represa", "Remanso", "Ressaca", "Espuma", "Cântaro", "Moringa", "Nuvem", "de Água Funda", "de Chuva Fina", "de Orvalho", "na Correnteza", "em Ebulição", "de Maré Cheia", "de Maré Baixa", "de Correnteza"],
  ["Brasa", "Labareda", "Faísca", "Fagulha", "Vulcão", "Lava", "Fogueira", "Lareira", "Fornalha", "Cinza", "Fuligem", "Estopim", "em Chamas", "de Fósforo", "de Pólvora", "de Fogos", "de Lenha", "de Carvão", "em Ebulição", "sob a Neve", "de Gelo Fino", "de Fogo-Fátuo"],
  ["Véu", "Seda", "Cambraia", "Organza", "Penugem", "Paina", "Casulo", "Tear", "de Veludo", "de Linho Branco"],
  ["Basalto", "Granito", "Rochedo", "Monólito", "Cascalho", "Montanha", "Falésia", "Gruta", "Cerâmica", "Pérola", "Cristal", "Recife", "de Ardósia", "de Obsidiana", "de Ônix", "de Argila", "de Barro", "de Marfim", "de Cal", "de Porcelana", "de Madrepérola", "de Vidro", "de Giz"],
  ["Farol", "Clarão", "Relâmpago", "Corisco", "Eclipse", "Vaga-lume", "no Apagão", "de Farol Baixo", "de Claraboia", "de Farol", "de Clarão", "de Relâmpago", "de Vaga-lumes"],
  ["Lírio", "Magnólia", "Jasmim", "Nenúfar", "Hortênsia", "Alfazema", "Avenca", "Musgo", "Pólen", "em Flor", "de Girassol", "de Alecrim", "de Primavera"],
  ["Romã", "Figueira", "Jabuticaba", "Pomar", "de Tamarindo", "de Pêssego", "de Limão", "de Laranja", "de Maracujá"],
  ["Constelação", "Cometa", "Satélite", "Eclipse", "Solstício", "sem Lua", "de Lua Nova", "em Órbita", "de Estrela", "sob a Lua", "ao Luar"],
  ["Redemoinho", "Carrossel", "Ciranda", "Espiral", "Catavento", "Vendaval", "Tempestade", "Pêndulo", "Balanço", "Gangorra", "na Ventania", "em Rodopio", "em Espiral", "de Redemoinho", "de Balanço", "de Carrossel", "de Ciranda", "de Vento Alto", "na Dança"],
  ["Duna", "Ferrugem", "Salitre", "Sargaço", "Mandacaru", "Cacto", "de Sal", "de Areia Clara", "de Poeira", "de Maresia"],
  ["Asa", "Andorinha", "Gaivota", "Garça", "Colibri", "Pluma", "Penugem", "Ninho", "em Revoada", "de Pluma", "em Voo Raso", "antes do Galo"],
  ["Âncora", "Galeão", "Jangada", "Canoa", "Balsa", "Cais", "Trapiche", "à Deriva", "do Cais", "de Âncora", "de Vela Acesa"],
  ["Rima", "Dueto", "Coro", "Eco", "Uníssono", "Contraponto", "Tango", "em Segunda Voz", "a Duas Vozes", "em Contracanto", "de Coral", "de Refrão", "de Cantiga", "de Serenata", "de Modinha", "de Toada", "em Compasso", "de Bolero", "de Madrigal"],
  ["Laço", "Nó", "Trança", "Enlace", "Novelo", "Costura", "Bordado", "de Linha Rubra", "de Renda", "de Barbante", "de Crochê", "de Juta", "de Cordel", "de Retalhos"],
  ["Duas Velas", "Contraluz", "Crepúsculo", "Eclipse", "de Vela Acesa", "entre Luzes", "ao Crepúsculo", "contra a Luz", "na Penumbra", "de Lampião", "de Lamparina"],
];

export const MESSAGES: Record<string, string[]> = {
  "111": [
    "Uma ideia sua acaba de acender a primeira lâmpada.",
    "Sopre de leve: a chama ainda é nova.",
    "Tudo começa do tamanho de uma semente na mão.",
    "Há uma página em branco com o seu cheiro.",
    "O primeiro degrau já rangeu no escuro.",
    "Alguém abriu a cortina antes de você pedir.",
    "O café ainda está quente, e o dia também.",
    "Há tinta fresca na porta por onde você entra.",
    "O broto empurra a terra sem fazer discurso.",
    "Você riscou o fósforo; o resto é com o fogo.",
    "A manhã chegou sem nome e olhou para você.",
    "Uma gaveta emperrada abriu sozinha.",
    "O barro ainda está mole, do jeito que a mão gosta.",
    "O galo cantou do lado de dentro.",
  ],
  "222": [
    "Duas águas se encontram e nenhuma perde o nome.",
    "Alguém caminha ao seu lado, mesmo de longe.",
    "O fio que une vocês é fino e não arrebenta.",
    "Deixe a outra metade da mesa posta.",
    "Há uma mão aberta do outro lado do silêncio.",
    "Dois copos suam na mesma mesa.",
    "Quem espera por você deixou acesa a varanda.",
    "Há um lugar guardado com o seu casaco.",
    "O rio tem duas margens, e você conhece as duas.",
    "Alguém aprendeu a dizer o seu nome devagar.",
    "O outro prato da balança também respira.",
    "As xícaras ficaram viradas uma para a outra.",
    "Um bilhete dobrado espera no seu bolso.",
    "Duas cadeiras na calçada já são uma cidade.",
  ],
  "333": [
    "Sua voz tem um cômodo que você ainda não abriu.",
    "Cante baixo; as paredes já conhecem a letra.",
    "O riso também sabe rezar.",
    "Diga o nome disso em voz alta e veja o que acende.",
    "Há três janelas em você, e todas dão para o mar.",
    "A palavra que falta está na ponta da língua.",
    "Assobie no corredor e escute quem responde.",
    "A sua risada deixou marca na parede.",
    "Há uma carta sua que ainda não foi escrita.",
    "Com três lápis na mão já se faz um céu.",
    "Desenhe primeiro; o nome vem depois.",
    "Sua sombra dança melhor do que você admite.",
    "Um segredo contado em verso pesa metade.",
    "O papel também está ouvindo.",
  ],
  "444": [
    "Existe pedra firme debaixo de toda essa água.",
    "A casa range porque está viva.",
    "Encoste a testa no tronco e espere.",
    "O que sustenta você cresce para baixo.",
    "Quatro paredes, um fogo aceso: é o bastante.",
    "A mesa é velha e aguenta a festa inteira.",
    "O alicerce não aparece na fotografia.",
    "Quem plantou a árvore não mediu a sombra.",
    "Há um prego antigo segurando o quadro todo.",
    "O muro tem musgo, e é assim que ele descansa.",
    "A chave pesa no bolso como uma promessa.",
    "O pão cresce melhor quando ninguém olha.",
    "A ponte não pergunta quem passa.",
    "Seus pés conhecem esta escada de olhos fechados.",
  ],
  "555": [
    "O vento já escolheu a janela por onde vai entrar.",
    "Troque de pele sem pedir licença ao inverno.",
    "A curva esconde a melhor parte da estrada.",
    "Sua bagagem ficou leve de repente.",
    "Algo em você já tirou os sapatos para correr.",
    "As malas estão na porta, e a porta está aberta.",
    "O mapa rasgou bem onde ficava o medo.",
    "A casca ficou no galho; a cigarra, não.",
    "Mude um móvel de lugar e a sala vira outra.",
    "A esquina tem cheiro de coisa nova.",
    "O barco gosta mais do mar que do nó.",
    "A estação virou enquanto você dormia.",
    "Há um bilhete de ida no meio do livro.",
    "O cabelo ainda guarda o vento de ontem.",
  ],
  "666": [
    "Volte para o corpo: ele deixou a luz acesa.",
    "O que pesa também sabe aquecer.",
    "Lave o rosto devagar, como quem perdoa.",
    "Há doçura no fundo da xícara amarga.",
    "Cuide do bicho cansado que mora no seu peito.",
    "A água do banho leva o dia embora.",
    "Ponha a mão no peito e espere a casa esquentar.",
    "O corpo lembra onde fica o sossego.",
    "Tire as pedras do sapato antes de seguir.",
    "Há um cobertor dobrado aos pés da sua noite.",
    "Até o ferro descansa quando esfria.",
    "O cansaço também merece uma cadeira boa.",
    "Coma a fruta devagar, até o caroço.",
    "O espelho embaçado foi gentil com você.",
  ],
  "777": [
    "O que você pressente já tem cheiro de chuva.",
    "Feche os olhos: o escuro sabe ler.",
    "Uma porta antiga reconheceu a sua mão.",
    "O silêncio está virado para você.",
    "Há uma resposta que só vem quando ninguém pergunta.",
    "A xícara sabe mais do que conta.",
    "O gato já olhava para aquele canto.",
    "A resposta chegou antes e esperou no jardim.",
    "Há um quarto na casa que só abre em sonho.",
    "Do fundo do poço também se vê o céu.",
    "O arrepio chegou primeiro, e estava certo.",
    "Alguma coisa antiga acordou de bom humor.",
    "Leia de novo a linha que você pulou.",
    "As cartas estão na mesa, de costas para você.",
  ],
  "888": [
    "O que você plantou no escuro está dando fruta.",
    "A maré devolve tudo com juros de sal.",
    "Abra as mãos: a colheita não cabe em punho fechado.",
    "O rio aprendeu o caminho de volta até você.",
    "Há mel demais para uma colher tão pequena.",
    "A mangueira não sabe contar as mangas.",
    "A mesa cresceu, e ainda cabe mais um prato.",
    "O cesto voltou mais pesado do que foi.",
    "Cada semente esquecida lembrou de você.",
    "Há ouro no barro que ficou nas suas unhas.",
    "O poço subiu durante a noite.",
    "A figueira deu sombra antes de dar figo.",
    "O que você emprestou ao vento voltou florido.",
    "Sobra luz até para o corredor.",
  ],
  "999": [
    "Apague a última vela e repare: ainda há luz.",
    "O barco já partiu; o cais pode descansar.",
    "Dobre essa saudade e guarde com alfazema.",
    "Toda folha que cai conhece o chão pelo nome.",
    "O fim também tem um lado de dentro.",
    "A fogueira baixou e ainda aquece as mãos.",
    "Feche o livro com o dedo na página.",
    "A onda recua para escrever de novo na areia.",
    "As cadeiras já estão sobre as mesas do salão.",
    "O último a sair deixou a janela aberta.",
    "A concha vazia ainda guarda o mar.",
    "Solte o balão e fique com o barbante.",
    "A roupa do varal já esqueceu a chuva.",
    "Há flores que só abrem na despedida.",
  ],
  "1010": [
    "Você acordou dentro de um sonho mais nítido.",
    "O ar mudou de cor e só você notou.",
    "Entre um suspiro e outro cabe um céu inteiro.",
    "O leve também deixa pegada.",
    "Alguma coisa em você já aprendeu a flutuar.",
    "A manhã tirou o peso dos ombros da casa.",
    "O teto subiu enquanto você respirava.",
    "A pena caiu para cima.",
    "Você abriu os olhos e o quarto era outro.",
    "O orvalho sabe o caminho de volta ao céu.",
    "Há uma fresta no dia, e por ela entra brisa.",
    "A cortina dança sem ninguém na janela.",
    "O sonho deixou areia no seu travesseiro.",
    "A nuvem passou com a forma do seu desejo.",
  ],
  "1111": [
    "Dois espelhos se olham e você passa no meio.",
    "O instante piscou para você.",
    "Hoje a coincidência usa o seu perfume.",
    "Há um fio aceso entre o que você pensa e o que vem.",
    "O relógio parou só para ouvir com você.",
    "Duas pessoas olham a mesma lua sem combinar.",
    "O telefone tocou no meio do pensamento.",
    "A mesma palavra apareceu duas vezes hoje.",
    "Duas sombras se cumprimentaram na parede.",
    "O trem chegou no minuto em que você sorriu.",
    "A página aberta ao acaso falava de você.",
    "Há um nome repetido nas conchas da praia.",
    "O acaso deixou as digitais no copo.",
    "O trilho e a linha da mão fazem a mesma curva.",
  ],
  "1212": [
    "A estrada já decorou o seu jeito de andar.",
    "Falta uma esquina para o cheiro de casa.",
    "Ande como quem leva uma vela acesa.",
    "O horizonte andou um pouco na sua direção.",
    "Há poeira de estrela na sola do seu sapato.",
    "A cozinha ficou acesa para a sua volta.",
    "O mapa dobrado já tem a forma do bolso.",
    "Mais uma ladeira, e dá para ver o mar.",
    "O chão de casa reconhece o seu peso.",
    "Há uma estrela parada em cima do seu telhado.",
    "Os sapatos sabem voltar sozinhos.",
    "Do alto da subida, a casa cabe na palma da mão.",
    "Alguém varreu a entrada esperando você.",
    "O portão range do jeito que você lembra.",
  ],
};

export const VOICES: Record<Voice, string[]> = {
  bass: ["O grave chega antes da porta", "Um tambor enterrado marca o chão", "Os graves seguram a casa", "O som anda descalço no porão", "Há um peso bom embaixo de tudo", "O grave sobe pelas pernas da mesa", "Os graves pisam a terra sem pressa", "Um trovão manso dorme no fundo", "O grave encosta o ombro na parede", "O som tem raiz e demora a soltar", "Algo grande respira sob o assoalho", "O grave enche a sala como água"],
  mid: ["O som chega à altura da boca", "Tudo soa ao alcance da mão", "O calor mora no meio do som", "A melodia encosta o ombro no seu", "O som fala perto, quase na pele", "A melodia senta ao seu lado", "O som tem a temperatura do pão", "O som cabe inteiro num abraço", "A melodia fala olhando nos olhos", "O som tem cheiro de madeira", "Tudo acontece à altura do peito", "O som se aproxima sem bater"],
  treble: ["Os agudos riscam o vidro", "O som mora no alto, quase no ar", "Um brilho fino corre pelas bordas", "Há agulhas de luz no topo do som", "Os agudos abrem as janelas", "Os agudos caem como sereno", "Um sino pequeno mora lá em cima", "O som cintila na ponta dos dedos", "Os agudos costuram o ar com prata", "O brilho escorre pelo teto", "Há vidro fino tilintando ao longe", "Os agudos sobem como pipa"],
  balance: ["Nenhum som disputa lugar", "Graves e agudos dormem na mesma cama", "O som se equilibra num fio", "Tudo encontra a própria altura", "Cada som respira no seu canto", "Grave, meio e agudo dão as mãos", "O som tem chão, corpo e telhado", "Tudo pesa o tanto que precisa", "As camadas se encaixam sem ruído", "O som se reparte como pão", "Nada sobra e nada falta no som", "Cada timbre achou a sua cadeira"],
};

export const LIGHTS: Record<Level, string[]> = {
  low: ["e a luz fica baixa", "com a sombra à mesa", "e o brilho é por dentro", "sob um céu de tinta", "à luz de uma vela só", "e a noite encosta o rosto", "com as cortinas fechadas", "à beira do escuro", "e o breu tem textura", "com um abajur no corredor", "e a luz prefere os cantos", "sob a lua minguante"],
  mid: ["e a luz entra de lado", "em fim de tarde", "e a luz vem sem pressa", "com sol entre as folhas", "em cor de chá", "com a tarde pela metade", "e o sol passa pela persiana", "em luz de varanda", "com brilho de cobre antigo", "e a claridade pede licença", "sob um céu de damasco", "entre o sol e a sombra"],
  high: ["e a luz entra sem pedir", "com o dia todo aceso", "e quase tudo reluz", "sob um sol de cal", "e até a sombra é clara", "com as janelas escancaradas", "e o branco quase canta", "com o verão na soleira", "e o sol bate nos talheres", "sob um céu sem nuvem", "e o brilho chega primeiro", "com luz até nas gavetas"],
};

export const GESTURES: Record<Gesture, string[]> = {
  floating: ["Não há relógio aqui, só respiração.", "O tempo afrouxa e você cabe inteiro nele.", "A música paira, sem tocar o chão.", "Tudo gira devagar, como poeira na luz.", "A música boia de olhos fechados.", "O ritmo se desfaz como açúcar na água.", "Nada cai: tudo desce devagar.", "O compasso virou névoa e ninguém reclamou.", "A canção flutua um palmo acima da cama.", "O tempo perdeu os ponteiros no caminho.", "Ela passa como nuvem, mudando de forma.", "A hora derrete na boca."],
  wide: ["O silêncio também toca aqui.", "Ela recua para depois tomar a sala.", "Entre o sussurro e o grito há uma escada.", "A música prende o ar e depois transborda.", "Um sussurro e um temporal cabem na mesma canção.", "A música cresce até encostar no teto.", "Ela abaixa a voz para você chegar perto.", "O volume sobe como maré de lua cheia.", "Entre um pico e outro, há um vale para deitar.", "Ela apaga a sala inteira e acende de uma vez.", "A canção respira fundo antes de cada salto.", "O vazio entre as notas também empurra."],
  running: ["O corpo entende antes da cabeça.", "Quem fica parado também está dançando.", "Há cavalos soltos debaixo do ritmo.", "O pulso corre com os cabelos ao vento.", "O ritmo desce a ladeira sem as mãos no guidão.", "A batida chega antes do pensamento.", "A música corre e ainda olha para trás.", "O compasso acende como fósforos em fila.", "O ritmo pula os degraus de dois em dois.", "Nada aqui sabe ficar sentado.", "O coração pega carona na batida.", "Os pés respondem antes da pergunta."],
  walking: ["O passo é firme, sem alarde.", "A música anda ao seu lado na calçada.", "O ritmo balança como rede na varanda.", "Cada volta traz você mais para perto.", "O ritmo tem passo de quem conhece a rua.", "A batida caminha com as mãos nos bolsos.", "Ela vai e volta como cadeira de balanço.", "O compasso acerta o passo com o seu.", "A música dobra a esquina sem se apressar.", "O ritmo rega as plantas e segue adiante.", "Cada compasso deixa uma pegada morna.", "O balanço é pequeno e não larga o corpo."],
  resting: ["Fique mais um pouco; ela não tem pressa.", "O gesto é pequeno e chega longe.", "A música dorme com um olho aberto.", "O som se deita e o quarto escuta.", "A canção se senta no chão da sala.", "O ritmo cochila com a cabeça no seu ombro.", "Ela fala baixo para não acordar a casa.", "O som puxa a coberta até o queixo.", "Quase nada se move, e tudo está vivo.", "A batida é lenta como mel no inverno.", "A música acende um abajur e espera.", "O compasso pinga, gota por gota."],
};

export const TEXTURES: Record<Level, string[]> = {
  low: ["A superfície é lisa como pedra de rio.", "O som escorre sem encontrar quina.", "Tudo aqui foi polido pela água.", "A música tem pele de pêssego.", "Nada arranha: o som passa como seda.", "O timbre tem a maciez do talco.", "Ela desliza como barco em água parada.", "O som é redondo e cabe na palma.", "A canção foi passada a ferro com cuidado.", "O timbre derrete antes de tocar a língua."],
  mid: ["A textura é de linho, nem lisa nem áspera.", "O som tem a trama do algodão cru.", "Há um grão fino, como areia no lençol.", "A música tem veios, como madeira antiga.", "O timbre guarda marcas de dedo.", "O som tem a aspereza boa da casca do pão.", "Dá para sentir a costura por dentro.", "A superfície tem relevo de papel antigo.", "O som é barro alisado à mão.", "Há uma poeira dourada entre as notas."],
  high: ["O som tem farpas, e elas brilham.", "A música arranha como casca de árvore.", "Há ferrugem bonita nas dobras do som.", "O timbre raspa e deixa faísca.", "O som chega com terra debaixo das unhas.", "Há estática no ar, como antes do temporal.", "A canção tem dentes e sabe sorrir.", "O ruído aqui é tempero.", "O som queima nas bordas, feito papel.", "A pele da música está toda arrepiada."],
};

export const MODES: Record<"maior" | "menor", string[]> = {
  maior: ["Os acordes têm sol na nuca.", "A harmonia sorri de canto de boca.", "Cada acorde volta contente para casa.", "Os acordes sobem a escada cantando.", "A harmonia põe flores na mesa.", "A harmonia veste roupa clara.", "Os acordes deixam a porta encostada.", "A harmonia abre a porta com o pé."],
  menor: ["A harmonia leva um guarda-chuva fechado.", "Os acordes olham pela janela molhada.", "A harmonia sabe o nome da saudade.", "Cada acorde guarda uma carta não enviada.", "Os acordes descem a escada no escuro.", "A harmonia tem olhos de quem não dormiu.", "O acorde demora na porta antes de sair.", "A harmonia veste azul por dentro."],
};

export const COLORS: Record<Temperature, string[]> = {
  warm: ["Há brasa guardada nesses tons.", "Os tons quentes pedem proximidade.", "Essas cores têm febre mansa.", "A capa arde baixo, como forno de pão.", "A capa tem o calor de uma parede ao sol.", "Esses tons levam o fim da tarde no bolso.", "A cor chega perto antes da palavra.", "Há canela e cobre nesses tons.", "A capa acende a sala sem tocar no interruptor.", "Essas cores têm o rosto perto do fogo.", "Um fogo baixo mora debaixo dessas cores.", "A tinta da capa ainda parece morna."],
  cool: ["Os tons frios abrem distância, e nela cabe ar.", "Há água nessas cores, funda e quieta.", "Essas cores respiram embaixo d’água.", "A capa guarda o frio bonito do amanhecer.", "A capa tem a calma de um rio à noite.", "Esses tons chegam com cheiro de chuva.", "A cor recua um palmo e abre espaço.", "Há sombra de árvore nessas cores.", "A capa guarda um inverno gentil.", "Essas cores foram lavadas em água de mina.", "Os tons frios falam baixo, de longe.", "A tinta da capa parece nunca ter secado."],
  neutral: ["São tons de quem prefere sugerir.", "A cor quase some, e o que fica é presença.", "Essas cores falam em voz de fumaça.", "A capa guarda a cor debaixo da língua.", "A capa fala por dobras, não por cores.", "Esses tons têm a calma do papel antigo.", "A cor chega como notícia de longe.", "Há neblina entre uma cor e outra.", "Essas cores guardam silêncio de museu.", "A capa mostra pouco e esconde bem.", "Os tons se apagam para a forma falar.", "A tinta da capa lembra pedra molhada."],
};

export const SHADES: Record<Level, string[]> = {
  low: ["A capa é quase noite, com uma fresta acesa.", "O escuro da capa tem muitas camadas.", "As cores da capa dormem de luz apagada.", "Há mais sombra que tinta nessa capa.", "A capa só mostra o brilho a quem chega perto.", "Esses tons surgem quando o olho se acostuma.", "A capa tem a cor de um quintal sem lua.", "As cores dessa capa preferem os cantos.", "A tinta da capa tem o peso da noite.", "Os tons da capa pedem que você se aproxime."],
  mid: ["As cores ficam entre o dia e a noite.", "A capa tem a luz de uma sala às cinco.", "Esses tons dividem o claro e o escuro em paz.", "A cor da capa não levanta a voz.", "A capa deixa a luz entrar pela metade.", "Essas cores são prato cheio, sem transbordar.", "A capa tem a claridade de um dia nublado.", "Esses tons param no meio da escada.", "As cores da capa sabem esperar.", "A tinta da capa descansa na meia-luz."],
  high: ["A capa é clara como lençol no varal.", "Essas cores foram deixadas ao sol.", "A luz da capa chega antes da forma.", "Há muito branco respirando nessa capa.", "Esses tons acordam cedo.", "A capa tem cor de janela aberta.", "As cores da capa têm cheiro de roupa limpa.", "A capa acende antes de ser olhada.", "Esses tons fazem o dia parecer maior.", "A tinta da capa secou ao meio-dia."],
};

export const TRIOS: Record<Bondage, string[]> = {
  convergence: ["As três falam a mesma língua.", "As três bebem da mesma fonte.", "Três velas, uma só chama.", "As três nasceram na mesma estação.", "Você pediu a mesma coisa de três jeitos.", "Três vozes dividem um só fôlego.", "As três dividem a sombra da mesma árvore.", "As três acenderam a mesma lamparina.", "As três cabem na mesma mala.", "Três janelas dão para o mesmo pátio.", "As três usam o mesmo perfume.", "Três rios chegam juntos à mesma foz.", "As três guardam a mesma chave.", "As três reconhecem o cheiro da mesma casa.", "Três fios fazem uma trança só.", "As três riem da mesma lembrança."],
  passage: ["As três são cômodos da mesma casa.", "Entre uma canção e outra existe uma ponte.", "As três se passam uma lanterna acesa.", "Três margens dividem o mesmo rio.", "Uma canção deixa a porta aberta para a outra.", "As três seguem o mesmo cometa.", "As três são degraus da mesma escada.", "Cada canção entrega um recado à seguinte.", "As três viajam no mesmo trem.", "Três estações cabem no mesmo bilhete.", "As três são capítulos fora de ordem.", "As três se olham de janelas vizinhas.", "Três vizinhas conversam por cima do muro.", "As três trocam de casaco no caminho.", "Cada uma guarda um pedaço do mesmo mapa.", "As três se revezam no mesmo guarda-chuva."],
  contrast: ["As três discordam, e é aí que a aura acende.", "Três climas moram sob a sua pele.", "Do atrito entre as três nasce a cor.", "Três bússolas apontam para nortes diferentes.", "Sal, fogo e seda dividem a mesma mesa.", "As três se estranham como luas rivais.", "As três vêm de cidades que não se conhecem.", "Três temperos brigam e a panela agradece.", "As três puxam a toalha para lados diferentes.", "Três estações caíram no mesmo dia.", "As três discordam até do silêncio.", "Três espelhos mostram três rostos seus.", "As três abrem portas para ruas diferentes.", "Três fogos queimam em cores distintas.", "As três falam juntas, e você entende.", "Três ventos disputam a mesma vela."],
};

export const TRIO_HUES: Record<Bondage, string[]> = {
  convergence: ["As três capas beberam da mesma tinta.", "As cores das três se reconhecem na rua.", "Os tons das três cabem na mesma caixa de lápis.", "As três capas parecem irmãs na fotografia.", "Uma só cor passeia pelas três capas.", "As três capas desbotaram sob o mesmo sol.", "Os tons das três se dão as mãos.", "As três capas têm a luz da mesma sala.", "As cores das três dormem no mesmo quarto.", "Um só pincel visitou as três capas.", "As três capas são folhas do mesmo livro.", "As cores das três se cumprimentam de longe.", "Os tons das três vieram do mesmo jardim.", "As três capas vestem a mesma estampa.", "Uma cor só responde pelas três.", "As cores das três cabem numa concha."],
  passage: ["As três capas formam um degradê sem pressa.", "A cor de uma escorre até a capa da outra.", "As três capas são horas do mesmo dia.", "Os tons das três mudam como céu de tarde.", "As cores das três conversam de longe.", "Cada capa empresta uma cor à seguinte.", "As três capas cabem na mesma parede.", "Os tons das três trocam de lugar em silêncio.", "As cores das três fazem fila na janela.", "Uma capa termina onde a outra clareia.", "Os tons das três se emendam como colcha.", "As três capas dividem uma cor, não o humor.", "A cor caminha devagar de uma capa à outra.", "As três capas são vizinhas de prateleira.", "As cores das três se revezam na luz.", "Cada capa guarda um canto da mesma paisagem."],
  contrast: ["As três capas disputam a mesma parede.", "As cores das três discordam em voz alta.", "Cada capa puxa a luz para um lado.", "Os tons das três vêm de climas diferentes.", "As três capas não combinam, e por isso acendem.", "As cores das três se empurram e abrem espaço.", "Três capas, três estações do ano.", "Os tons das três brigam bonito.", "Três capas apontam para céus diferentes.", "As cores das três não dormem no mesmo quarto.", "As cores das três puxam conversa e discutem.", "As três capas olham para lados opostos.", "Os tons das três se recusam a posar juntos.", "Cada capa tem o seu próprio sol.", "As cores das três rendem um bom desacordo.", "As três capas fazem barulho na estante."],
};

export const ARCS: Record<"light" | "motion" | "weight", Record<Direction, string[]>> = {
  light: {
    up: ["O caminho vai da sombra à claridade.", "Começa no porão e termina no telhado.", "Cada uma abre um pouco mais a cortina.", "A primeira tateia; a última acha a janela.", "Vai clareando, como quarto de manhã cedo.", "Entra pela sombra e sai pelo jardim.", "O breu do início aprende a brilhar.", "A noite do começo amanhece no final."],
    down: ["O caminho vai da claridade à sombra.", "Começa ao sol e termina à luz de velas.", "Cada uma fecha um pouco mais a cortina.", "A primeira ofusca; a última apaga o abajur.", "Vai escurecendo, como rua depois da feira.", "Entra pelo jardim e sai pela adega.", "O brilho do início aprende a cochichar.", "A tarde do começo anoitece no final."],
  },
  motion: {
    up: ["Começa em repouso e termina em movimento.", "O que era passo vira corrida.", "De uma para a outra, o passo aperta.", "A primeira boceja; a última dança.", "Sai da rede e acaba na ladeira.", "O balanço do começo vira galope.", "Vai pegando vento, como vela aberta.", "Chega devagar e sai correndo."],
    down: ["Começa em movimento e termina em repouso.", "O que era corrida vira rede.", "De uma para a outra, o passo afrouxa.", "A primeira dança; a última adormece.", "Sai da ladeira e acaba na varanda.", "O galope do começo vira balanço.", "Vai perdendo vento, como vela recolhida.", "Chega correndo e fica para o café."],
  },
  weight: {
    up: ["Desce aos poucos, até encontrar chão.", "De uma para a outra, a âncora afunda mais.", "Começa pluma e termina pedra.", "Vai ganhando corpo, como massa que cresce.", "Sai das nuvens e pousa no quintal.", "De uma para a outra, o chão fica mais perto.", "A primeira paira; a última finca o pé.", "O ar do começo vira terra no final."],
    down: ["Vai perdendo peso, até flutuar.", "De uma para a outra, sobra mais céu.", "Começa pedra e termina pluma.", "Vai soltando lastro, como balão.", "Sai do quintal e pousa nas nuvens.", "De uma para a outra, o chão fica mais longe.", "A primeira finca o pé; a última paira.", "A terra do começo vira ar no final."],
  },
};

export const PAIR_NOUNS: Record<Bondage, string[]> = {
  convergence: ["Espelho", "Eco", "Laço", "Aliança", "Pacto", "Abraço", "Confluência", "Uníssono", "Nascente", "Duas Velas", "Trança", "Enlace", "Reencontro", "Costura", "Colar", "Afluente", "Rima", "Dueto", "Encaixe", "Novelo", "Anel", "Bordado", "Coro", "Cardume", "Berço", "Rosário", "Cumplicidade", "Irmandade", "Foz", "Simetria"],
  passage: ["Ponte", "Travessia", "Fresta", "Soleira", "Estreito", "Vereda", "Véspera", "Bússola", "Janela", "Esquina", "Carta", "Escada", "Corredor", "Varanda", "Istmo", "Balsa", "Trilho", "Limiar", "Passarela", "Estuário", "Umbral", "Ladeira", "Cais", "Bilhete", "Atalho", "Correio", "Desvio", "Crepúsculo", "Trapiche", "Estação"],
  contrast: ["Ímã", "Duelo", "Nó", "Fenda", "Tango", "Colisão", "Maremoto", "Esgrima", "Dois Nortes", "Contraluz", "Vertigem", "Dilema", "Faísca", "Atrito", "Revanche", "Encruzilhada", "Avesso", "Choque", "Gume", "Tempestade", "Contraponto", "Rivalidade", "Paradoxo", "Motim", "Fronteira", "Xadrez", "Espanto", "Antítese", "Estopim", "Eclipse"],
};

export const PAIR_EPITHETS: Record<Aspect | "color", string[]> = {
  light: ["entre Luzes", "de Lamparina", "ao Crepúsculo", "de Aurora", "na Penumbra", "de Prata", "ao Luar", "de Fogo-Fátuo", "de Vaga-lumes", "de Vela Acesa", "de Farol", "de Lanterna", "de Meia-Luz", "de Estrela", "sob a Lua", "de Lampião", "contra a Luz", "de Relâmpago", "de Alvorada", "de Clarão"],
  motion: ["a Dois Passos", "de Correnteza", "em Compasso", "de Vento Alto", "na Dança", "sem Relógio", "em Espiral", "de Maré Cheia", "de Ciranda", "em Marcha Lenta", "de Roda-gigante", "de Passagem", "em Disparada", "de Balanço", "a Galope", "de Carrossel", "em Voo Raso", "de Redemoinho", "sem Destino", "de Bolero"],
  weight: ["de Pedra e Ar", "de Terra Firme", "de Raiz", "de Mar Fundo", "de Chumbo", "de Basalto", "sem Gravidade", "de Tronco", "de Rocha", "de Maré Baixa", "de Chão Batido", "de Âncora", "de Ferro", "de Pluma", "em Queda Livre", "de Carvalho", "de Balança", "de Granito", "de Argila Crua", "de Lastro"],
  grain: ["de Seda", "de Areia Fina", "de Linha Rubra", "de Estopa", "à Flor da Pele", "de Veludo Cru", "de Renda", "de Casca", "de Cetim", "de Lã", "de Juta", "de Cordel", "de Couro Cru", "de Pétala", "de Camurça", "de Palha", "de Algodão Cru", "de Crochê", "de Cortiça", "de Barbante"],
  harmony: ["a Duas Vozes", "de Sino", "em Segunda Voz", "de Cordas", "sem Palavras", "em Contracanto", "em Surdina", "de Assobio", "de Refrão", "de Cantiga", "de Flauta", "de Violas", "de Coral", "de Serenata", "de Realejo", "de Madrigal", "de Modinha", "de Acalanto", "em Sussurro", "de Toada"],
  color: ["de Tinta Viva", "de Aquarela", "de Vitral", "de Pigmento", "em Sépia", "de Guache", "de Azulejo", "de Esmalte", "de Nanquim", "de Têmpera", "de Mosaico", "de Giz", "de Verniz", "em Degradê", "de Serigrafia", "de Cianotipia", "de Afresco", "de Retalhos", "de Gravura", "de Papel Crepom", "de Pastel", "de Lacre", "de Papel Machê", "de Estêncil", "de Litografia", "de Colagem", "de Tinta Fresca", "de Cartaz", "de Álbum", "de Tapeçaria"],
};

export const NEAR: Record<Aspect, string[]> = {
  light: ["As duas se acendem na mesma hora.", "Uma só lâmpada clareia as duas.", "As duas enxergam com a mesma luz.", "A mesma janela banha as duas.", "As duas deixam acesa a mesma lamparina.", "O mesmo sol passa pela persiana das duas.", "O brilho de uma cabe no olho da outra.", "As duas acordam com a mesma claridade.", "A mesma hora do dia mora nas duas.", "As duas escolhem o mesmo canto da janela.", "As duas usam a mesma luz para se ver.", "As duas fazem sombra para o mesmo lado."],
  motion: ["As duas respiram no mesmo passo.", "O passo de uma cabe no da outra.", "As duas balançam na mesma rede.", "Uma só ampulheta conta o tempo das duas.", "As duas atravessam a rua juntas.", "O relógio das duas adianta igual.", "As duas dobram a esquina ao mesmo tempo.", "O mesmo vento empurra as duas.", "As duas sobem a escada no mesmo fôlego.", "O pulso de uma acerta o relógio da outra.", "As duas dançam sem pisar no pé.", "O compasso das duas cabe numa rede só."],
  weight: ["As duas pisam a terra com o mesmo peso.", "As raízes das duas têm o mesmo tamanho.", "O mesmo chão segura as duas.", "As duas afundam os pés na mesma areia.", "As duas deixam a mesma pegada na areia.", "A balança não escolhe entre as duas.", "As duas carregam a mesma pedra no bolso.", "O assoalho range igual para as duas.", "As duas se apoiam na mesma árvore.", "A mesma gravidade chama as duas.", "As duas pousam com a mesma delicadeza.", "O barco não pende para nenhuma das duas."],
  grain: ["As duas têm a mesma pele.", "As duas foram tecidas com o mesmo fio.", "O toque de uma lembra o da outra.", "As duas vestem o mesmo linho.", "As duas saíram do mesmo tear.", "A mão passa de uma à outra sem perceber.", "As duas têm a mesma casca e o mesmo miolo.", "As duas foram lixadas pelo mesmo mar.", "O avesso de uma é igual ao da outra.", "As duas têm poeira da mesma estrada.", "A pele de uma arrepia a da outra.", "As duas nasceram do mesmo barro."],
  harmony: ["Uma termina a frase que a outra começa.", "As duas sonham no mesmo tom.", "As duas nasceram sob a mesma nota.", "As duas cantam do mesmo lado do rio.", "As duas cantam em casas vizinhas.", "A melodia de uma cabe nos acordes da outra.", "As duas afinam pelo mesmo assobio.", "Uma assobia, e a outra sabe a letra.", "As duas descansam no mesmo acorde.", "O refrão de uma visita o da outra.", "As duas choram e riem na mesma escala.", "As duas ouviram a mesma cantiga de ninar."],
};

const NEIGHBORS = ["As duas falam línguas vizinhas e se entendem.", "Uma pergunta em um tom; a outra responde em outro.", "Falta uma nota entre as duas, e ela puxa.", "As duas partem da mesma praça para lados opostos.", "Uma canta na sala; a outra, no quintal.", "O acorde de uma deixa o da outra curioso.", "Uma resolve o que a outra deixou no ar.", "As duas soletram a saudade de outro jeito.", "Uma afina pelo vento; a outra, pela pedra.", "Há um degrau entre as duas, e a melodia tropeça."];

export const APART: Record<Aspect, { rising: string[]; falling: string[] }> = {
  light: {
    rising: ["A primeira traz a sombra; a segunda, o fósforo.", "A primeira é véspera; a segunda, manhã.", "Da penumbra de uma nasce o dia da outra.", "A primeira tateia; a segunda acha o interruptor.", "A primeira mora no porão; a segunda, no telhado.", "A primeira é brasa coberta; a segunda, clarão.", "A primeira é lua nova; a segunda, sol de praia.", "A primeira cochicha; a segunda abre a janela."],
    falling: ["A primeira é meio-dia; a segunda fecha as cortinas.", "A primeira acende o sol; a segunda guarda a noite.", "A luz de uma procura a sombra da outra.", "A primeira abre a janela; a segunda, a adega.", "A primeira mora no telhado; a segunda, no porão.", "A primeira é clarão; a segunda, brasa coberta.", "A primeira é sol de praia; a segunda, lua nova.", "A primeira deslumbra; a segunda descansa os olhos."],
  },
  motion: {
    rising: ["A primeira espera na porta; a segunda chega correndo.", "A primeira é margem; a segunda, correnteza.", "O repouso de uma dá impulso à outra.", "A primeira boceja; a segunda já calçou os sapatos.", "A primeira é rede; a segunda, ladeira.", "A primeira conta os passos; a segunda pula degraus.", "A primeira é lago; a segunda, cachoeira.", "A primeira pede um café; a segunda já saiu."],
    falling: ["A primeira corre; a segunda estende a rede.", "A primeira é vento; a segunda, janela aberta.", "A pressa de uma adormece no colo da outra.", "A primeira já saiu; a segunda pede mais um café.", "A primeira é ladeira; a segunda, rede.", "A primeira pula degraus; a segunda conta os passos.", "A primeira é cachoeira; a segunda, lago.", "A primeira chega suada; a segunda abana o leque."],
  },
  weight: {
    rising: ["A primeira é vela; a segunda, âncora.", "A primeira olha o céu; a segunda puxa para a terra.", "Entre pluma e pedra, as duas acham equilíbrio.", "A primeira é pipa; a segunda, a mão que segura.", "A primeira é espuma; a segunda, fundo do mar.", "A primeira flutua; a segunda finca o pé.", "A primeira é folha; a segunda, tronco.", "A primeira sopra; a segunda sustenta."],
    falling: ["A primeira é âncora; a segunda, vela.", "A primeira tem raiz; a segunda, asa.", "Entre pedra e pluma, as duas acham equilíbrio.", "A primeira segura a linha; a segunda é a pipa.", "A primeira é fundo do mar; a segunda, espuma.", "A primeira finca o pé; a segunda flutua.", "A primeira é tronco; a segunda, folha.", "A primeira sustenta; a segunda sopra."],
  },
  grain: {
    rising: ["A primeira é seda; a segunda arranha.", "A primeira é água parada; a segunda, areia.", "A aspereza de uma afina a outra.", "A primeira é pétala; a segunda, espinho.", "A primeira desliza; a segunda deixa marca.", "A primeira é vidro; a segunda, lixa.", "A primeira é leite; a segunda, café com borra.", "A primeira alisa; a segunda despenteia."],
    falling: ["A primeira arranha; a segunda é seda.", "A primeira é areia; a segunda, água parada.", "Lixa e veludo dividem a mesma mão.", "A primeira é espinho; a segunda, pétala.", "A primeira deixa marca; a segunda desliza.", "A primeira é lixa; a segunda, vidro.", "A primeira é café com borra; a segunda, leite.", "A primeira despenteia; a segunda alisa."],
  },
  harmony: { rising: NEIGHBORS, falling: NEIGHBORS },
};

export const HUES: Record<"near" | "warmth" | "lightness", string[]> = {
  near: ["As duas capas dividem a mesma tinta.", "As cores das duas se reconhecem de longe.", "Os tons das duas se deitam lado a lado.", "As duas cores beberam da mesma água.", "As duas capas pegaram o mesmo sol.", "Uma só aquarela molhou as duas capas.", "As cores das duas cabem no mesmo lápis.", "As duas capas parecem vizinhas de parede.", "A tinta de uma secou na capa da outra.", "As cores das duas falam no mesmo volume.", "As duas capas se confundem de longe.", "Os tons de uma completam os da outra."],
  warmth: ["Uma capa arde; a outra refresca.", "Brasa e água dividem a mesma moldura.", "Uma cor chama; a outra recua.", "Uma capa é forno; a outra, riacho.", "A cor de uma aquece as mãos da outra.", "Uma capa tem febre; a outra, água fresca.", "Os tons de uma pedem sombra; os da outra, sol.", "Uma cor é pimenta; a outra, hortelã.", "As duas capas vivem em climas diferentes.", "A tinta de uma ferve; a da outra repousa.", "Uma capa é janeiro; a outra, julho.", "O quente e o frio das cores se dão as mãos."],
  lightness: ["Uma capa é noite; a outra, manhã.", "A cor escura de uma dá contorno à outra.", "Uma cor acende onde a outra se apaga.", "Uma capa fecha os olhos; a outra abre.", "O claro de uma desenha a cor da outra.", "Uma capa é giz; a outra, quadro-negro.", "A cor de uma é sombra; a da outra, lençol ao sol.", "Uma capa é sótão; a outra, varanda.", "Os tons de uma cochicham; os da outra acenam.", "Uma capa guarda a luz; a outra distribui.", "Uma cor é lua; a outra, lâmpada.", "As duas capas repartem o claro e o escuro."],
};

export const VOWS: Record<Bondage, string[]> = {
  convergence: ["Juntas, formam uma chama sem vento.", "Onde uma para, a outra continua.", "O laço é fino e aguenta o mar.", "O reconhecimento veio antes do nome.", "Duas portas dão para o mesmo quintal.", "Há um silêncio que só as duas conhecem.", "Encostadas, as duas viram casa.", "Uma sombra só acompanha as duas.", "Uma faz lembrar da outra.", "As duas cabem na mesma xícara.", "Ninguém sabe qual chegou primeiro.", "Uma guarda a chave da outra.", "O abraço já estava pronto.", "Duas gotas, o mesmo orvalho.", "As duas assinam a mesma carta.", "O espelho não sabe quem é quem.", "Nenhuma precisa explicar a piada.", "As duas riem antes do fim da história.", "O mesmo rio corre no quintal das duas.", "Se uma apaga, a outra protege a chama."],
  passage: ["Entre as duas há uma ponte, e ela balança.", "Cada uma guarda metade do mapa.", "As duas se encontram no meio do caminho.", "Uma abre a porta; a outra acende a casa.", "Há uma carta indo e voltando entre as duas.", "O espaço entre as duas também é lugar.", "Uma deixa pegadas; a outra as lê.", "As duas dividem a mesma margem do sonho.", "Uma estende a mão; a outra, o guarda-chuva.", "O caminho entre as duas já tem trilha.", "Uma pergunta; a outra muda de assunto.", "As duas trocam de lugar sem avisar.", "Entre uma e outra, cabe um café.", "Uma chega quando a outra põe a mesa.", "As duas se visitam em dias de chuva.", "Uma desenha a porta; a outra gira a maçaneta.", "As duas demoram a se despedir no portão.", "O fio entre as duas estica e não rompe.", "Uma lê o começo; a outra, o fim do livro.", "As duas esperam o mesmo barco."],
  contrast: ["É dessa distância que vem a faísca.", "O ímã funciona porque os polos discordam.", "Nenhuma cede, e a dança começa aí.", "O atrito entre as duas aquece a sala.", "O desencontro também sabe abraçar.", "Entre as duas cabe uma tempestade bonita.", "A diferença é o nó que as amarra.", "Separadas, são ilhas; juntas, arquipélago.", "As duas se provocam de longe, sorrindo.", "O fósforo precisa da lixa.", "As duas discordam com os olhos brilhando.", "Quanto mais puxam, mais firme fica o nó.", "Da briga das duas sai um arco-íris torto.", "Uma diz sim; a outra, quero ver.", "O limão e o mel fizeram as pazes.", "As duas dormem em lados opostos da cama.", "Nenhuma pede desculpa, e está tudo bem.", "O choque das duas acende a rua inteira.", "As duas se medem como gatos no telhado.", "Uma é a pergunta que a outra evita."],
};

const LINKS = new Set(
  "que com sem por para pela pelo pelas pelos uma umas uns nas nos dos das aos entre sobre sob ate quem onde quando como feito mais menos muito muita pouco tao tanto nao nem mas seu sua seus suas voce voces ela ele elas eles isso esta este esse essa esses essas nessa nesse nessas nesses dessa dessas desse desses aqui ali tudo todo toda nada ninguem alguem algo alguma cada outro outra mesmo mesma duas dois tres ainda tambem sempre depois antes dentro fora cima lado lados tem ter tenha sao foi estao fica ficou faz fez vai vem veio chega chegou chegam deixa deixou deixam parece parecem guarda guardam cabe cabem quase bem melhor capa capas cor cores tom tons som musica cancao canta cantam ritmo numa num".split(" "),
);
const KIN: [RegExp, string][] = [
  [/^fog/, "fogo"],
  [/^(a?noit|meianoite)/, "noite"],
  [/^(a?manh)/, "manha"],
  [/^(luz|lumin|reluz)/, "luz"],
  [/^(acen[dt]|aces)/, "acender"],
  [/^(clar)/, "claro"],
  [/^(escur|breu)/, "escuro"],
  [/^(flor|flore)/, "flor"],
  [/^(chuv|chov)/, "chuva"],
];

const known = new Map<string, string[]>();

export function rootsOf(text: string): string[] {
  const saved = known.get(text);
  if (saved) return saved;
  const words = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z]+/g) ?? [];
  const roots = words.filter((word) => word.length > 2 && !LINKS.has(word)).map((word) => KIN.find(([pattern]) => pattern.test(word))?.[1] ?? word);
  known.set(text, roots);
  return roots;
}

const akin = (a: string, b: string) => {
  const size = Math.min(4, a.length, b.length);
  return a.slice(0, size) === b.slice(0, size) && (size > 3 || Math.abs(a.length - b.length) < 3);
};

export const echoes = (a: string, b: string): boolean => rootsOf(a).some((left) => rootsOf(b).some((right) => akin(left, right)));

export const overlaps = (noun: string, epithet: string): boolean => echoes(noun, epithet) || KINDRED.some((group) => group.includes(noun) && group.includes(epithet));
