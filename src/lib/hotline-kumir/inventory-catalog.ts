import type {
  ArtifactKind,
  InteractableCategory,
  InteractableState,
  InventoryArtifact,
  MaskId,
} from './types.ts';

export interface ArtifactKindMeta {
  label: string;
  filterGroup: 'documents' | 'thoughts' | 'gear';
  badgeClass: string;
  slotIdleClass: string;
  slotActiveClass: string;
}

export const ARTIFACT_KIND_META: Record<ArtifactKind, ArtifactKindMeta> = {
  document: {
    label: 'ДОКУМЕНТ',
    filterGroup: 'documents',
    badgeClass: 'bg-amber-950/90 border border-amber-500/80 text-amber-200',
    slotIdleClass: 'bg-amber-950/60 border border-amber-600/70 text-amber-200 hover:border-cyan-400',
    slotActiveClass: 'bg-amber-900/90 border-2 border-cyan-300 text-amber-50',
  },
  note: {
    label: 'ЗАПИСКА',
    filterGroup: 'documents',
    badgeClass: 'bg-yellow-950/90 border border-yellow-500/80 text-yellow-200',
    slotIdleClass: 'bg-yellow-950/50 border border-yellow-600/70 text-yellow-200 hover:border-cyan-400',
    slotActiveClass: 'bg-yellow-900/85 border-2 border-cyan-300 text-yellow-50',
  },
  badge: {
    label: 'ПРОПУСК',
    filterGroup: 'documents',
    badgeClass: 'bg-pink-950/90 border border-pink-500/80 text-pink-200',
    slotIdleClass: 'bg-pink-950/65 border border-pink-500/80 text-pink-200 hover:border-cyan-400',
    slotActiveClass: 'bg-pink-900/90 border-2 border-cyan-300 text-pink-50',
  },
  schematic: {
    label: 'СХЕМА',
    filterGroup: 'documents',
    badgeClass: 'bg-cyan-950/90 border border-amber-400/80 text-amber-200',
    slotIdleClass: 'bg-slate-900/90 border border-amber-500/70 text-amber-200 hover:border-cyan-400',
    slotActiveClass: 'bg-amber-950/95 border-2 border-cyan-300 text-cyan-100',
  },
  data: {
    label: 'ДАМП',
    filterGroup: 'documents',
    badgeClass: 'bg-emerald-950/90 border border-emerald-500/80 text-emerald-200',
    slotIdleClass: 'bg-emerald-950/65 border border-emerald-500/80 text-emerald-200 hover:border-cyan-400',
    slotActiveClass: 'bg-emerald-900/90 border-2 border-cyan-300 text-emerald-50',
  },
  thought: {
    label: 'МЫСЛИ',
    filterGroup: 'thoughts',
    badgeClass: 'bg-fuchsia-950/90 border border-pink-400/80 text-pink-200',
    slotIdleClass: 'bg-fuchsia-950/55 border border-pink-500/70 text-pink-200 hover:border-cyan-400',
    slotActiveClass: 'bg-fuchsia-900/85 border-2 border-cyan-300 text-pink-50',
  },
  gear: {
    label: 'СНАРЯЖЕНИЕ',
    filterGroup: 'gear',
    badgeClass: 'bg-cyan-950/90 border border-cyan-500/80 text-cyan-200',
    slotIdleClass: 'bg-cyan-950/60 border border-cyan-600/70 text-cyan-200 hover:border-pink-400',
    slotActiveClass: 'bg-cyan-900/90 border-2 border-pink-400 text-cyan-50',
  },
};

const MASK_ARTIFACT_SPECS: Record<
  MaskId,
  { title: string; icon: string; thoughtText: string }
> = {
  richard: {
    title: 'Маска «Ричард»',
    icon: '🐓',
    thoughtText:
      'Пластик давит на виски, а под перьями пахнет ночным асфальтом и озоном. Пока эта маска на мне, камеры «Красного Синдиката» увидят только тень. До рассвета нужно забрать их ключи и не оставить ни одного следа.',
  },
  rasmus: {
    title: 'Маска «Расмус»',
    icon: '🦉',
    thoughtText:
      'Широкие линзы совиных очков ловят даже слабые отблески объективов. Я чувствую ритм каждого поворота камеры и патруля на такт вперёд — главное не торопиться и читать маршрут на шаг глубже.',
  },
  tony: {
    title: 'Маска «Тони»',
    icon: '🐺',
    thoughtText:
      'Волчий оскал жмёт скулы, но в груди бьётся ровный, злой пульс. Если стена или часовой встанут на пути — один короткий рывок, точный ЭМИ-разряд, и дорога снова чиста.',
  },
  sprint: {
    title: 'Маска «Спринт»',
    icon: '🦊',
    thoughtText:
      'Облегчённый респиратор и глушитель маячка дают лишние секунды до подхода перехвата и запас по шуму IDS. Даже если поднимется тревога, у меня хватит времени уйти с данными.',
  },
};

export function createStarterArtifacts(mask: MaskId): InventoryArtifact[] {
  const maskSpec = MASK_ARTIFACT_SPECS[mask] || MASK_ARTIFACT_SPECS.richard;
  return [
    {
      id: `starter-mask-${mask}`,
      title: maskSpec.title,
      kind: 'gear',
      icon: maskSpec.icon,
      sourceLabel: 'Личное снаряжение',
      thoughtText: maskSpec.thoughtText,
      origin: 'starter',
      collectedAtTurn: 0,
    },
    {
      id: 'starter-usb',
      title: 'Накопитель /mnt/usb',
      kind: 'gear',
      icon: '💾',
      sourceLabel: 'Личное снаряжение',
      documentHeader: 'УСТРОЙСТВО // /mnt/usb',
      documentText:
        'Том: NIGHT_RUN (64 ГБ, ЭМИ-экран). Предназначен для выгрузки дампов и ключей «Красного Синдиката».',
      thoughtText:
        'Старая экранированная флешка в кармане куртки. Старший велел сбрасывать всё важное именно на неё — без перехвата по радиоэфиру.',
      origin: 'starter',
      collectedAtTurn: 0,
    },
  ];
}

const FALLBACK_CATEGORY_ICONS: Record<InteractableCategory, string> = {
  crate: '📦',
  plant: '🌴',
  urn: '🗑️',
  furniture: '🛋️',
  item: '📟',
};

export function buildArtifactFromInteractable(
  target: InteractableState,
  turnIndex: number,
): InventoryArtifact {
  if (target.artifact) {
    return {
      id: target.id,
      title: target.artifact.title,
      kind: target.artifact.kind,
      icon: target.artifact.icon,
      sourceLabel: target.artifact.sourceLabel || `Найдено: ${target.name}`,
      documentHeader: target.artifact.documentHeader,
      documentText: target.artifact.documentText,
      thoughtText: target.artifact.thoughtText,
      required: target.required,
      origin: 'found',
      collectedAtTurn: turnIndex,
    };
  }

  return {
    id: target.id,
    title: target.name,
    kind: 'document',
    icon: FALLBACK_CATEGORY_ICONS[target.category] || '📄',
    sourceLabel: `Найдено: ${target.name}`,
    documentText: target.inspectText,
    required: target.required,
    origin: 'found',
    collectedAtTurn: turnIndex,
  };
}
