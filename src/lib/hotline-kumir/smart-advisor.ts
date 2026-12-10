import { analyzeKumirDraft } from './kumir-interpreter.ts';
import type { Direction, LevelDefinition, WorldSnapshot } from './types.ts';

export type HintTier = 1 | 2 | 3;

export interface ContextualHintResult {
  stageKey: string;
  tier: HintTier;
  text: string;
  tone: 'cyan' | 'amber' | 'pink';
}

export interface HintContext {
  inTerminal?: boolean;
  lastLinuxErr?: string;
  lastLinuxCmd?: string;
}

const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

const WORD_TO_DIR: Record<string, Direction> = {
  вверх: 'UP',
  вниз: 'DOWN',
  влево: 'LEFT',
  вправо: 'RIGHT',
};

function describeRelativeDir(fromX: number, fromY: number, toX: number, toY: number): string {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const parts: string[] = [];
  if (Math.abs(dx) > 0) parts.push(dx > 0 ? 'справа' : 'слева');
  if (Math.abs(dy) > 0) parts.push(dy > 0 ? 'снизу' : 'сверху');
  return parts.length > 0 ? parts.join('-') : 'на текущей клетке';
}

function getTerminalContextualHint(
  snap: WorldSnapshot,
  tier: HintTier,
  ctx?: HintContext
): ContextualHintResult {
  const err = (ctx?.lastLinuxErr || '').toLowerCase();
  const missing = snap.missingLinuxFlags;

  if (err.includes('отказано в доступе') || err.includes('права 000')) {
    if (snap.levelId === 3) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: У файла coords.txt сняты права на чтение (000), но владелец — твой пользователь.',
        2: 'Старший [2/3]: Добавь право чтения командой «chmod +r <путь>» (см. man chmod), затем прочитай файл.',
        3: 'Старший [3/3]: Выполни: chmod +r /opt/vault/coords.txt && cat /opt/vault/coords.txt',
      };
      return { stageKey: 'term-err-perm-l3', tier, text: texts[tier], tone: 'amber' };
    }
    if (snap.levelId === 4) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: Каталог /srv/secret принадлежит root — оператор ops не может прочитать его напрямую.',
        2: 'Старший [2/3]: Посмотри расписание «cat /etc/crontab» — там root-скрипт с правами 777. Допиши в него команду через «>>».',
        3: 'Старший [3/3]: Выполни: echo "tar -czf /mnt/usb/audit.tar.gz /srv/secret" >> /opt/scripts/backup.sh',
      };
      return { stageKey: 'term-err-perm-l4', tier, text: texts[tier], tone: 'amber' };
    }
  }

  if (err.includes('unprotected private key') || err.includes('600')) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: SSH отвергает приватный ключ, потому что он открыт для чтения другим пользователям.',
      2: 'Старший [2/3]: Закрой доступ для всех кроме владельца командой «chmod 600 <ключ>».',
      3: 'Старший [3/3]: Выполни: chmod 600 /home/root_backup/.ssh/id_rsa',
    };
    return { stageKey: 'term-err-ssh-perm', tier, text: texts[tier], tone: 'amber' };
  }

  if (err.includes('укажите порт') || err.includes('connection refused')) {
    if (snap.levelId === 4) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: Демон guard-grid слушает конкретный локальный порт — нужно передать его через --port.',
        2: 'Старший [2/3]: Узнай порт службы через «ss -tulpn» или «ps aux», а затем запусти сброс с правами из «sudo -l».',
        3: 'Старший [3/3]: Выполни: sudo gridctl reset --port 9090 --no-alarm',
      };
      return { stageKey: 'term-err-port-l4', tier, text: texts[tier], tone: 'amber' };
    }
    if (snap.levelId === 5) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: Сервис sshd-backup работает не на стандартном 22-м порту.',
        2: 'Старший [2/3]: Посмотри порт в «ss -tulpn» или «ps aux» и передай его в scp флагом «-P <порт>».',
        3: 'Старший [3/3]: Выполни: scp -P 2222 -i /home/root_backup/.ssh/id_rsa master@127.0.0.1:/vault/dump.sql /mnt/usb/',
      };
      return { stageKey: 'term-err-port-l5', tier, text: texts[tier], tone: 'amber' };
    }
  }

  if (err.includes('неверный pin') || err.includes('отозван')) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Файл .gate.conf.bak устарел! В каталоге есть скрытый рабочий конфиг.',
      2: 'Старший [2/3]: Посмотри все файлы включая скрытые через «ls -la» и прочитай «.gate.conf».',
      3: 'Старший [3/3]: Выполни: ls -la && cat .gate.conf && unlock 4821',
    };
    return { stageKey: 'term-err-pin-l1', tier, text: texts[tier], tone: 'amber' };
  }

  // Stage-based hints per level
  if (snap.levelId === 1) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: В домашнем каталоге лежит скрытый файл с актуальным PIN-кодом шлюза.',
      2: 'Старший [2/3]: Используй «ls -la», открой актуальный «.gate.conf» командой «cat» и передай PIN в «unlock».',
      3: 'Старший [3/3]: cat .gate.conf → unlock 4821',
    };
    return { stageKey: 'term-l1', tier, text: texts[tier], tone: 'cyan' };
  }

  if (snap.levelId === 2) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Токен доступа лежит в /srv/desk, а ID камеры и лазера покажут статусы утилит охраны.',
      2: 'Старший [2/3]: Прочитай «~/.bash_history», «/srv/desk/.env», затем проверь «camctl status» и «laserctl status».',
      3: 'Старший [3/3]: camctl off cam-01 NEON-774 && laserctl off L1 NEON-774',
    };
    return { stageKey: 'term-l2', tier, text: texts[tier], tone: 'cyan' };
  }

  if (snap.levelId === 3) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Для vault_unlock нужны два параметра: VAULT_ID из /opt/vault/coords.txt и ключ из дампа памяти (.dmp).',
      2: 'Старший [2/3]: Сними права 000 через «chmod +r /opt/vault/coords.txt», найди .dmp в /home, достань строку PASS_B64 и декодируй через «base64 -d».',
      3: 'Старший [3/3]: chmod +r /opt/vault/coords.txt && cat /opt/vault/coords.txt → strings /home/analyst/.cache/core.dmp | grep PASS → echo TUVPQS05MDI= | base64 -d → vault_unlock A03 MEOA-902',
    };
    return { stageKey: 'term-l3', tier, text: texts[tier], tone: 'cyan' };
  }

  if (snap.levelId === 4) {
    if (missing.includes('GRID_RESET')) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: Сначала сбрось охранную сетку: узнай порт guard-grid и проверь свои права sudo.',
        2: 'Старший [2/3]: Выполни «ss -tulpn» и «sudo -l», затем запусти «sudo gridctl reset --port <PORT> --no-alarm».',
        3: 'Старший [3/3]: sudo gridctl reset --port 9090 --no-alarm',
      };
      return { stageKey: 'term-l4-grid', tier, text: texts[tier], tone: 'cyan' };
    }
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Сетка сброшена! Осталось выгрузить закрытый каталог /srv/secret на флешку /mnt/usb через root-скрипт в cron.',
      2: 'Старший [2/3]: Посмотри «cat /etc/crontab» и «ls -la /opt/scripts/backup.sh» (права 777). Допиши туда команду архивации через «>>».',
      3: 'Старший [3/3]: echo "tar -czf /mnt/usb/audit.tar.gz /srv/secret" >> /opt/scripts/backup.sh',
    };
    return { stageKey: 'term-l4-cron', tier, text: texts[tier], tone: 'cyan' };
  }

  // Level 5
  if (missing.includes('SCP_DUMP_DONE')) {
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Найди резервный ключ id_rsa, поправь ему права, узнай порт sshd-backup и скачай /vault/dump.sql на /mnt/usb/.',
      2: 'Старший [2/3]: Используй «find / -name "id_rsa" 2>/dev/null», «chmod 600 ...», «ss -tulpn» и «scp -P <PORT> -i <KEY> master@127.0.0.1:/vault/dump.sql /mnt/usb/».',
      3: 'Старший [3/3]: chmod 600 /home/root_backup/.ssh/id_rsa && scp -P 2222 -i /home/root_backup/.ssh/id_rsa master@127.0.0.1:/vault/dump.sql /mnt/usb/',
    };
    return { stageKey: 'term-l5-scp', tier, text: texts[tier], tone: 'cyan' };
  }

  const l5LogTexts: Record<HintTier, string> = {
    1: 'Старший [1/3]: Дамп скачан! Осталось зачистить /var/log/access.log. Почитай правила в /etc/audit/rules.conf перед удалением.',
    2: 'Старший [2/3]: Удаление через «rm» сломает inode и поднимет тревогу. Обнули размер файла через «truncate -s 0» (или прими бой после «rm»).',
    3: 'Старший [3/3]: truncate -s 0 /var/log/access.log',
  };
  return { stageKey: 'term-l5-log', tier, text: l5LogTexts[tier], tone: 'cyan' };
}

export function getContextualHint(
  snap: WorldSnapshot,
  levelDef: LevelDefinition,
  tier: HintTier,
  ctx?: HintContext
): ContextualHintResult {
  if (ctx?.inTerminal && !snap.hackCompleted) {
    return getTerminalContextualHint(snap, tier, ctx);
  }

  // 0. Level 6 Rooftop Boss Hints
  if (snap.isBossLevel && snap.boss) {
    const boss = snap.boss;
    if (boss.hp <= 0) {
      const relExit = describeRelativeDir(snap.player.x, snap.player.y, snap.exitPos.x, snap.exitPos.y);
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Железный Архитектор повержен! Борт эвакуации (E) открыт (${relExit}).`,
        2: `Старший [2/3]: Двигайся к северной кромке площадки (${snap.exitPos.x},${snap.exitPos.y}) на эвакуацию.`,
        3: 'Старший [3/3]: Ограничение РЭБ снято — можно пройти к (10,1) циклом «нц пока сверху свободно вверх кц».',
      };
      return { stageKey: 'boss-extract', tier, text: texts[tier], tone: 'cyan' };
    }
    if (boss.phase === 1) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: В Фазе 1 босс даёт 3 очереди и перегревается на 2 такта. Пиши цикл «нц» с проверкой «если под прицелом»!',
        2: 'Старший [2/3]: Уклоняйся через «уворот» (КД проверяй через «если уворот готов»), а в перегрев («если босс уязвим») бей из пистолета («выстрел») или «нож» вплотную.',
        3: 'Старший [3/3]: нц 10 раз\n  если под прицелом то если уворот готов то уворот влево иначе вправо все иначе если босс уязвим и босс в прицеле и есть патроны то выстрел иначе перезарядка все все\nкц',
      };
      return { stageKey: 'boss-phase-1', tier, text: texts[tier], tone: 'amber' };
    }
    if (boss.phase === 2) {
      const texts: Record<HintTier, string> = {
        1: 'Старший [1/3]: Фаза 2 (Щит и Таран)! В боковых нишах (x=1, x=19) включились энергопилоны (P), а после 2 залпов босс идёт на таран.',
        2: 'Старший [2/3]: Подставь любую колонну 2×2 (##) на линию красного тарана и сделай «уворот» в сторону — босс оглушится на 2 такта, и «нож» нанесёт 3 HP крита!',
        3: 'Старший [3/3]: Проверяй «если босс оглушен и рядом босс то нож», а с дистанции стреляй по пилонам (P) или дождись окна после тарана.',
      };
      return { stageKey: 'boss-phase-2', tier, text: texts[tier], tone: 'pink' };
    }
    const texts: Record<HintTier, string> = {
      1: 'Старший [1/3]: Фаза 3 (Красный протокол)! Укрытия снесены, турели бьют по X=7 и X=13 — проверяй «слева опасно» / «справа опасно» перед перекатом.',
      2: 'Старший [2/3]: Выбирай безопасное направление уворота («если уворот готов и не справа опасно и справа свободно то уворот вправо ...»), лови оглушение о колонны и добивай ножом/пистолетом.',
      3: 'Старший [3/3]: Вынеси уклонение и контратаку в отдельные подпрограммы «алг Уклонение» и «алг Атака», вызывая их внутри «нц пока босс ...» или «нц 12 раз».',
    };
    return { stageKey: 'boss-phase-3', tier, text: texts[tier], tone: 'pink' };
  }

  // 1. Heavy Shielded Bear in combat
  if (snap.phase === 'GBR_BREACH_COMBAT') {
    const shieldedBear = snap.enemies.find((e) => e.isGbr && e.kind === 'gbr_bear' && e.status === 'active' && e.shielded);
    if (shieldedBear) {
      const rel = describeRelativeDir(snap.player.x, snap.player.y, shieldedBear.x, shieldedBear.y);
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Впереди тяжёлый «Медведь» (${rel}) со включённым силовым щитом — лобовой удар отразится.`,
        2: 'Старший [2/3]: Сначала сбей его щит ЭМИ-маячком командой «бросить [напр]», затем сразу «оглушить» и «обезвредить».',
        3: 'Старший [3/3]: Пример связки: если рядом враг то бросить; оглушить; обезвредить все',
      };
      return { stageKey: 'combat-bear', tier, text: texts[tier], tone: 'pink' };
    }
  }

  // 2. Required clue check
  const missingReq = snap.interactables.find((i) => i.required && !i.inspected);
  if (missingReq) {
    const rel = describeRelativeDir(snap.player.x, snap.player.y, missingReq.x, missingReq.y);
    const artTitle = missingReq.artifact?.title || missingReq.name;
    const texts: Record<HintTier, string> = {
      1: `Старший [1/3]: Сначала забери ключевой артефакт «${artTitle}» [?] (${rel}) — без него не знаешь, что искать в системе.`,
      2: `Старший [2/3]: Подойди к жёлтому маркеру [?] (${rel}) и выполни команду «осмотреть» (или «осмотреть <направление>»).`,
      3: `Старший [3/3]: От текущей позиции дойди до клетки рядом с (${missingReq.x},${missingReq.y}) и вызови «осмотреть».`,
    };
    return { stageKey: `clue-${missingReq.id}`, tier, text: texts[tier], tone: 'amber' };
  }

  // 3. Terminal not hacked yet
  if (!snap.hackCompleted) {
    const distToTerm = Math.abs(snap.player.x - snap.terminalPos.x) + Math.abs(snap.player.y - snap.terminalPos.y);
    if (distToTerm <= 1) {
      return {
        stageKey: 'at-terminal',
        tier,
        text: 'Старший: Ты уже у терминала (T)! Введи команду «подключиться», чтобы войти в систему.',
        tone: 'cyan',
      };
    }

    const relTerm = describeRelativeDir(snap.player.x, snap.player.y, snap.terminalPos.x, snap.terminalPos.y);
    if (snap.levelId === 1) {
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Проберись с тротуара в сторожку к ПК (T) (${relTerm}). Наведи мышь на карту, чтобы увидеть координаты и зоны.`,
        2: 'Старший [2/3]: Поднимись к проходу в стене (2 шага вверх) и пройди вправо в пост охраны к (T). Длинный шаг сверни в «нц N раз ... кц».',
        3: 'Старший [3/3]: вверх; вверх; нц 4 раз вправо кц; подключиться',
      };
      return { stageKey: 'reach-term-1', tier, text: texts[tier], tone: 'cyan' };
    }
    if (snap.levelId === 2) {
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Иди к стойке ресепшена (T) (${relTerm}). Шлюз в центре закрыт, но в левом зале к стойке путь свободен.`,
        2: 'Старший [2/3]: Пройди через главный вход в холл, спустись к стойке (T) и введи «подключиться». Старайся укладываться в 6 рапортов.',
        3: 'Старший [3/3]: От входа (5,3) шагни на (6,4) и введи «подключиться».',
      };
      return { stageKey: 'reach-term-2', tier, text: texts[tier], tone: 'cyan' };
    }
    if (snap.levelId === 3) {
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Кабинет с ПК (T) (${relTerm}) прикрывает зоркий Ворон (обзор 3 клетки!). Используй укрытие (C) и приманку.`,
        2: 'Старший [2/3]: Встань рядом с перегородкой C(10,3), введи «укрыться» и отвлеки Ворона командой «бросить вправо», затем ныряй в кабинет (T).',
        3: 'Старший [3/3]: нц 4 раз вправо кц; вверх; нц 5 раз вправо кц; вниз; укрыться; бросить вправо; вниз; вправо; вправо; вниз; подключиться',
      };
      return { stageKey: 'reach-term-3', tier, text: texts[tier], tone: 'cyan' };
    }
    if (snap.levelId === 4) {
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: Пульт ЦОД (T) (${relTerm}) в центре зала. К нему ведёт тихий обход через нижнюю галерею или силовой прорыв через западный лазер.`,
        2: 'Старший [2/3]: В нижней галерее нет камер и лазеров — спустись вниз к строкам 7–8 и пройди вправо к (T). Или погаси западный лазер командой «отключить».',
        3: 'Старший [3/3]: нц 4 раз вправо кц; нц 5 раз вниз кц; нц 8 раз вправо кц; подключиться',
      };
      return { stageKey: 'reach-term-4', tier, text: texts[tier], tone: 'cyan' };
    }
    const texts: Record<HintTier, string> = {
      1: `Старший [1/3]: Главный терминал ядра (T) (${relTerm}) за лазерным щитом L5-core. Сначала можешь заглушить южную катушку (*) — она обесточит лазер!`,
      2: 'Старший [2/3]: Пройди в зал, спустись к западной катушке *(6,9), вызови «пометить» (лазер L5-core погаснет), затем поднимись к (T).',
      3: 'Старший [3/3]: нц 4 раз вправо кц; нц 6 раз вниз кц; вправо; пометить; нц 6 раз вправо кц; нц 3 раз вверх кц; подключиться',
    };
    return { stageKey: 'reach-term-5', tier, text: texts[tier], tone: 'cyan' };
  }

  // 4. Relays remaining
  if (snap.paintedCount < snap.requiredPaintCount) {
    if (snap.levelId === 3) {
      const texts: Record<HintTier, string> = {
        1: `Старший [1/3]: ${snap.relayLabel} (${snap.paintedCount}/${snap.requiredPaintCount}) — ${snap.relayPurpose}.`,
        2: 'Старший [2/3]: Все 3 секции шины идут подряд по горизонтали в южном пролёте (y=8). Пройди их циклом «нц 3 раз ... кц» с командой «пометить».',
        3: 'Старший [3/3]: Спустись к (15,8) и выполни: нц 3 раз вправо; пометить кц',
      };
      return { stageKey: 'relays-l3', tier, text: texts[tier], tone: 'cyan' };
    }
    const texts: Record<HintTier, string> = {
      1: `Старший [1/3]: Осталось активировать ${snap.relayLabel} (${snap.paintedCount}/${snap.requiredPaintCount}) — ${snap.relayPurpose}.`,
      2: `Старший [2/3]: Доберись до светящегося узла (*) на карте и выполни «пометить».${snap.levelId >= 4 ? ' На этом объекте два таких узла.' : ''}`,
      3: `Старший [3/3]: ${levelDef.hints[2] || levelDef.hints[0] || 'Встань точно на клетку (*) и введи «пометить».'}`,
    };
    return { stageKey: `relays-${snap.levelId}`, tier, text: texts[tier], tone: 'cyan' };
  }

  // 5. Exit unlocked -> extraction
  const relExit = describeRelativeDir(snap.player.x, snap.player.y, snap.exitPos.x, snap.exitPos.y);
  const contractNote =
    !snap.algoContractCompleted && snap.algoContractRequiredForS
      ? ` Для ранга S выполни: ${snap.algoContractLabel}.`
      : '';
  const texts: Record<HintTier, string> = {
    1: `Старший [1/3]: Все цели выполнены! ${snap.exitLabel} открыт (${relExit}). Двигайся на эвакуацию.${contractNote}`,
    2: `Старший [2/3]: Проложи маршрут к зелёной точке ${snap.exitLabel} (${snap.exitPos.x},${snap.exitPos.y}), следя за лучами камер и патрулями.${contractNote}`,
    3: `Старший [3/3]: ${levelDef.hints[2] || `Иди к (${snap.exitPos.x},${snap.exitPos.y}) — впереди ${snap.exitLabel}.`}`,
  };
  return { stageKey: `extract-${snap.levelId}`, tier, text: texts[tier], tone: 'cyan' };
}

export function getDraftAdvice(
  source: string,
  snap: WorldSnapshot
): { text: string; tone: 'amber' | 'cyan' } | null {
  const draft = analyzeKumirDraft(source);
  if (draft.maxConsecutiveSameMove >= 3 && draft.repeatedDirRu) {
    return {
      text: `Совет Старшего: ${draft.maxConsecutiveSameMove}× «${draft.repeatedDirRu}» подряд — сверни в «нц ${draft.maxConsecutiveSameMove} раз ${draft.repeatedDirRu} кц» (меньше шума в эфире!)`,
      tone: 'amber',
    };
  }

  const codeNoComments = source
    .split('\n')
    .map((ln) => ln.split('|')[0])
    .join('\n')
    .toLowerCase();

  if (snap.isBossLevel && snap.boss && snap.boss.hp > 0 && codeNoComments.trim().length > 0) {
    const hasLoop = /(^|[^а-яёa-z_])нц([^а-яёa-z_]|$)/i.test(codeNoComments);
    const hasIf = /(^|[^а-яёa-z_])если([^а-яёa-z_]|$)/i.test(codeNoComments);
    if (!hasLoop || !hasIf) {
      return {
        text: 'Совет Старшего: на крыше РЭБ глушит одиночные шаги — объедини цикл «нц ... кц» и ветвление «если под прицелом то ... все».',
        tone: 'amber',
      };
    }
  }

  if (/(^|[^а-яёa-z_])закрасить([^а-яёa-z_]|$)/i.test(codeNoComments)) {
    return {
      text: 'Совет Старшего: в «Кибер-Boy» вместо «закрасить» используется «пометить» для воздействия на узлы (*).',
      tone: 'amber',
    };
  }

  // Check if first command steps directly into a closed door
  const firstTokens = codeNoComments
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (firstTokens.length > 0) {
    const firstWord = firstTokens[0].split(/\s+/)[0];
    const dir = WORD_TO_DIR[firstWord];
    if (dir) {
      const d = DIR_DELTAS[dir];
      const nx = snap.player.x + d.dx;
      const ny = snap.player.y + d.dy;
      const closedDoor = snap.doors.find((dr) => dr.x === nx && dr.y === ny && !dr.open);
      if (closedDoor) {
        return {
          text: 'Совет Старшего: впереди закрытый шлюз — открой его через ПК (T) или примени «выбить дверь» (поднимет тревогу).',
          tone: 'amber',
        };
      }
    }
  }

  if (snap.player.x === snap.exitPos.x && snap.player.y === snap.exitPos.y && !snap.exitUnlocked) {
    const reason = !snap.hackCompleted
      ? `взломай ПК (T)`
      : snap.paintedCount < snap.requiredPaintCount
        ? `активируй ${snap.relayLabel}`
        : 'найди ключевой артефакт [?]';
    return {
      text: `Совет Старшего: ${snap.exitLabel} ещё заблокирован — сначала ${reason}.`,
      tone: 'cyan',
    };
  }

  return null;
}
