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

    let paintMetrics = () => {};
    metricsList?.classList.add('gc-progress-overview__metrics');
    trigger.addEventListener('click', () => {
      beforeOpen?.();
      paintMetrics();
      dialogWindow.open();
      onOpen?.();
    });

    return function render({ language, primary, rewards, metrics, description = [] }) {
      const [name, closeLabel, wins, completed, trophies, rewardLabel, nextLabel, allRewardsLabel] = copy[language] ?? copy.en;
      const number = new Intl.NumberFormat(language);
      const kindLabels = { wins, completed, dailyTrophies: trophies };
      const primaryValue = number.format(primary.count);
      if (metricsList && metrics) {
        paintMetrics = () => {
          metricsList.replaceChildren(...metrics().map(([label, count]) => {
            const row = element('div', 'stat');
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
