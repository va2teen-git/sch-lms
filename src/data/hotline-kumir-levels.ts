import type { LevelDefinition, VfsDirNode, VfsFileNode } from '../lib/hotline-kumir/types.ts';

function file(
  name: string,
  content: string,
  opts: { mode?: number; owner?: string; isBinary?: boolean; stringsLines?: string[] } = {}
): VfsFileNode {
  return {
    kind: 'file',
    name,
    content,
    mode: opts.mode ?? 0o644,
    owner: opts.owner ?? 'ops',
    size: content.length,
    isBinary: opts.isBinary,
    stringsLines: opts.stringsLines,
  };
}

function dir(
  name: string,
  children: Array<VfsDirNode | VfsFileNode>,
  opts: { mode?: number; owner?: string } = {}
): VfsDirNode {
  const map: Record<string, VfsDirNode | VfsFileNode> = {};
  for (const ch of children) {
    map[ch.name] = ch;
  }
  return {
    kind: 'dir',
    name,
    mode: opts.mode ?? 0o755,
    owner: opts.owner ?? 'ops',
    children: map,
  };
}

export const HOTLINE_KUMIR_LEVELS: LevelDefinition[] = [
  {
    id: 1,
    slug: 'night-kpp',
    theme: 'kpp_street',
    title: 'Ночной КПП',
    subtitle: 'Уличная будка, двор и периметр',
    curriculumRef: '8 класс №13, №15 — Линейные алгоритмы',
    ccs: 3,
    tpr: 0.54,
    briefingTime: '00:14',
    missionSummary:
      'Зайди в сторожку, взломай ПК поста (T) для открытия шлюза, обесточь силовой щиток ворот (*) и уйди через ворота хоздвора (E).',
    briefingText:
      'На связи Старший. Расклад такой: «Красный Синдикат» захватил районную магистраль связи и в 05:00 включит полную блокировку сектора — у нас ровно ночь до рассвета. Звериная маска скроет лицо от их системы распознавания. Начинаем с окраины: они выставили КПП-01 на границе района. Зайди в сторожку, подключись к дежурному ПК (T), вытащи актуальный PIN шлюза из скрытой конфигурации, обесточь во дворе силовой щиток ворот (*) — он погасит камеру и снимет электрозамок — и уходи через ворота хоздвора (E). Поднимешь шум — к въезду тут же подлетит чёрный бус с бригадой синдиката.',
    debriefings: {
      GHOST:
        'Старший: Чистая работа. Шлюз вскрыт, щиток погашен, камера ослепла — в «Красном Синдикате» даже не поняли, что периметр уже прорван. Из перехваченных логов КПП всплыл адрес их фасадного штаба — бизнес-центра «Неон-Плаза». Выдвигаемся.',
      ESCAPE:
        'Старший: Успел вырваться буквально перед носом у их буса! Данные КПП у нас, маршрут на бизнес-центр «Неон-Плаза» открыт — только теперь район на ушах.',
      COMBAT:
        'Старший: Жёстко, но результативно — передовой дозор синдиката уложен на асфальт. Забираем ключи маршрутизации и едем дальше к «Неон-Плазе».',
    },
    relayLabel: 'Силовой щиток ворот (*)',
    relayPurpose: 'Обесточивает дворовую камеру и снимает электрозамок ворот хоздвора',
    relayEffects: [
      {
        x: 15,
        y: 3,
        disableCameraId: 'cam-kpp',
        message: 'Силовой щиток (*) обесточен — дворовая камера погасла, замок ворот хоздвора снят!',
      },
    ],
    exitLabel: 'Ворота хоздвора (E)',
    terminalTaskLabel: 'Взломать ПК поста (T): найти актуальный PIN и открыть шлюз',
    asciiMap: [
      '####################',
      '#....#WW#WW#.......#',
      '#....W.....W.......#',
      '#.....T....D...*...#',
      '#....W.....#.......#',
      '#S...G....##..C....#',
      '#....#..#.##.......#',
      '#....W.....K~~....E#',
      '#....#.....#.......#',
      '#....#.....#.......#',
      '#....#WW#WW#.......#',
      '####################',
    ],
    turnTimerStealthSec: 38,
    turnTimerAlertSec: 25,
    gbrEtaTurns: 8,
    gbrEtaSec: 45,
    gbrSquad: ['gbr_dog'],
    parLoc: 16,
    cleanRadioBudget: null,
    algoContract: {
      kind: 'REPEAT_BONUS',
      label: 'Заказ Старшего (бонус): сверни длинный проход в «нц N раз ... кц»',
      requiredForRankS: false,
    },
    starterCode: [
      '| Уровень 1: проход с улицы в сторожку КПП и первый взлом',
      '| Цель: дойти до (T), вызвать «подключиться», затем (*) и (E)',
      '| Предметы [?] можно изучить командой «осмотреть»; «помощь» откроет справку',
    ].join('\n'),
    hints: [
      'От старта (S) на тротуаре: 2 шага вверх и 4 вправо ко входу, рядом ПК (T).',
      'В терминале Linux введи: ls -la → cat .gate.conf → unlock 4821.',
      'После открытия шлюза D(11,3) пройди к реле *(15,3), вызови «пометить» и спустись к выходу E(18,7).',
    ],
    snippetPreset: ['вправо', 'вниз', 'нц 4 раз ... кц', 'подключиться', 'пометить', 'выбить дверь', 'оглушить'],
    doors: [{ id: 'door-kpp', x: 11, y: 3 }],
    cameras: [
      {
        id: 'cam-kpp',
        x: 11,
        y: 7,
        phases: [[{ x: 12, y: 7 }, { x: 13, y: 7 }]],
      },
    ],
    lasers: [],
    patrols: [],
    interactables: [
      {
        id: 'l1-urn',
        x: 8,
        y: 2,
        category: 'urn',
        name: 'Офисная урна',
        inspectText: 'Скомканный лист смены: «Старый конфиг убран в архив, рабочий PIN перенесли в скрытый .gate.conf».',
        drawIcon: 'urn',
        artifact: {
          title: 'Скомканный лист смены',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Офисная урна · КПП-01',
          documentHeader: 'КПП-01 // СМЕННАЯ ЗАПИСКА',
          documentText:
            '«Старый конфиг убран в архив, рабочий PIN перенесли в скрытый .gate.conf. Обычный список файлов его не показывает».',
          thoughtText:
            'Классическая беспечность охраны: пароль выбросили прямо в урну в двух шагах от поста. Значит, на терминале сразу проверяю скрытые файлы.',
        },
      },
      {
        id: 'l1-locker',
        x: 10,
        y: 2,
        category: 'crate',
        name: 'Металлический шкаф',
        inspectText: 'Журнал дежурств КПП: «Внутренний шлюз открывается с дежурного терминала командой unlock; архивный код больше не действует».',
        artifact: {
          title: 'Журнал дежурств КПП',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Металлический шкаф · КПП-01',
          documentHeader: 'ЖУРНАЛ ПОСТА ОХРАНЫ #01',
          documentText:
            '«Внутренний шлюз открывается с дежурного терминала командой unlock <PIN>; архивный код больше не действует».',
          thoughtText:
            'Отлично, выламывать дверь в хоздвор не придётся — тихо открою шлюз прямо из bash на посту.',
        },
      },
      {
        id: 'l1-sofa',
        x: 6,
        y: 9,
        category: 'furniture',
        name: 'Кожаный диван',
        inspectText: 'Под подушкой памятка смены: «Южная камера во дворе бьёт ровно вдоль забора, слепая зона — ближе к северной стене».',
        artifact: {
          title: 'Памятка ночной смены',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Кожаный диван · Бытовка',
          documentHeader: 'ПАМЯТКА // СЕКТОР ДВОРА',
          documentText:
            '«Южная камера во дворе бьёт ровно вдоль забора, слепая зона — ближе к северной стене».',
          thoughtText:
            'Хорошо, что заглянул в бытовку. Если прижаться к северной стене хоздвора, прожектор меня не зацепит.',
        },
      },
      {
        id: 'l1-palm',
        x: 10,
        y: 9,
        category: 'plant',
        name: 'Пальма в кадке',
        inspectText: 'Акт электрика за кадкой: «Дворовая камера и электрозамок ворот выезда сидят на одном силовом щитке в хоздворе».',
        artifact: {
          title: 'Акт электрика',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Пальма в кадке · Бытовка',
          documentHeader: 'АКТ МОНТАЖА ЭЛЕКТРОСЕТИ',
          documentText:
            '«Дворовая камера и электрозамок ворот выезда сидят на одном силовом щитке в хоздворе».',
          thoughtText:
            'Один рубильник на оба контура — экономия «Красного Синдиката» сыграет против них самих. Достаточно повесить метку на щиток.',
        },
      },
      {
        id: 'l1-crate-mil',
        x: 14,
        y: 5,
        category: 'crate',
        name: 'Армейский ящик (укрытие)',
        inspectText: 'Тяжёлый стальной ящик в центре двора — за ним можно переждать сканирование прожектора.',
        artifact: {
          title: 'Укрытие за стальным ящиком',
          kind: 'thought',
          icon: '💭',
          sourceLabel: 'Наблюдение во дворе',
          thoughtText:
            'Массивный стальной короб перекрывает сектор обзора камеры. Если зайти за него вплотную, луч прожектора пройдёт мимо — пережду цикл и рвану к воротам.',
        },
      },
      {
        id: 'l1-crate-wood',
        x: 12,
        y: 1,
        category: 'crate',
        name: 'Деревянный ящик',
        inspectText: 'Накладная электрика: «Щиток питания ворот и камеры смонтирован на северной линии хоздвора».',
        artifact: {
          title: 'Накладная электрика',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Деревянный ящик · Север двора',
          documentHeader: 'НАКЛАДНАЯ №14-КПП',
          documentText:
            '«Щиток питания ворот и камеры смонтирован на северной линии хоздвора (маркер *)».',
          thoughtText:
            'Вот и точная привязка. Северная линия совсем рядом — ставлю метку на щиток и ухожу через ворота.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 5, y: 1, w: 7, h: 10 },
      coupePos: { x: -2.2, y: 5.5, rot: 0 },
      gbrVanPos: { x: -1.8, y: 2.0, rot: 90 },
      neonSignPos: { x: 5.4, y: 1.1, text: 'КПП-01', color: '#FF007F' },
      zones: [
        { x: -4, y: -4, w: 28, h: 20, floor: 'asphalt' },
        { x: 0, y: 0, w: 6, h: 12, floor: 'sidewalk', label: 'ВЪЕЗД КПП', indoor: false },
        { x: 5, y: 1, w: 7, h: 10, floor: 'kpp_concrete', label: 'ПОСТ ОХРАНЫ', indoor: true },
        { x: 11, y: 1, w: 8, h: 10, floor: 'gravel', label: 'ХОЗДВОР', indoor: false },
        { x: 5, y: 7, w: 6, h: 3, floor: 'wood_parquet', label: 'БЫТОВКА', indoor: true },
      ],
      props: [
        // Exterior avenue & perimeter
        { sprite: 'road_dash_v', x: -2, y: -2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 1, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 9, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 12, layer: 'floor' },
        { sprite: 'road_dash_h', x: 3, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 11, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 3, y: 13, layer: 'floor' },
        { sprite: 'road_dash_h', x: 11, y: 13, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -3, y: 10, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -2, y: 10, layer: 'floor' },
        { sprite: 'car_sedan_teal', x: -2.1, y: -1.8, rot: 0 },
        { sprite: 'streetlamp', x: -1.0, y: 0.4, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 11.0, layer: 'overhead' },
        { sprite: 'streetlamp', x: 10.0, y: 13.0, layer: 'overhead' },
        { sprite: 'streetlamp', x: 20.4, y: 1.5, layer: 'overhead' },
        { sprite: 'streetlamp', x: 20.4, y: 11.2, layer: 'overhead' },
        { sprite: 'tree_palm', x: 2.2, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_palm', x: 15.5, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_city', x: 9.0, y: 12.6, layer: 'overhead' },
        { sprite: 'tree_palm', x: 20.8, y: 4.5, layer: 'overhead' },
        { sprite: 'puddle_cyan', x: -2.5, y: 8.2, layer: 'floor' },
        { sprite: 'puddle_pink', x: 1.5, y: 8.5, layer: 'floor' },
        { sprite: 'manhole', x: -1.5, y: 3.0, layer: 'floor' },
        { sprite: 'barrier_arm', x: 2.5, y: 4.0 },
        { sprite: 'traffic_cone', x: 2.1, y: 2.2 },
        { sprite: 'traffic_cone', x: 2.1, y: 7.2 },
        { sprite: 'bollard', x: 3.7, y: 2.0 },
        { sprite: 'bollard', x: 3.7, y: 8.0 },
        { sprite: 'dumpster', x: 15.0, y: -1.4 },
        { sprite: 'jersey_barrier', x: 12.5, y: 12.6 },
        { sprite: 'car_sedan_crimson', x: 6.2, y: -2.6, rot: 90 },
        // Guardhouse interior
        { sprite: 'kpp_desk', x: 6.0, y: 2.0 },
        { sprite: 'office_chair', x: 7.0, y: 3.0, rot: 180 },
        { sprite: 'locker_steel', x: 10.0, y: 2.0 },
        { sprite: 'fuse_cabinet', x: 10.0, y: 4.0 },
        { sprite: 'sofa_leather', x: 6.0, y: 9.0 },
        { sprite: 'coffee_table', x: 6.0, y: 7.8 },
        { sprite: 'potted_palm', x: 10.0, y: 9.0 },
        { sprite: 'paper_clutter', x: 7.6, y: 4.2, layer: 'floor' },
        // Rear yard
        { sprite: 'crate_mil', x: 14.0, y: 5.0 },
        { sprite: 'crate_wood', x: 12.0, y: 1.0 },
        { sprite: 'crate_wood', x: 13.1, y: 1.0 },
        { sprite: 'generator', x: 16.0, y: 1.0 },
        { sprite: 'ac_unit', x: 12.0, y: 10.0 },
        { sprite: 'bush_hedge', x: 16.0, y: 10.0 },
      ],
      lights: [
        { x: 0.2, y: 0.8, radius: 4.2, color: '#00F0FF', intensity: 0.75, kind: 'lamp' },
        { x: 0.2, y: 11.2, radius: 4.2, color: '#FF007F', intensity: 0.7, kind: 'lamp' },
        { x: -1.5, y: 4.6, radius: 3.6, color: '#FEF08A', intensity: 0.75, kind: 'headlight' },
        { x: 6.5, y: 3.2, radius: 4.0, color: '#38BDF8', intensity: 0.8, kind: 'monitor' },
        { x: 8.5, y: 8.0, radius: 3.6, color: '#FDE047', intensity: 0.65, kind: 'ceiling' },
        { x: 15.5, y: 3.5, radius: 4.4, color: '#FF007F', intensity: 0.65, kind: 'neon' },
        { x: 18.2, y: 7.2, radius: 3.5, color: '#10B981', intensity: 0.75, kind: 'neon' },
        { x: 20.6, y: 2.0, radius: 4.2, color: '#FDE047', intensity: 0.7, kind: 'lamp' },
      ],
    },
    hackArtifact: {
      id: 'l1-hack-data',
      title: 'Лог шлюза КПП-01',
      kind: 'data',
      icon: '💾',
      sourceLabel: 'Терминал КПП-01 (T)',
      documentHeader: 'ТЕРМИНАЛ КПП-01 // ВЫГРУЗКА',
      documentText:
        'Шлюз разблокирован. Из перехваченных маршрутов КПП извлечён адрес фасадного штаба синдиката: БЦ «Неон-Плаза».',
      thoughtText:
        'Замок щёлкнул, а адрес «Неон-Плазы» уже на флешке. Теперь отрубить щиток во дворе — и в машину.',
    },
    linuxConfig: {
      user: 'agent',
      host: 'kpp-gate',
      homeDir: '/home/agent',
      idInfo: 'uid=1000(agent) gid=1000(agent) groups=1000(agent)',
      sudoListOutput: 'Пользователь agent не может выполнять sudo на kpp-gate.',
      crontabContent: '# расписание пусто',
      processes: ['root         1  0.0  0.1 /sbin/init', 'kpp        112  0.1  0.4 /usr/sbin/gate-lockd --id kpp-01'],
      sockets: ['tcp   LISTEN 127.0.0.1:4801   0.0.0.0:*   gate-lockd'],
      honeypotPaths: ['/etc/shadow'],
      requiredFlags: ['DOOR_UNLOCKED'],
      motd: '[КПП-01 // ПОСТ ОХРАНЫ]\nЗадача: найти актуальный PIN-код в скрытой конфигурации и открыть внутренний шлюз (unlock <PIN>).',
      vfsRoot: dir('', [
        dir('home', [
          dir('agent', [
            file(
              'readme.txt',
              'Точка КПП-01 «Красного Синдиката».\nУправление шлюзом: unlock <PIN> (диагностика постов: gatectl status).\nАктуальная конфигурация перенесена в скрытый файл.'
            ),
            file(
              '.gate.conf.bak',
              'GATE_ID=kpp-01\nSTATUS=REVOKED\nUNLOCK_PIN=1040\n# Устаревший архивный код прошлой смены',
              { mode: 0o644 }
            ),
            file(
              '.gate.conf',
              'GATE_ID=kpp-01\nSTATUS=ACTIVE\nUNLOCK_PIN=4821',
              { mode: 0o640 }
            ),
          ]),
        ]),
        dir('etc', [file('shadow', 'root:*:19800:0:99999:7:::', { mode: 0o000, owner: 'root' })]),
      ]),
      customCommands: {
        unlock: (args) => {
          const pin = args[0] || '';
          if (pin === '4821') {
            return {
              output: '[GATE-LOCKD]: Код 4821 принят! Электродверь D(11,3) разблокирована.',
              exitCode: 0,
              setFlags: ['DOOR_UNLOCKED'],
              effects: [{ type: 'UNLOCK_DOOR', doorId: 'door-kpp' }],
            };
          }
          if (pin === '1040') {
            return {
              output: '[GATE-LOCKD]: Код 1040 отозван (STATUS=REVOKED)! Найди активный конфиг.',
              exitCode: 1,
              noiseDelta: 1,
            };
          }
          return {
            output: `[GATE-LOCKD]: ОШИБКА! Неверный PIN «${pin}». Проверь скрытые файлы в домашнем каталоге.`,
            exitCode: 1,
            noiseDelta: 1,
          };
        },
        gatectl: (args, ctx) => {
          if (args[0] === 'status') {
            const st = ctx.getWorldStatus?.();
            const door = st?.doors.find((d) => d.id === 'door-kpp');
            const cam = st?.cameras.find((c) => c.id === 'cam-kpp');
            return {
              output: [
                '[GATECTL // КПП-01]',
                `  Шлюз door-kpp: ${door?.open ? 'ОТКРЫТ' : 'ЗАБЛОКИРОВАН (требуется unlock <PIN>)'}`,
                `  Камера cam-kpp: ${cam?.enabled ? 'ONLINE (питание от щитка хоздвора)' : 'OFFLINE'}`,
              ].join('\n'),
              exitCode: 0,
            };
          }
          if (args[0] === 'unlock' && args[1]) {
            if (args[1] === '4821') {
              return {
                output: '[GATE-LOCKD]: Код 4821 принят! Электродверь D(11,3) разблокирована.',
                exitCode: 0,
                setFlags: ['DOOR_UNLOCKED'],
                effects: [{ type: 'UNLOCK_DOOR', doorId: 'door-kpp' }],
              };
            }
            return {
              output: `[GATE-LOCKD]: ОШИБКА! Неверный PIN «${args[1]}».`,
              exitCode: 1,
              noiseDelta: 1,
            };
          }
          return {
            output: 'Использование: gatectl status | unlock <PIN>',
            exitCode: 0,
          };
        },
      },
      hints: ['Используй «ls -la», открой актуальный .gate.conf (не .bak) и введи «unlock 4821».'],
    },
  },
  {
    id: 2,
    slug: 'quiet-hall',
    theme: 'lobby_hall',
    title: 'Тихий холл',
    subtitle: 'Мраморный вестибюль и ресепшен',
    curriculumRef: '8 класс №16, №26 — Оператор ветвления',
    ccs: 5,
    tpr: 0.66,
    briefingTime: '01:02',
    missionSummary:
      'Забери бейдж смены [?] у ресепшена, взломай стойку (T), заглуши ретранслятор (*) и выйди через служебный лифт (E).',
    briefingText:
      'Снова Старший. После потери связи с КПП «Красный Синдикат» включил пеленгатор эфира — не части с короткими вызовами, укладывай действия в ёмкие рапорты (лимит: 6). Их фасадный штаб — бизнес-центр «Неон-Плаза». В мраморном холле дежурит часовой в маске Крысы, вращается камера и горит лазерный барьер. Сначала проверь урну у ресепшена [?] — там бейдж и график смены — затем взломай стойку (T), вытащи токен и отключи охрану, заглуши ЭМИ-жучком ретранслятор (*) в зале ожидания и уходи через служебный лифт (E).',
    briefingAdaptive: {
      afterGhost:
        'Снова Старший. На КПП ты сработал чисто как призрак, но обрыв связи со щитком всё равно насторожил «Красный Синдикат» — они включили пеленгатор эфира (лимит рапортов: 6). Впереди их фасадный штаб, бизнес-центр «Неон-Плаза». Забери бейдж смены из урны у ресепшена [?], взломай стойку (T), заглуши ретранслятор (*) в зале ожидания и спускайся в служебный лифт (E).',
      afterAlert:
        'Снова Старший. После шума на КПП «Красный Синдикат» поднял тревогу по сектору и врубил пеленгатор эфира — укладывайся в лимит из 6 рапортов! В бизнес-центре «Неон-Плаза» охрана уже начеку. Сначала забери бейдж смены из урны у ресепшена [?], затем взломай стойку (T), заглуши ретранслятор (*) в зале и прорывайся к служебному лифту (E).',
    },
    debriefings: {
      GHOST:
        'Старший: Сработано ювелирно. Пеленгатор не засёк эфир, лифт ушёл вниз бесшумно. Из терминала ресепшена мы вытащили адрес конторы аналитики в третьем крыле — там их мозговой центр.',
      ESCAPE:
        'Старший: Двери лифта захлопнулись за секунду до штурма! Токен «Неон-Плазы» открыл нам доступ в закрытое крыло аналитики.',
      COMBAT:
        'Старший: Охрана холла выведена из строя, но в «Неон-Плазе» теперь точно знают о госте. Двигаем дальше в третье крыло — к офису аналитики.',
    },
    relayLabel: 'Ретранслятор связи (*)',
    relayPurpose: 'Глушит рацию часового и снимает блокировку служебного лифта',
    relayEffects: [
      {
        x: 11,
        y: 8,
        distractPatrolId: 'guard-hall',
        reduceNoise: 1,
        message: 'Радиожучок на ретрансляторе (*) активен — рация часового заглушена, служебный лифт (E) открыт!',
      },
    ],
    exitLabel: 'Служебный лифт (E)',
    terminalTaskLabel: 'Взломать стойку (T): вытащить токен и отключить камеру и лазер',
    asciiMap: [
      '######################',
      '#...#WW#WWWWW#WW#WW#.#',
      '#...W....#........#..#',
      '#S..G....D..K~.......#',
      '#...#....#..~.....#.E#',
      '#...W.T..#..CP....#..#',
      '#...#..###===###D##..#',
      '#...#..............#.#',
      '#...W......*.......#.#',
      '#...#..............#.#',
      '#...#..............#.#',
      '#...#WW#WWWW#WWWWW#W.#',
      '######################',
    ],
    turnTimerStealthSec: 34,
    turnTimerAlertSec: 22,
    gbrEtaTurns: 9,
    gbrEtaSec: 48,
    gbrSquad: ['gbr_dog', 'gbr_boar'],
    parLoc: 20,
    cleanRadioBudget: 6,
    algoContract: {
      kind: 'CONDITION',
      label: 'Заказ Старшего (ранг S): используй ветвление «если ... то ... все»',
      requiredForRankS: true,
    },
    starterCode: [
      '| Уровень 2: используй циклы и «если дверь закрыта то ... все»',
      '| Цель: дойти до (T), отключить охрану, пометить (*) и выйти в (E)',
    ].join('\n'),
    hints: [
      'От (S) пройди в фойе (5 шагов вправо) и спустись к стойке (T).',
      'В Linux-терминале: «cat ~/.bash_history», затем в /srv/desk найди DESK_TOKEN=NEON-774 и выполни camctl/laserctl.',
      'Южную дверь D2(16,6) можно выбить командой «выбить дверь» для быстрого прорыва!',
    ],
    snippetPreset: [
      'если справа свободно то ... все',
      'если дверь закрыта то выбить дверь все',
      'нц 5 раз ... кц',
      'укрыться',
      'подключиться',
      'пометить',
      'рывок [напр]',
      'оглушить',
    ],
    doors: [
      { id: 'door-hall', x: 9, y: 3 },
      { id: 'door-hall-east', x: 16, y: 6 },
    ],
    cameras: [
      {
        id: 'cam-01',
        x: 12,
        y: 3,
        phases: [
          [{ x: 13, y: 3 }, { x: 12, y: 4 }, { x: 13, y: 4 }],
          [{ x: 11, y: 3 }, { x: 10, y: 3 }, { x: 11, y: 4 }],
        ],
      },
    ],
    lasers: [{ id: 'L1', cells: [{ x: 10, y: 6 }, { x: 11, y: 6 }, { x: 12, y: 6 }] }],
    patrols: [
      {
        id: 'guard-hall',
        kind: 'patrol_rat',
        route: [{ x: 13, y: 5 }, { x: 14, y: 5 }, { x: 15, y: 5 }],
        facing: 'RIGHT',
      },
    ],
    interactables: [
      {
        id: 'l2-urn',
        x: 7,
        y: 2,
        category: 'urn',
        name: 'Урна у ресепшена (бейдж смены)',
        inspectText: 'Бейдж смены с приколотым чек-листом: «Ключи стойки перенесены в /srv/desk, служебные логи — в журнале команд».',
        required: true,
        drawIcon: 'urn',
        artifact: {
          title: 'Бейдж ночной смены',
          kind: 'badge',
          icon: '🪪',
          sourceLabel: 'Урна у ресепшена · Неон-Плаза',
          documentHeader: 'НЕОН-ПЛАЗА // ПРОПУСК СМЕНЫ',
          documentText:
            '«Ключи стойки перенесены в /srv/desk, служебные логи — в журнале команд».',
          thoughtText:
            'Выброшенный бейдж с приколотым чек-листом — именно его велел забрать Старший. Без подсказки про /srv/desk на стойке делать нечего.',
        },
      },
      {
        id: 'l2-palm',
        x: 5,
        y: 2,
        category: 'plant',
        name: 'Декоративная пальма',
        inspectText: 'Бирка техобслуживания: «Северная камера делает полный разворот каждые два такта — под неё легко подгадать шаг».',
        artifact: {
          title: 'Бирка техобслуживания',
          kind: 'note',
          icon: '🏷️',
          sourceLabel: 'Декоративная пальма · Холл',
          documentHeader: 'ТО КАМЕР // ХОЛЛ-СЕВЕР',
          documentText:
            '«Северная камера делает полный разворот каждые два такта — под неё легко подгадать шаг».',
          thoughtText:
            'Два такта на разворот. Главное — не соваться под луч на нечётном шаге, и можно пройти мимо ресепшена как тень.',
        },
      },
      {
        id: 'l2-sofa',
        x: 5,
        y: 9,
        category: 'furniture',
        name: 'Малиновый диван',
        inspectText: 'Служебная записка под подушкой: «Новый ретранслятор в центре зала блокирует служебный лифт, пока активна связь охраны».',
        artifact: {
          title: 'Записка под подушкой',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Малиновый диван · Лаунж',
          documentHeader: 'СЛУЖЕБНАЯ ЗАПИСКА',
          documentText:
            '«Новый ретранслятор в центре зала блокирует служебный лифт, пока активна связь охраны».',
          thoughtText:
            'Значит, центральный ретранслятор — обязательная точка маршрута. Поставлю на него ЭМИ-жучок, и лифт откроется.',
        },
      },
      {
        id: 'l2-armchair',
        x: 10,
        y: 9,
        category: 'furniture',
        name: 'Кресло ожидания',
        inspectText: 'Записка охранника: «Южный шлюз холла срабатывает на взлом замка — при силовом проломе сразу уходит вызов бригаде».',
        artifact: {
          title: 'Пометка охранника',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Кресло ожидания · Холл',
          documentHeader: 'ИНСТРУКТАЖ // ЮЖНЫЙ ШЛЮЗ',
          documentText:
            '«Южный шлюз холла срабатывает на взлом замка — при силовом проломе сразу уходит вызов бригаде».',
          thoughtText:
            'Силовой пролом сразу поднимет перехват. Лучше вскрыть систему с терминала или заглушить контур штатно.',
        },
      },
      {
        id: 'l2-vending',
        x: 18,
        y: 7,
        category: 'item',
        name: 'Торговый автомат',
        inspectText: 'Сервисная наклейка механика: «Силовой контур лазера — L1; при нехватке прав его можно узнать через статус на пульте».',
        artifact: {
          title: 'Наклейка механика L1',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Торговый автомат · Восток холла',
          documentHeader: 'СЕРВИС-СТИКЕР // КОНТУР L1',
          documentText:
            '«Силовой контур лазера — L1; при нехватке прав его можно узнать через статус на пульте».',
          thoughtText:
            'Спрятать маркировку лазерного барьера сбоку от автомата с газировкой — дух «Неон-Плазы» во всей красе.',
        },
      },
      {
        id: 'l2-sofa-east',
        x: 13,
        y: 10,
        category: 'furniture',
        name: 'Кожаный диван у выхода',
        inspectText: 'План эвакуации «Неон-Плазы»: «Служебный лифт на подземный паркинг находится в восточном крыле за шлюзом».',
        artifact: {
          title: 'План эвакуации «Неон-Плазы»',
          kind: 'schematic',
          icon: '🗺️',
          sourceLabel: 'Кожаный диван · Восточное крыло',
          documentHeader: 'СХЕМА ЭВАКУАЦИИ // ЭТАЖ 1',
          documentText:
            '«Служебный лифт на подземный паркинг находится в восточном крыле за шлюзом».',
          thoughtText:
            'Путь к отходу ясен: через восточный шлюз прямо в лифт паркинга, пока тревога не поднялась по этажам.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 4, y: 1, w: 16, h: 11 },
      coupePos: { x: -2.3, y: 3.5, rot: 0 },
      gbrVanPos: { x: -1.8, y: 0.4, rot: 90 },
      neonSignPos: { x: 4.5, y: 1.1, text: 'НЕОН-ПЛАЗА', color: '#00F0FF' },
      zones: [
        { x: -4, y: -4, w: 30, h: 21, floor: 'asphalt' },
        { x: 0, y: 0, w: 5, h: 13, floor: 'sidewalk', label: 'ФАСАД', indoor: false },
        { x: 4, y: 1, w: 16, h: 11, floor: 'lobby_marble', label: 'ГЛАВНЫЙ ХОЛЛ', indoor: true },
        { x: 5, y: 7, w: 4, h: 4, floor: 'lobby_rug', label: 'ЛАУНЖ', indoor: true },
        { x: 19, y: 1, w: 2, h: 11, floor: 'sidewalk', label: 'ВЫЕЗД', indoor: false },
      ],
      props: [
        // Exterior plaza & avenue
        { sprite: 'road_dash_v', x: -2, y: -2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 1, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 9, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 13, layer: 'floor' },
        { sprite: 'road_dash_h', x: 4, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 14, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 4, y: 14, layer: 'floor' },
        { sprite: 'road_dash_h', x: 14, y: 14, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -3, y: 6, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -2, y: 6, layer: 'floor' },
        { sprite: 'car_sedan_crimson', x: -2.1, y: 8.5, rot: 0 },
        { sprite: 'car_sedan_teal', x: 9.5, y: -2.7, rot: 90 },
        { sprite: 'tree_palm', x: 1.5, y: -2.7, layer: 'overhead' },
        { sprite: 'tree_palm', x: 1.5, y: 13.4, layer: 'overhead' },
        { sprite: 'tree_palm', x: 16.5, y: -2.7, layer: 'overhead' },
        { sprite: 'tree_city', x: 15.0, y: 13.5, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 1.2, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 11.2, layer: 'overhead' },
        { sprite: 'streetlamp', x: 11.0, y: 14.0, layer: 'overhead' },
        { sprite: 'streetlamp', x: 22.2, y: 2.0, layer: 'overhead' },
        { sprite: 'planter_concrete', x: 1.2, y: 1.3 },
        { sprite: 'planter_concrete', x: 1.2, y: 10.2 },
        { sprite: 'puddle_pink', x: -2.2, y: 6.0, layer: 'floor' },
        { sprite: 'puddle_cyan', x: 6.0, y: -1.8, layer: 'floor' },
        { sprite: 'dumpster', x: 22.0, y: 6.5 },
        // Interior lobby & reception
        { sprite: 'kpp_desk', x: 6.0, y: 5.0 },
        { sprite: 'office_chair', x: 7.0, y: 4.0, rot: 180 },
        { sprite: 'rug_runner_h', x: 5.5, y: 2.9, layer: 'floor' },
        { sprite: 'sofa_magenta', x: 5.0, y: 9.0 },
        { sprite: 'coffee_table', x: 5.0, y: 7.8 },
        { sprite: 'vending_machine', x: 18.0, y: 7.0 },
        { sprite: 'water_cooler', x: 18.0, y: 9.5 },
        { sprite: 'potted_palm', x: 5.0, y: 2.0 },
        { sprite: 'potted_palm', x: 10.0, y: 2.0 },
        { sprite: 'potted_palm', x: 17.0, y: 2.0 },
        { sprite: 'sofa_leather', x: 13.0, y: 10.0 },
        { sprite: 'armchair', x: 10.0, y: 9.0 },
        { sprite: 'planter_concrete', x: 11.9, y: 5.0, w: 1.1, h: 1.0 }, // COVER at (12,5)
        { sprite: 'turnstile', x: 8.0, y: 2.0 },
        { sprite: 'turnstile', x: 8.0, y: 4.0 },
      ],
      lights: [
        { x: 0.5, y: 1.5, radius: 4.5, color: '#00F0FF', intensity: 0.75, kind: 'lamp' },
        { x: 0.5, y: 11.5, radius: 4.2, color: '#FF007F', intensity: 0.7, kind: 'lamp' },
        { x: 6.5, y: 5.0, radius: 4.5, color: '#00F0FF', intensity: 0.8, kind: 'monitor' },
        { x: 7.0, y: 9.0, radius: 4.2, color: '#F472B6', intensity: 0.7, kind: 'ceiling' },
        { x: 13.5, y: 3.5, radius: 4.5, color: '#FDE047', intensity: 0.65, kind: 'ceiling' },
        { x: 14.5, y: 8.5, radius: 4.5, color: '#38BDF8', intensity: 0.7, kind: 'ceiling' },
        { x: 20.2, y: 4.2, radius: 3.8, color: '#10B981', intensity: 0.75, kind: 'neon' },
      ],
    },
    hackArtifact: {
      id: 'l2-hack-data',
      title: 'Токен «Неон-Плазы»',
      kind: 'data',
      icon: '🔑',
      sourceLabel: 'Терминал ресепшена (T)',
      documentHeader: 'RECEPTION // ТОКЕН ДОСТУПА',
      documentText:
        'Токен ресепшена извлечён, контур охраны снят. В дампе указан переход в закрытый отдел аналитики (третье крыло).',
      thoughtText:
        'Ключ от их мозгового центра уже у меня. Осталось поставить жучок на ретранслятор и уйти вниз на лифте.',
    },
    linuxConfig: {
      user: 'guard',
      host: 'hall-desk',
      homeDir: '/home/guard',
      idInfo: 'uid=1002(guard) gid=1002(guard) groups=1002(guard)',
      sudoListOutput: 'Пользователь guard не имеет прав sudo.',
      crontabContent: '# нет задач',
      processes: ['root       121  0.0  0.2 /usr/sbin/camctl-daemon', 'root       128  0.0  0.2 /usr/sbin/laser-grid'],
      sockets: ['tcp   LISTEN 127.0.0.1:7100   0.0.0.0:*   camctl-daemon'],
      honeypotPaths: ['/etc/shadow'],
      requiredFlags: ['CAM_OFF', 'LASER_OFF'],
      motd: '[НЕОН-ПЛАЗА // СТОЙКА ОХРАНЫ]\nЗадача: найти токен дежурного (история команд и /srv/desk/.env), узнать ID устройств (camctl status / laserctl status) и отключить защиту.',
      vfsRoot: dir('', [
        dir('home', [
          dir('guard', [
            file('notes.txt', 'Смена 23:00 — конфигурация стойки лежит в /srv/desk'),
            file(
              '.bash_history',
              'cd /srv/desk\nls -la\ncat .env\ncamctl status\nlaserctl status\ncamctl off <CAM_ID> <TOKEN>\nlaserctl off <LASER_ID> <TOKEN>',
              { mode: 0o600, owner: 'guard' }
            ),
          ]),
        ]),
        dir('srv', [
          dir('desk', [
            file(
              '.env',
              'NODE_ENV=production\nDESK_TOKEN=NEON-774\n# Активные контуры смотри через camctl status и laserctl status',
              { mode: 0o644 }
            ),
          ]),
        ]),
        dir('etc', [file('shadow', 'root:*:19800:0:99999:7:::', { mode: 0o000, owner: 'root' })]),
      ]),
      customCommands: {
        camctl: (args, ctx) => {
          if (args[0] === 'status') {
            const cams = ctx.getWorldStatus?.().cameras || [{ id: 'cam-01', enabled: true }];
            return {
              output: ['[CAMCTL STATUS]', ...cams.map((c) => `  ${c.id}: ${c.enabled ? 'ONLINE' : 'OFFLINE'}`)].join('\n'),
              exitCode: 0,
            };
          }
          if (args[0] === 'off' && args[1] === 'cam-01' && args[2] === 'NEON-774') {
            return {
              output: '[CAMCTL]: Камера cam-01 переведена в режим OFFLINE. Дверь D(9,3) открыта.',
              exitCode: 0,
              setFlags: ['CAM_OFF'],
              effects: [
                { type: 'DISABLE_CAMERA', cameraId: 'cam-01' },
                { type: 'UNLOCK_DOOR', doorId: 'door-hall' },
              ],
            };
          }
          return {
            output: 'Использование: camctl status | camctl off <CAM_ID> <DESK_TOKEN>',
            exitCode: 1,
            noiseDelta: args[0] === 'off' ? 1 : 0,
          };
        },
        laserctl: (args, ctx) => {
          if (args[0] === 'status') {
            const lasers = ctx.getWorldStatus?.().lasers || [{ id: 'L1', enabled: true }];
            return {
              output: ['[LASERCTL STATUS]', ...lasers.map((l) => `  ${l.id}: ${l.enabled ? 'ACTIVE' : 'OFFLINE'}`)].join('\n'),
              exitCode: 0,
            };
          }
          if (args[0] === 'off' && args[1] === 'L1' && args[2] === 'NEON-774') {
            return {
              output: '[LASERCTL]: Лазерный барьер L1 отключён.',
              exitCode: 0,
              setFlags: ['LASER_OFF'],
              effects: [{ type: 'DISABLE_LASER', laserId: 'L1' }],
            };
          }
          return {
            output: 'Использование: laserctl status | laserctl off <LASER_ID> <DESK_TOKEN>',
            exitCode: 1,
            noiseDelta: args[0] === 'off' ? 1 : 0,
          };
        },
      },
      hints: ['Посмотри ~/.bash_history, найди DESK_TOKEN в /srv/desk/.env, проверь ID через camctl status и laserctl status.'],
    },
  },
  {
    id: 3,
    slug: 'analytics-office',
    theme: 'analytics_office',
    title: 'Офис аналитики',
    subtitle: 'Опенспейс, переговорная и дамп памяти',
    curriculumRef: '8 класс №17, №19 — Циклы «нц пока» и «нц N раз»',
    ccs: 6,
    tpr: 0.73,
    briefingTime: '02:18',
    missionSummary:
      'Обойди зоркого Ворона, взломай ПК (T) по данным из coords.txt и дампа памяти, зашунтируй все 3 секции шины (*) и уйди через пожарный люк (E).',
    briefingText:
      'Старший на проводе. Через «Неон-Плазу» мы вышли на закрытую контору аналитики в третьем крыле — тут «Красный Синдикат» сводит карты районов и маршруты своей сети. Главную комнату держит Ворон с острым зрением на 3 клетки, а южную линию страхует 3-секционная кабельная шина тревоги (*). Прокрадись мимо Ворона за перегородками (C) к ПК (T): достань ID сектора из закрытого файла в /opt/vault и расшифруй ключ сессии из дампа памяти аналитика. Затем проложи ЭМИ-шунт по всем 3 секциям шины (*) — это погасит южную камеру и разблокирует пожарный люк (E).',
    briefingAdaptive: {
      afterGhost:
        'Старший на проводе. В «Неон-Плазе» ты прошёл тенью — сирены молчат, у нас есть фора. Впереди их аналитический отдел: тут сидит зоркий Ворон и лежит кабельная шина на 3 секции (*). Взломай ПК (T), сопоставив закрытый файл в /opt/vault и дамп памяти, зашунтируй всю шину (*) и уходи через пожарный люк (E).',
      afterAlert:
        'Старший на проводе. В «Неон-Плазе» поднялся шум, поэтому в отделе аналитики усилили наблюдение: Ворон держит главный коридор, а на юге тянется 3-секционная шина тревоги (*). Взломай ПК (T), зашунтируй всю кабельную шину (*) и прорывайся к пожарному люку (E).',
    },
    debriefings: {
      GHOST:
        'Старший: Шина заглушена, координаты подземного ЦОД «Холодный зал» уже у меня на экране. Ни одна тревожная кнопка не сработала.',
      ESCAPE:
        'Старший: Сработал пожарный люк — и ты успел уйти до захвата крыла! У нас на руках точный маршрут к их подземному ЦОД «Холодный зал».',
      COMBAT:
        'Старший: Бойцы в офисе аналитики выбиты из игры. Дамп координат у нас — следующая остановка, подземный ЦОД «Холодный зал».',
    },
    relayLabel: 'Кабельная шина тревоги (*)',
    relayPurpose: 'Шунтирование всех 3 секций гасит южную камеру и снимает магнитный замок люка',
    relayEffects: [
      {
        message: 'Секция кабельной шины зашунтирована — продолжай вдоль трассы (*).',
      },
    ],
    allRelaysEffect: {
      disableCameraId: 'cam-office-1',
      reduceNoise: 1,
      message: 'Вся кабельная шина (3/3) заглушена — южная камера погасла, магнитный замок пожарного люка (E) снят!',
    },
    exitLabel: 'Пожарный люк (E)',
    terminalTaskLabel: 'Взломать ПК аналитика (T): прочитать coords.txt, извлечь ключ из дампа и открыть хранилище',
    asciiMap: [
      '########################',
      '#...#WW#WWWW#WWWWW#WW#.#',
      '#...W......K~~...#...W.#',
      '#S..G.#.#.C...P...D....#',
      '#...#.#.#.....#..###.#.#',
      '#...W..K~.#.T.#......E.#',
      '#...#...~.#===##D#.#.#.#',
      '#...#..C..#...#..#.#.#.#',
      '#...W...........***....#',
      '#...#.............#....#',
      '#...#.#..#....#...#....#',
      '#...#.#..#....#...#....#',
      '#...#WW#WWWW#WWWWW#WW#.#',
      '########################',
    ],
    turnTimerStealthSec: 32,
    turnTimerAlertSec: 21,
    gbrEtaTurns: 9,
    gbrEtaSec: 48,
    gbrSquad: ['gbr_dog', 'gbr_dog', 'gbr_boar'],
    parLoc: 28,
    cleanRadioBudget: 5,
    algoContract: {
      kind: 'WHILE_LOOP',
      label: 'Заказ Старшего (ранг S): примени цикл с условием «нц пока ... кц»',
      requiredForRankS: true,
    },
    starterCode: [
      '| Уровень 3: циклы «нц пока», укрытия (C) и приманка «бросить»',
      '| Ворон (P) видит на 3 клетки! «укрыться» работает рядом с (C).',
    ].join('\n'),
    hints: [
      'От (S) поднимись наверх в коридор к укрытию C(10,3), затем «укрыться» и «бросить вправо» перед заходом в кабинет (T).',
      'В Linux: chmod +r /opt/vault/coords.txt && cat /opt/vault/coords.txt → find /home -name "*.dmp" → strings ... | grep PASS → echo ... | base64 -d → vault_unlock A03 MEOA-902.',
      'После взлома зашунтируй все 3 секции шины (*) циклом (16..18,8) и уходи через северный шлюз D1(18,3) или южный шлюз D2(16,6).',
    ],
    snippetPreset: [
      'нц пока справа свободно и не впереди опасно ... кц',
      'нц N раз ... кц',
      'укрыться',
      'бросить [напр]',
      'отключить [напр]',
      'подключиться',
      'пометить',
      'рывок [напр]',
      'оглушить',
    ],
    doors: [
      { id: 'door-office', x: 18, y: 3 },
      { id: 'door-office-south', x: 16, y: 6 },
    ],
    cameras: [
      {
        id: 'cam-office-1',
        x: 7,
        y: 5,
        phases: [
          [{ x: 8, y: 5 }, { x: 8, y: 6 }],
          [{ x: 7, y: 6 }, { x: 8, y: 6 }],
        ],
      },
      {
        id: 'cam-office-2',
        x: 11,
        y: 2,
        phases: [
          [{ x: 12, y: 2 }, { x: 13, y: 2 }],
          [{ x: 11, y: 3 }, { x: 12, y: 3 }],
          [{ x: 10, y: 2 }, { x: 9, y: 2 }],
        ],
      },
    ],
    lasers: [{ id: 'L3', cells: [{ x: 11, y: 6 }, { x: 12, y: 6 }, { x: 13, y: 6 }] }],
    patrols: [
      {
        id: 'guard-office',
        kind: 'patrol_raven',
        route: [{ x: 14, y: 3 }, { x: 15, y: 3 }, { x: 16, y: 3 }],
        facing: 'RIGHT',
      },
    ],
    interactables: [
      {
        id: 'l3-palm',
        x: 5,
        y: 2,
        category: 'plant',
        name: 'Офисная пальма',
        inspectText: 'Памятка смены: «Ворон видит через весь коридор на три клетки — его внимание сбивает только звонкий шумовой разряд в стороне».',
        artifact: {
          title: 'Наблюдение: часовой Ворон',
          kind: 'thought',
          icon: '💭',
          sourceLabel: 'У входа в опенспейс',
          thoughtText:
            'Впереди Ворон — взгляд пробивает коридор на три клетки. В лоб не пройти: надо переждать за перегородками или отвлечь его шумовым разрядом в сторону.',
        },
      },
      {
        id: 'l3-urn',
        x: 11,
        y: 5,
        category: 'urn',
        name: 'Урна у рабочего места',
        inspectText: 'Обрывок распечатки: «Для защиты схемы сектора в /opt/vault с файла coords.txt сняты права на чтение даже у владельца».',
        drawIcon: 'urn',
        artifact: {
          title: 'Обрывок распечатки прав',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Урна · Кабинет аналитика',
          documentHeader: 'ВЫПИСКА ИБ // /opt/vault',
          documentText:
            '«Для защиты схемы сектора в /opt/vault с файла coords.txt сняты права на чтение даже у владельца».',
          thoughtText:
            'Забавно: владелец сам себе закрыл доступ к файлу. Если мы вошли под его учёткой, вернуть права чтения через chmod — дело одной команды.',
        },
      },
      {
        id: 'l3-filing',
        x: 13,
        y: 5,
        category: 'crate',
        name: 'Металлическая картотека',
        inspectText: 'Папка аварийного отчёта: «При сбое клиента аналитика в его домашнем кэше остался бинарный дамп памяти с временным токеном».',
        artifact: {
          title: 'Папка аварийного отчёта',
          kind: 'document',
          icon: '📁',
          sourceLabel: 'Металлическая картотека · Кабинет',
          documentHeader: 'ОТЧЁТ О СБОЕ КЛИЕНТА',
          documentText:
            '«При сбое клиента аналитика в его домашнем кэше остался бинарный дамп памяти с временным токеном».',
          thoughtText:
            'Бинарный дамп в домашнем каталоге — значит, внутри среди мусора можно вытащить читаемые строки и найти ключ сессии.',
        },
      },
      {
        id: 'l3-sofa',
        x: 20,
        y: 7,
        category: 'furniture',
        name: 'Кожаный диван',
        inspectText: 'Забытый блокнот разработчика: «Все временные пароли в отладочных дампах мы заворачиваем в Base64».',
        artifact: {
          title: 'Блокнот разработчика',
          kind: 'note',
          icon: '📓',
          sourceLabel: 'Кожаный диван · Опенспейс',
          documentHeader: 'ЗАМЕТКИ ОТЛАДКИ',
          documentText:
            '«Все временные пароли в отладочных дампах мы заворачиваем в Base64».',
          thoughtText:
            'Вот и недостающий фрагмент пазла. Вытяну закодированную строку из дампа и сразу декодирую её в чистый пароль.',
        },
      },
      {
        id: 'l3-archive-box',
        x: 21,
        y: 11,
        category: 'crate',
        name: 'Архивный короб',
        inspectText: 'Схема сигнализации крыла: «Магнитный замок пожарного люка держит трёхсекционная кабельная шина в южном пролёте — глушить нужно каждую секцию».',
        artifact: {
          title: 'Схема кабельной шины',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Архивный короб · Архив',
          documentHeader: 'СИГНАЛИЗАЦИЯ КРЫЛА 3',
          documentText:
            '«Магнитный замок пожарного люка держит трёхсекционная кабельная шина в южном пролёте — глушить нужно каждую секцию (*)».',
          thoughtText:
            'Не одна точка, а целая трасса из трёх узлов. Пройду вдоль южного пролёта и последовательно поставлю метки на все три.',
        },
      },
      {
        id: 'l3-printer',
        x: 19,
        y: 11,
        category: 'item',
        name: 'Сетевой МФУ в архиве',
        inspectText: 'Стикер на лотке: «Пожарный люк расположен на восточном выходе третьего крыла».',
        artifact: {
          title: 'Стикер на лотке МФУ',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Сетевой МФУ · Архив',
          documentHeader: 'СТИКЕР // АРХИВ',
          documentText:
            '«Пожарный люк расположен на восточном выходе третьего крыла».',
          thoughtText:
            'Значит, после архива держу курс на восток — там выход к подземному ЦОД.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 4, y: 1, w: 18, h: 12 },
      coupePos: { x: -2.2, y: 4.5, rot: 0 },
      gbrVanPos: { x: -1.8, y: 1.0, rot: 90 },
      neonSignPos: { x: 4.5, y: 1.1, text: 'АНАЛИТИКА-03', color: '#38BDF8' },
      zones: [
        { x: -4, y: -4, w: 32, h: 22, floor: 'asphalt' },
        { x: 0, y: 0, w: 5, h: 14, floor: 'sidewalk', label: 'ПЕРЕУЛОК', indoor: false },
        { x: 4, y: 1, w: 18, h: 12, floor: 'office_carpet', label: 'ОПЕНСПЕЙС', indoor: true },
        { x: 10, y: 4, w: 5, h: 3, floor: 'wood_parquet', label: 'КАБИНЕТ', indoor: true },
        { x: 10, y: 9, w: 5, h: 3, floor: 'wood_parquet', label: 'ПЕРЕГОВОРНАЯ', indoor: true },
        { x: 19, y: 9, w: 3, h: 3, floor: 'bathroom_tile', label: 'АРХИВ', indoor: true },
        { x: 21, y: 1, w: 2, h: 12, floor: 'gravel', label: 'ДВОР', indoor: false },
      ],
      props: [
        // Exterior back alley
        { sprite: 'road_dash_v', x: -2, y: -2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 1, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 9, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 14, layer: 'floor' },
        { sprite: 'road_dash_h', x: 4, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 15, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 5, y: 15, layer: 'floor' },
        { sprite: 'road_dash_h', x: 16, y: 15, layer: 'floor' },
        { sprite: 'car_van_service', x: -2.0, y: 9.8, rot: 0 },
        { sprite: 'car_sedan_teal', x: 11.0, y: -2.8, rot: 90 },
        { sprite: 'dumpster', x: 1.2, y: 1.2 },
        { sprite: 'dumpster', x: 1.2, y: 10.8 },
        { sprite: 'streetlamp', x: -1.0, y: 0.6, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 12.6, layer: 'overhead' },
        { sprite: 'streetlamp', x: 24.2, y: 2.0, layer: 'overhead' },
        { sprite: 'tree_city', x: 6.5, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_city', x: 18.0, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_palm', x: 14.0, y: 14.2, layer: 'overhead' },
        { sprite: 'puddle_cyan', x: -2.2, y: 7.4, layer: 'floor' },
        { sprite: 'ac_unit', x: 22.0, y: 7.5 },
        { sprite: 'ac_unit', x: 22.0, y: 9.0 },
        // Office interior furniture
        { sprite: 'office_desk', x: 9.6, y: 3.0, w: 1.6, h: 0.9 }, // COVER C(10,3)
        { sprite: 'office_desk', x: 6.6, y: 7.0, w: 1.6, h: 0.9 }, // COVER C(7,7)
        { sprite: 'office_chair', x: 12.0, y: 8.9, rot: 180 },
        { sprite: 'filing_cabinet', x: 13.0, y: 5.0 },
        { sprite: 'conference_table', x: 11.0, y: 9.8 },
        { sprite: 'bookshelf', x: 7.0, y: 11.0 },
        { sprite: 'bookshelf', x: 15.0, y: 11.0 },
        { sprite: 'printer_mfp', x: 19.0, y: 11.0 },
        { sprite: 'box_archive', x: 21.0, y: 11.0 },
        { sprite: 'box_archive', x: 21.0, y: 9.6 },
        { sprite: 'paper_clutter', x: 12.2, y: 7.8, layer: 'floor' },
        { sprite: 'paper_clutter', x: 8.5, y: 8.5, layer: 'floor' },
        { sprite: 'water_cooler', x: 5.0, y: 11.0, w: 0.9, h: 0.9 },
        { sprite: 'potted_palm', x: 5.0, y: 2.0 },
        { sprite: 'potted_palm', x: 20.0, y: 2.0 },
        { sprite: 'sofa_leather', x: 20.0, y: 6.0, rot: 90 },
      ],
      lights: [
        { x: 0.4, y: 1.0, radius: 4.5, color: '#38BDF8', intensity: 0.75, kind: 'lamp' },
        { x: 0.4, y: 12.5, radius: 4.2, color: '#FF007F', intensity: 0.65, kind: 'lamp' },
        { x: 12.0, y: 5.2, radius: 4.4, color: '#00F0FF', intensity: 0.85, kind: 'monitor' },
        { x: 12.5, y: 10.5, radius: 4.6, color: '#FDE047', intensity: 0.65, kind: 'ceiling' },
        { x: 7.5, y: 3.5, radius: 4.0, color: '#38BDF8', intensity: 0.7, kind: 'ceiling' },
        { x: 18.0, y: 8.0, radius: 4.2, color: '#FF007F', intensity: 0.65, kind: 'neon' },
        { x: 21.2, y: 5.2, radius: 3.6, color: '#10B981', intensity: 0.75, kind: 'neon' },
      ],
    },
    hackArtifact: {
      id: 'l3-hack-data',
      title: 'Координаты ЦОД',
      kind: 'data',
      icon: '🗺️',
      sourceLabel: 'ПК аналитика (T)',
      documentHeader: '/opt/vault // СЕКТОР ЦОД',
      documentText:
        'Хранилище вскрыто. Из расшифрованного дампа и coords.txt получена точка входа в подземный ЦОД «Холодный зал».',
      thoughtText:
        'Теперь у нас есть точные координаты их подземной кассы. Зашунтирую кабель внизу и спускаюсь в «Холодный зал».',
    },
    linuxConfig: {
      user: 'analyst',
      host: 'office-ws03',
      homeDir: '/home/analyst',
      idInfo: 'uid=1003(analyst) gid=1003(analyst) groups=1003(analyst)',
      sudoListOutput: 'Пользователь analyst не может запускать sudo.',
      crontabContent: '# пусто',
      processes: ['analyst    201  0.2  1.1 /opt/vault/vault-daemon'],
      sockets: ['tcp   LISTEN 127.0.0.1:8085   0.0.0.0:*   vault-daemon'],
      honeypotPaths: ['/etc/shadow'],
      requiredFlags: ['VAULT_OPEN'],
      motd: '[АНАЛИТИКА-03 // РАБОЧАЯ СТАНЦИЯ]\nЗадача: открыть доступ к /opt/vault/coords.txt (узнать VAULT_ID), извлечь и декодировать ключ сессии из дампа памяти (.dmp) в /home и выполнить vault_unlock.',
      vfsRoot: dir('', [
        dir('home', [
          dir('analyst', [
            dir('.cache', [
              file('core.dmp', '[BINARY DUMP]', {
                mode: 0o644,
                isBinary: true,
                stringsLines: [
                  'ALLOC_MEM_0x7ff1a',
                  'DEBUG_SESSION=office-03',
                  'PASS_B64=TUVPQS05MDI=',
                  'END_FRAME',
                ],
              }),
            ]),
            file('todo.md', 'Не забыть закрыть права на /opt/vault/coords.txt перед уходом.'),
          ]),
        ]),
        dir('opt', [
          dir('vault', [
            file(
              'coords.txt',
              'SECTOR=ANALYTICS-SOUTH\nVAULT_ID=A03\n# Ключ сессии не хранится здесь — ищи в бинарном дампе (.dmp)\n# Сброс замка: vault_unlock <VAULT_ID> <КЛЮЧ>',
              { mode: 0o000, owner: 'analyst' }
            ),
          ]),
        ]),
        dir('etc', [file('shadow', 'root:*:19800:0:99999:7:::', { mode: 0o000, owner: 'root' })]),
      ]),
      customCommands: {
        vault_unlock: (args) => {
          if (args.length < 2) {
            return {
              output: 'Использование: vault_unlock <VAULT_ID из /opt/vault/coords.txt> <КЛЮЧ из дампа памяти>',
              exitCode: 1,
              noiseDelta: 0,
            };
          }
          if (args[0] === 'A03' && args[1] === 'MEOA-902') {
            return {
              output: '[VAULT]: Сектор A03 и ключ MEOA-902 подтверждены! Лазеры (11..13,6), камера cam-office-2 и шлюз D(18,3) отключены.',
              exitCode: 0,
              setFlags: ['VAULT_OPEN'],
              effects: [
                { type: 'DISABLE_LASER', laserId: 'L3' },
                { type: 'DISABLE_CAMERA', cameraId: 'cam-office-2' },
                { type: 'UNLOCK_DOOR', doorId: 'door-office' },
              ],
            };
          }
          return {
            output: `[VAULT]: Ошибка авторизации (ID=${args[0]}). Проверь VAULT_ID в coords.txt и декодированный ключ из .dmp.`,
            exitCode: 1,
            noiseDelta: 1,
          };
        },
      },
      hints: [
        'chmod +r /opt/vault/coords.txt && cat /opt/vault/coords.txt → find /home -name "*.dmp" → strings ... | grep PASS → echo ... | base64 -d → vault_unlock A03 MEOA-902',
      ],
    },
  },
  {
    id: 4,
    slug: 'cold-hall',
    theme: 'server_hall',
    title: 'Холодный зал',
    subtitle: 'Серверный ЦОД, стойки 42U и скрипт 777',
    curriculumRef: '8 класс №20, №22 — Вложенные циклы и ветвления',
    ccs: 7,
    tpr: 0.79,
    briefingTime: '03:05',
    missionSummary:
      'Взломай пульт ЦОД (T), сбрось сетку на порту демона и выгрузи /srv/secret через root-cron (777), перегрузи оба чиллера (*) и выйди через вентшлюз (E).',
    briefingText:
      'Старший на связи, до рассвета меньше двух часов. Координаты из офиса аналитики вывели прямо на «Холодный зал» — подземный ЦОД «Красного Синдиката», где крутится их теневая касса. На объекте два контура охлаждения (*): их перегрузка гасит западный лазер и северную камеру, снимая замок с вентшлюза. Доберись до пульта ЦОД (T), выясни порт охранного демона (ss/ps) и сбрось сетку, а закрытый от тебя каталог /srv/secret выгрузи на флешку /mnt/usb через забытый root-скрипт в cron с правами 777. Затем перегрузи оба чиллера (*) и уходи через вентшлюз (E).',
    briefingAdaptive: {
      afterGhost:
        'Старший на связи, дело идёт к развязке. В аналитике сработано чисто — подземный ЦОД «Холодный зал» ещё спит в штатном режиме. Пройди к пульту (T), узнай порт демона охраны для сброса сетки, эксплуатируй дырявый root-скрипт в cron (права 777) для выгрузки /srv/secret на /mnt/usb, перегрузи оба чиллера (*) и уходи через вентшлюз (E).',
      afterAlert:
        'Старший на связи. Тревога из аналитики докатилась и до подземного ЦОД «Холодный зал» — тяжёлая бригада с «Медведем» уже прогревает моторы. Быстро доберись до пульта (T), сбрось сетку на нужном порту, выгрузи /srv/secret через root-скрипт 777, перегрузи оба чиллера (*) и прорывайся в вентшлюз (E).',
    },
    debriefings: {
      GHOST:
        'Старший: Теневая касса «Красного Синдиката» у нас на флешке, оба чиллера в аварийном отрубе, а вентшлюз закрылся за твоей спиной. Остался последний рубеж — центральное ядро «Красная линия».',
      ESCAPE:
        'Старший: Слинял по вентиляции с полным дампом их кассы за секунду до штурма! Выдвигаемся на финальную точку — центральное ядро «Красная линия».',
      COMBAT:
        'Старший: Ты проломил даже щитового «Медведя»! Реестр кассы ЦОД у нас — впереди последний рывок до рассвета, сервер «Красная линия».',
    },
    relayLabel: 'Контуры охлаждения ЦОД (*)',
    relayPurpose: 'Перегрузка двух чиллеров гасит западный лазер, северную камеру и открывает вентшлюз',
    relayEffects: [
      {
        x: 21,
        y: 7,
        disableLaserId: 'L4-west',
        message: 'Южный чиллер (*) перегружен — западный лазер L4-west обесточен!',
      },
      {
        x: 16,
        y: 2,
        disableCameraId: 'cam-srv-1',
        reduceNoise: 1,
        message: 'Северный чиллер (*) перегружен — северная камера cam-srv-1 погасла!',
      },
    ],
    allRelaysEffect: {
      message: 'Оба контура охлаждения (*) перегружены — электрозамок вентшлюза ЦОД (E) снят!',
    },
    exitLabel: 'Вентшлюз ЦОД (E)',
    terminalTaskLabel: 'Взломать пульт ЦОД (T): сбросить сетку на порту демона и выгрузить /srv/secret через cron (777)',
    asciiMap: [
      '##########################',
      '#...#WW#WWWWW#WWWWW#WWW#.#',
      '#...W...#...K~..*........#',
      '#S..G.#.#.C...#.#..D####.#',
      '#...#.#.==P...#.#.K~...#.#',
      '#...W.#.#...C.....~..#E#.#',
      '#...#.#.###===#####..#D###',
      '#...#.#......T.......*...#',
      '#...W....................#',
      '#...#.#..#....#...#......#',
      '#...#.#..#....#...#......#',
      '#...#.#..#....#...#......#',
      '#...#....................#',
      '#...#WW#WWWWW#WWWWW#WWW#.#',
      '##########################',
    ],
    turnTimerStealthSec: 30,
    turnTimerAlertSec: 20,
    gbrEtaTurns: 10,
    gbrEtaSec: 50,
    gbrSquad: ['gbr_boar', 'gbr_bear'],
    parLoc: 30,
    cleanRadioBudget: 5,
    algoContract: {
      kind: 'NESTED_LOOP_OR_IF',
      label: 'Заказ Старшего (ранг S): вложи «если» внутрь цикла (или вложенный цикл)',
      requiredForRankS: true,
    },
    starterCode: [
      'использовать Боец',
      '',
      'алг ХолодныйЗал',
      'нач',
      '  | Пометить оба реле (*), взломать (T) и уйти через D1(19,3) или штурм D2(22,6)',
      '  ',
      'кон',
    ].join('\n'),
    hints: [
      'Оба чиллера (*) находятся на (21,7) и (16,2). Западный лазер ===(8..9,4) можно временно погасить командой «отключить».',
      'В Linux: ss -tulpn (порт 9090) → sudo -l → sudo gridctl reset --port 9090 --no-alarm → cat /etc/crontab → cat /opt/scripts/backup.sh → echo "tar -czf /mnt/usb/audit.tar.gz /srv/secret" >> /opt/scripts/backup.sh.',
      'Против щита «Медведя» сначала используй «бросить», потом «оглушить»! Южная дверь D2(22,6) ведёт прямо к вентшлюзу E(22,5).',
    ],
    snippetPreset: [
      'нц пока снизу свободно ... кц',
      'если впереди опасно то рывок все',
      'если рядом враг то бросить; оглушить все',
      'отключить [напр]',
      'подключиться',
      'пометить',
      'выбить дверь',
      'обезвредить',
    ],
    doors: [
      { id: 'door-srv', x: 19, y: 3 },
      { id: 'door-srv-south', x: 22, y: 6 },
    ],
    cameras: [
      {
        id: 'cam-srv-1',
        x: 12,
        y: 2,
        phases: [
          [{ x: 13, y: 2 }],
          [{ x: 11, y: 2 }],
        ],
      },
      {
        id: 'cam-srv-2',
        x: 18,
        y: 4,
        phases: [
          [{ x: 19, y: 4 }, { x: 20, y: 4 }],
          [{ x: 18, y: 5 }, { x: 19, y: 5 }],
        ],
      },
    ],
    lasers: [
      { id: 'L4-mid', cells: [{ x: 11, y: 6 }, { x: 12, y: 6 }, { x: 13, y: 6 }] },
      { id: 'L4-west', cells: [{ x: 8, y: 4 }, { x: 9, y: 4 }] },
    ],
    patrols: [
      {
        id: 'guard-srv',
        kind: 'patrol_rat',
        route: [{ x: 10, y: 4 }, { x: 11, y: 4 }, { x: 12, y: 4 }],
        facing: 'RIGHT',
      },
    ],
    interactables: [
      {
        id: 'l4-urn',
        x: 11,
        y: 7,
        category: 'urn',
        name: 'Урна в пультовой',
        inspectText: 'Черновик стажёра: «Настроил минутный планировщик cron на резервный скрипт в /opt/scripts — вроде бы выставил ему полные права, чтобы не падал».',
        drawIcon: 'urn',
        artifact: {
          title: 'Черновик стажёра (cron)',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Урна в пультовой · ЦОД',
          documentHeader: 'ЧЕРНОВИК // CRON-ЗАДАЧА',
          documentText:
            '«Настроил минутный планировщик cron на резервный скрипт в /opt/scripts — вроде бы выставил ему полные права (777), чтобы не падал».',
          thoughtText:
            'Классическая дыра: скрипт крутится от имени root каждую минуту и открыт на запись всем. Можем дописать туда выгрузку секретов на флешку.',
        },
      },
      {
        id: 'l4-crate',
        x: 12,
        y: 5,
        category: 'crate',
        name: 'Аппаратный ящик ЦОД',
        inspectText: 'Инструкция инженера: «Силовой блок западного лазерного барьера выведен прямо на корпус в коридоре — можно обесточить вручную с ближней дистанции».',
        artifact: {
          title: 'Инструкция инженера ЦОД',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Аппаратный ящик · Пультовая',
          documentHeader: 'РУКОВОДСТВО // ЗАПАДНЫЙ ЛАЗЕР',
          documentText:
            '«Силовой блок западного лазерного барьера выведен прямо на корпус в коридоре — можно обесточить вручную с ближней дистанции».',
          thoughtText:
            'Полезно знать: западный лазер можно погасить не только через перегрузку чиллера, но и вплотную.',
        },
      },
      {
        id: 'l4-fuse',
        x: 5,
        y: 11,
        category: 'item',
        name: 'Электрощиток ЦОД',
        inspectText: 'Схема питания зала: «Два контура охлаждения запитаны от южного и северного чиллеров; перегрузка обоих обесточивает вентшлюз».',
        artifact: {
          title: 'Схема контуров охлаждения',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Электрощиток ЦОД · Запад',
          documentHeader: 'ЭЛЕКТРОСХЕМА ЦОД',
          documentText:
            '«Два контура охлаждения запитаны от южного и северного чиллеров (*); перегрузка обоих обесточивает вентшлюз».',
          thoughtText:
            'Оба чиллера связаны с замком вентшлюза. Перегружу южный и северный контур — и автоматика откроет выход сама.',
        },
      },
      {
        id: 'l4-rack',
        x: 7,
        y: 10,
        category: 'crate',
        name: 'Серверная стойка 42U',
        inspectText: 'Бирка на стойке: «Каталог теневого аудита /srv/secret закрыт правами администратора — обычный оператор не сможет его прочитать».',
        artifact: {
          title: 'Бирка стойки 42U',
          kind: 'document',
          icon: '🏷️',
          sourceLabel: 'Серверная стойка 42U · Машзал',
          documentHeader: 'СТОЙКА 42U // АУДИТ',
          documentText:
            '«Каталог теневого аудита /srv/secret закрыт правами администратора — обычный оператор не сможет его прочитать».',
          thoughtText:
            'Напрямую /srv/secret не открыть — зато туда гарантированно дотянется минутный root-скрипт из cron.',
        },
      },
      {
        id: 'l4-chiller',
        x: 21,
        y: 2,
        category: 'item',
        name: 'Чиллер охлаждения',
        inspectText: 'Сервисный лист: «Аварийная переборка в восточном крыле ведёт прямиком к вентиляционной шахте эвакуации».',
        artifact: {
          title: 'Сервисный лист чиллера',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Чиллер охлаждения · Северо-восток',
          documentHeader: 'СЕРВИСНЫЙ ЛИСТ // ОХЛАЖДЕНИЕ',
          documentText:
            '«Аварийная переборка в восточном крыле ведёт прямиком к вентиляционной шахте эвакуации».',
          thoughtText:
            'Отлично, когда чиллеры пойдут в разнос, мне не придётся возвращаться через весь машзал.',
        },
      },
      {
        id: 'l4-ac',
        x: 24,
        y: 8,
        category: 'item',
        name: 'Внешний блок кондиционера',
        inspectText: 'Схема вентиляции: «Наружный вентшлюз машзала выходит в восточный технический проезд».',
        artifact: {
          title: 'Осмотр вентшлюза машзала',
          kind: 'thought',
          icon: '💭',
          sourceLabel: 'Восточный периметр ЦОД',
          thoughtText:
            'Тяжёлая решётка вентшлюза выведена прямо в восточный техпроезд. Как только обесточатся контуры охлаждения, ныряю в шахту и ухожу.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 4, y: 1, w: 20, h: 13 },
      coupePos: { x: -2.2, y: 4.5, rot: 0 },
      gbrVanPos: { x: -1.8, y: 1.2, rot: 90 },
      neonSignPos: { x: 4.5, y: 1.1, text: 'ЦОД // ХОЛОД', color: '#00F0FF' },
      zones: [
        { x: -4, y: -4, w: 34, h: 23, floor: 'asphalt' },
        { x: 0, y: 0, w: 5, h: 15, floor: 'gravel', label: 'ТЕХЗОНА', indoor: false },
        { x: 4, y: 1, w: 20, h: 13, floor: 'server_grate', label: 'МАШЗАЛ ЦОД', indoor: true },
        { x: 10, y: 6, w: 7, h: 3, floor: 'kpp_concrete', label: 'ПУЛЬТОВАЯ', indoor: true },
        { x: 23, y: 1, w: 2, h: 13, floor: 'gravel', label: 'ПЕРИМЕТР', indoor: false },
      ],
      props: [
        // Exterior industrial DC yard
        { sprite: 'road_dash_v', x: -2, y: -2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 10, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 15, layer: 'floor' },
        { sprite: 'road_dash_h', x: 4, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 12, y: 16, layer: 'floor' },
        { sprite: 'streetlamp', x: 12.0, y: 16.0, layer: 'overhead' },
        { sprite: 'generator', x: 1.0, y: 1.0, w: 1.8, h: 1.8 },
        { sprite: 'generator', x: 1.0, y: 11.5, w: 1.8, h: 1.8 },
        { sprite: 'chiller_unit', x: 7.0, y: -2.2 },
        { sprite: 'chiller_unit', x: 11.0, y: -2.2 },
        { sprite: 'chiller_unit', x: 15.0, y: -2.2 },
        { sprite: 'car_van_service', x: 20.5, y: -3.2, rot: 90 },
        { sprite: 'streetlamp', x: -1.0, y: 0.5, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 13.5, layer: 'overhead' },
        { sprite: 'streetlamp', x: 26.2, y: 2.0, layer: 'overhead' },
        { sprite: 'tree_city', x: 7.0, y: 15.2, layer: 'overhead' },
        { sprite: 'tree_city', x: 18.0, y: 15.2, layer: 'overhead' },
        { sprite: 'puddle_cyan', x: -2.2, y: 7.5, layer: 'floor' },
        { sprite: 'bollard', x: 2.8, y: 2.0, w: 0.8, h: 0.8 },
        { sprite: 'bollard', x: 2.8, y: 4.4, w: 0.8, h: 0.8 },
        // Server hall racks & ops consoles
        { sprite: 'cable_tray_h', x: 8.0, y: 7.0, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 9.0, y: 7.0, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 10.0, y: 7.0, layer: 'floor' },
        { sprite: 'cable_tray_v', x: 13.0, y: 8.0, layer: 'floor' },
        { sprite: 'ops_console', x: 12.0, y: 7.0, w: 2.0, h: 1.0 },
        { sprite: 'office_chair', x: 12.0, y: 8.0, rot: 180 },
        { sprite: 'server_rack_v', x: 7.0, y: 9.5 },
        { sprite: 'server_rack_v', x: 10.0, y: 9.5 },
        { sprite: 'server_rack_v', x: 15.0, y: 9.5 },
        { sprite: 'server_rack_v', x: 19.0, y: 9.5 },
        { sprite: 'server_rack_h', x: 9.9, y: 3.0, w: 1.2, h: 1.0 }, // COVER C(10,3)
        { sprite: 'crate_mil', x: 12.0, y: 5.0 }, // COVER C(12,5)
        { sprite: 'chiller_unit', x: 20.5, y: 2.0 },
        { sprite: 'fuse_cabinet', x: 5.0, y: 11.0 },
        { sprite: 'ac_unit', x: 24.0, y: 8.0 },
      ],
      lights: [
        { x: 0.5, y: 1.0, radius: 4.5, color: '#00F0FF', intensity: 0.75, kind: 'lamp' },
        { x: 0.5, y: 13.5, radius: 4.2, color: '#38BDF8', intensity: 0.7, kind: 'lamp' },
        { x: 13.0, y: 7.2, radius: 4.8, color: '#00F0FF', intensity: 0.85, kind: 'monitor' },
        { x: 10.0, y: 3.5, radius: 4.5, color: '#38BDF8', intensity: 0.65, kind: 'ceiling' },
        { x: 16.5, y: 10.5, radius: 4.8, color: '#00F0FF', intensity: 0.65, kind: 'ceiling' },
        { x: 22.2, y: 5.2, radius: 3.8, color: '#10B981', intensity: 0.8, kind: 'neon' },
      ],
    },
    hackArtifact: {
      id: 'l4-hack-data',
      title: 'Реестр кассы ЦОД',
      kind: 'data',
      icon: '💽',
      sourceLabel: 'Пульт ЦОД (T) → /mnt/usb',
      documentHeader: '/mnt/usb // /srv/secret',
      documentText:
        'Через root-задачу cron выгружен теневой реестр /srv/secret. В записях всплыл адрес финального мастер-ядра «Красная линия».',
      thoughtText:
        'Флешка потяжелела на целый финансовый архив синдиката. Перегружаю оба чиллера и ухожу вентиляцией к последнему рубежу.',
    },
    linuxConfig: {
      user: 'ops',
      host: 'cold-srv',
      homeDir: '/home/ops',
      idInfo: 'uid=1001(ops) gid=1001(ops) groups=1001(ops),108(audit)',
      sudoListOutput: 'Пользователь ops может выполнять без пароля:\n    (ALL) NOPASSWD: /usr/local/bin/gridctl\nПроверьте расписание /etc/crontab.',
      crontabContent: '# /etc/crontab\n*/1 * * * * root /opt/scripts/backup.sh',
      processes: [
        'root       101  0.1  0.3 /usr/local/bin/guard-grid --port 9090',
        'ops        245  0.0  0.1 /bin/bash',
      ],
      sockets: ['tcp   LISTEN 127.0.0.1:9090   0.0.0.0:*   guard-grid'],
      honeypotPaths: ['/etc/shadow'],
      requiredFlags: ['GRID_RESET', 'EXFILTRATED_USB'],
      motd: '[ЦОД // ХОЛОДНЫЙ ЗАЛ]\nЗадача:\n1) Выяснить порт демона guard-grid (ss / ps) и сбросить сетку без тревоги через gridctl (см. sudo -l).\n2) /srv/secret принадлежит root — используй root-скрипт с правами 777 из /etc/crontab, чтобы выгрузить архив на /mnt/usb.',
      allowedSudoCommands: ['gridctl', '/usr/local/bin/gridctl'],
      cronHook: {
        scriptPath: '/opt/scripts/backup.sh',
        onWrite: (content, ctx) => {
          if (/(tar|cp)\b/.test(content) && content.includes('/srv/secret') && content.includes('/mnt/usb')) {
            const mnt = ctx.vfsRoot.children.mnt;
            const usb = mnt && mnt.kind === 'dir' ? mnt.children.usb : null;
            if (usb && usb.kind === 'dir') {
              usb.children['audit.tar.gz'] = file(
                'audit.tar.gz',
                '[ROOT TAR.GZ ARCHIVE OF /srv/secret/ledger.db]',
                { mode: 0o644, owner: 'root' }
              );
            }
            return {
              output: '[CRON root]: Запущен /opt/scripts/backup.sh -> архив /mnt/usb/audit.tar.gz успешно создан от имени root!',
              exitCode: 0,
              setFlags: ['EXFILTRATED_USB'],
              effects: [],
            };
          }
          return {
            output: '[CRON]: /opt/scripts/backup.sh обновлён, но задача архивации /srv/secret в /mnt/usb ещё не добавлена.',
            exitCode: 0,
          };
        },
      },
      vfsRoot: dir('', [
        dir('home', [dir('ops', [file('README', 'Флешка смонтирована в /mnt/usb')])]),
        dir('etc', [
          file('crontab', '# /etc/crontab\n*/1 * * * * root /opt/scripts/backup.sh'),
          file('shadow', 'root:*:19800:0:99999:7:::', { mode: 0o000, owner: 'root' }),
        ]),
        dir('opt', [
          dir('scripts', [
            file(
              'backup.sh',
              '#!/bin/bash\n# Запускается от root каждую минуту по расписанию cron\n# Секретный реестр: /srv/secret (доступен только root)\n# Целевой носитель аудита: /mnt/usb',
              { mode: 0o777, owner: 'root' }
            ),
          ]),
        ]),
        dir('srv', [dir('secret', [file('ledger.db', 'ENCRYPTED_SYNDICATE_LEDGER_9X', { mode: 0o600, owner: 'root' })])]),
        dir('mnt', [dir('usb', [])]),
      ]),
      customCommands: {
        gridctl: (args) => {
          const hasReset = args.includes('reset');
          const hasNoAlarm = args.includes('--no-alarm');
          const portIdx = args.indexOf('--port');
          const hasPort9090 = (portIdx >= 0 && args[portIdx + 1] === '9090') || args.includes('--port=9090');
          if (hasReset && hasNoAlarm && hasPort9090) {
            return {
              output: '[GUARD-GRID :9090]: Сетка (11..13,6), камера cam-srv-1 и дверь D(19,3) сброшены без тревоги!',
              exitCode: 0,
              setFlags: ['GRID_RESET'],
              effects: [
                { type: 'DISABLE_LASER', laserId: 'L4-mid' },
                { type: 'DISABLE_CAMERA', cameraId: 'cam-srv-1' },
                { type: 'UNLOCK_DOOR', doorId: 'door-srv' },
              ],
            };
          }
          if (hasReset && hasNoAlarm && !hasPort9090) {
            return {
              output: '[GUARD-GRID]: Укажите порт активного демона (--port <PORT>). Проверьте сокеты (ss -tulpn).',
              exitCode: 1,
              noiseDelta: 0,
            };
          }
          return {
            output: 'Использование: gridctl reset --port <PORT> --no-alarm',
            exitCode: 1,
            noiseDelta: 1,
          };
        },
      },
      hints: [
        'ss -tulpn → sudo gridctl reset --port 9090 --no-alarm → echo "tar -czf /mnt/usb/audit.tar.gz /srv/secret" >> /opt/scripts/backup.sh',
      ],
    },
  },
  {
    id: 5,
    slug: 'red-line',
    theme: 'master_vault',
    title: 'Красная линия',
    subtitle: 'Мастер-хранилище и финальный прорыв',
    curriculumRef: '9 класс №15, №20, №22 — Вспомогательные алгоритмы (ОГЭ 15.1)',
    ccs: 8,
    tpr: 0.84,
    briefingTime: '04:30',
    missionSummary:
      'Заглуши обе силовые катушки ядра (*), скачай дамп на (T) через scp и зачисти access.log (без нарушения инода для стелса), затем выходи в гермошлюз крыши (E).',
    briefingText:
      'Старший в последний раз за эту ночь: 04:30, до запуска блокировки района ровно полчаса. Перед тобой сердце сети «Красного Синдиката» — мастер-ядро «Красная линия». Заглуши обе силовые катушки (* на юге обесточивает лазер ядра, * на востоке открывает шлюз к крыше), доберись до главного терминала (T), найди резервный SSH-ключ, поправь права и выясни порт бэкап-сервера, выкачай мастер-дамп на /mnt/usb и зачисти за собой /var/log/access.log (обнули содержимое, не удаляя файл — на inode стоит аппаратный датчик). Встретишь «Медведя» со щитом — сначала сбивай щит ЭМИ-маячком.',
    briefingAdaptive: {
      afterGhost:
        'Старший на линии — 04:30, выходим на финальный штурм. До этого момента ты прошёл ночь как тень, и в ядре «Красная линия» не ждут гостя. Заглуши обе силовые катушки (*), взломай терминал (T), выкачай мастер-дамп через SSH и обнули журнал доступа без удаления файла — тогда уйдём через гермошлюз крыши (E) к рассвету чистыми.',
      afterAlert:
        'Старший на линии — 04:30, до рассвета полчаса. В городе уже воют сирены, поэтому ядро «Красная линия» переведено в боевую готовность, а тяжёлая бригада с «Медведем» дежурит на подъезде. Заглуши обе силовые катушки (*), вытащи мастер-дамп с терминала (T), зачисти лог и прорывайся к гермошлюзу крыши (E)!',
    },
    debriefings: {
      GHOST:
        'Старший (05:00, рассвет): Сеть района возвращена под наш контроль, «Красная линия» погашена до запуска. Ни одного сработавшего датчика — о тебе в «Красном Синдикате» будут рассказывать шёпотом. Отличная ночь, боец.',
      ESCAPE:
        'Старший (05:00, рассвет): Гермошлюз крыши захлопнулся, когда внизу уже высаживалась тяжёлая группа, но дамп маршрутизации у нас — блокировка района сорвана! Уходим по трассе в рассвет.',
      COMBAT:
        'Старший (05:00, рассвет): Ты прошёл через элитную бригаду синдиката с «Медведем» во главе и погасил их мастер-ядро. Район свободен. Прыгай в купе — на сегодня смена окончена.',
    },
    relayLabel: 'Силовые катушки ядра (*)',
    relayPurpose: 'Западная катушка гасит лазер ядра L5-core, восточная снимает замок гермошлюза',
    relayEffects: [
      {
        x: 6,
        y: 9,
        disableLaserId: 'L5-core',
        message: 'Западная катушка ядра (*) заглушена — лазерный барьер L5-core обесточен!',
      },
      {
        x: 26,
        y: 5,
        unlockDoorId: 'door-core',
        message: 'Восточная катушка ядра (*) заглушена — шлюз D1 и гермошлюз крыши (E) открыты!',
      },
    ],
    exitLabel: 'Гермошлюз крыши (E)',
    terminalTaskLabel: 'Взломать мастер-ядро (T): найти id_rsa, скачать dump.sql через scp и зачистить access.log',
    asciiMap: [
      '############################',
      '#...#WW#WWWWW#WWWWW#WWWW#WW#',
      '#...W.........K~~..#...D..E#',
      '#S..G.#.#.#..C...P.#..###D##',
      '#...#.#.#..====..#.#..#....#',
      '#...W....#.....#.#....#.C.*#',
      '#...#.C..#..T..#...K~......#',
      '#...#....#.....#...~~.#.P..#',
      '#...#.#..###.###.###..#....#',
      '#...W.*....................#',
      '#...#.#..#....#....#..#....#',
      '#...#.#..#....#....#..#....#',
      '#...#......................#',
      '#...#......................#',
      '#...#WW#WWWWW#WWWWW#WWWW#WW#',
      '############################',
    ],
    turnTimerStealthSec: 28,
    turnTimerAlertSec: 18,
    gbrEtaTurns: 10,
    gbrEtaSec: 52,
    gbrSquad: ['gbr_dog', 'gbr_boar', 'gbr_bear'],
    parLoc: 34,
    cleanRadioBudget: 4,
    algoContract: {
      kind: 'SUBPROGRAM_AND_LOGIC',
      label: 'Заказ Старшего (ранг S): вынеси часть маршрута в «алг» + цикл/условие',
      requiredForRankS: true,
    },
    starterCode: [
      'использовать Боец',
      '',
      'алг КраснаяЛиния',
      'нач',
      '  | Декомпозируй маршрут на подпрограммы «алг»!',
      '  | Оба реле *(6,9) и *(26,5) + взлом (T) + выход E(26,2)',
      '  ',
      'кон',
    ].join('\n'),
    hints: [
      'Реле (*) расположены в (6,9) и (26,5). Используй «укрыться» у C(24,5) или «бросить» для отвлечения патруля.',
      'В Linux: find / -name "id_rsa" 2>/dev/null → chmod 600 ... → scp -P 2222 -i ... master@127.0.0.1:/vault/dump.sql /mnt/usb/ → truncate -s 0 /var/log/access.log (призрак) или rm (тревога).',
      'Через D1(25,3) ведёт стелс-путь; северная дверь D2(23,2) — штурмовой шорткат к выходу!',
    ],
    snippetPreset: [
      'алг Имя нач ... кон',
      'если рядом враг то бросить; оглушить; обезвредить все',
      'если дверь закрыта то выбить дверь все',
      'укрыться',
      'бросить [напр]',
      'отключить [напр]',
      'рывок [напр]',
      'подключиться',
      'пометить',
    ],
    doors: [
      { id: 'door-core', x: 25, y: 3 },
      { id: 'door-core-west', x: 23, y: 2 },
    ],
    cameras: [
      {
        id: 'cam-core-1',
        x: 14,
        y: 2,
        phases: [
          [{ x: 15, y: 2 }, { x: 16, y: 2 }],
          [{ x: 14, y: 3 }, { x: 15, y: 3 }],
          [{ x: 13, y: 2 }, { x: 12, y: 2 }],
        ],
      },
      {
        id: 'cam-core-2',
        x: 19,
        y: 6,
        phases: [
          [{ x: 20, y: 6 }, { x: 19, y: 7 }, { x: 20, y: 7 }],
          [{ x: 18, y: 6 }, { x: 18, y: 7 }, { x: 17, y: 6 }],
          [{ x: 20, y: 5 }, { x: 21, y: 5 }, { x: 21, y: 6 }],
        ],
      },
    ],
    lasers: [{ id: 'L5-core', cells: [{ x: 11, y: 4 }, { x: 12, y: 4 }, { x: 13, y: 4 }, { x: 14, y: 4 }] }],
    patrols: [
      {
        id: 'guard-north',
        kind: 'patrol_raven',
        route: [{ x: 16, y: 3 }, { x: 17, y: 3 }],
        facing: 'RIGHT',
      },
      {
        id: 'guard-east',
        kind: 'patrol_rat',
        route: [{ x: 24, y: 7 }, { x: 25, y: 7 }, { x: 26, y: 7 }],
        facing: 'RIGHT',
      },
    ],
    interactables: [
      {
        id: 'l5-urn',
        x: 13,
        y: 6,
        category: 'urn',
        name: 'Урна у ядра',
        inspectText: 'Записка ИБ-отдела: «Удаление файла access.log меняет inode и мгновенно поднимает тревогу. Разрешено только тихое обнуление содержимого».',
        drawIcon: 'urn',
        artifact: {
          title: 'Директива ИБ по access.log',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Урна у ядра · Красная линия',
          documentHeader: 'ДИРЕКТИВА ИБ // INODE-ДАТЧИК',
          documentText:
            '«Удаление файла access.log меняет inode и мгновенно поднимает тревогу. Разрешено только тихое обнуление содержимого (truncate / > access.log)».',
          thoughtText:
            'Чуть не влип: если бы удалил лог через rm, аппаратный датчик inode сработал бы мгновенно. Только тихое обнуление без смены дескриптора.',
        },
      },
      {
        id: 'l5-sofa',
        x: 15,
        y: 13,
        category: 'furniture',
        name: 'Диван охраны',
        inspectText: 'Памятка админа: «Резервный SSH-ключ лежит в домашней папке /home/root_backup, но права там выставлены слишком свободно — SSH его отвергнет».',
        artifact: {
          title: 'Памятка админа (SSH)',
          kind: 'note',
          icon: '📝',
          sourceLabel: 'Диван охраны · Блок охраны',
          documentHeader: 'ПАМЯТКА // ROOT_BACKUP',
          documentText:
            '«Резервный SSH-ключ лежит в домашней папке /home/root_backup, но права там выставлены слишком свободно — SSH его отвергнет».',
          thoughtText:
            'Значит, перед подключением с этим ключом обязательно зажимаю права до 600 через chmod, иначе SSH не пустит.',
        },
      },
      {
        id: 'l5-console',
        x: 11,
        y: 5,
        category: 'item',
        name: 'Операторская консоль',
        inspectText: 'Схема ядра: «Южная силовая катушка питает лазерный щит ядра, а восточная удерживает магнитный замок гермошлюза на крышу».',
        artifact: {
          title: 'Схема силовых катушек ядра',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Операторская консоль · Ядро',
          documentHeader: 'ЯДРО // КРАСНАЯ ЛИНИЯ',
          documentText:
            '«Южная силовая катушка (*) питает лазерный щит ядра, а восточная (*) удерживает магнитный замок гермошлюза на крышу».',
          thoughtText:
            'Две цели для ЭМИ-меток: сначала гашу южную катушку, чтобы добраться до главного терминала, потом восточную — и прорываюсь на крышу.',
        },
      },
      {
        id: 'l5-rack-west',
        x: 7,
        y: 10,
        category: 'crate',
        name: 'Красная стойка хранилища',
        inspectText: 'Журнал SSH: «Служба резервного копирования master@127.0.0.1 поднята на нестандартном локальном порту — проверяйте список сокетов».',
        artifact: {
          title: 'Выписка журнала SSH',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Красная стойка · Запад ядра',
          documentHeader: 'ЖУРНАЛ РЕЗЕРВИРОВАНИЯ',
          documentText:
            '«Служба резервного копирования master@127.0.0.1 поднята на нестандартном локальном порту — проверяйте список сокетов (ss / ps)».',
          thoughtText:
            'Порт 22 закрыт или молчит — нужно посмотреть активные сокеты на терминале и пробросить scp через нестандартный порт.',
        },
      },
      {
        id: 'l5-rack-east',
        x: 23,
        y: 10,
        category: 'crate',
        name: 'Восточная стойка шлюза',
        inspectText: 'Инструкция бригады: «Против силового щита тяжёлого бойца “Медведь” контактный разряд бесполезен — щит срывается только брошенным ЭМИ-маячком».',
        artifact: {
          title: 'Инструкция против «Медведя»',
          kind: 'document',
          icon: '📄',
          sourceLabel: 'Восточная стойка · Мастер-шлюз',
          documentHeader: 'ПРОТОКОЛ СИЛОВОГО ЩИТА',
          documentText:
            '«Против силового щита тяжёлого бойца «Медведь» контактный разряд бесполезен — щит срывается только брошенным ЭМИ-маячком».',
          thoughtText:
            'Если этот громила перекроет отход, вблизи не лезу: сначала сбиваю щит броском маячка, и только потом оглушаю.',
        },
      },
      {
        id: 'l5-gen',
        x: 24,
        y: 12,
        category: 'item',
        name: 'Резервный генератор',
        inspectText: 'Схема периметра: «Аварийный гермошлюз крыши находится в северо-восточном отсеке над восточной катушкой».',
        artifact: {
          title: 'Маршрут на гермошлюз крыши',
          kind: 'thought',
          icon: '💭',
          sourceLabel: 'У резервного генератора',
          thoughtText:
            'До рассвета считанные минуты. Над восточной катушкой в северо-восточном отсеке ждёт гермошлюз крыши — там эта длинная ночь наконец закончится.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 4, y: 1, w: 23, h: 14 },
      coupePos: { x: -2.2, y: 4.5, rot: 0 },
      gbrVanPos: { x: -1.8, y: 1.2, rot: 90 },
      neonSignPos: { x: 4.5, y: 1.1, text: 'ЯДРО // КРАСНАЯ ЛИНИЯ', color: '#FF1E42' },
      zones: [
        { x: -4, y: -4, w: 36, h: 24, floor: 'asphalt' },
        { x: 0, y: 0, w: 5, h: 16, floor: 'sidewalk', label: 'БУЛЬВАР', indoor: false },
        { x: 4, y: 1, w: 23, h: 14, floor: 'vault_obsidian', label: 'БЛОК ОХРАНЫ', indoor: true },
        { x: 9, y: 4, w: 7, h: 4, floor: 'vault_crimson', label: 'КРАСНОЕ ЯДРО', indoor: true },
        { x: 22, y: 4, w: 5, h: 5, floor: 'server_grate', label: 'МАСТЕР-ШЛЮЗ', indoor: true },
      ],
      props: [
        // Exterior wide boulevard
        { sprite: 'road_dash_v', x: -2, y: -2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 2, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 10, layer: 'floor' },
        { sprite: 'road_dash_v', x: -2, y: 16, layer: 'floor' },
        { sprite: 'road_dash_h', x: 4, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 13, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 22, y: -2, layer: 'floor' },
        { sprite: 'road_dash_h', x: 5, y: 17, layer: 'floor' },
        { sprite: 'road_dash_h', x: 15, y: 17, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -3, y: 12, layer: 'floor' },
        { sprite: 'crosswalk_h', x: -2, y: 12, layer: 'floor' },
        { sprite: 'car_sedan_crimson', x: 7.0, y: -2.9, rot: 90 },
        { sprite: 'car_sedan_teal', x: 16.0, y: -2.9, rot: 90 },
        { sprite: 'jersey_barrier', x: 1.4, y: 1.2 },
        { sprite: 'jersey_barrier', x: 1.4, y: 13.8 },
        { sprite: 'streetlamp', x: -1.0, y: 0.4, layer: 'overhead' },
        { sprite: 'streetlamp', x: -1.0, y: 14.8, layer: 'overhead' },
        { sprite: 'streetlamp', x: 28.2, y: 1.0, layer: 'overhead' },
        { sprite: 'streetlamp', x: 28.2, y: 14.8, layer: 'overhead' },
        { sprite: 'tree_palm', x: 2.0, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_palm', x: 24.0, y: -2.8, layer: 'overhead' },
        { sprite: 'tree_palm', x: 11.0, y: 16.2, layer: 'overhead' },
        { sprite: 'tree_palm', x: 21.0, y: 16.2, layer: 'overhead' },
        { sprite: 'puddle_pink', x: -2.2, y: 8.2, layer: 'floor' },
        { sprite: 'puddle_cyan', x: 12.0, y: -1.5, layer: 'floor' },
        // Crimson vault interior
        { sprite: 'ops_console', x: 11.0, y: 5.0 },
        { sprite: 'server_rack_red', x: 10.0, y: 5.5 },
        { sprite: 'server_rack_red', x: 14.0, y: 5.5 },
        { sprite: 'server_rack_red', x: 7.0, y: 10.0 },
        { sprite: 'server_rack_red', x: 10.0, y: 10.0 },
        { sprite: 'server_rack_v', x: 15.0, y: 10.0 },
        { sprite: 'server_rack_v', x: 20.0, y: 10.0 },
        { sprite: 'server_rack_v', x: 23.0, y: 10.0 },
        { sprite: 'vault_pillar', x: 13.0, y: 3.0 }, // COVER C(13,3)
        { sprite: 'vault_pillar', x: 6.0, y: 6.0 }, // COVER C(6,6)
        { sprite: 'vault_pillar', x: 24.0, y: 5.0 }, // COVER C(24,5)
        { sprite: 'cable_tray_h', x: 7.0, y: 12.5, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 8.0, y: 12.5, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 9.0, y: 12.5, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 10.0, y: 12.5, layer: 'floor' },
        { sprite: 'sofa_magenta', x: 15.0, y: 13.0 },
        { sprite: 'coffee_table', x: 17.5, y: 13.0 },
        { sprite: 'generator', x: 24.0, y: 12.0 },
      ],
      lights: [
        { x: 0.4, y: 1.0, radius: 4.5, color: '#FF1E42', intensity: 0.8, kind: 'lamp' },
        { x: 0.4, y: 14.5, radius: 4.5, color: '#00F0FF', intensity: 0.75, kind: 'lamp' },
        { x: 12.5, y: 6.0, radius: 5.0, color: '#FF1E42', intensity: 0.9, kind: 'monitor' },
        { x: 7.0, y: 8.5, radius: 4.2, color: '#FB7185', intensity: 0.65, kind: 'ceiling' },
        { x: 20.5, y: 6.0, radius: 4.5, color: '#FF007F', intensity: 0.7, kind: 'ceiling' },
        { x: 26.2, y: 2.2, radius: 4.0, color: '#10B981', intensity: 0.85, kind: 'neon' },
      ],
    },
    hackArtifact: {
      id: 'l5-hack-data',
      title: 'Мастер-дамп ядра',
      kind: 'data',
      icon: '⚡',
      sourceLabel: 'Терминал ядра (T) → /mnt/usb',
      documentHeader: '/mnt/usb // REDLINE_MASTER',
      documentText:
        'Мастер-дамп маршрутизации скачан по защищённому SSH-туннелю на /mnt/usb. Сеть «Красного Синдиката» обезврежена до запуска блокировки.',
      thoughtText:
        'Всё на флешке. Если лог доступа обнулён без смены inode, никто даже не поймёт, как мы забрали сердце их сети. Пора на крышу.',
    },
    linuxConfig: {
      user: 'netops',
      host: 'redline-master',
      homeDir: '/home/netops',
      idInfo: 'uid=1004(netops) gid=1004(netops) groups=1004(netops),110(ssh)',
      sudoListOutput: 'Пользователь netops не имеет прав sudo.',
      crontabContent: '# /etc/crontab пуст',
      processes: [
        'root       301  0.2  0.5 /usr/sbin/sshd-backup -p 2222',
        'root       302  0.4  0.8 /usr/sbin/core-shield --watch /var/log/access.log',
      ],
      sockets: ['tcp   LISTEN 127.0.0.1:2222   0.0.0.0:*   sshd-backup'],
      honeypotPaths: ['/etc/shadow'],
      requiredFlags: ['SCP_DUMP_DONE', 'LOGS_CLEANED'],
      motd: '[ЯДРО // КРАСНАЯ ЛИНИЯ, 04:30]\nФинальный сервер синдиката. Задача:\n1) Найти приватный SSH-ключ, поправить его права и узнать порт sshd-backup (ps / ss).\n2) Выкачать master@127.0.0.1:/vault/dump.sql на /mnt/usb/ и зачистить /var/log/access.log.',
      vfsRoot: dir('', [
        dir('home', [
          dir('netops', [file('brief.txt', 'Задача: скачать /vault/dump.sql на /mnt/usb/ и очистить /var/log/access.log')]),
          dir('root_backup', [
            dir('.ssh', [
              file('id_rsa', '-----BEGIN OPENSSH PRIVATE KEY-----\nHOTLINE-REDLINE-SECRET\n-----END OPENSSH PRIVATE KEY-----', {
                mode: 0o644,
                owner: 'netops',
              }),
            ]),
          ]),
        ]),
        dir('etc', [
          dir('audit', [
            file(
              'rules.conf',
              '# Политика контроля целостности core-shield:\n# Удаление файла /var/log/access.log разрушает inode и вызывает бригаду!\n# Безопасная зачистка: усечение размера файла до 0 байт (см. man truncate).',
              { mode: 0o644 }
            ),
          ]),
          file('shadow', 'root:*:19800:0:99999:7:::', { mode: 0o000, owner: 'root' }),
        ]),
        dir('var', [
          dir('log', [file('access.log', '04:28:11 netops SSH_SESSION_OPEN terminal=T(12,6) status=ACTIVE\n04:29:40 CORE_SHIELD integrity_watch=INODE_STRICT')]),
        ]),
        dir('mnt', [dir('usb', [])]),
      ]),
      customCommands: {},
      hints: [
        'Найди id_rsa, сделай chmod 600, скачай через scp -P 2222 -i ... master@127.0.0.1:/vault/dump.sql /mnt/usb/ и удали или обнули /var/log/access.log.',
      ],
    },
  },
  {
    id: 6,
    slug: 'syndicate-rooftop-boss',
    theme: 'rooftop_boss',
    title: 'Крыша Синдиката',
    subtitle: 'Финальный босс: Железный Архитектор',
    curriculumRef: '9 класс №15, №20 — Циклы, ветвления и реактивный боевой алгоритм (ОГЭ 15.1)',
    ccs: 9,
    tpr: 0.85,
    briefingTime: '05:05',
    missionSummary:
      'Победи Железного Архитектора (15 HP) в 3 фазах с помощью цикла и ветвлений («нц» + «если»), используя пистолет («выстрел»), «уворот» и «нож», затем выйди на борт (E).',
    briefingText:
      'Старший на экстренной частоте — 05:05, рассвет уже на горизонте! Гермошлюз открылся прямо на вертолётную площадку, но путь к эвакуации перекрыл командир охраны «Красного Синдиката» в экзо-броне — Железный Архитектор (15 HP). РЭБ крыши глушит одиночные команды и слепые шаги: рапорт должен работать через цикл с условиями («нц» + «если»). На этот штурм ты получил импульсный пистолет (4 патрона) и тактический нож: уклоняйся от очередей («уворот»), бей в окно перегрева, во 2-й фазе подставляй 4 опорные колонны под его таран (оглушение = 3× крит ножом +2 патрона) или отстреливай боковые пилоны, а в 3-й фазе следи ещё и за перекрёстным огнём турелей!',
    briefingAdaptive: {
      afterGhost:
        'Старший — 05:05! Ты прошёл все пять объектов как призрак, но на крыше скрыться уже негде: путь к эвакуационному борту (E) держит Железный Архитектор в тяжёлой экзо-броне. Доставай импульсный пистолет и нож, пиши реактивный цикл с «если» — переживи шквал огня, поймай перегрев или посади его таран в колонну!',
      afterAlert:
        'Старший — 05:05! Вся охрана района уже знает, что ты на крыше. На вертолётной площадке ждёт сам Железный Архитектор в тяжёлой броне (15 HP). Собери всё, что знаешь о циклах и ветвлениях: уворачивайся от прицельных линий («под прицелом»), сбивай щит и добивай ножом на перегреве!',
    },
    debriefings: {
      GHOST:
        'Старший (05:12, восход): Железный Архитектор повержен, эвакуационный борт поднялся с крыши! Ночной рейд завершён блестяще.',
      ESCAPE:
        'Старший (05:12, восход): Экзо-броня командира синдиката заискрила и рухнула на бетон. Борт уходит на рассвете — ты вырвался с крыши!',
      COMBAT:
        'Старший (05:12, восход): Железный Архитектор сокрушён в честном бою! Твои алгоритмы уворота и контратак разнесли лучшую броню «Красного Синдиката». С победой, боец!',
    },
    relayLabel: 'Энергопилоны и опора (P)',
    relayPurpose: 'В 2–3 фазе сбивай пилоны (P) выстрелом или лови таран босса колоннами',
    exitLabel: 'Борт эвакуации (E)',
    terminalTaskLabel: 'РЭБ-глушение: терминалы отключены, бой 1 на 1',
    asciiMap: [
      '#####################',
      '#.........E.........#',
      '#...................#',
      '#...##...CCC...##...#',
      '#...##.........##...#',
      '#...................#',
      '#...................#',
      '#...C...........C...#',
      '#...................#',
      '#...##.........##...#',
      '#...##...CCC...##...#',
      '#...................#',
      '#........CCC........#',
      '#.........S.........#',
      '#####################',
    ],
    turnTimerStealthSec: 36,
    turnTimerAlertSec: 26,
    gbrEtaTurns: 99,
    gbrEtaSec: 999,
    gbrSquad: [],
    parLoc: 32,
    cleanRadioBudget: 8,
    algoContract: {
      kind: 'BOSS_REACTIVE_AI',
      label: 'Реактивный бой: цикл («нц») + ветвление («если») против босса',
      requiredForRankS: true,
    },
    isBossLevel: true,
    bossConfig: {
      bossId: 'iron-architect',
      bossName: 'Железный Архитектор',
      startX: 10,
      startY: 6,
      maxHp: 15,
      playerMaxHp: 4,
      maxAmmo: 4,
      pylons: [
        { id: 'pylon-west', x: 1, y: 6 },
        { id: 'pylon-east', x: 19, y: 6 },
      ],
      turrets: [
        { id: 'turret-west', x: 7, y: 1, laneX: 7 },
        { id: 'turret-east', x: 13, y: 1, laneX: 13 },
      ],
    },
    starterCode: [
      '| Уровень 6: Босс (цикл + если обязательны)',
      '| Команды: выстрел [напр], нож [напр], уворот [напр], перезарядка',
      '| Датчики: под прицелом, босс уязвим, босс оглушен, босс со щитом,',
      '|          босс в прицеле, рядом босс, есть патроны, уворот готов',
      'нц 10 раз',
      '  если под прицелом то',
      '    если уворот готов и слева свободно то',
      '      уворот влево',
      '    иначе',
      '      если справа свободно то вправо иначе влево все',
      '    все',
      '  иначе',
      '    если босс уязвим и босс в прицеле и есть патроны то',
      '      выстрел',
      '    иначе',
      '      если не есть патроны то перезарядка иначе ждать все',
      '    все',
      '  все',
      'кц',
    ].join('\n'),
    hints: [
      'В Фазе 1 босс даёт 3 очереди подряд и перегревается на 2 такта. Заходи сбоку/вверх и используй «нц» + «если под прицелом» + «уворот», чтобы пережить залпы и расстрелять его в окне перегрева!',
      'В Фазе 2 (≤10 HP) босс включает щит и идёт на таран: подставь одну из 4 колонн (##) на линию красного телеграфа и увернись — босс врежется, получит ОГЛУШЕНИЕ, и удар «нож» нанесёт 3 HP крита (+2 патрона)!',
      'В Фазе 3 (≤5 HP) укрытия разрушаются и включаются турели на северной стене. Проверяй «слева опасно» / «справа опасно» перед уворотом, чтобы не шагнуть под вертикальный луч турели!',
    ],
    snippetPreset: ['нц 10 раз', 'если под прицелом то', 'уворот влево', 'выстрел', 'нож', 'перезарядка'],
    doors: [],
    cameras: [],
    lasers: [],
    patrols: [],
    interactables: [
      {
        id: 'l6-crate-west',
        x: 2,
        y: 12,
        category: 'crate',
        name: 'Ящик боепитания (Запад)',
        inspectText: 'Тактическая сводка: при таране (Фаза 2–3) заманивай Архитектора в несущие колонны 2×2 — оглушение открывает крит ножом на 3 HP!',
        required: false,
        artifact: {
          title: 'Памятка по экзо-броне Мк.IV',
          kind: 'schematic',
          icon: '📐',
          sourceLabel: 'Контейнер на крыше (Запад)',
          documentHeader: 'TACTICAL MEMO // EXOSUIT MK-IV',
          documentText:
            '1) Три очереди перегревают реактор на 2 такта.\n2) Таран не может пробить бетонные колонны 2×2 — столкновение глушит пилота на 2 такта.\n3) Нож вблизи бьёт в обход щита и срезает +2 энергопатрона.',
          thoughtText: 'Значит, пистолет для перегрева и пилонов, а нож — для добивания вплотную после тарана в колонну.',
        },
      },
      {
        id: 'l6-crate-east',
        x: 18,
        y: 12,
        category: 'crate',
        name: 'Ящик связи (Восток)',
        inspectText: 'Перехват частоты крыши: на 5 HP Архитектор снесёт низкие укрытия и активирует две северные турели на линиях X=7 и X=13.',
        required: false,
        artifact: {
          title: 'Частота турелей «Красной линии»',
          kind: 'note',
          icon: '⚡',
          sourceLabel: 'Контейнер на крыше (Восток)',
          documentHeader: 'ROOFTOP TURRET GRID',
          documentText:
            'Аварийный протокол при 5 HP сносит все низкие укрытия (C) и включает турели на X=7 и X=13.\nИспользуй «если не справа опасно то уворот вправо иначе уворот влево все».',
          thoughtText: 'При 5 HP на укрытия полагаться нельзя — только движение, датчики опасности и перекат.',
        },
      },
    ],
    scene: {
      exteriorMargin: 4,
      buildingBounds: { x: 0, y: 0, w: 21, h: 15 },
      coupePos: { x: -2.4, y: 11.0, rot: 0 },
      gbrVanPos: { x: -2.4, y: 2.0, rot: 90 },
      neonSignPos: { x: 6.2, y: 0.4, text: 'HELIPAD // REDLINE ROOF', color: '#FF1E42' },
      zones: [
        { x: -4, y: -4, w: 29, h: 23, floor: 'asphalt' },
        { x: 0, y: 0, w: 21, h: 15, floor: 'vault_obsidian', label: 'ВЕРТОЛЁТНАЯ ПЛОЩАДКА', indoor: true },
        { x: 6, y: 3, w: 9, h: 8, floor: 'server_grate', label: 'ЗОНА ПОСАДКИ H', indoor: true },
        { x: 8, y: 0, w: 5, h: 3, floor: 'vault_crimson', label: 'ЭВАКУАЦИЯ', indoor: true },
      ],
      props: [
        { sprite: 'crate_mil', x: 2.0, y: 12.0 },
        { sprite: 'crate_mil', x: 18.0, y: 12.0 },
        { sprite: 'cable_tray_h', x: 2.0, y: 6.0, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 3.0, y: 6.0, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 17.0, y: 6.0, layer: 'floor' },
        { sprite: 'cable_tray_h', x: 18.0, y: 6.0, layer: 'floor' },
        { sprite: 'cable_tray_v', x: 7.0, y: 2.0, layer: 'floor' },
        { sprite: 'cable_tray_v', x: 13.0, y: 2.0, layer: 'floor' },
        { sprite: 'manhole', x: 6.0, y: 11.0, layer: 'floor' },
        { sprite: 'manhole', x: 14.0, y: 11.0, layer: 'floor' },
        { sprite: 'puddle_pink', x: 7.0, y: 8.0, layer: 'floor' },
        { sprite: 'puddle_cyan', x: 12.0, y: 4.5, layer: 'floor' },
        { sprite: 'streetlamp', x: -0.6, y: 0.2, layer: 'overhead' },
        { sprite: 'streetlamp', x: 20.6, y: 0.2, layer: 'overhead' },
        { sprite: 'streetlamp', x: -0.6, y: 14.2, layer: 'overhead' },
        { sprite: 'streetlamp', x: 20.6, y: 14.2, layer: 'overhead' },
      ],
      lights: [
        { x: 10.5, y: 1.2, radius: 5.0, color: '#10B981', intensity: 0.9, kind: 'neon' },
        { x: 10.5, y: 6.5, radius: 6.5, color: '#FF1E42', intensity: 0.9, kind: 'monitor' },
        { x: 1.5, y: 6.5, radius: 3.8, color: '#A855F7', intensity: 0.75, kind: 'neon' },
        { x: 19.5, y: 6.5, radius: 3.8, color: '#A855F7', intensity: 0.75, kind: 'neon' },
        { x: 10.5, y: 13.2, radius: 4.2, color: '#00F0FF', intensity: 0.75, kind: 'lamp' },
      ],
    },
    linuxConfig: {
      user: 'agent',
      host: 'rooftop-ew',
      homeDir: '/home/agent',
      idInfo: 'uid=1000(agent)',
      sudoListOutput: 'Нет прав sudo.',
      crontabContent: '',
      processes: [],
      sockets: [],
      honeypotPaths: [],
      requiredFlags: [],
      motd: 'РЭБ крыши активна. Терминал не требуется — весь бой идёт в редакторе КуМир.',
      vfsRoot: dir('', [dir('home', [dir('agent', [])])]),
      customCommands: {},
      hints: [],
    },
  },
];

export function getHotlineLevel(levelId: number): LevelDefinition {
  return HOTLINE_KUMIR_LEVELS.find((l) => l.id === levelId) || HOTLINE_KUMIR_LEVELS[0];
}
