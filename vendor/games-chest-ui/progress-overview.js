/* Games supply counts and dialog content. */
(() => {
  const copy = {
    pl: ['Moje postępy', 'Zamknij', 'Wygrane partie', 'Ukończone partie', 'Puchary za cele dzienne', 'Odblokowane nagrody', 'Następna nagroda', 'Wszystkie nagrody odblokowane'],
    en: ['My progress', 'Close', 'Games won', 'Completed games', 'Daily goal trophies', 'Unlocked rewards', 'Next reward', 'All rewards unlocked'],
    de: ['Mein Fortschritt', 'Schließen', 'Gewonnene Spiele', 'Abgeschlossene Spiele', 'Pokale für Tagesziele', 'Freigeschaltete Belohnungen', 'Nächste Belohnung', 'Alle Belohnungen freigeschaltet'],
    es: ['Mi progreso', 'Cerrar', 'Partidas ganadas', 'Partidas completadas', 'Trofeos de objetivos diarios', 'Recompensas desbloqueadas', 'Próxima recompensa', 'Todas las recompensas desbloqueadas'],
    fr: ['Ma progression', 'Fermer', 'Parties gagnées', 'Parties terminées', 'Trophées des objectifs quotidiens', 'Récompenses débloquées', 'Prochaine récompense', 'Toutes les récompenses débloquées'],
    it: ['I miei progressi', 'Chiudi', 'Partite vinte', 'Partite completate', 'Trofei degli obiettivi giornalieri', 'Premi sbloccati', 'Prossimo premio', 'Tutti i premi sbloccati'],
    uk: ['Мій поступ', 'Закрити', 'Виграні партії', 'Завершені партії', 'Кубки за щоденні цілі', 'Відкриті нагороди', 'Наступна нагорода', 'Усі нагороди відкрито'],
    ar: ['تقدّمي', 'إغلاق', 'المباريات الفائزة', 'المباريات المكتملة', 'كؤوس الأهداف اليومية', 'المكافآت المفتوحة', 'المكافأة التالية', 'تم فتح جميع المكافآت'],
    hi: ['मेरी प्रगति', 'बंद करें', 'जीते गए खेल', 'पूरे हुए खेल', 'दैनिक लक्ष्य की ट्रॉफ़ियाँ', 'अनलॉक हुए इनाम', 'अगला इनाम', 'सभी इनाम अनलॉक हो गए'],
    'zh-Hans': ['我的进度', '关闭', '获胜局数', '已完成的对局', '每日目标奖杯', '已解锁奖励', '下一项奖励', '已解锁全部奖励'],
  };
  const solitaireCopy = {
    'pl': ["Rozliczone partie", "Wygrane", "Przegrane", "Tylko partie z zapisanym wynikiem", "Łączny odsetek wygranych", "Wygrane", "Brak wyników do obliczenia odsetka.", "Odsetek po każdej partii", "Partia {game}", "Pierwszy punkt {first}, ostatni {last}."],
    'en': ["Games recorded", "Wins", "Losses", "Recorded results only", "Overall win rate", "Wins", "No results to calculate a win rate yet.", "Win rate after each game", "Game {game}", "First point {first}, last point {last}."],
    'es': ["Partidas registradas", "Victorias", "Derrotas", "Solo resultados registrados", "Porcentaje global de victorias", "Victorias", "Aún no hay resultados para calcular el porcentaje.", "Porcentaje de victorias tras cada partida", "Partida {game}", "Primer punto {first}, último punto {last}."],
    'de': ["Gewertete Partien", "Siege", "Niederlagen", "Nur erfasste Ergebnisse", "Gesamtgewinnquote", "Siege", "Für die Berechnung liegen noch keine Ergebnisse vor.", "Gewinnquote nach jeder Partie", "Partie {game}", "Erster Punkt {first}, letzter Punkt {last}."],
    'zh-Hans': ["已记录对局", "胜场", "失败", "仅含已记录的结果", "总胜率", "胜局", "暂无可用于计算胜率的结果。", "每局结束后的胜率", "第 {game} 局", "首个数据点 {first}，末个数据点 {last}。"],
    'hi': ["दर्ज खेल", "जीत", "हार", "केवल दर्ज नतीजे", "कुल जीत का प्रतिशत", "जीत", "जीत का प्रतिशत निकालने के लिए अभी नतीजे उपलब्ध नहीं हैं।", "हर बाज़ी के बाद जीत का प्रतिशत", "बाज़ी {game}", "पहला बिंदु {first}, आखिरी बिंदु {last}।"],
    'fr': ["Parties comptabilisées", "Victoires", "Défaites", "Résultats enregistrés uniquement", "Taux de victoire global", "Victoires", "Aucun résultat pour calculer le taux de victoire.", "Taux de victoire après chaque partie", "Partie {game}", "Premier point {first}, dernier point {last}."],
    'ar': ["المباريات المسجلة", "انتصارات", "الخسائر", "النتائج المسجّلة فقط", "نسبة الفوز الإجمالية", "الانتصارات", "لا توجد نتائج لحساب نسبة الفوز بعد.", "نسبة الفوز بعد كل مباراة", "المباراة {game}", "النقطة الأولى {first} والأخيرة {last}."],
    'it': ["Partite registrate", "Vittorie", "Sconfitte", "Solo risultati registrati", "Percentuale complessiva di vittorie", "Vittorie", "Non ci sono ancora risultati per calcolare la percentuale.", "Percentuale di vittorie dopo ogni partita", "Partita {game}", "Primo punto {first}, ultimo punto {last}."],
    'uk': ["Зараховані партії", "Перемоги", "Поразки", "Лише записані результати", "Загальна частка перемог", "Перемоги", "Поки що немає результатів для обчислення частки перемог.", "Частка перемог після кожної партії", "Партія {game}", "Перша точка {first}, остання {last}."],
  };
  const icons = { wins: '🏆', completed: '✓', dailyTrophies: '🏆' };

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function counter(symbol) {
    const node = element('span', 'gc-progress-overview__counter');
    const icon = element('span', '', symbol);
    const value = element('bdi');
    node.setAttribute('aria-hidden', 'true');
    node.append(icon, value);
    return { node, icon, value };
  }

  // Only actual game results belong on the timeline. Legacy counters can
  // include additional wins with no known game or position in the sequence.
  function paintSolitaire(section, language, number, { outcomes, wins, losses, lossLabel, extraMetrics = [] }) {
    const [recorded, won, lost, partial, title, sample, empty, trendTitle, game, range] =
      solitaireCopy[language] ?? solitaireCopy.en;
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
    let recordedWins = 0;
    const trend = outcomes.map((result, index) => {
      if (result === 'win') recordedWins++;
      else if (result !== 'loss') throw new TypeError('Expected a win or loss in solitaire outcomes');
      return recordedWins / (index + 1);
    });
    const total = trend.length;
    wins ??= recordedWins;
    losses ??= total - recordedWins;
    const heading = element('div', 'gc-win-rate__heading');
    heading.append(element('h3', '', title), element('strong', '', total ? percent.format(trend.at(-1)) : '—'));
    const fraction = element('p');
    if (total) {
      const ratio = element('bdi', '', number.format(recordedWins) + ' / ' + number.format(total));
      ratio.dir = 'ltr';
      fraction.append(sample, ' · ', ratio);
      if (total !== wins + losses) fraction.append(' · ', partial);
    } else {
      fraction.textContent = empty;
    }
    section.replaceChildren(heading, fraction);
    if (total) {
      const chart = element('div', 'gc-win-rate__chart');
      const axis = element('div', 'gc-win-rate__axis');
      axis.setAttribute('aria-hidden', 'true');
      for (const tick of [1, .5, 0]) axis.append(element('span', '', percent.format(tick)));
      const plot = svg('svg', {
        viewBox: '0 0 240 100', preserveAspectRatio: 'none', role: 'img',
        'aria-label': range.replace('{first}', percent.format(trend[0])).replace('{last}', percent.format(trend.at(-1)))
      });
      const step = total > 1 ? 236 / (total - 1) : 0;
      const y = rate => (98 - 96 * rate).toFixed(2);
      plot.append(
        svg('path', { d: 'M2 2H238 M2 50H238 M2 98H238' }),
        svg('polyline', { points: trend.map((rate, i) => (2 + step * i).toFixed(2) + ',' + y(rate)).join(' ') }),
        svg('circle', { cx: total > 1 ? 238 : 2, cy: y(trend.at(-1)), r: 2 })
      );
      const games = element('div', 'gc-win-rate__games');
      const caption = n => element('bdi', '', game.replace('{game}', number.format(n)));
      games.append(caption(1));
      if (total > 1) games.append(caption(total));
      chart.append(axis, plot, games);
      section.append(element('h4', '', trendTitle), chart);
    }
    return [[recorded, wins + losses], [won, wins], [lossLabel ?? lost, losses], ...extraMetrics];
  }

  function svg(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  function mount({ trigger, dialog, metricsList, beforeOpen, onOpen, onClose }) {
    trigger.type = 'button';
    trigger.classList.add('gc-progress-overview__trigger');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);

    const row = element('span', 'gc-progress-overview__row');
    row.translate = false;
    const title = element('strong', 'gc-progress-overview__name');
    const primaryCounter = counter();
    const rewardCounter = counter('🎁');
    const chevron = element('span', 'gc-progress-overview__chevron', '›');
    chevron.setAttribute('aria-hidden', 'true');
    row.append(title, primaryCounter.node, rewardCounter.node, chevron);
    trigger.prepend(row);

    dialog.classList.add('gc-progress-overview');
    const dialogWindow = GamesChestDialogWindow.mount(dialog, {
      accentHeader: true,
      headingId: dialog.getAttribute('aria-labelledby') || undefined,
      restoreFocus: () => {
        trigger.focus({ preventScroll: true });
        onClose?.();
      },
    });
    dialogWindow.body.classList.add('gc-progress-overview__body');
    const rewardStatus = element('p', 'gc-progress-overview__reward-status');
    rewardStatus.translate = false;
    const statusTitle = element('strong');
    const statusCount = element('bdi');
    const statusDetail = element('span');
    rewardStatus.append(statusTitle, statusCount, statusDetail);
    dialogWindow.body.prepend(rewardStatus);

    let winRate;
    let paintMetrics = () => {};
    metricsList?.classList.add('gc-progress-overview__metrics');
    trigger.addEventListener('click', () => {
      beforeOpen?.();
      paintMetrics();
      dialogWindow.open();
      onOpen?.();
    });

    let latest;
    window.GamesChestCoins?.attach(trigger, dialog, () => { if (latest) render(latest); });
    return render;
    function render(options) {
      latest = options;
      const { language, primary, rewards, metrics, solitaire, coins = window.GamesChestCoins?.render(), description = [] } = options;
      const [name, closeLabel, wins, completed, trophies, rewardLabel, nextLabel, allRewardsLabel] = copy[language] ?? copy.en;
      const number = new Intl.NumberFormat(language);
      const kindLabels = { wins, completed, dailyTrophies: trophies };
      const primaryValue = number.format(primary.count);
      if (!solitaire && winRate) winRate.hidden = true;
      if (metricsList && (metrics || solitaire)) {
        paintMetrics = () => {
          let rows;
          if (solitaire) {
            if (!winRate) {
              winRate = element('section', 'gc-win-rate');
              winRate.translate = false;
              metricsList.after(winRate);
            }
            winRate.hidden = false;
            rows = paintSolitaire(winRate, language, number, solitaire());
          } else {
            rows = metrics();
          }
          metricsList.replaceChildren(...rows.map(([label, count]) => {
            const row = element('div', solitaire ? '' : 'stat');
            // Already formatted durations and fractions are not decimal numbers.
            const formatted = typeof count === 'string' && Number.isNaN(Number(count));
            const value = element('dd', '', formatted ? count : number.format(count));
            if (formatted) value.dir = 'auto';
            row.append(element('dt', '', label ?? completed), value);
            return row;
          }));
        };
        if (dialog.open) paintMetrics();
      }

      title.textContent = name;
      dialogWindow.render({ heading: name, closeLabel });
      primaryCounter.icon.textContent = icons[primary.kind];
      primaryCounter.value.textContent = primaryValue;
      const accessible = [name, kindLabels[primary.kind] + ': ' + primaryValue];

      const hasRewards = rewards?.total > 0;
      const rewardFraction = hasRewards ? number.format(rewards.unlocked) + '/' + number.format(rewards.total) : '';
      rewardCounter.node.hidden = !hasRewards;
      if (hasRewards) {
        rewardCounter.value.textContent = rewardFraction;
        accessible.push(rewardLabel + ': ' + rewardFraction);
      }
      if (coins) {
        if (coins.node.parentNode !== row) chevron.before(coins.node);
        accessible.push(coins.label);
      }
      trigger.setAttribute('aria-label', [...accessible, ...description].join(' · '));

      const allRewardsUnlocked = hasRewards && rewards.unlocked >= rewards.total;
      const next = allRewardsUnlocked ? undefined : rewards?.next;
      rewardStatus.hidden = !allRewardsUnlocked && !next;
      statusTitle.textContent = allRewardsUnlocked ? allRewardsLabel : next ? nextLabel + ' · ' + next.name : '';
      const progress = allRewardsUnlocked ? rewardFraction : next?.goal != null
        ? number.format(next.count) + '/' + number.format(next.goal) : '';
      statusCount.hidden = !progress;
      statusCount.textContent = progress;
      statusDetail.hidden = !next?.detail;
      statusDetail.textContent = next?.detail ?? '';
    };
  }

  window.GamesChestProgressOverview = { mount };
})();
