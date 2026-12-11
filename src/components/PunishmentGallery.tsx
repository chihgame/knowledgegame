import React, { useState, useEffect, useRef } from 'react';
import {
  Lock,
  Unlock,
  Eye,
  EyeOff,
  X,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Upload,
  RotateCcw,
  Link2,
  Crosshair,
  Images,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import {
  BOSS_PROFILES,
  getDefaultCharacterTexts,
  type BossRecordStats,
} from '../shared/gameData';
import {
  CHARACTER_IMAGE_PRESETS,
  PROTAGONIST_ROLES,
  SHARED_ARCHIVE_IMAGES,
  type GalleryPresetImage,
} from '../clientAssets';
import {
  readImageFileAsDataUrl,
  resolveBossAccuracy,
  resolveBossAssetsWithOverrides,
  resolveCharacterTexts,
  resolveProtagonistWithOverrides,
  type AllAssetOverrides,
  type CharacterTextConfig,
  type GallerySlotKind,
  type ImageAlignPosition,
  type ImageZoomLevel,
  type SlotOverride,
} from '../utils/customAssets';

interface GalleryEntry {
  id: string;
  group: 'PROTAGONIST' | 'BOSS';
  name: string;
  subtitle: string;
  description: string;
  catchphrase: string;
  winTaunt: string;
  lossTaunt: string;
  defaultAccuracy?: number;
  accuracy?: number;
  accuracyMin?: number;
  accuracyMax?: number;
  avatarImage: string;
  awkwardImage: string;
  punishImage: string;
  specialPunishImage: string;
  avatarClass: string;
  awkwardClass: string;
  punishClass: string;
  specialPunishClass: string;
  punishCx: number;
  punishCy: number;
  specialCx: number;
  specialCy: number;
  hasCustomOverride: boolean;
  spankedCount?: number;
  spankedByCount?: number;
}

interface PunishmentGalleryProps {
  unlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  bossStats: Record<string, BossRecordStats>;
  assetOverrides: AllAssetOverrides;
  onUpdateSlot: (characterId: string, slot: GallerySlotKind, override: SlotOverride) => void;
  onUpdateTexts: (characterId: string, texts: CharacterTextConfig) => void;
  onUpdateBossAccuracy: (bossId: string, accuracy?: number) => void;
  onResetSlot: (characterId: string, slot: GallerySlotKind) => void;
  onResetCharacter: (characterId: string) => void;
  onResetAllOverrides: () => void;
  onResetAllState?: () => void;
  onOpenAdminPortal?: () => void;
}

const GALLERY_PASSCODE = 'abcc';

type EditorTab = GallerySlotKind | 'CONFIG';

const VIEW_MODE_LABELS: { id: GallerySlotKind; label: string }[] = [
  { id: 'AVATAR', label: '角色立繪' },
  { id: 'AWKWARD', label: '苦笑特寫' },
  { id: 'PUNISH', label: '一般懲罰' },
  { id: 'SPECIAL_PUNISH', label: '特殊懲罰' },
];

const ZOOM_OPTIONS: { id: ImageZoomLevel; label: string }[] = [
  { id: '100', label: '標準 1×' },
  { id: '125', label: '1.25×' },
  { id: '150', label: '1.5×' },
  { id: '175', label: '1.75×' },
];

const ALIGN_OPTIONS: { id: ImageAlignPosition; label: string }[] = [
  { id: 'top', label: '靠上對焦' },
  { id: 'center', label: '置中' },
  { id: 'bottom', label: '靠下對焦' },
];

export const PunishmentGallery: React.FC<PunishmentGalleryProps> = ({
  unlocked,
  onUnlock,
  onLock,
  bossStats,
  assetOverrides,
  onUpdateSlot,
  onUpdateTexts,
  onUpdateBossAccuracy,
  onResetSlot,
  onResetCharacter,
  onResetAllOverrides,
  onResetAllState,
  onOpenAdminPortal,
}) => {
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'PROTAGONIST' | 'BOSS'>('ALL');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [lightboxMode, setLightboxMode] = useState<GallerySlotKind>('PUNISH');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetToast, setResetToast] = useState<boolean>(false);

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), 4500);
    return () => clearTimeout(t);
  }, [confirmReset]);

  // Editor modal state
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [editingTab, setEditingTab] = useState<EditorTab>('SPECIAL_PUNISH');
  const [urlInput, setUrlInput] = useState<string>('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [showAllArchivePresets, setShowAllArchivePresets] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const entries: GalleryEntry[] = [
    ...PROTAGONIST_ROLES.map((baseRole) => {
      const resolved = resolveProtagonistWithOverrides(baseRole, assetOverrides);
      const texts = resolveCharacterTexts(baseRole.id, assetOverrides);
      const ov = assetOverrides[baseRole.id];
      const hasCustomOverride = Boolean(
        ov && (ov.AVATAR || ov.AWKWARD || ov.PUNISH || ov.SPECIAL_PUNISH || ov.texts),
      );
      return {
        id: baseRole.id,
        group: 'PROTAGONIST' as const,
        name: baseRole.name,
        subtitle: `挑戰者主角 · ${baseRole.tagline}`,
        description: texts.catchphrase,
        catchphrase: texts.catchphrase,
        winTaunt: texts.winTaunt,
        lossTaunt: texts.lossTaunt,
        avatarImage: resolved.avatar,
        awkwardImage: resolved.awkwardAvatar,
        punishImage: resolved.rearPunish.image,
        specialPunishImage: resolved.specialPunish.image,
        avatarClass: resolved.avatarClass,
        awkwardClass: resolved.awkwardClass,
        punishClass: resolved.punishClass,
        specialPunishClass: resolved.specialPunishClass,
        punishCx: resolved.rearPunish.cx,
        punishCy: resolved.rearPunish.cy,
        specialCx: resolved.specialPunish.cx,
        specialCy: resolved.specialPunish.cy,
        hasCustomOverride,
      };
    }),
    ...BOSS_PROFILES.map((boss) => {
      const stats = bossStats[boss.id];
      const resolved = resolveBossAssetsWithOverrides(boss.id, assetOverrides);
      const texts = resolveCharacterTexts(boss.id, assetOverrides);
      const effectiveAcc = resolveBossAccuracy(boss, assetOverrides);
      const ov = assetOverrides[boss.id];
      const hasCustomOverride = Boolean(
        ov &&
          (ov.AVATAR ||
            ov.AWKWARD ||
            ov.PUNISH ||
            ov.SPECIAL_PUNISH ||
            ov.texts ||
            typeof ov.accuracy === 'number'),
      );
      return {
        id: boss.id,
        group: 'BOSS' as const,
        name: boss.name,
        subtitle: `第 ${boss.stageNumber} 關關主 · ${boss.title} · ${boss.city}`,
        description: texts.lossTaunt,
        catchphrase: texts.catchphrase,
        winTaunt: texts.winTaunt,
        lossTaunt: texts.lossTaunt,
        defaultAccuracy: boss.accuracy,
        accuracy: effectiveAcc,
        accuracyMin: boss.accuracyMin,
        accuracyMax: boss.accuracyMax,
        avatarImage: resolved.avatar,
        awkwardImage: resolved.awkwardAvatar,
        punishImage: resolved.rearPunish.image,
        specialPunishImage: resolved.specialPunish.image,
        avatarClass: resolved.avatarClass,
        awkwardClass: resolved.awkwardClass,
        punishClass: resolved.punishClass,
        specialPunishClass: resolved.specialPunishClass,
        punishCx: resolved.rearPunish.cx,
        punishCy: resolved.rearPunish.cy,
        specialCx: resolved.specialPunish.cx,
        specialCy: resolved.specialPunish.cy,
        hasCustomOverride,
        spankedCount: stats?.spankedBoss ?? 0,
        spankedByCount: stats?.spankedByBoss ?? 0,
      };
    }),
  ];

  const filteredEntries = entries.filter((item) =>
    filter === 'ALL' ? true : item.group === filter,
  );

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredEntries.length,
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + filteredEntries.length) % filteredEntries.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filteredEntries.length]);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === GALLERY_PASSCODE) {
      setErrorMsg(null);
      setPasswordInput('');
      onUnlock();
    } else {
      setErrorMsg('密碼錯誤，請確認後再試一次。');
    }
  };

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-2xl font-black text-white">角色藝廊</h2>
          <p className="mt-2 text-sm text-slate-300">
            此區域收錄全體主角與關主的角色立繪、苦笑特寫、一般懲罰與特殊懲罰圖片圖鑑，解鎖後可自由修改與替換圖片。
          </p>

          <form onSubmit={handleUnlockSubmit} className="mt-6 space-y-3 text-left">
            <label htmlFor="gallery-passcode-input" className="block text-xs font-bold text-slate-400">
              藝廊密碼
            </label>
            <div className="relative">
              <input
                id="gallery-passcode-input"
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="請輸入密碼"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-700 bg-[#0B1221] py-3 pl-4 pr-11 text-sm font-bold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? '隱藏密碼' : '顯示密碼'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs font-semibold text-rose-400" role="alert">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300"
            >
              <Unlock className="h-4 w-4" />
              <span>解鎖藝廊</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeEntry = activeIndex !== null ? filteredEntries[activeIndex] ?? null : null;
  const editingEntry = editingCharacterId
    ? entries.find((item) => item.id === editingCharacterId) ?? null
    : null;
  const anyCustomOverrides = Object.keys(assetOverrides).length > 0;

  const getSlotImage = (entry: GalleryEntry, mode: GallerySlotKind): string => {
    if (mode === 'AVATAR') return entry.avatarImage;
    if (mode === 'AWKWARD') return entry.awkwardImage;
    if (mode === 'SPECIAL_PUNISH') return entry.specialPunishImage;
    return entry.punishImage;
  };

  const getSlotClass = (entry: GalleryEntry, mode: GallerySlotKind): string => {
    if (mode === 'AVATAR') return entry.avatarClass;
    if (mode === 'AWKWARD') return entry.awkwardClass;
    if (mode === 'SPECIAL_PUNISH') return entry.specialPunishClass;
    return entry.punishClass;
  };

  const isRearTargetSlot = (slot: GallerySlotKind): boolean =>
    slot === 'PUNISH' || slot === 'SPECIAL_PUNISH';

  const getTargetCoords = (entry: GalleryEntry, slot: GallerySlotKind) =>
    slot === 'SPECIAL_PUNISH'
      ? { cx: entry.specialCx, cy: entry.specialCy }
      : { cx: entry.punishCx, cy: entry.punishCy };

  const openEditor = (charId: string, tab: EditorTab) => {
    setActiveIndex(null);
    setEditingCharacterId(charId);
    setEditingTab(tab);
    setUrlInput('');
    setEditorError(null);
  };

  const activeSlot: GallerySlotKind = editingTab === 'CONFIG' ? 'AVATAR' : editingTab;
  const currentEditSlotOverride: SlotOverride =
    (editingEntry && assetOverrides[editingEntry.id]?.[activeSlot]) || {};

  const currentPresetsForChar: GalleryPresetImage[] = editingEntry
    ? CHARACTER_IMAGE_PRESETS[editingEntry.id] ?? []
    : [];

  const allArchivePresets: GalleryPresetImage[] = [
    ...Object.entries(CHARACTER_IMAGE_PRESETS).flatMap(([charId, list]) => {
      const charName = entries.find((e) => e.id === charId)?.name ?? charId;
      return list.map((p) => ({ label: `${charName} · ${p.label}`, url: p.url }));
    }),
    ...SHARED_ARCHIVE_IMAGES,
  ];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingEntry || editingTab === 'CONFIG') return;
    if (!file.type.startsWith('image/')) {
      setEditorError('請選擇圖片檔案（JPG、PNG、WEBP 等）。');
      return;
    }
    try {
      setEditorError(null);
      const dataUrl = await readImageFileAsDataUrl(file);
      onUpdateSlot(editingEntry.id, activeSlot, {
        ...currentEditSlotOverride,
        image: dataUrl,
      });
    } catch {
      setEditorError('圖片讀取失敗，請換一張試試看。');
    }
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || editingTab === 'CONFIG') return;
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/|^\/|^data:image\//i.test(trimmed)) {
      setEditorError('請輸入有效的圖片網址（http://、https:// 或 /src/...）。');
      return;
    }
    setEditorError(null);
    onUpdateSlot(editingEntry.id, activeSlot, {
      ...currentEditSlotOverride,
      image: trimmed,
    });
    setUrlInput('');
  };

  const handlePreviewTargetClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editingEntry || editingTab === 'CONFIG' || !isRearTargetSlot(activeSlot)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(20, Math.min(280, Math.round(((e.clientX - rect.left) / rect.width) * 300)));
    const relY = Math.max(20, Math.min(380, Math.round(((e.clientY - rect.top) / rect.height) * 400)));
    onUpdateSlot(editingEntry.id, activeSlot, {
      ...currentEditSlotOverride,
      cx: relX,
      cy: relY,
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-black text-white">角色藝廊圖鑑與自訂設定</h2>
          <p className="mt-1 text-sm text-slate-300">
            收錄全體主角與全部關主四組圖片位置、勝利／失敗／登場嘲諷語，以及各關主答題準確率，皆可隨時調整並即時套用。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0E1629] p-1">
            {(
              [
                { id: 'ALL', label: `全部 (${entries.length})` },
                { id: 'PROTAGONIST', label: `全部主角 (${PROTAGONIST_ROLES.length})` },
                { id: 'BOSS', label: `全部關主 (${BOSS_PROFILES.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setActiveIndex(null);
                }}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  filter === tab.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {anyCustomOverrides && (
            <button
              type="button"
              onClick={onResetAllOverrides}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-amber-300 transition-colors hover:border-amber-400 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>全部恢復預設</span>
            </button>
          )}

          {onResetAllState &&
            (confirmReset ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-950/60 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllState();
                    setConfirmReset(false);
                    setResetToast(true);
                    setTimeout(() => setResetToast(false), 2600);
                  }}
                  className="font-black text-rose-300 hover:text-white"
                >
                  確定重製全部？
                </button>
                <span className="text-slate-500">/</span>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="font-semibold text-slate-300 hover:text-white"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{resetToast ? '已重製狀態' : '重製所有狀態'}</span>
              </button>
            ))}

          {onOpenAdminPortal && (
            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 transition-colors hover:bg-sky-500/25 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>站長統計與試算表</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveIndex(null);
              setEditingCharacterId(null);
              onLock();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-rose-500/50 hover:text-rose-300 whitespace-nowrap shrink-0"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>重新上鎖</span>
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filteredEntries.map((entry, idx) => (
          <div
            key={entry.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#162038] transition-transform hover:-translate-y-0.5"
          >
            <div className="grid grid-cols-2 gap-2 bg-[#0B1221] p-3">
              {/* 1. 角色立繪 */}
              <button
                type="button"
                onClick={() => {
                  setLightboxMode('AVATAR');
                  setActiveIndex(idx);
                }}
                className="group relative overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <img
                  src={entry.avatarImage}
                  alt={`${entry.name}角色立繪`}
                  referrerPolicy="no-referrer"
                  className={`aspect-[3/4] w-full object-cover transition-transform duration-200 group-hover:brightness-110 ${entry.avatarClass}`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center text-[11px] font-bold text-sky-200">
                  角色立繪
                </div>
              </button>

              {/* 2. 苦笑特寫 */}
              <button
                type="button"
                onClick={() => {
                  setLightboxMode('AWKWARD');
                  setActiveIndex(idx);
                }}
                className="group relative overflow-hidden rounded-xl border border-amber-400/40 bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <img
                  src={entry.awkwardImage}
                  alt={`${entry.name}苦笑特寫`}
                  referrerPolicy="no-referrer"
                  className={`aspect-[3/4] w-full object-cover transition-transform duration-200 group-hover:brightness-110 ${entry.awkwardClass}`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center text-[11px] font-bold text-amber-200">
                  苦笑特寫
                </div>
              </button>

              {/* 3. 一般懲罰 */}
              <button
                type="button"
                onClick={() => {
                  setLightboxMode('PUNISH');
                  setActiveIndex(idx);
                }}
                className="group relative overflow-hidden rounded-xl border border-rose-500/40 bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <img
                  src={entry.punishImage}
                  alt={`${entry.name}一般懲罰`}
                  referrerPolicy="no-referrer"
                  className={`aspect-[3/4] w-full object-cover transition-transform duration-200 group-hover:brightness-110 ${entry.punishClass}`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center text-[11px] font-bold text-rose-200">
                  一般懲罰
                </div>
              </button>

              {/* 4. 特殊懲罰 (終極完敗替換位置) */}
              <button
                type="button"
                onClick={() => {
                  setLightboxMode('SPECIAL_PUNISH');
                  setActiveIndex(idx);
                }}
                className="group relative overflow-hidden rounded-xl border border-fuchsia-500/50 bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <img
                  src={entry.specialPunishImage}
                  alt={`${entry.name}特殊懲罰`}
                  referrerPolicy="no-referrer"
                  className={`aspect-[3/4] w-full object-cover transition-transform duration-200 group-hover:brightness-110 ${entry.specialPunishClass}`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center text-[11px] font-bold text-fuchsia-200">
                  特殊懲罰
                </div>
              </button>
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-slate-400">{entry.subtitle}</div>
                  <div className="flex items-center gap-1.5">
                    {entry.group === 'BOSS' && typeof entry.accuracy === 'number' && (
                      <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 tabular-nums">
                        {typeof entry.accuracyMin === 'number' &&
                        typeof entry.accuracyMax === 'number' &&
                        typeof assetOverrides[entry.id]?.accuracy !== 'number'
                          ? `浮動 ${Math.round(entry.accuracyMin * 100)}–${Math.round(entry.accuracyMax * 100)}%`
                          : `答對率 ${Math.round(entry.accuracy * 100)}%`}
                      </span>
                    )}
                    {entry.hasCustomOverride && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        已自訂
                      </span>
                    )}
                  </div>
                </div>
                <h3 className="mt-1 text-lg font-black text-white">{entry.name}</h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                  {entry.description}
                </p>
              </div>

              <div className="mt-3 space-y-2.5 border-t border-slate-800 pt-3">
                {entry.group === 'BOSS' && (
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-bold text-emerald-400">
                      親手打屁股 {entry.spankedCount ?? 0} 次
                    </span>
                    <span className="font-bold text-rose-400">
                      曾被打屁股 {entry.spankedByCount ?? 0} 次
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditor(entry.id, 'SPECIAL_PUNISH')}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-2.5 py-2 text-xs font-black text-amber-300 transition-colors hover:bg-amber-400 hover:text-slate-950"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>修改圖片</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(entry.id, 'CONFIG')}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-sky-400/50 bg-sky-400/15 px-2.5 py-2 text-xs font-black text-sky-300 transition-colors hover:bg-sky-400 hover:text-slate-950"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    <span>{entry.group === 'BOSS' ? '台詞 / 答對率' : '調整台詞'}</span>
                  </button>
                  {entry.hasCustomOverride && (
                    <button
                      type="button"
                      onClick={() => onResetCharacter(entry.id)}
                      title="恢復此角色預設設定"
                      className="rounded-xl border border-slate-700 bg-slate-800/90 px-2.5 py-2 text-xs font-bold text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox Modal */}
      {activeEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEntry.name}藝廊大圖檢視`}
        >
          <div className="relative flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#162038] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
              <div>
                <div className="text-xs text-slate-400">{activeEntry.subtitle}</div>
                <div className="text-lg font-black text-white">{activeEntry.name}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E1629] p-1">
                  {VIEW_MODE_LABELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLightboxMode(m.id)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                        lightboxMode === m.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => openEditor(activeEntry.id, lightboxMode)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-300 hover:bg-amber-400 hover:text-slate-950"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>調整此圖</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  aria-label="關閉預覽"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center overflow-hidden bg-[#0B1221] p-4">
              <button
                type="button"
                aria-label="上一位角色"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev === null
                      ? 0
                      : (prev - 1 + filteredEntries.length) % filteredEntries.length,
                  )
                }
                className="absolute left-3 z-10 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-white hover:border-amber-400"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div className="overflow-hidden rounded-xl">
                <img
                  src={getSlotImage(activeEntry, lightboxMode)}
                  alt={`${activeEntry.name} - ${lightboxMode}`}
                  referrerPolicy="no-referrer"
                  className={`max-h-[66vh] w-auto rounded-xl object-contain ${getSlotClass(
                    activeEntry,
                    lightboxMode,
                  )}`}
                />
              </div>

              <button
                type="button"
                aria-label="下一位角色"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev === null ? 0 : (prev + 1) % filteredEntries.length,
                  )
                }
                className="absolute right-3 z-10 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-white hover:border-amber-400"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <div className="border-t border-slate-800 px-5 py-3 text-xs text-slate-300">
              {activeEntry.description}
            </div>
          </div>
        </div>
      )}

      {/* Image, Dialogue & Boss Accuracy Customization Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${editingEntry.name}角色設定與圖片調整`}
        >
          <div className="my-auto flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#162038] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  圖片、角色台詞與關主答對率修改會寫入伺服器設定檔並即時同步，重開頁面後仍會優先套用您的自訂內容
                </div>
                <h3 className="mt-0.5 text-lg font-black text-white">
                  編輯 {editingEntry.name} 的圖鑑與參數
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-700 bg-[#0E1629] p-1">
                  {VIEW_MODE_LABELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setEditingTab(m.id);
                        setEditorError(null);
                      }}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        editingTab === m.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTab('CONFIG');
                      setEditorError(null);
                    }}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                      editingTab === 'CONFIG'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-sky-300 hover:text-white'
                    }`}
                  >
                    {editingEntry.group === 'BOSS' ? '台詞與答對率' : '台詞設定'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCharacterId(null)}
                  aria-label="關閉編輯視窗"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {editingTab === 'CONFIG' ? (
              <div className="grid gap-6 p-5 md:grid-cols-12">
                {/* Left: Character card summary */}
                <div className="flex flex-col items-center md:col-span-4">
                  <div className="w-full max-w-[240px] overflow-hidden rounded-xl border border-slate-700 bg-[#0B1221] shadow-xl">
                    <img
                      src={editingEntry.avatarImage}
                      alt={editingEntry.name}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover ${editingEntry.avatarClass}`}
                    />
                  </div>
                  <div className="mt-3 text-center">
                    <div className="text-xs text-slate-400">{editingEntry.subtitle}</div>
                    <div className="mt-0.5 text-base font-black text-white">{editingEntry.name}</div>
                  </div>
                </div>

                {/* Right: Win / Loss / General Taunts + Boss Accuracy */}
                <div className="space-y-4 md:col-span-8">
                  {editingEntry.group === 'BOSS' && typeof editingEntry.accuracy === 'number' && (
                    <div className="rounded-xl border border-sky-500/35 bg-[#0E1629] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-sky-300">
                            關主答題準確率設定
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            調整此關主在對戰中每題答對的機率（系統預設：
                            {Math.round((editingEntry.defaultAccuracy ?? 0.5) * 100)}%）
                          </p>
                        </div>
                        <div className="font-mono-num rounded-lg bg-sky-400/15 px-3 py-1 text-lg font-black text-sky-300">
                          {Math.round(editingEntry.accuracy * 100)}%
                        </div>
                      </div>

                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={1}
                        aria-label={`${editingEntry.name}答對率`}
                        value={Math.round(editingEntry.accuracy * 100)}
                        onChange={(e) =>
                          onUpdateBossAccuracy(
                            editingEntry.id,
                            Number(e.target.value) / 100,
                          )
                        }
                        className="mt-3 w-full accent-sky-400"
                      />

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {[40, 50, 64, 78, 90].map((pct) => {
                            const active = Math.round((editingEntry.accuracy ?? 0) * 100) === pct;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => onUpdateBossAccuracy(editingEntry.id, pct / 100)}
                                className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${
                                  active
                                    ? 'bg-sky-400 text-slate-950'
                                    : 'border border-slate-700 bg-[#162038] text-slate-300 hover:text-white'
                                }`}
                              >
                                {pct}%
                              </button>
                            );
                          })}
                        </div>
                        {typeof assetOverrides[editingEntry.id]?.accuracy === 'number' && (
                          <button
                            type="button"
                            onClick={() => onUpdateBossAccuracy(editingEntry.id, undefined)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 hover:border-amber-400"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>恢復預設</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black text-amber-300">
                        預設勝利 / 失敗 / 嘲諷語設定
                      </div>
                      {assetOverrides[editingEntry.id]?.texts && (
                        <button
                          type="button"
                          onClick={() => {
                            const defaults = getDefaultCharacterTexts(editingEntry.id);
                            onUpdateTexts(editingEntry.id, defaults);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>載入預設台詞</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300">
                        登場 / 一般嘲諷語
                      </label>
                      <textarea
                        rows={2}
                        value={editingEntry.catchphrase}
                        onChange={(e) =>
                          onUpdateTexts(editingEntry.id, {
                            catchphrase: e.target.value,
                            winTaunt: editingEntry.winTaunt,
                            lossTaunt: editingEntry.lossTaunt,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#162038] p-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-emerald-300">
                        勝利嘲諷語（{editingEntry.name} 獲勝／執行懲罰時顯示與寫入戰績）
                      </label>
                      <textarea
                        rows={2}
                        value={editingEntry.winTaunt}
                        onChange={(e) =>
                          onUpdateTexts(editingEntry.id, {
                            catchphrase: editingEntry.catchphrase,
                            winTaunt: e.target.value,
                            lossTaunt: editingEntry.lossTaunt,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#162038] p-2.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-rose-300">
                        失敗求饒語（{editingEntry.name} 戰敗／破產挨打時顯示與寫入戰績）
                      </label>
                      <textarea
                        rows={2}
                        value={editingEntry.lossTaunt}
                        onChange={(e) =>
                          onUpdateTexts(editingEntry.id, {
                            catchphrase: editingEntry.catchphrase,
                            winTaunt: editingEntry.winTaunt,
                            lossTaunt: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#162038] p-2.5 text-xs text-white focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-6 p-5 md:grid-cols-12">
                {/* Left: Live 3:4 Preview + Interactive Slap Target on PUNISH & SPECIAL_PUNISH */}
                <div className="flex flex-col items-center md:col-span-5">
                  <div
                    onClick={handlePreviewTargetClick}
                    className={`relative w-full max-w-[260px] overflow-hidden rounded-xl border-2 border-amber-400/60 bg-[#0B1221] shadow-xl ${
                      isRearTargetSlot(activeSlot) ? 'cursor-crosshair' : ''
                    }`}
                  >
                    <img
                      src={getSlotImage(editingEntry, activeSlot)}
                      alt={`${editingEntry.name}預覽`}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover ${getSlotClass(
                        editingEntry,
                        activeSlot,
                      )}`}
                    />

                    {isRearTargetSlot(activeSlot) && (
                      <svg
                        viewBox="0 0 300 400"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        aria-label="打屁股落點對準器"
                      >
                        <circle
                          cx={getTargetCoords(editingEntry, activeSlot).cx}
                          cy={getTargetCoords(editingEntry, activeSlot).cy}
                          r="26"
                          fill="#F43F5E"
                          fillOpacity="0.22"
                          stroke="#FACC15"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                        />
                        <circle
                          cx={getTargetCoords(editingEntry, activeSlot).cx}
                          cy={getTargetCoords(editingEntry, activeSlot).cy}
                          r="5"
                          fill="#FACC15"
                          stroke="#0F172A"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                  </div>

                  {isRearTargetSlot(activeSlot) ? (
                    <p className="mt-2.5 flex items-center gap-1.5 text-center text-xs font-semibold text-amber-300">
                      <Crosshair className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        點擊圖片任意位置微調巴掌落點 (
                        {getTargetCoords(editingEntry, activeSlot).cx},{' '}
                        {getTargetCoords(editingEntry, activeSlot).cy})
                      </span>
                    </p>
                  ) : (
                    <p className="mt-2.5 text-center text-xs text-slate-400">
                      實戰畫面 3:4 裁切即時預覽
                    </p>
                  )}
                </div>

                {/* Right: Upload, URL, Framing, Built-in Presets */}
                <div className="space-y-5 md:col-span-7">
                  {/* 1. Upload & URL */}
                  <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-4">
                    <div className="text-xs font-bold text-slate-200">
                      更換「{VIEW_MODE_LABELS.find((v) => v.id === activeSlot)?.label}」圖片
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-amber-300"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>從裝置上傳圖片</span>
                      </button>
                      {assetOverrides[editingEntry.id]?.[activeSlot] && (
                        <button
                          type="button"
                          onClick={() => onResetSlot(editingEntry.id, activeSlot)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:border-rose-500/60 hover:text-rose-300"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>恢復此欄預設</span>
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleApplyUrl} className="mt-3 flex gap-2">
                      <div className="relative flex-1">
                        <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="或貼上圖片網址 https://..."
                          className="w-full rounded-lg border border-slate-700 bg-[#162038] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                      >
                        套用網址
                      </button>
                    </form>

                    {editorError && (
                      <p className="mt-2 text-xs font-semibold text-rose-400">{editorError}</p>
                    )}
                  </div>

                  {/* 2. Framing Controls */}
                  <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-4">
                    <div className="text-xs font-bold text-slate-200">構圖縮放與裁切位置</div>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1.5 text-[11px] text-slate-400">縮放倍率</div>
                        <div className="flex flex-wrap gap-1.5">
                          {ZOOM_OPTIONS.map((opt) => {
                            const active = (currentEditSlotOverride.zoom ?? '100') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSlot(editingEntry.id, activeSlot, {
                                    ...currentEditSlotOverride,
                                    zoom: opt.id,
                                  })
                                }
                                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                                  active
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'border border-slate-700 bg-[#162038] text-slate-300 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[11px] text-slate-400">垂直對齊</div>
                        <div className="flex flex-wrap gap-1.5">
                          {ALIGN_OPTIONS.map((opt) => {
                            const defaultAlign: ImageAlignPosition = isRearTargetSlot(activeSlot)
                              ? 'center'
                              : 'top';
                            const active = (currentEditSlotOverride.align ?? defaultAlign) === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSlot(editingEntry.id, activeSlot, {
                                    ...currentEditSlotOverride,
                                    align: opt.id,
                                  })
                                }
                                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                                  active
                                    ? 'bg-sky-400 text-slate-950'
                                    : 'border border-slate-700 bg-[#162038] text-slate-300 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3. Built-in Character & Archive Gallery Presets */}
                  <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        <Images className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                          {showAllArchivePresets
                            ? `全藝廊所有圖片素材 (${allArchivePresets.length})`
                            : `${editingEntry.name} 專屬圖庫 (${currentPresetsForChar.length})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAllArchivePresets((prev) => !prev)}
                        className="text-xs font-bold text-sky-400 hover:underline"
                      >
                        {showAllArchivePresets ? '僅看此角色素材' : '瀏覽全角色圖庫'}
                      </button>
                    </div>

                    <div className="mt-3 grid max-h-52 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5">
                      {(showAllArchivePresets ? allArchivePresets : currentPresetsForChar).map(
                        (preset) => {
                          const isActive = getSlotImage(editingEntry, activeSlot) === preset.url;
                          return (
                            <button
                              key={`${preset.url}-${preset.label}`}
                              type="button"
                              onClick={() =>
                                onUpdateSlot(editingEntry.id, activeSlot, {
                                  ...currentEditSlotOverride,
                                  image: preset.url,
                                })
                              }
                              className={`group relative overflow-hidden rounded-lg border text-left transition-all ${
                                isActive
                                  ? 'border-amber-400 ring-2 ring-amber-400/60'
                                  : 'border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                referrerPolicy="no-referrer"
                                className="aspect-[3/4] w-full object-cover object-top"
                              />
                              <div className="truncate bg-black/80 px-1 py-0.5 text-[10px] font-medium text-slate-200">
                                {preset.label}
                              </div>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
