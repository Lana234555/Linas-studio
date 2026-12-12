// ── INTERNATIONALISATION ──
(function () {
  // Studio age counts itself: opened in 2020, so 2026 → 6 years, 2027 → 7 … ({years} in texts below).
  const FOUNDED = 2020;
  const YEARS = new Date().getFullYear() - FOUNDED;
  const YEAR_WORDS = { ru: ["год", "года", "лет"], be: ["год", "гады", "гадоў"], pl: ["rok", "lata", "lat"], en: ["year", "years", "years"] };
  function yearsText(lang) {
    const w = YEAR_WORDS[lang] || YEAR_WORDS.ru;
    const form = new Intl.PluralRules(YEAR_WORDS[lang] ? lang : "ru").select(YEARS);
    return YEARS + " " + (form === "one" ? w[0] : form === "few" ? w[1] : w[2]);
  }
  window.studioYears = YEARS;
  const fill = (val, lang) => (typeof val === "string" ? val.replace(/\{years\}/g, yearsText(lang)).replace(/\{year\}/g, String(new Date().getFullYear())) : val);
  const translations = {
    ru: {
      nav: {
        about: "О студии",
        vocal: "Вокал",
        pricing: "Цены",
        instruments: "Инструменты",
        halls: "Залы",
        contact: "Контакты",
        menuCta: "Записаться на пробный урок →",
        cta: "Пробный урок →",
      },
      hero: {
        chip: "Музыкальная студия · Варшава",
        h1: "Развивай<br />свой <em>голос</em><br />с нами",
        sub: "Вокал, инструменты, живые концерты и творческое сообщество. Растим и вдохновляем музыкантов любого уровня уже {years}.",
        cta1: "Пробный урок",
        cta2: "Наши преподаватели",
        badge1Label: "Сценический опыт",
        badge1Value: "20 лет",
        badge2Label: "Учеников студии",
        badge3Label: "Концертов",
        badge3Value: "50+ ивентов",
      },
      about: {
        chip: "О студии",
        stat1: "лет студии",
        stat2: "лет на сцене",
        stat3: "учеников",
        h2_html: "Лина Поверга —<br /><em>создатель студии</em>",
        p1: "Профессиональная вокалистка, автор песен и преподаватель современного вокала. Наставник преподавателей вокала и автор вокальных курсов.",
        p2: "Музыкальное образование: артист, инструменталист, дирижёр оркестра, преподаватель вокала. Сценический опыт более 20 лет. Поёт и преподаёт: поп, джаз, соул, фолк, рок, экстрим, опера.",
        p3: "Жюри музыкальных конкурсов. Ивент-менеджер с 5-летним опытом работы с артистами.",
        vidStudio: "▶︎ Видео студии",
        vidConcert: "▶︎ Концерт",
        founderTitle: "Основатель студии",
        founderVal: "Lina's Music Studio · Варшава · 2020",
      },
      vocal: {
        chip: "Вокал",
        pricingChip: "Цены на вокал",
        title_html: "Преподаватели <em>вокала</em>",
        sub: "Три уровня преподавателей для любого этапа вашего музыкального пути",
        filterAll: "Все",
        pricingTitle_html: "Прайс-лист <em>вокал</em>",
      },
      teachers: {
        enrollBtn: "Записаться к этому педагогу",
        langs: "Языки:",
      },
      instruments: {
        chip: "Инструменты",
        pricingChip: "Цены на инструменты",
        title_html: "Преподаватели <em>инструментов</em>",
        sub: "Гитара, укулеле, фортепиано и барабаны — занятия для начинающих и продолжающих, дети и взрослые",
        pricingTitle_html: "Прайс-лист <em>инструменты</em>",
      },
      pricing: {
        vocal_basic_title: "Вокал",
        vocal_pro_title: "Вокал PRO",
        vocal_top_title: "Вокал TOP",
        vocal_kids_title: "KIDS — Дети",
        vocal_kids_sub: "Индивидуальные занятия по вокалу, игре на инструментах и общее музыкальное развитие для детей от 4 до 10 лет",
        vocal_kids_pro_title: "KIDS PRO — Дети",
        vocal_kids_top_title: "KIDS TOP — Дети",
        instr_basic_title: "Гитара / Укулеле / Барабаны",
        instr_pro_title: "Гитара / Укулеле / Фортепиано / Барабаны\u00A0PRO",
        trial: "Пробное занятие",
        single: "Разовое занятие",
        sub4: "Абонемент 4 занятия",
        sub8: "Абонемент 8 занятий",
        min30: "30 минут",
        min50: "50 минут",
        perLesson: "/ урок",
        perMonth: "/ месяц",
        disc4: "−4% от разового",
        disc5: "−5% от разового",
        disc6: "−6% от разового",
        disc8: "−8% от разового",
        disc10: "−10% от разового",
        disc12: "−12% от разового",
        discTpl: "−{n}% от разового",
        vocal_basic_suffix: "",
        vocal_pro_suffix: " PRO",
        vocal_basic_sub: "Преподаватели Basic · начинающий и средний уровень, дети и взрослые",
        vocal_pro_sub: "Катерина Корниюк · расширенный репертуар техник, PRO-уровень",
        vocal_top_sub: "Лина Поверга · продолжающий и профессиональный уровень, подростки и взрослые",
        instr_basic_sub: "Сергей Панасенко, Елена Люшневская · начинающий и продолжающий уровень",
        instr_pro_sub: "Катерина Корниюк · продолжающий и профессиональный уровень",
        vocalBookBtn: "Записаться на вокал →",
        instrBookBtn: "Записаться на урок →",
      },
      halls: {
        chip: "Аренда залов",
        bookBtn: "Забронировать зал →",
        title_html: "4 зала для <em>репетиций</em>",
        sub: "Аренда пространства для самостоятельных занятий, репетиций и мероприятий. Фото залов скоро появятся.",
        blues: { name: "Зал «Blues»", badge: "Звукозапись · Вокал", desc: "Небольшой акустически обработанный зал — идеален для качественной записи голоса. Если есть своя аппаратура и нужно тихое удобное помещение — зал Блюз." },
        jazz: { name: "Зал «Jazz»", badge: "Вокал · Фортепиано · Малый бенд", desc: "Оснащённый зал для занятий вокалом, фортепиано или небольшого бенда. Колонка, микрофон, планшет с доступом к минусам, интернет и фортепиано Roland." },
        rock: { name: "Зал «Rock»", badge: "Самый большой · до 15 человек", desc: "Самый большой зал студии — для репетиций со своим бендом, уроков вокала, фортепиано и мероприятий до 15 человек. Барабаны, профессиональный свет, кольцевые лампы." },
        count: { name: "Зал «Country»", badge: "Вокал · Фортепиано · Группы", desc: "Просторный зал для занятий вокалом или игры на фортепиано. Подходит для небольших групповых занятий — собирайтесь вместе в комфортном пространстве." },
        pricingChip: "Аренда · Цены",
        hp_single: "Разово",
        hp_unit60: "/ 60 минут",
        hp_sub4h: "Абонемент S · 4 ч",
        hp_sub8h: "Абонемент M · 8 ч",
        hp_sub12h: "Абонемент L · 12 ч",
        hp_sub16h: "Абонемент XL · 16 ч",
        hp_perMonth: "/ месяц",
        hp_perHour65: "65 zł / час",
        hp_perHour60: "60 zł / час",
        hp_perHour55: "55 zł / час",
        hp_perHour50: "50 zł / час",
        hp_cond1: "Во время аренды доступна вся необходимая техника и помощь администратора",
        hp_cond2: "Доступны 4 зала — Rock, Jazz, Country, Blues",
        hp_cond3: "Бронь актуальна только после внесения предоплаты",
        hp_cond4: "Мероприятия в нескольких залах и аренда техники — стоимость индивидуально",
      },
      events: {
        chip: "Жизнь студии",
        title_html: "События &amp; <em>сообщество</em>",
        marqueeItems: ["Концерты", "Квартирники", "Интенсивы", "Вечера кино", "Мастер-классы", "Ивенты"],
        card1: { title: "Концерты учеников", type: "Регулярно", desc: "Живые выступления на сцене — лучший способ проверить себя и получить настоящий сценический опыт.", cta: "Узнать расписание →" },
        card2: { title: "Квартирники", type: "Камерный формат", desc: "Уютные музыкальные вечера в небольшом кругу. Живая музыка, тёплая атмосфера и настоящие эмоции.", cta: "Стать участником →" },
        card3: { title: "Мастер-классы", type: "Интенсив", desc: "Концентрированные занятия для быстрого роста. Техника, сцена, артистизм — всё сразу от профессионалов.", cta: "Записаться →" },
      },
      gallery: {
        chip: "Галерея",
        title_html: "Жизнь <em>студии в фото</em>",
        more: "Больше фото",
      },
      cert: {
        from: "от",
        btn: "Получить сертификат →",
        chip: "Подарок",
        title_html: "Подари<br /><em>музыку</em>",
        p1: "Сертификат на занятия — идеальный подарок для тех, кто мечтает петь, играть или открыть для себя мир музыки.",
        p2: "Действует для любого направления: вокал, инструменты, мастер-классы.",
        cardTitle: "Подарочный<br />сертификат",
        cardTop: "Lina's Music Studio · Варшава · 2020",
        cardFooter: "Музыка — лучший подарок · linasmusicgroup.org",
      },
      contact: {
        chip: "Контакты",
        cityVal: '<a href="https://maps.app.goo.gl/wKpDDY1Lx38wNLuT8" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-underline-offset:3px;">Aleja Prymasa Tysiąclecia 66, Warszawa</a>',
        directionLabel: "Направление",
        title_html: "Начни своё<br /><em>путешествие</em>",
        sub: "Запишись на пробный урок или задай любой вопрос — мы с радостью ответим и поможем выбрать направление.",
        addressLabel: "Адрес",
        formTitle_html: "Как <em style=\"font-style:italic;color:var(--teal)\">записаться</em>",
        formNameLabel: "Имя *",
        formNamePlaceholder: "Твоё имя",
        formPhoneLabel: "Телефон *",
        formEmailLabel: "Email *",
        formMessageLabel: "Сообщение (необязательно)",
        formMessagePlaceholder: "Расскажи о себе — опыт, цели, вопросы...",
        formSubmit: "Написать в Instagram",
        writeIg: "Написать в Instagram",
        writeTg: "Написать в Telegram",
        bookingSub: "Чтобы записаться на занятие или забронировать зал, <b>напишите нам в Instagram или Telegram</b>. Ответим, подберём преподавателя и удобное время.",
        formSelectDefault: "Выбери направление",
      },
      footer: {
        support: "Поддержка",
        collab: "Условия сотрудничества",
      },
      validation: {
        nameRequired: "Пожалуйста, введите имя",
        phoneRequired: "Пожалуйста, введите телефон",
        emailRequired: "Пожалуйста, введите email",
        emailInvalid: "Пожалуйста, введите корректный email",
      },
      modal: {
        title: "Спасибо за заявку!",
        body: "Мы обязательно ответим Вам в рабочее время.",
        igBtn: "Перейти в Instagram",
      },
      tagMap: {
        "Поп": "Поп", "Джаз": "Джаз", "Соул": "Соул", "Фолк": "Фолк",
        "Рок": "Рок", "Опера": "Опера", "Экстрим": "Экстрим",
        "Мюзикл": "Мюзикл", "Рэп": "Рэп", "Фортепиано": "Фортепиано",
        "Гитара": "Гитара", "Укулеле": "Укулеле", "Дети": "Дети",
        "Взрослые": "Взрослые", "Начинающие": "Начинающие",
        "Рок-н-ролл": "Рок-н-ролл", "Вокал": "Вокал",
        "Групповые занятия": "Групповые занятия",
        "Колонка + микрофон": "Колонка + микрофон",
        "Фортепиано Roland": "Фортепиано Roland",
        "Планшет с минусами": "Планшет с минусами",
        "Акустическая обработка": "Акустическая обработка",
        "Звукоизоляция": "Звукоизоляция", "Запись голоса": "Запись голоса",
        "Электронные барабаны": "Электронные барабаны",
        "Проф. свет": "Проф. свет", "Кольцевые лампы": "Кольцевые лампы",
        "до 15 чел.": "до 15 чел.",
      },
    },

    en: {
      nav: {
        about: "About",
        vocal: "Vocal",
        pricing: "Pricing",
        instruments: "Instruments",
        halls: "Halls",
        contact: "Contact",
        menuCta: "Book a trial lesson →",
        cta: "Trial lesson →",
      },
      hero: {
        chip: "Music Studio · Warsaw · since 2020",
        h1: "Develop<br />your <em>voice</em><br />with us",
        sub: "Vocals, instruments, live concerts and a creative community. We grow and inspire musicians of any level for {years}.",
        cta1: "Trial lesson",
        cta2: "Our teachers",
        badge1Label: "Stage experience",
        badge1Value: "20 years",
        badge2Label: "Studio students",
        badge3Label: "Concerts",
        badge3Value: "50+ events",
      },
      about: {
        chip: "About the studio",
        stat1: "years of studio",
        stat2: "years on stage",
        stat3: "students",
        h2_html: "Lina Poverga —<br /><em>studio founder</em>",
        p1: "Professional vocalist, songwriter and modern vocal teacher. Mentor for vocal teachers and author of vocal courses.",
        p2: "Music education: performer, instrumentalist, orchestra conductor, vocal teacher. Stage experience of over 20 years. Performs and teaches: pop, jazz, soul, folk, rock, extreme, opera.",
        p3: "Judge at music competitions. Event manager with 5 years of experience working with artists.",
        vidStudio: "▶︎ Studio video",
        vidConcert: "▶︎ Concert",
        founderTitle: "Studio founder",
        founderVal: "Lina's Music Studio · Warsaw · 2020",
      },
      vocal: {
        chip: "Vocal",
        pricingChip: "Vocal pricing",
        title_html: "Vocal <em>teachers</em>",
        sub: "Three levels of teachers for every stage of your musical journey",
        filterAll: "All",
        pricingTitle_html: "Price list <em>vocal</em>",
      },
      teachers: {
        enrollBtn: "Sign up with this teacher",
        langs: "Languages:",
      },
      instruments: {
        chip: "Instruments",
        pricingChip: "Instrument pricing",
        title_html: "Instrument <em>teachers</em>",
        sub: "Guitar, ukulele, piano and drums — lessons for beginners and intermediates, children and adults",
        pricingTitle_html: "Price list <em>instruments</em>",
      },
      pricing: {
        vocal_basic_title: "Vocal",
        vocal_pro_title: "Vocal PRO",
        vocal_top_title: "Vocal TOP",
        vocal_kids_title: "KIDS — Children",
        vocal_kids_sub: "Individual lessons in vocals, instruments and general music development for children aged 4–10",
        vocal_kids_pro_title: "KIDS PRO — Children",
        vocal_kids_top_title: "KIDS TOP — Children",
        instr_basic_title: "Guitar / Ukulele / Drums",
        instr_pro_title: "Guitar / Ukulele / Piano / Drums\u00A0PRO",
        trial: "Trial lesson",
        single: "Single lesson",
        sub4: "4-lesson package",
        sub8: "8-lesson package",
        min30: "30 minutes",
        min50: "50 minutes",
        perLesson: "/ lesson",
        perMonth: "/ month",
        disc4: "−4% off single",
        disc5: "−5% off single",
        disc6: "−6% off single",
        disc8: "−8% off single",
        disc10: "−10% off single",
        disc12: "−12% off single",
        discTpl: "−{n}% off single",
        vocal_basic_suffix: "",
        vocal_pro_suffix: " PRO",
        vocal_basic_sub: "Basic teachers · beginner and intermediate level, children and adults",
        vocal_pro_sub: "Kateryna Korniyuk · extended technique repertoire, PRO level",
        vocal_top_sub: "Lina Poverga · intermediate and professional level, teens and adults",
        instr_basic_sub: "Serhiy Panasenko, Olena Lushnevska · beginner and intermediate level",
        instr_pro_sub: "Kateryna Korniyuk · intermediate and professional level",
        vocalBookBtn: "Book vocal lessons →",
        instrBookBtn: "Book a lesson →",
      },
      halls: {
        chip: "Hall rental",
        bookBtn: "Book a hall →",
        title_html: "4 halls for <em>rehearsals</em>",
        sub: "Rental space for independent practice, rehearsals and events. Photos coming soon.",
        blues: { name: "«Blues» Hall", badge: "Recording · Vocal", desc: "A small acoustically treated room — ideal for quality voice recording. If you have your own equipment and need a quiet, comfortable space — the Blues hall." },
        jazz: { name: "«Jazz» Hall", badge: "Vocal · Piano · Small band", desc: "A well-equipped hall for vocal lessons, piano or a small band. Speaker, microphone, tablet with backing tracks, Wi-Fi and Roland piano." },
        rock: { name: "«Rock» Hall", badge: "Largest · up to 15 people", desc: "The studio's largest hall — for band rehearsals, vocal lessons, piano and events up to 15 people. Drums, professional lighting, ring lights." },
        count: { name: "«Country» Hall", badge: "Vocal · Piano · Groups", desc: "A spacious hall for vocal lessons or piano playing. Suitable for small group classes — come together in a comfortable space." },
        pricingChip: "Rental · Pricing",
        hp_single: "One-time",
        hp_unit60: "/ 60 minutes",
        hp_sub4h: "Package S · 4 hrs",
        hp_sub8h: "Package M · 8 hrs",
        hp_sub12h: "Package L · 12 hrs",
        hp_sub16h: "Package XL · 16 hrs",
        hp_perMonth: "/ month",
        hp_perHour65: "65 zł / hr",
        hp_perHour60: "60 zł / hr",
        hp_perHour55: "55 zł / hr",
        hp_perHour50: "50 zł / hr",
        hp_cond1: "All necessary equipment and administrator assistance available during rental",
        hp_cond2: "4 halls available — Rock, Jazz, Country, Blues",
        hp_cond3: "Booking confirmed only after prepayment",
        hp_cond4: "Events in multiple halls and equipment rental — price on request",
      },
      events: {
        chip: "Studio life",
        title_html: "Events &amp; <em>community</em>",
        marqueeItems: ["Concerts", "Intimate concerts", "Intensives", "Movie evenings", "Masterclasses", "Events"],
        card1: { title: "Student concerts", type: "Regular", desc: "Live performances on stage — the best way to test yourself and gain real stage experience.", cta: "Check schedule →" },
        card2: { title: "Intimate concerts", type: "Chamber format", desc: "Cosy musical evenings in a small circle. Live music, warm atmosphere and real emotions.", cta: "Join us →" },
        card3: { title: "Masterclasses", type: "Intensive", desc: "Intensive sessions for rapid growth. Technique, stage craft, artistry — all at once from professionals.", cta: "Sign up →" },
      },
      gallery: {
        chip: "Gallery",
        title_html: "Studio <em>life in photos</em>",
        more: "More photos",
      },
      cert: {
        from: "from",
        btn: "Get a certificate →",
        chip: "Gift",
        title_html: "Gift<br /><em>music</em>",
        p1: "A lesson certificate — the perfect gift for those who dream of singing, playing or discovering the world of music.",
        p2: "Valid for any direction: vocals, instruments, masterclasses.",
        cardTitle: "Gift<br />certificate",
        cardTop: "Lina's Music Studio · Warsaw · 2020",
        cardFooter: "Music is the best gift · linasmusicgroup.org",
      },
      contact: {
        chip: "Contact",
        cityVal: '<a href="https://maps.app.goo.gl/wKpDDY1Lx38wNLuT8" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-underline-offset:3px;">Aleja Prymasa Tysiąclecia 66, Warszawa</a>',
        directionLabel: "Direction",
        title_html: "Start your<br /><em>journey</em>",
        sub: "Sign up for a trial lesson or ask any question — we'll gladly help you choose a direction.",
        addressLabel: "Address",
        formTitle_html: "How to <em style=\"font-style:italic;color:var(--teal)\">sign up</em>",
        formNameLabel: "Name *",
        formNamePlaceholder: "Your name",
        formPhoneLabel: "Phone *",
        formEmailLabel: "Email *",
        formMessageLabel: "Message (optional)",
        formMessagePlaceholder: "Tell us about yourself — experience, goals, questions...",
        formSubmit: "Message on Instagram",
        writeIg: "Message on Instagram",
        writeTg: "Message on Telegram",
        bookingSub: "To book a lesson or a hall, <b>message us on Instagram or Telegram</b>. We'll reply, help choose a teacher and a convenient time.",
        formSelectDefault: "Choose a direction",
      },
      footer: {
        support: "Support",
        collab: "Terms of cooperation",
      },
      validation: {
        nameRequired: "Please enter your name",
        phoneRequired: "Please enter your phone number",
        emailRequired: "Please enter your email",
        emailInvalid: "Please enter a valid email",
      },
      modal: {
        title: "Thank you for your request!",
        body: "We will get back to you during working hours.",
        igBtn: "Go to Instagram",
      },
      tagMap: {
        "Поп": "Pop", "Джаз": "Jazz", "Соул": "Soul", "Фолк": "Folk",
        "Рок": "Rock", "Опера": "Opera", "Экстрим": "Extreme",
        "Мюзикл": "Musical", "Рэп": "Rap", "Фортепиано": "Piano",
        "Гитара": "Guitar", "Укулеле": "Ukulele", "Дети": "Children",
        "Взрослые": "Adults", "Начинающие": "Beginners",
        "Рок-н-ролл": "Rock'n'Roll", "Вокал": "Vocal",
        "Групповые занятия": "Group classes",
        "Колонка + микрофон": "Speaker + microphone",
        "Фортепиано Roland": "Roland piano",
        "Планшет с минусами": "Tablet with backing tracks",
        "Акустическая обработка": "Acoustic treatment",
        "Звукоизоляция": "Soundproofing", "Запись голоса": "Voice recording",
        "Электронные барабаны": "Electronic drums",
        "Проф. свет": "Prof. lighting", "Кольцевые лампы": "Ring lights",
        "до 15 чел.": "up to 15 people",
      },
    },

    be: {
      nav: {
        about: "Пра студыю",
        vocal: "Вакал",
        pricing: "Кошты",
        instruments: "Інструменты",
        halls: "Залы",
        contact: "Кантакты",
        menuCta: "Запісацца на пробны ўрок →",
        cta: "Пробны ўрок →",
      },
      hero: {
        chip: "Музычная студыя · Варшава · з 2020",
        h1: "Развівай<br />свой <em>голас</em><br />з намі",
        sub: "Вакал, інструменты, жывыя канцэрты і творчае супольніцтва. Развіваем і натхняем музыкаў любога ўзроўню ўжо {years}.",
        cta1: "Пробны ўрок",
        cta2: "Нашы выкладчыкі",
        badge1Label: "Сцэнічны вопыт",
        badge1Value: "20 гадоў",
        badge2Label: "Вучняў студыі",
        badge3Label: "Канцэртаў",
        badge3Value: "50+ падзей",
      },
      about: {
        chip: "Пра студыю",
        stat1: "гадоў студыі",
        stat2: "гадоў на сцэне",
        stat3: "вучняў",
        h2_html: "Ліна Поверга —<br /><em>заснавальніца студыі</em>",
        p1: "Прафесійная вакалістка, аўтар песень і выкладчык сучаснага вакалу. Настаўнік выкладчыкаў вакалу і аўтар вакальных курсаў.",
        p2: "Музычная адукацыя: артыст, інструменталіст, дырыжор аркестра, выкладчык вакалу. Сцэнічны вопыт больш за 20 гадоў. Спявае і выкладае: поп, джаз, соул, фолк, рок, экстрым, опера.",
        p3: "Журы музычных конкурсаў. Івент-мэнеджар з 5-гадовым вопытам працы з артыстамі.",
        vidStudio: "▶︎ Відэа студыі",
        vidConcert: "▶︎ Канцэрт",
        founderTitle: "Заснавальніца студыі",
        founderVal: "Lina's Music Studio · Варшава · 2020",
      },
      vocal: {
        chip: "Вакал",
        pricingChip: "Кошты на вакал",
        title_html: "Выкладчыкі <em>вакалу</em>",
        sub: "Тры ўзроўні выкладчыкаў для кожнага этапу вашага музычнага шляху",
        filterAll: "Усе",
        pricingTitle_html: "Прайс-ліст <em>вакал</em>",
      },
      teachers: {
        enrollBtn: "Запісацца да гэтага педагога",
        langs: "Мовы:",
      },
      instruments: {
        chip: "Інструменты",
        pricingChip: "Кошты на інструменты",
        title_html: "Выкладчыкі <em>інструментаў</em>",
        sub: "Гітара, укулеле, фартэпіяна і барабаны — заняткі для пачаткоўцаў і тых, хто працягвае, дзеці і дарослыя",
        pricingTitle_html: "Прайс-ліст <em>інструменты</em>",
      },
      pricing: {
        vocal_basic_title: "Вакал",
        vocal_pro_title: "Вакал PRO",
        vocal_top_title: "Вакал TOP",
        vocal_kids_title: "KIDS — Дзеці",
        vocal_kids_sub: "Індывідуальныя заняткі па вакалу, іграе на інструментах і агульным музычным развіцці для дзяцей ад 4 да 10 гадоў",
        vocal_kids_pro_title: "KIDS PRO — Дзеці",
        vocal_kids_top_title: "KIDS TOP — Дзеці",
        instr_basic_title: "Гітара / Укулеле / Барабаны",
        instr_pro_title: "Гітара / Укулеле / Фартэпіяна / Барабаны\u00A0PRO",
        trial: "Пробнае занятак",
        single: "Разавае занятак",
        sub4: "Абанемент 4 заняткі",
        sub8: "Абанемент 8 заняткаў",
        min30: "30 хвілін",
        min50: "50 хвілін",
        perLesson: "/ урок",
        perMonth: "/ месяц",
        disc4: "−4% ад разавага",
        disc5: "−5% ад разавага",
        disc6: "−6% ад разавага",
        disc8: "−8% ад разавага",
        disc10: "−10% ад разавага",
        disc12: "−12% ад разавага",
        discTpl: "−{n}% ад разавага",
        vocal_basic_suffix: "",
        vocal_pro_suffix: " PRO",
        vocal_basic_sub: "Выкладчыкі Basic · пачатковы і сярэдні ўзровень, дзеці і дарослыя",
        vocal_pro_sub: "Кацярына Корніюк · пашыраны рэпертуар тэхнік, PRO-ўзровень",
        vocal_top_sub: "Ліна Поверга · сярэдні і прафесійны ўзровень, падлеткі і дарослыя",
        instr_basic_sub: "Сяргей Панасенка, Алена Люшнеўская · пачатковы і сярэдні ўзровень",
        instr_pro_sub: "Кацярына Корніюк · сярэдні і прафесійны ўзровень",
        vocalBookBtn: "Запісацца на вакал →",
        instrBookBtn: "Запісацца на ўрок →",
      },
      halls: {
        chip: "Арэнда залаў",
        bookBtn: "Забраніраваць зал →",
        title_html: "4 залы для <em>рэпетыцый</em>",
        sub: "Арэнда прасторы для самастойных заняткаў, рэпетыцый і мерапрыемстваў. Фота залаў з'явяцца хутка.",
        blues: { name: "Зала «Blues»", badge: "Гукозапіс · Вакал", desc: "Невялікая акустычна апрацаваная зала — ідэальная для якаснага запісу голасу. Калі ёсць уласная апаратура і патрэбна ціхае зручнае памяшканне — зала Блюз." },
        jazz: { name: "Зала «Jazz»", badge: "Вакал · Фартэпіяна · Малы бэнд", desc: "Абсталяваная зала для заняткаў вакалам, фартэпіяна або невялікага бэнда. Калонка, мікрафон, планшэт з доступам да мінусаў, інтэрнэт і фартэпіяна Roland." },
        rock: { name: "Зала «Rock»", badge: "Самая вялікая · да 15 чалавек", desc: "Самая вялікая зала студыі — для рэпетыцый з уласным бэндам, урокаў вакалу, фартэпіяна і мерапрыемстваў да 15 чалавек. Барабаны, прафесійнае святло, кальцавыя лямпы." },
        count: { name: "Зала «Country»", badge: "Вакал · Фартэпіяна · Групы", desc: "Прасторная зала для заняткаў вакалам або іграе на фартэпіяна. Падыходзіць для невялікіх групавых заняткаў — збіраецеся разам у зручнай прасторы." },
        pricingChip: "Арэнда · Кошты",
        hp_single: "Разава",
        hp_unit60: "/ 60 хвілін",
        hp_sub4h: "Абанемент S · 4 г",
        hp_sub8h: "Абанемент M · 8 г",
        hp_sub12h: "Абанемент L · 12 г",
        hp_sub16h: "Абанемент XL · 16 г",
        hp_perMonth: "/ месяц",
        hp_perHour65: "65 zł / гадз.",
        hp_perHour60: "60 zł / гадз.",
        hp_perHour55: "55 zł / гадз.",
        hp_perHour50: "50 zł / гадз.",
        hp_cond1: "Падчас арэнды даступная ўся неабходная тэхніка і дапамога адміністратара",
        hp_cond2: "Даступны 4 залы — Rock, Jazz, Country, Blues",
        hp_cond3: "Бронь актуальная толькі пасля ўнясення перадаплаты",
        hp_cond4: "Мерапрыемствы ў некалькіх залах і арэнда тэхнікі — кошт індывідуальна",
      },
      events: {
        chip: "Жыццё студыі",
        title_html: "Падзеі &amp; <em>суполка</em>",
        marqueeItems: ["Канцэрты", "Кватэрнікі", "Інтэнсівы", "Вечары кіно", "Майстар-класы", "Івенты"],
        card1: { title: "Канцэрты вучняў", type: "Рэгулярна", desc: "Жывыя выступленні на сцэне — лепшы спосаб праверыць сябе і атрымаць сапраўдны сцэнічны вопыт.", cta: "Даведацца расклад →" },
        card2: { title: "Кватэрнікі", type: "Камерны фармат", desc: "Утульныя музычныя вечары ў невялікім коле. Жывая музыка, цёплая атмасфера і сапраўдныя эмоцыі.", cta: "Стаць удзельнікам →" },
        card3: { title: "Майстар-класы", type: "Інтэнсіў", desc: "Канцэнтраваныя заняткі для хуткага росту. Тэхніка, сцэна, артыстызм — усё адразу ад прафесіяналаў.", cta: "Запісацца →" },
      },
      gallery: {
        chip: "Галерэя",
        title_html: "Жыццё <em>студыі ў фота</em>",
        more: "Больш фота",
      },
      cert: {
        from: "ад",
        btn: "Атрымаць сертыфікат →",
        chip: "Падарунак",
        title_html: "Падары<br /><em>музыку</em>",
        p1: "Сертыфікат на заняткі — ідэальны падарунак для тых, хто марыць спяваць, граць або адкрыць для сябе свет музыкі.",
        p2: "Дзейнічае для любога кірунку: вакал, інструменты, майстар-класы.",
        cardTitle: "Падарункавы<br />сертыфікат",
        cardTop: "Lina's Music Studio · Варшава · 2020",
        cardFooter: "Музыка — лепшы падарунак · linasmusicgroup.org",
      },
      contact: {
        chip: "Кантакты",
        cityVal: '<a href="https://maps.app.goo.gl/wKpDDY1Lx38wNLuT8" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-underline-offset:3px;">Aleja Prymasa Tysiąclecia 66, Warszawa</a>',
        directionLabel: "Кірунак",
        title_html: "Пачні сваё<br /><em>падарожжа</em>",
        sub: "Запішыся на пробны ўрок або задай любое пытанне — мы з радасцю адкажам і дапаможам выбраць кірунак.",
        addressLabel: "Адрас",
        formTitle_html: "Як <em style=\"font-style:italic;color:var(--teal)\">запісацца</em>",
        formNameLabel: "Імя *",
        formNamePlaceholder: "Тваё імя",
        formPhoneLabel: "Тэлефон *",
        formEmailLabel: "Email *",
        formMessageLabel: "Паведамленне (неабавязкова)",
        formMessagePlaceholder: "Раскажы пра сябе — вопыт, мэты, пытанні...",
        formSubmit: "Напісаць у Instagram",
        writeIg: "Напісаць у Instagram",
        writeTg: "Напісаць у Telegram",
        bookingSub: "Каб запісацца на занятак або забраніраваць зал, <b>напішыце нам у Instagram або Telegram</b>. Адкажам, падбяром выкладчыка і зручны час.",
        formSelectDefault: "Выбяры кірунак",
      },
      footer: {
        support: "Падтрымка",
        collab: "Умовы супрацоўніцтва",
      },
      validation: {
        nameRequired: "Калі ласка, увядзіце імя",
        phoneRequired: "Калі ласка, увядзіце тэлефон",
        emailRequired: "Калі ласка, увядзіце email",
        emailInvalid: "Калі ласка, увядзіце карэктны email",
      },
      modal: {
        title: "Дзякуй за заяўку!",
        body: "Мы абавязкова адкажам вам у рабочы час.",
        igBtn: "Перайсці ў Instagram",
      },
      tagMap: {
        "Поп": "Поп", "Джаз": "Джаз", "Соул": "Соул", "Фолк": "Фолк",
        "Рок": "Рок", "Опера": "Опера", "Экстрим": "Экстрым",
        "Мюзикл": "Мюзікл", "Рэп": "Рэп", "Фортепиано": "Фартэпіяна",
        "Гитара": "Гітара", "Укулеле": "Укулеле", "Дети": "Дзеці",
        "Взрослые": "Дарослыя", "Начинающие": "Пачаткоўцы",
        "Рок-н-ролл": "Рок-н-рол", "Вокал": "Вакал",
        "Групповые занятия": "Групавыя заняткі",
        "Колонка + микрофон": "Калонка + мікрафон",
        "Фортепиано Roland": "Фартэпіяна Roland",
        "Планшет с минусами": "Планшэт з мінусамі",
        "Акустическая обработка": "Акустычная апрацоўка",
        "Звукоизоляция": "Гукаізаляцыя", "Запись голоса": "Запіс голасу",
        "Электронные барабаны": "Электронныя барабаны",
        "Проф. свет": "Праф. свят.", "Кольцевые лампы": "Кальцавыя лямпы",
        "до 15 чел.": "да 15 чал.",
      },
    },

    pl: {
      nav: {
        about: "O studiu",
        vocal: "Wokal",
        pricing: "Cennik",
        instruments: "Instrumenty",
        halls: "Sale",
        contact: "Kontakt",
        menuCta: "Zapisz się na lekcję próbną →",
        cta: "Lekcja próbna →",
      },
      hero: {
        chip: "Studio muzyczne · Warszawa · od 2020",
        h1: "Rozwijaj<br />swój <em>głos</em><br />z nami",
        sub: "Wokal, instrumenty, koncerty na żywo i kreatywna społeczność. Rozwijamy i inspirujemy muzyków na każdym poziomie od {years}.",
        cta1: "Lekcja próbna",
        cta2: "Nasi nauczyciele",
        badge1Label: "Doświadczenie sceniczne",
        badge1Value: "20 lat",
        badge2Label: "Uczniów studia",
        badge3Label: "Koncertów",
        badge3Value: "50+ wydarzeń",
      },
      about: {
        chip: "O studiu",
        stat1: "lat studia",
        stat2: "lat na scenie",
        stat3: "uczniów",
        h2_html: "Lina Poverga —<br /><em>założycielka studia</em>",
        p1: "Profesjonalna wokalistka, autorka piosenek i nauczycielka współczesnego wokalu. Mentorka nauczycieli wokalu i autorka kursów wokalnych.",
        p2: "Wykształcenie muzyczne: artysta, instrumentalista, dyrygent orkiestry, nauczycielka wokalu. Ponad 20 lat doświadczenia scenicznego. Śpiewa i naucza: pop, jazz, soul, folk, rock, ekstrem, opera.",
        p3: "Juror konkursów muzycznych. Menedżer eventów z 5-letnim doświadczeniem w pracy z artystami.",
        vidStudio: "▶︎ Wideo studia",
        vidConcert: "▶︎ Koncert",
        founderTitle: "Założycielka studia",
        founderVal: "Lina's Music Studio · Warszawa · 2020",
      },
      vocal: {
        chip: "Wokal",
        pricingChip: "Cennik wokalny",
        title_html: "Nauczyciele <em>wokalu</em>",
        sub: "Trzy poziomy nauczycieli na każdy etap Twojej muzycznej drogi",
        filterAll: "Wszyscy",
        pricingTitle_html: "Cennik <em>wokal</em>",
      },
      teachers: {
        enrollBtn: "Zapisz się do tego nauczyciela",
        langs: "Języki:",
      },
      instruments: {
        chip: "Instrumenty",
        pricingChip: "Cennik instrumentów",
        title_html: "Nauczyciele <em>instrumentów</em>",
        sub: "Gitara, ukulele, fortepian i perkusja — lekcje dla początkujących i zaawansowanych, dzieci i dorosłych",
        pricingTitle_html: "Cennik <em>instrumenty</em>",
      },
      pricing: {
        vocal_basic_title: "Wokal",
        vocal_pro_title: "Wokal PRO",
        vocal_top_title: "Wokal TOP",
        vocal_kids_title: "KIDS — Dzieci",
        vocal_kids_sub: "Indywidualne lekcje wokalu, gry na instrumentach i ogólny rozwój muzyczny dla dzieci w wieku 4–10 lat",
        vocal_kids_pro_title: "KIDS PRO — Dzieci",
        vocal_kids_top_title: "KIDS TOP — Dzieci",
        instr_basic_title: "Gitara / Ukulele / Perkusja",
        instr_pro_title: "Gitara / Ukulele / Fortepian / Perkusja\u00A0PRO",
        trial: "Lekcja próbna",
        single: "Jednorazowa lekcja",
        sub4: "Karnet 4 lekcje",
        sub8: "Karnet 8 lekcji",
        min30: "30 minut",
        min50: "50 minut",
        perLesson: "/ lekcja",
        perMonth: "/ miesiąc",
        disc4: "−4% od jednorazowej",
        disc5: "−5% od jednorazowej",
        disc6: "−6% od jednorazowej",
        disc8: "−8% od jednorazowej",
        disc10: "−10% od jednorazowej",
        disc12: "−12% od jednorazowej",
        discTpl: "−{n}% od jednorazowej",
        vocal_basic_suffix: "",
        vocal_pro_suffix: " PRO",
        vocal_basic_sub: "Nauczyciele Basic · poziom początkujący i średniozaawansowany, dzieci i dorośli",
        vocal_pro_sub: "Kateryna Korniyuk · rozszerzony repertuar technik, poziom PRO",
        vocal_top_sub: "Lina Poverga · poziom zaawansowany i profesjonalny, młodzież i dorośli",
        instr_basic_sub: "Serhiy Panasenko, Olena Lushnevska · poziom początkujący i zaawansowany",
        instr_pro_sub: "Kateryna Korniyuk · poziom zaawansowany i profesjonalny",
        vocalBookBtn: "Zapisz się na wokal →",
        instrBookBtn: "Zapisz się na lekcję →",
      },
      halls: {
        chip: "Wynajem sal",
        bookBtn: "Zarezerwuj salę →",
        title_html: "4 sale do <em>prób</em>",
        sub: "Wynajem przestrzeni do samodzielnych ćwiczeń, prób i wydarzeń. Zdjęcia sal pojawią się wkrótce.",
        blues: { name: "Sala «Blues»", badge: "Nagrania · Wokal", desc: "Mała akustycznie wygłuszona sala — idealna do nagrywania głosu. Jeśli masz własny sprzęt i potrzebujesz cichego, wygodnego miejsca — sala Blues." },
        jazz: { name: "Sala «Jazz»", badge: "Wokal · Fortepian · Mały band", desc: "Wyposażona sala do zajęć wokalnych, gry na fortepianie lub dla małego bandu. Kolumna, mikrofon, tablet z dostępem do podkładów, internet i fortepian Roland." },
        rock: { name: "Sala «Rock»", badge: "Największa · do 15 osób", desc: "Największa sala studia — do prób z własnym bandem, lekcji wokalu, fortepianu i wydarzeń do 15 osób. Perkusja, profesjonalne oświetlenie, lampy pierścieniowe." },
        count: { name: "Sala «Country»", badge: "Wokal · Fortepian · Grupy", desc: "Przestronna sala do lekcji wokalu lub gry na fortepianie. Nadaje się do małych zajęć grupowych — spotkajcie się razem w komfortowej przestrzeni." },
        pricingChip: "Wynajem · Cennik",
        hp_single: "Jednorazowo",
        hp_unit60: "/ 60 minut",
        hp_sub4h: "Karnet S · 4 godz.",
        hp_sub8h: "Karnet M · 8 godz.",
        hp_sub12h: "Karnet L · 12 godz.",
        hp_sub16h: "Karnet XL · 16 godz.",
        hp_perMonth: "/ miesiąc",
        hp_perHour65: "65 zł / godz.",
        hp_perHour60: "60 zł / godz.",
        hp_perHour55: "55 zł / godz.",
        hp_perHour50: "50 zł / godz.",
        hp_cond1: "Podczas wynajmu dostępny jest cały niezbędny sprzęt i pomoc administratora",
        hp_cond2: "Dostępne 4 sale — Rock, Jazz, Country, Blues",
        hp_cond3: "Rezerwacja potwierdzona dopiero po wpłacie zaliczki",
        hp_cond4: "Wydarzenia w kilku salach i wynajem sprzętu — cena indywidualna",
      },
      events: {
        chip: "Życie studia",
        title_html: "Wydarzenia &amp; <em>społeczność</em>",
        marqueeItems: ["Koncerty", "Koncerty domowe", "Intensywne", "Wieczory filmowe", "Masterclassy", "Eventy"],
        card1: { title: "Koncerty uczniów", type: "Regularnie", desc: "Żywe występy na scenie — najlepszy sposób na sprawdzenie się i zdobycie prawdziwego doświadczenia scenicznego.", cta: "Sprawdź harmonogram →" },
        card2: { title: "Koncerty domowe", type: "Format kameralny", desc: "Przytulne muzyczne wieczory w małym gronie. Żywa muzyka, ciepła atmosfera i prawdziwe emocje.", cta: "Dołącz do nas →" },
        card3: { title: "Masterclassy", type: "Intensywne", desc: "Intensywne zajęcia dla szybkiego rozwoju. Technika, scena, artyzm — wszystko naraz od profesjonalistów.", cta: "Zapisz się →" },
      },
      gallery: {
        chip: "Galeria",
        title_html: "Życie <em>studia w zdjęciach</em>",
        more: "Więcej zdjęć",
      },
      cert: {
        from: "od",
        btn: "Otrzymaj certyfikat →",
        chip: "Prezent",
        title_html: "Podaruj<br /><em>muzykę</em>",
        p1: "Certyfikat na lekcje — idealny prezent dla tych, którzy marzą o śpiewaniu, graniu lub odkryciu świata muzyki.",
        p2: "Ważny dla dowolnego kierunku: wokal, instrumenty, masterclassy.",
        cardTitle: "Certyfikat<br />podarunkowy",
        cardTop: "Lina's Music Studio · Warszawa · 2020",
        cardFooter: "Muzyka to najlepszy prezent · linasmusicgroup.org",
      },
      contact: {
        chip: "Kontakt",
        cityVal: '<a href="https://maps.app.goo.gl/wKpDDY1Lx38wNLuT8" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-underline-offset:3px;">Aleja Prymasa Tysiąclecia 66, Warszawa</a>',
        directionLabel: "Kierunek",
        title_html: "Rozpocznij swoją<br /><em>podróż</em>",
        sub: "Zapisz się na lekcję próbną lub zadaj dowolne pytanie — chętnie pomożemy Ci wybrać kierunek.",
        addressLabel: "Adres",
        formTitle_html: "Jak się <em style=\"font-style:italic;color:var(--teal)\">zapisać</em>",
        formNameLabel: "Imię *",
        formNamePlaceholder: "Twoje imię",
        formPhoneLabel: "Telefon *",
        formEmailLabel: "Email *",
        formMessageLabel: "Wiadomość (opcjonalnie)",
        formMessagePlaceholder: "Opowiedz o sobie — doświadczenie, cele, pytania...",
        formSubmit: "Napisz na Instagramie",
        writeIg: "Napisz na Instagramie",
        writeTg: "Napisz na Telegramie",
        bookingSub: "Aby zapisać się na zajęcia lub zarezerwować salę, <b>napisz do nas na Instagramie lub Telegramie</b>. Odpowiemy, pomożemy wybrać nauczyciela i dogodny termin.",
        formSelectDefault: "Wybierz kierunek",
      },
      footer: {
        support: "Wsparcie",
        collab: "Warunki współpracy",
      },
      validation: {
        nameRequired: "Proszę wpisać imię",
        phoneRequired: "Proszę wpisać numer telefonu",
        emailRequired: "Proszę wpisać adres email",
        emailInvalid: "Proszę wpisać poprawny adres email",
      },
      modal: {
        title: "Dziękujemy za zgłoszenie!",
        body: "Odpowiemy Ci w godzinach pracy.",
        igBtn: "Przejdź do Instagrama",
      },
      tagMap: {
        "Поп": "Pop", "Джаз": "Jazz", "Соул": "Soul", "Фолк": "Folk",
        "Рок": "Rock", "Опера": "Opera", "Экстрим": "Ekstrem",
        "Мюзикл": "Musical", "Рэп": "Rap", "Фортепиано": "Fortepian",
        "Гитара": "Gitara", "Укулеле": "Ukulele", "Дети": "Dzieci",
        "Взрослые": "Dorośli", "Начинающие": "Początkujący",
        "Рок-н-ролл": "Rock'n'Roll", "Вокал": "Wokal",
        "Групповые занятия": "Zajęcia grupowe",
        "Колонка + микрофон": "Głośnik + mikrofon",
        "Фортепиано Roland": "Fortepian Roland",
        "Планшет с минусами": "Tablet z podkładami",
        "Акустическая обработка": "Obróbka akustyczna",
        "Звукоизоляция": "Izolacja dźwiękowa", "Запись голоса": "Nagrywanie głosu",
        "Электронные барабаны": "Perkusja elektroniczna",
        "Проф. свет": "Oświetlenie prof.", "Кольцевые лампы": "Lampy pierścieniowe",
        "до 15 чел.": "do 15 osób",
      },
    },
  };

  function get(obj, path) {
    return path.split(".").reduce((o, k) => (o ? o[k] : undefined), obj);
  }

  function applyLang(lang) {
    const dict = translations[lang] || translations.ru;
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = String(new Date().getFullYear()); });
    document.querySelectorAll("[data-studio-years]").forEach((el) => { el.textContent = String(YEARS); });

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = fill(get(dict, el.dataset.i18n), lang);
      if (val !== undefined) el.textContent = val;
    });

    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const val = fill(get(dict, el.dataset.i18nHtml), lang);
      if (val !== undefined) el.innerHTML = val;
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const val = get(dict, el.dataset.i18nPlaceholder);
      if (val !== undefined) el.placeholder = val;
    });

    // Translate tags using tagMap
    const tagMap = dict.tagMap || {};
    // Elements rendered from content.js carry their own data-i18n keys, so skip them here
    [".tc-tag", ".ftag", ".hf"].forEach((sel) => {
      document.querySelectorAll(sel + ":not([data-i18n])").forEach((el) => {
        if (!el.dataset.tagRu) el.dataset.tagRu = el.textContent.trim();
        const translated = tagMap[el.dataset.tagRu];
        el.textContent = translated !== undefined ? translated : el.dataset.tagRu;
      });
    });
    document.querySelectorAll(".vlink:not([data-i18n])").forEach((el) => {
      if (!el.dataset.tagRu) el.dataset.tagRu = el.textContent.trim();
      const raw = el.dataset.tagRu;
      const prefix = raw.startsWith("▶︎ ") ? "▶︎ " : "";
      const word = prefix ? raw.slice(prefix.length) : raw;
      const translated = tagMap[word];
      el.textContent = translated !== undefined ? prefix + translated : raw;
    });

    // Update marquee
    const marqueeTrack = document.querySelector(".marquee-track");
    if (marqueeTrack) {
      const items = get(dict, "events.marqueeItems") || [];
      const double = [...items, ...items];
      marqueeTrack.innerHTML = double.map((t) => `<span>${t}</span>`).join("");
    }

    const labelMap = { ru: "RU", en: "EN", pl: "PL", be: "BE" };
    const lbl = document.getElementById("langSelectLabel");
    if (lbl) lbl.textContent = labelMap[lang] || lang.toUpperCase();

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    localStorage.setItem("lang", lang);
    window._currentLang = lang;

    // Refresh dynamic pricing panels
    if (window.refreshPricingPanels) window.refreshPricingPanels();
  }

  function t(key, fallback) {
    const dict = translations[window._currentLang || "ru"];
    const val = get(dict, key);
    return val !== undefined ? val : (fallback || key);
  }

  // Deep-merge extra strings (used by content-render.js for cards from content.js)
  function addTranslations(extra) {
    function merge(target, src) {
      Object.keys(src).forEach((k) => {
        const v = src[k];
        if (v && typeof v === "object" && !Array.isArray(v)) {
          if (!target[k] || typeof target[k] !== "object") target[k] = {};
          merge(target[k], v);
        } else {
          target[k] = v;
        }
      });
    }
    Object.keys(extra).forEach((lang) => {
      if (!translations[lang]) translations[lang] = {};
      merge(translations[lang], extra[lang]);
    });
  }

  function tr(lang, key) {
    return get(translations[lang] || translations.ru, key);
  }

  window.i18n = { t, tr, setLang: applyLang, addTranslations };
  window._currentLang = "ru";

  document.addEventListener("DOMContentLoaded", function () {
    const supported = ["ru", "en", "pl", "be"];
    const saved = localStorage.getItem("lang");
    if (saved && supported.includes(saved)) {
      applyLang(saved);
      return;
    }
    // Auto-detect from browser language
    const browserLangs = navigator.languages || [navigator.language || "ru"];
    let detected = "ru";
    for (const bl of browserLangs) {
      const code = bl.toLowerCase().split("-")[0];
      if (code === "uk") { detected = "ru"; break; } // Ukrainian → Russian fallback
      if (supported.includes(code)) { detected = code; break; }
    }
    applyLang(detected);
  });
})();
