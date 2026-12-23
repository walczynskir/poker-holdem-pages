/* Games Chest introduction. Each entry follows the language order below. */
(() => {
  const script = document.currentScript;
  const languages = ['pl', 'en', 'de', 'es', 'fr', 'it', 'uk', 'ar', 'hi', 'zh-Hans'];
  const labels = [
    'Wprowadzenie do gry|Nie wyświetlaj więcej|Zamknij|Nie udało się zapisać ustawienia.|W Ustawieniach znajdziesz opcje gry i możesz ponownie otworzyć to wprowadzenie. Pełne zasady są pod „?”.',
    'Game introduction|Don’t show again|Close|Could not save your preference.|Open Settings for game options or to see this introduction again. Use “?” for the full rules.',
    'Einführung ins Spiel|Nicht mehr anzeigen|Schließen|Die Einstellung konnte nicht gespeichert werden.|In den Einstellungen findest du Spieloptionen und kannst diese Einführung erneut öffnen. Die vollständigen Regeln findest du unter „?“. ',
    'Introducción al juego|No volver a mostrar|Cerrar|No se pudo guardar la preferencia.|En Ajustes puedes cambiar las opciones y volver a abrir esta introducción. Pulsa «?» para consultar las reglas completas.',
    'Introduction au jeu|Ne plus afficher|Fermer|Impossible d’enregistrer ce réglage.|Les réglages permettent de modifier les options et de rouvrir cette introduction. Les règles complètes se trouvent sous « ? ».',
    'Introduzione al gioco|Non mostrare più|Chiudi|Impossibile salvare la preferenza.|Nelle Impostazioni puoi cambiare le opzioni e riaprire questa introduzione. Tocca «?» per leggere le regole complete.',
    'Вступ до гри|Більше не показувати|Закрити|Не вдалося зберегти налаштування.|У налаштуваннях можна змінити параметри гри й знову відкрити цей вступ. Повні правила доступні за кнопкою «?».',
    'مقدمة اللعبة|لا تعرض هذا مجددًا|إغلاق|تعذّر حفظ التفضيل.|يمكنك تغيير خيارات اللعبة وإعادة فتح هذه المقدمة من الإعدادات. اضغط على «؟» لقراءة القواعد الكاملة.',
    'खेल का परिचय|फिर न दिखाएँ|बंद करें|सेटिंग सहेजी नहीं जा सकी।|सेटिंग में खेल के विकल्प बदलें या यह परिचय फिर खोलें। पूरे नियम «?» में मिलेंगे।',
    '游戏入门|不再显示|关闭|无法保存此设置。|在设置中可以调整游戏选项或重新打开本介绍。点击“？”查看完整规则。'
  ];
  const instructions = {
    sudoku: [
      'Wybierz łamigłówkę przez „+”. Dotknij pustego pola, a potem cyfry. Uzupełnij planszę tak, aby cyfry od 1 do 9 wystąpiły raz w każdym wierszu, kolumnie i kwadracie 3 × 3.',
      'Choose a puzzle with “+”. Tap an empty square, then a number. Use each number from 1 to 9 once in every row, column and 3 × 3 box.',
      'Wähle mit „+“ ein Rätsel. Tippe auf ein leeres Feld und dann auf eine Zahl. Jede Zahl von 1 bis 9 muss in jeder Zeile, Spalte und jedem 3 × 3-Block genau einmal vorkommen.',
      'Elige un sudoku con «+». Toca una casilla vacía y luego un número. Cada número del 1 al 9 debe aparecer una vez por fila, columna y bloque de 3 × 3.',
      'Choisissez une grille avec « + ». Touchez une case vide, puis un chiffre. Chaque chiffre de 1 à 9 doit figurer une fois par ligne, colonne et bloc de 3 × 3.',
      'Scegli un sudoku con «+». Tocca una casella vuota e poi una cifra. Usa ogni cifra da 1 a 9 una volta in ogni riga, colonna e riquadro 3 × 3.',
      'Виберіть головоломку кнопкою «+». Торкніться порожньої клітинки, а потім цифри. Кожна цифра від 1 до 9 має зустрічатися один раз у кожному рядку, стовпці й блоці 3 × 3.',
      'اختر لغزًا بالضغط على «+». اضغط على خانة فارغة ثم اختر رقمًا. استخدم كل رقم من 1 إلى 9 مرة واحدة في كل صف وعمود ومربع 3 × 3.',
      '«+» से पहेली चुनें। किसी खाली खाने पर टैप करें, फिर अंक चुनें। हर पंक्ति, स्तंभ और 3 × 3 के खंड में 1 से 9 तक के अंक एक-एक बार रखें।',
      '点击“+”选择谜题。先点空格，再选数字。每行、每列和每个 3 × 3 宫内，1 到 9 各出现一次。'
    ],
    domino: [
      'Naciśnij „+”, aby zacząć grę. Wybierz kostkę i dołóż ją do końca z taką samą liczbą oczek. Gdy nie masz pasującej kostki, dobierz ją. Staraj się opróżnić rękę.',
      'Press “+” to start. Choose a tile and match its pips to an open end. Draw when no tile fits. Try to empty your hand.',
      'Starte mit „+“. Wähle einen Stein und lege ihn an ein offenes Ende mit derselben Augenzahl. Ziehe einen Stein, wenn keiner passt. Versuche, alle deine Steine abzulegen.',
      'Pulsa «+» para empezar. Elige una ficha y colócala en un extremo con el mismo número de puntos. Roba si no tienes ninguna ficha que encaje. Intenta quedarte sin fichas.',
      'Lancez une partie avec « + ». Choisissez un domino et posez-le à une extrémité portant le même nombre de points. Piochez si vous ne pouvez pas jouer. Essayez de poser tous vos dominos.',
      'Premi «+» per iniziare. Scegli una tessera e accostala a un’estremità con lo stesso numero di punti. Pesca quando nessuna tessera va bene. Cerca di finire le tessere.',
      'Натисніть «+», щоб почати. Виберіть кісточку й додайте її до краю з такою самою кількістю крапок. Якщо відповідної кісточки немає, доберіть. Намагайтеся викласти всі свої кісточки.',
      'اضغط على «+» للبدء. اختر قطعة وضعها عند طرف مفتوح يحمل العدد نفسه من النقاط. اسحب قطعة إذا لم تجد ما يناسب. حاول لعب كل قطعك.',
      'खेल शुरू करने के लिए «+» दबाएँ। एक गोटी चुनें और उसे उतने ही बिंदुओं वाले खुले सिरे पर रखें। कोई गोटी न मिले तो नई गोटी उठाएँ। अपनी सारी गोटियाँ रखने की कोशिश करें।',
      '点击“+”开始游戏。选择骨牌，将相同点数的一端接到牌链末端。没有匹配的骨牌时摸牌。尽量把手里的骨牌打完。'
    ],
    'eight-aces': [
      'Zacznij nowy pasjans. Przenieś wszystkie karty na osiem środkowych stosów, od asa do króla w tym samym kolorze. Wybierz kartę na końcu rzędu, a potem miejsce docelowe. Gdy brakuje ruchów, odsłoń kartę z zakrytego stosu.',
      'Start a new solitaire. Build the eight centre piles from ace to king in suit. Select a card at the end of a row, then its destination. Turn up a stock card when you run out of moves.',
      'Beginne eine neue Patience. Baue die acht mittleren Stapel in derselben Farbe vom Ass bis zum König auf. Wähle eine Karte am Reihenende und dann ihr Ziel. Decke eine Vorratskarte auf, wenn dir die Züge ausgehen.',
      'Empieza un solitario. Completa las ocho pilas centrales del as al rey, por palo. Selecciona una carta al final de una fila y luego el destino. Descubre una carta del mazo si te quedas sin jugadas.',
      'Commencez une partie. Complétez les huit piles centrales de l’as au roi, par couleur. Sélectionnez une carte en bout de rangée, puis sa destination. Retournez une carte de la pioche si vous êtes bloqué.',
      'Inizia un solitario. Completa le otto pile centrali dall’asso al re, per seme. Seleziona una carta in fondo a una fila, poi la destinazione. Scopri una carta del mazzo quando non puoi più muovere.',
      'Почніть новий пасьянс. Зберіть вісім центральних стопок від туза до короля в одній масті. Виберіть карту в кінці ряду, а потім місце призначення. Якщо ходів немає, відкрийте карту з колоди.',
      'ابدأ لعبة سوليتير جديدة. أكمل الأكوام الثمانية في الوسط من الآس إلى الملك لكل نوع. اختر بطاقة من آخر الصف ثم مكان وضعها. اكشف بطاقة من الرزمة إن نفدت النقلات.',
      'नया सॉलिटेयर शुरू करें। बीच के आठ ढेरों में एक ही सूट के पत्ते इक्के से बादशाह तक रखें। पंक्ति के सिरे से पत्ता चुनें, फिर उसकी जगह चुनें। चाल न बचे तो बंद ढेर से पत्ता पलटें।',
      '开始一局接龙。把牌按花色从 A 到 K 放到中央八个牌堆。先选行末的牌，再选目标位置。无牌可移时，从牌库翻一张牌。'
    ],
    garibaldka: [
      'Naciśnij „+”, aby zacząć. Opróżnij własną rezerwę, stos odkryty i talię. Dotknij dostępnej karty, potem miejsca docelowego. Wspólne stosy środkowe buduje się od asa do króla w jednym kolorze.',
      'Press “+” to start. Empty your reserve, waste and stock. Tap an available card, then its destination. Build shared foundations from ace to king in suit.',
      'Starte mit „+“. Leere deine Reserve, den Ablagestapel und den Vorrat. Tippe auf eine verfügbare Karte und dann auf ihr Ziel. Baue die gemeinsamen Grundstapel in derselben Farbe vom Ass bis zum König auf.',
      'Pulsa «+» para empezar. Vacía tu reserva, el descarte y el mazo. Toca una carta disponible y luego su destino. Completa las bases comunes del as al rey, por palo.',
      'Lancez une partie avec « + ». Videz votre réserve, votre défausse et votre pioche. Touchez une carte disponible, puis sa destination. Complétez les fondations communes de l’as au roi, par couleur.',
      'Premi «+» per iniziare. Svuota riserva, scarti e mazzo. Tocca una carta disponibile e poi la destinazione. Completa le basi comuni dall’asso al re, per seme.',
      'Натисніть «+», щоб почати. Звільніть власний резерв, стопку скидання й колоду. Торкніться доступної карти, а потім місця призначення. Спільні стопки складаються від туза до короля за мастю.',
      'اضغط على «+» للبدء. أفرغ احتياطك وكومة المهملات ورزمة السحب. اضغط على بطاقة متاحة ثم مكان وضعها. رتب الأكوام المشتركة من الآس إلى الملك لكل نوع.',
      'शुरू करने के लिए «+» दबाएँ। अपने रिज़र्व, खुले ढेर और बंद ढेर के पत्ते खत्म करें। खेलने योग्य पत्ता चुनें, फिर उसकी जगह चुनें। साझा ढेरों में एक ही सूट के पत्ते इक्के से बादशाह तक रखें।',
      '点击“+”开始。清空自己的储备堆、弃牌堆和牌库。先点可用的牌，再点目标位置。公共基础堆按花色从 A 到 K 叠放。'
    ],
    gomoku: [
      'Naciśnij „+”, aby zacząć. Ułóż pięć swoich znaków w linii poziomej, pionowej lub ukośnej. Na telefonie dotknij pustego pola i potwierdź ruch przyciskiem pod planszą.',
      'Press “+” to start. Line up five of your marks horizontally, vertically or diagonally. On a phone, tap an empty square and confirm with the button below the board.',
      'Starte mit „+“. Bringe fünf deiner Zeichen waagerecht, senkrecht oder diagonal in eine Reihe. Tippe am Handy auf ein leeres Feld und bestätige unter dem Brett.',
      'Pulsa «+» para empezar. Alinea cinco marcas propias en horizontal, vertical o diagonal. En el móvil, toca una casilla vacía y confirma debajo del tablero.',
      'Lancez une partie avec « + ». Alignez cinq de vos marques à l’horizontale, à la verticale ou en diagonale. Sur téléphone, touchez une case vide puis confirmez sous le plateau.',
      'Premi «+» per iniziare. Allinea cinque dei tuoi segni in orizzontale, verticale o diagonale. Sul telefono, tocca una casella vuota e conferma sotto la griglia.',
      'Натисніть «+», щоб почати. Вишикуйте п’ять своїх знаків по горизонталі, вертикалі або діагоналі. На телефоні торкніться порожньої клітинки й підтвердьте хід під дошкою.',
      'اضغط على «+» للبدء. ضع خمس علامات لك على خط أفقي أو عمودي أو قطري. على الهاتف، اضغط على خانة فارغة ثم أكّد حركتك بالزر أسفل اللوحة.',
      'शुरू करने के लिए «+» दबाएँ। अपने पाँच निशान एक सीधी क्षैतिज, खड़ी या तिरछी कतार में लगाएँ। फ़ोन पर खाली खाना चुनें और बोर्ड के नीचे बटन से चाल की पुष्टि करें।',
      '点击“+”开始。让自己的五个标记在横、竖或斜线上相连。在手机上，先点空格，再用棋盘下方的按钮确认。'
    ],
    pan: [
      'Wybierz liczbę graczy z menu obok „+”. Dotknij karty pod stołem, aby zagrać kartę o tej samej lub wyższej wartości, albo dotknij stosu, by dobrać. Pozbądź się kart, zanim przy stole zostaniesz z nimi jako ostatni.',
      'Choose the player count from the menu next to “+”. Tap a card below the table to match or beat the top card, or tap the pile to pick up cards. Empty your hand before you are the last player holding cards.',
      'Wähle die Spielerzahl im Menü neben „+“. Tippe unter dem Tisch auf eine gleich hohe oder höhere Karte oder auf den Stapel, um Karten aufzunehmen. Lege alle Karten ab, bevor du als Letzter welche hast.',
      'Elige cuántos jugadores participan en el menú junto a «+». Toca una carta debajo de la mesa para igualar o superar la superior, o toca la pila para recoger cartas. Deshazte de tus cartas antes de ser el último con cartas.',
      'Choisissez le nombre de joueurs dans le menu à côté de « + ». Touchez une carte sous la table pour égaler ou dépasser la carte du dessus, ou touchez la pile pour ramasser. Débarrassez-vous de vos cartes avant d’être le dernier à en avoir.',
      'Scegli il numero di giocatori dal menu accanto a «+». Tocca una carta sotto il tavolo per pareggiare o superare quella in cima, oppure tocca la pila per prendere carte. Finisci le carte prima di essere l’ultimo ad averne.',
      'Виберіть кількість гравців у меню біля «+». Торкніться карти під столом, щоб покласти карту такого самого або вищого рангу, або торкніться стопки, щоб добрати. Позбудьтеся своїх карт до того, як лишитеся з ними останніми.',
      'اختر عدد اللاعبين من القائمة بجوار «+». اضغط على بطاقة أسفل الطاولة لتلعب بطاقة مساوية للبطاقة العليا أو أعلى منها، أو اضغط على الكومة لتأخذ بطاقات. تخلّص من بطاقاتك قبل أن تكون آخر من يحمل بطاقات.',
      '«+» के पास वाले मेनू से खिलाड़ियों की संख्या चुनें। मेज़ के नीचे से ऊपर वाले पत्ते के बराबर या उससे बड़ा पत्ता खेलें, या ढेर पर टैप करके पत्ते उठाएँ। अपने पत्ते खत्म करें ताकि आप पत्तों के साथ आख़िरी न रहें।',
      '用“+”旁的菜单选择人数。点桌下的牌，打出与牌堆顶牌同点数或更大的牌，也可以点牌堆取牌。尽量在成为最后一个还有手牌的人之前出完牌。'
    ],
    tysiac: [
      'W menu obok „+” wybierz grę dla dwóch lub trzech osób. Licytuj wynik rozdania, potem zagrywaj karty spod stołu i zbieraj punkty za lewy oraz meldunki. Wygrywa gracz, który osiągnie 1000 punktów zgodnie z regułami progu.',
      'Use the menu next to “+” to choose a two- or three-player game. Bid on the deal, then play cards below the table and score for tricks and marriages. Reach 1,000 points under the threshold rules to win.',
      'Wähle im Menü neben „+“ ein Spiel zu zweit oder zu dritt. Reize um das Spiel, spiele Karten unter dem Tisch aus und sammle Punkte mit Stichen und König-Dame-Paaren. Wer nach den Schwellenregeln 1.000 Punkte erreicht, gewinnt.',
      'En el menú junto a «+» elige una partida de dos o tres jugadores. Puja por la mano, juega cartas debajo de la mesa y suma puntos por bazas y matrimonios. Gana quien llegue a 1000 puntos según las reglas del umbral.',
      'Dans le menu à côté de « + », choisissez une partie à deux ou trois. Enchérissez, jouez les cartes sous la table et marquez des points grâce aux plis et aux mariages. Gagnez en atteignant 1 000 points selon la règle du seuil.',
      'Nel menu accanto a «+» scegli una partita a due o tre. Fai un’offerta, gioca le carte sotto il tavolo e segna punti con prese e matrimoni. Per vincere raggiungi 1.000 punti rispettando la regola della soglia.',
      'У меню біля «+» виберіть гру на двох або трьох. Торгуйтеся за результат роздачі, грайте картами під столом і набирайте очки за взятки та мар’яжі. Для перемоги наберіть 1000 очок за правилами порога.',
      'اختر من القائمة بجوار «+» لعبة لشخصين أو ثلاثة. زايد على نتيجة الجولة، ثم العب البطاقات أسفل الطاولة واجمع النقاط من اللمّات وأزواج الملك والملكة. للوصول إلى الفوز، اجمع 1000 نقطة وفق قاعدة العتبة.',
      '«+» के पास वाले मेनू से दो या तीन खिलाड़ियों का खेल चुनें। बोली लगाएँ, फिर मेज़ के नीचे से पत्ते खेलें। ट्रिक जीतकर और एक ही सूट की रानी-बादशाह की जोड़ी घोषित करके अंक पाएँ। सीमा के नियम के अनुसार 1000 अंक पर जीत होती है।',
      '用“+”旁的菜单选择两人或三人游戏。先叫分，再点桌下的牌出牌，通过赢墩和宣告同花色 K、Q 组合得分。按门槛规则达到 1000 分即可获胜。'
    ],
    '358': [
      'W „Nowej grze” wybierz 3–5–8 albo 9–5–2. Dokładaj do koloru wyjścia i staraj się wziąć więcej lew niż wyznacza Twój cel. W 3–5–8 wygrywasz za 12 lew w rozdaniu, a w 9–5–2 za co najmniej +10 punktów łącznie, gdy prowadzisz samodzielnie.',
      'Choose 3–5–8 or 9–5–2 in New game. Follow suit and try to beat your trick target. Win 3–5–8 with 12 tricks in one deal, or 9–5–2 by taking the sole lead with at least +10 points overall.',
      'Wähle 3–5–8 oder 9–5–2 unter „Neues Spiel“. Bediene die angespielte Farbe und versuche, dein Stichziel zu übertreffen. Bei 3–5–8 gewinnst du mit 12 Stichen in einer Runde, bei 9–5–2 mit mindestens +10 Punkten als alleiniger Spitzenreiter.',
      'Elige 3–5–8 o 9–5–2 en «Nueva partida». Asiste al palo de salida e intenta superar tu objetivo de bazas. En 3–5–8 ganas con 12 bazas en una mano. En 9–5–2, con al menos +10 puntos acumulados y el primer puesto en solitario.',
      'Choisissez 3–5–8 ou 9–5–2 dans « Nouvelle partie ». Fournissez la couleur demandée et essayez de dépasser votre objectif de plis. Gagnez en prenant 12 plis sur une donne en 3–5–8 ou en menant seul avec au moins +10 points au total en 9–5–2.',
      'Scegli 3–5–8 o 9–5–2 in «Nuova partita». Rispondi al seme di uscita e cerca di superare il tuo obiettivo di prese. Vinci con 12 prese in una mano nel 3–5–8, oppure con almeno +10 punti complessivi e il primo posto senza pari nel 9–5–2.',
      'У «Новій грі» виберіть 3–5–8 або 9–5–2. Ходіть у масть, якщо можете, і намагайтеся перевищити свою ціль за взятками. У 3–5–8 виграє той, хто бере 12 взяток за роздачу, у 9–5–2 — одноосібний лідер із сумою від +10 очок.',
      'اختر 3–5–8 أو 9–5–2 في «لعبة جديدة». اتبع نوع البطاقة الأولى وحاول تجاوز هدفك من اللمّات. في 3–5–8 تفوز بجمع 12 لمّة في جولة واحدة. في 9–5–2 تفوز عندما تتصدّر وحدك بما لا يقل عن +10 نقاط إجمالًا.',
      '«नया खेल» में 3–5–8 या 9–5–2 चुनें। पहले पत्ते के सूट का पालन करें और अपनी ट्रिक का लक्ष्य पार करें। 3–5–8 में एक डील में 12 ट्रिक से जीतें। 9–5–2 में कुल कम से कम +10 अंक और अकेली बढ़त चाहिए।',
      '在“新游戏”中选择 3–5–8 或 9–5–2。有首出花色时必须跟牌，并尽量超过自己的赢墩目标。3–5–8 单局赢 12 墩即可获胜；9–5–2 则要求累计至少 +10 分且单独领先。'
    ],
    poker: [
      'Masz dwie karty własne i do pięciu wspólnych. Najlepszy układ pięciu kart wygrywa pulę, jeśli dojdzie do odkrycia kart. Pod stołem wybierz dostępny ruch. Panel podpowiedzi wyjaśnia decyzje, a pod „?” znajdziesz przewodnik po strategiach.',
      'Use your two hole cards and up to five community cards. The best five-card hand wins at showdown. Choose an available action below the table. The advice panel explains decisions, and “?” opens the strategy guide.'
    ]
  };

  function mount({ game, destination, getContent, getTitle, onOpen, onClose, showTips = game !== 'poker' }) {
    if (new URLSearchParams(location.search).has('miniatura')) return;
    if (!game || !destination || document.getElementById('gc-welcome')) return;

    const { documentElement: root } = document;
    const section = document.createElement('section');
    section.className = 'settings-section gc-welcome-entry';
    section.translate = false;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gc-dialog-button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'gc-welcome');
    section.append(trigger);
    destination.insertBefore(section, destination.querySelector(':scope > [data-gc-settings-backup]'));

    const dialog = document.createElement('dialog');
    dialog.id = 'gc-welcome';
    dialog.className = 'gc-welcome';
    dialog.translate = false;
    dialog.innerHTML = `
      <div class="gc-welcome-rules"></div>
      <p class="gc-welcome-tips"></p>
      <label class="gc-welcome-opt-out"><input type="checkbox"><span></span></label>
      <p class="gc-welcome-status" role="status"></p>
      <div class="gc-welcome-actions" data-gc-dialog-footer>
        <button class="primary gc-dialog-button" type="button"></button>
      </div>`;
    document.body.append(dialog);

    const checkbox = dialog.querySelector('input');
    const rules = dialog.querySelector('.gc-welcome-rules');
    const status = dialog.querySelector('.gc-welcome-status');
    const action = dialog.querySelector('.gc-welcome-actions button');
    const key = `games-chest-${game}-hide-welcome`;
    const sessionKey = `games-chest-${game}-welcome-shown`;
    let errorLabel;
    let failed = false;
    let opener;
    const welcomeWindow = GamesChestDialogWindow.mount(dialog, {
      accentHeader: true,
      restoreFocus: () => {
        const source = opener;
        opener = undefined;
        onClose?.();
        source?.focus({ preventScroll: true });
        document.dispatchEvent(new Event('gc-welcome-close'));
      },
    });

    function copy() {
      const language = Math.max(0, languages.indexOf(root.lang));
      const [title, skip, close, error, tips] = labels[language].split('|');
      const heading = getTitle?.(languages[language]) ?? title;
      trigger.textContent = heading;
      welcomeWindow.render({ heading, closeLabel: close });
      const content = getContent(languages[language]);
      if (typeof content === 'string') {
        const paragraph = document.createElement('p');
        paragraph.textContent = content;
        rules.replaceChildren(paragraph);
      } else {
        rules.replaceChildren(content);
      }
      dialog.querySelector('.gc-welcome-tips').textContent = showTips ? tips.trim() : '';
      dialog.querySelector('label span').textContent = skip;
      action.textContent = close;
      errorLabel = error;
      status.textContent = failed ? errorLabel : '';
    }

    function readPreference() {
      try { return localStorage.getItem(key) === 'true'; } catch { return false; }
    }

    function show(source) {
      opener = source;
      failed = false;
      checkbox.checked = readPreference();
      copy();
      welcomeWindow.open();
      onOpen?.();
      document.dispatchEvent(new Event('gc-welcome-open'));
    }

    trigger.onclick = () => show(trigger);
    action.onclick = () => dialog.close();
    checkbox.onchange = () => {
      try {
        localStorage.setItem(key, String(checkbox.checked));
        failed = false;
      } catch {
        checkbox.checked = readPreference();
        failed = true;
      }
      status.textContent = failed ? errorLabel : '';
    };
    copy();
    new MutationObserver(copy).observe(root, { attributes: true, attributeFilter: ['lang'] });
    if (readPreference() || document.querySelector('dialog[open]')) return dialog;
    try {
      if (sessionStorage.getItem(sessionKey)) return dialog;
      sessionStorage.setItem(sessionKey, '1');
    } catch {}
    show();
    return dialog;
  }

  window.GamesChestWelcome = { mount };

  if (script?.dataset.game) {
    document.addEventListener('DOMContentLoaded', () => {
      const { game, destination = 'dialog.shared-settings .settings-body' } = script.dataset;
      const legacyContent = instructions[game];
      if (!legacyContent) return;
      mount({
        game,
        destination: document.querySelector(destination),
        getContent: language => legacyContent[languages.indexOf(language)] ?? legacyContent[1],
      });
    });
  }
})();
