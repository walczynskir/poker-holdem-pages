export const flagSource = 'https://flagpedia.net/download/images';
export const avatarSource = 'https://github.com/microsoft/fluentui-emoji';
export const avatarLicensePath = 'avatars/LICENSE.txt';
export const projectAuthor = 'Robert Walczyński';
export const themeArtworkSource = 'https://eightaces.games-chest.com/credits.html';
export const courtCardsSource = 'https://commons.wikimedia.org/wiki/File:English_pattern_playing_cards_deck.svg';
export const courtCardsLicense = 'https://creativecommons.org/publicdomain/zero/1.0/';
export const creditsSectionOrder = ['rules', 'data', 'artwork', 'dependencies', 'shared', 'code-license'];

const sectionTitles = {
  pl: ['Źródła reguł', 'Plansze i zbiory danych', 'Grafika gry', 'Biblioteki i fonty', 'Zasoby wspólne Games Chest', 'Licencja kodu gry'],
  en: ['Rules sources', 'Boards and datasets', 'Game artwork', 'Libraries and fonts', 'Shared Games Chest assets', 'Game code license'],
  de: ['Quellen der Spielregeln', 'Spielfelder und Datensätze', 'Spielgrafik', 'Bibliotheken und Schriftarten', 'Gemeinsame Ressourcen von Games Chest', 'Lizenz des Spielcodes'],
  es: ['Fuentes de las reglas', 'Tableros y conjuntos de datos', 'Gráficos del juego', 'Bibliotecas y fuentes tipográficas', 'Recursos compartidos de Games Chest', 'Licencia del código del juego'],
  fr: ['Sources des règles', 'Plateaux et jeux de données', 'Graphismes du jeu', 'Bibliothèques et polices', 'Ressources communes de Games Chest', 'Licence du code du jeu'],
  it: ['Fonti delle regole', 'Tavolieri e set di dati', 'Grafica del gioco', 'Librerie e caratteri tipografici', 'Risorse condivise di Games Chest', 'Licenza del codice del gioco'],
  uk: ['Джерела правил', 'Ігрові поля й набори даних', 'Графіка гри', 'Бібліотеки та шрифти', 'Спільні ресурси Games Chest', 'Ліцензія на код гри'],
  ar: ['مصادر قواعد اللعبة', 'لوحات اللعب ومجموعات البيانات', 'رسومات اللعبة', 'المكتبات والخطوط', 'موارد Games Chest المشتركة', 'ترخيص شيفرة اللعبة'],
  hi: ['नियमों के स्रोत', 'बोर्ड और डेटा संग्रह', 'खेल की चित्र सामग्री', 'लाइब्रेरी और फ़ॉन्ट', 'Games Chest की साझा सामग्री', 'खेल के कोड का लाइसेंस'],
  'zh-Hans': ['规则来源', '棋盘和数据集', '游戏美术', '软件库和字体', 'Games Chest 共享资源', '游戏代码许可证'],
};

const sharedAssetCopy = {
  pl: ['Biblioteka interfejsu', 'Wspólne ilustracje motywów z Ośmiu Asów utworzono w OpenAI ImageGen.', 'Pochodzenie ilustracji', 'Ilustracje figur z talii English Pattern autorstwa Dmitry’ego Fomina'],
  en: ['User interface library', 'Shared theme artwork from Eight Aces was created with OpenAI ImageGen.', 'Artwork credits', 'Court card artwork from the English Pattern deck by Dmitry Fomin'],
  de: ['Bibliothek für die Benutzeroberfläche', 'Die gemeinsamen Themenillustrationen aus Acht Asse wurden mit OpenAI ImageGen erstellt.', 'Herkunft der Illustrationen', 'Bildkartenillustrationen aus dem English-Pattern-Deck von Dmitry Fomin'],
  es: ['Biblioteca de interfaz de usuario', 'Las ilustraciones de temas compartidas, procedentes de Ocho Ases, se crearon con OpenAI ImageGen.', 'Procedencia de las ilustraciones', 'Ilustraciones de las figuras de la baraja English Pattern de Dmitry Fomin'],
  fr: ['Bibliothèque d’interface utilisateur', 'Les illustrations de thèmes partagées, issues de Huit As, ont été créées avec OpenAI ImageGen.', 'Origine des illustrations', 'Illustrations des figures du jeu English Pattern de Dmitry Fomin'],
  it: ['Libreria per l’interfaccia utente', 'Le illustrazioni condivise dei temi di Otto Assi sono state create con OpenAI ImageGen.', 'Provenienza delle illustrazioni', 'Illustrazioni delle figure del mazzo English Pattern di Dmitry Fomin'],
  uk: ['Бібліотека інтерфейсу', 'Спільні ілюстрації тем із гри «Вісім тузів» створено за допомогою OpenAI ImageGen.', 'Походження ілюстрацій', 'Ілюстрації фігурних карт із колоди English Pattern, автор — Дмитро Фомін'],
  ar: ['مكتبة واجهة المستخدم', 'أُنشئت رسومات السمات المشتركة من لعبة Eight Aces باستخدام OpenAI ImageGen.', 'مصدر الرسومات', 'رسومات أوراق الصور من مجموعة English Pattern لدميتري فومين'],
  hi: ['यूज़र इंटरफ़ेस लाइब्रेरी', 'Eight Aces से ली गई साझा थीम की चित्र सामग्री OpenAI ImageGen से बनाई गई है।', 'चित्रों का स्रोत', 'दिमित्री फ़ोमिन की English Pattern ताश की गड्डी से चित्र वाले पत्तों की कला'],
  'zh-Hans': ['用户界面库', '来自《八张 A》的共享主题插图由 OpenAI ImageGen 生成。', '插图来源', '德米特里·福明的 English Pattern 扑克牌中的人头牌插图'],
};

export function creditsSectionTitle(section, language) {
  const titles = Object.hasOwn(sectionTitles, language) ? sectionTitles[language] : sectionTitles.pl;
  return titles[creditsSectionOrder.indexOf(section)];
}

export function sharedCreditsCopy(language) {
  const [ui, themes, artworkSource, courtCards] = Object.hasOwn(sharedAssetCopy, language)
    ? sharedAssetCopy[language] : sharedAssetCopy.pl;
  return { ui, themes, artworkSource, courtCards };
}

const copy = {
  pl: ['Zasoby wspólne', 'Miniatury flag w wyborze języka pochodzą z Flagpedii i powstały na podstawie materiałów z Wikimedia Commons. Są dostępne w domenie publicznej.', 'Źródło i warunki użycia'],
  en: ['Shared assets', 'The flags in the language picker come from Flagpedia and are based on Wikimedia Commons artwork. The images are in the public domain.', 'Source and terms of use'],
  de: ['Gemeinsame Ressourcen', 'Die Flaggen in der Sprachauswahl stammen von Flagpedia und basieren auf Vorlagen aus Wikimedia Commons. Die Bilder sind gemeinfrei.', 'Quelle und Nutzungsbedingungen'],
  es: ['Recursos compartidos', 'Las banderas del selector de idioma proceden de Flagpedia y se basan en imágenes de Wikimedia Commons. Están en el dominio público.', 'Fuente y condiciones de uso'],
  fr: ['Ressources communes', 'Les drapeaux du sélecteur de langue proviennent de Flagpedia et sont issus de Wikimedia Commons. Ces images sont dans le domaine public.', 'Source et conditions d’utilisation'],
  it: ['Risorse condivise', 'Le bandiere del selettore della lingua provengono da Flagpedia e si basano su materiali di Wikimedia Commons. Le immagini sono di pubblico dominio.', 'Fonte e condizioni d’uso'],
  uk: ['Спільні ресурси', 'Зображення прапорів у меню вибору мови взято з Flagpedia. Вони створені на основі матеріалів Wikimedia Commons і перебувають у суспільному надбанні.', 'Джерело й умови використання'],
  ar: ['الموارد المشتركة', 'صور الأعلام في قائمة اختيار اللغة مأخوذة من Flagpedia وتستند إلى مواد من ويكيميديا كومنز. هذه الصور متاحة ضمن الملكية العامة.', 'المصدر وشروط الاستخدام'],
  hi: ['साझा संसाधन', 'भाषा चुनने की सूची में दिखने वाले झंडे Flagpedia से लिए गए हैं और Wikimedia Commons की सामग्री पर आधारित हैं। ये चित्र सार्वजनिक डोमेन में हैं।', 'स्रोत और उपयोग की शर्तें'],
  'zh-Hans': ['共享资源', '语言选择器中的旗帜图片来自 Flagpedia，以维基共享资源中的素材为基础。这些图片属于公有领域。', '来源及使用条款'],
};

const avatarCopy = {
  pl: ['Wbudowane awatary graczy', 'Licencja MIT'],
  en: ['Built-in player avatars', 'MIT License'],
  de: ['Mitgelieferte Spieleravatare', 'MIT-Lizenz'],
  es: ['Avatares de jugador incluidos', 'Licencia MIT'],
  fr: ['Avatars de joueur intégrés', 'Licence MIT'],
  it: ['Avatar dei giocatori inclusi', 'Licenza MIT'],
  uk: ['Вбудовані аватари гравців', 'Ліцензія MIT'],
  ar: ['الصور الرمزية المضمّنة للاعبين', 'ترخيص MIT'],
  hi: ['खिलाड़ियों के लिए उपलब्ध अवतार', 'MIT लाइसेंस'],
  'zh-Hans': ['内置玩家头像', 'MIT 许可证'],
};

const projectCopy = {
  pl: ['Autor projektu', 'Pomysł, rozwój i kierunek projektu.', 'Wsparcie przy tworzeniu', 'Aplikacja rozwijana z pomocą OpenAI Codex.'],
  en: ['Project author', 'Concept, development and project direction.', 'Development assistance', 'Developed with assistance from OpenAI Codex.'],
  de: ['Projektautor', 'Idee, Entwicklung und Ausrichtung des Projekts.', 'Unterstützung bei der Entwicklung', 'Die Anwendung wird mit Unterstützung von OpenAI Codex entwickelt.'],
  es: ['Autor del proyecto', 'Idea, desarrollo y dirección del proyecto.', 'Apoyo al desarrollo', 'Aplicación desarrollada con ayuda de OpenAI Codex.'],
  fr: ['Auteur du projet', 'Idée, développement et orientation du projet.', 'Aide au développement', 'Application développée avec l’aide d’OpenAI Codex.'],
  it: ['Autore del progetto', 'Idea, sviluppo e direzione del progetto.', 'Supporto allo sviluppo', 'Applicazione sviluppata con l’aiuto di OpenAI Codex.'],
  uk: ['Автор проєкту', 'Ідея, розвиток і напрям проєкту.', 'Допомога у створенні', 'Застосунок розробляється за допомогою OpenAI Codex.'],
  ar: ['صاحب المشروع', 'الفكرة والتطوير وتوجيه المشروع.', 'المساعدة في التطوير', 'طُوّر التطبيق بمساعدة OpenAI Codex.'],
  hi: ['परियोजना के लेखक', 'परिकल्पना, विकास और परियोजना की दिशा।', 'विकास में सहायता', 'यह ऐप OpenAI Codex की सहायता से विकसित किया गया है।'],
  'zh-Hans': ['项目作者', '构思、开发与项目方向。', '开发协助', '本应用在 OpenAI Codex 的协助下开发。'],
};

export function creditsNotice(language) {
  const lang = Object.hasOwn(copy, language) ? language : 'pl';
  const [title, description, source] = copy[lang];
  const [avatars, avatarLicense] = avatarCopy[lang];
  return { lang, title, description, source, avatars, avatarLicense };
}

export function projectCredits(language) {
  const lang = Object.hasOwn(projectCopy, language) ? language : 'pl';
  const [authorHeading, authorDescription, supportHeading, supportDescription] = projectCopy[lang];
  return { lang, authorHeading, authorDescription, supportHeading, supportDescription };
}

if (typeof document !== 'undefined') {
  const root = document.documentElement;
  const localize = render => {
    new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['lang'] });
    render();
  };
  const project = document.querySelector('[data-gc-project-credits]');
  if (project) {
    const fields = project.querySelectorAll('[data-gc-project-credits-copy]');
    localize(() => {
      const copy = projectCredits(root.lang);
      project.lang = copy.lang;
      for (const field of fields) field.textContent = copy[field.dataset.gcProjectCreditsCopy];
    });
  }
  const section = document.querySelector('[data-gc-credits-notices]');
  if (section) {
    const heading = section.querySelector('h2');
    const source = section.querySelector(`a[href="${flagSource}"]`);
    const description = source?.parentElement.previousElementSibling;
    const avatars = section.querySelector('[data-gc-credits-avatars] span');
    const license = section.querySelector('[data-gc-credits-avatar-license]');
    localize(() => {
      const notice = creditsNotice(root.lang);
      section.lang = notice.lang;
      if (!heading.hasAttribute('data-gc-credits-section-heading')) heading.textContent = notice.title;
      if (source && description) {
        description.textContent = notice.description;
        source.textContent = notice.source;
      }
      if (avatars && license) {
        avatars.textContent = notice.avatars;
        license.textContent = notice.avatarLicense;
      }
    });
  }
  const panels = document.querySelectorAll('[data-gc-credits-section]');
  if (panels.length) {
    const shared = section?.querySelectorAll('[data-gc-shared-credit]') ?? [];
    localize(() => {
      for (const panel of panels) {
        const key = panel.dataset.gcCreditsSection;
        panel.querySelector('[data-gc-credits-section-heading]').textContent = creditsSectionTitle(key, root.lang);
        const translations = [...panel.querySelectorAll('[data-gc-credits-lang]')];
        const language = [root.lang, 'pl'].find(lang => translations.some(entry => entry.dataset.gcCreditsLang === lang))
          ?? translations[0]?.dataset.gcCreditsLang;
        for (const entry of translations) entry.hidden = entry.dataset.gcCreditsLang !== language;
      }
      const labels = sharedCreditsCopy(root.lang);
      for (const element of shared) element.textContent = labels[element.dataset.gcSharedCredit];
    });
  }
}
