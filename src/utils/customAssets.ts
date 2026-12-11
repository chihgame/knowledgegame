import {
  BOSS_AVATAR_MAP,
  BOSS_AWKWARD_MAP,
  BOSS_PUNISH_REAR_MAP,
  BOSS_SPECIAL_PUNISH_MAP,
  resolveAssetPath,
  type ProtagonistRole,
  type RearPunishAsset,
} from '../clientAssets';
import {
  getDefaultCharacterTexts,
  type BossProfile,
  type CharacterDefaultTexts,
} from '../shared/gameData';

export type GallerySlotKind = 'AVATAR' | 'AWKWARD' | 'PUNISH' | 'SPECIAL_PUNISH';
export type ImageZoomLevel = '100' | '125' | '150' | '175';
export type ImageAlignPosition = 'top' | 'center' | 'bottom';

export interface SlotOverride {
  image?: string;
  zoom?: ImageZoomLevel;
  align?: ImageAlignPosition;
  cx?: number;
  cy?: number;
}

export interface CharacterTextConfig {
  catchphrase?: string;
  winTaunt?: string;
  lossTaunt?: string;
}

export interface CharacterAssetOverrides {
  AVATAR?: SlotOverride;
  AWKWARD?: SlotOverride;
  PUNISH?: SlotOverride;
  SPECIAL_PUNISH?: SlotOverride;
  texts?: CharacterTextConfig;
  accuracy?: number;
}

export type AllAssetOverrides = Record<string, CharacterAssetOverrides>;

const DB_NAME = 'quiz_bankrupt_gallery_db';
const STORE_NAME = 'asset_overrides';
const RECORD_KEY = 'v1';

function openOverridesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

const GALLERY_API_PASSCODE = 'abcc';

async function loadIndexedDbOverrides(): Promise<AllAssetOverrides> {
  try {
    const db = await openOverridesDb();
    return await new Promise<AllAssetOverrides>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === 'object' ? (val as AllAssetOverrides) : {});
      };
      req.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}

async function saveIndexedDbOverrides(next: AllAssetOverrides): Promise<void> {
  try {
    const db = await openOverridesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(next, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB'));
    });
  } catch {
    // Ignore storage quota or private-mode IndexedDB errors gracefully
  }
}

const LEGACY_GALLERY_IMAGE_MIGRATIONS: Array<[string, string]> = [
  ['protag_3_gallery_special.webp', 'protag_3_gallery_special.png'],
  ['protag_4_gallery_special.webp', 'protag_4_gallery_special.png'],
  ['protag_5_gallery_special.webp', 'protag_5_gallery_special.png'],
  ['boss_mai_gallery_special.webp', 'boss_mai_gallery_special.png'],
];

function sanitizeOverrides(overrides: AllAssetOverrides): AllAssetOverrides {
  const cleaned: AllAssetOverrides = {};
  for (const [charId, charOv] of Object.entries(overrides)) {
    if (!charOv || typeof charOv !== 'object') continue;
    const newCharOv: any = { ...charOv };
    for (const slot of ['AVATAR', 'AWKWARD', 'PUNISH', 'SPECIAL_PUNISH'] as const) {
      if (newCharOv[slot]) {
        if (typeof newCharOv[slot].image !== 'string' || !newCharOv[slot].image.trim()) {
          delete newCharOv[slot];
        } else {
          let img: string = newCharOv[slot].image;
          for (const [oldName, newName] of LEGACY_GALLERY_IMAGE_MIGRATIONS) {
            if (img.endsWith(oldName)) {
              img = `${img.slice(0, -oldName.length)}${newName}`;
              break;
            }
          }
          if (img !== newCharOv[slot].image) {
            newCharOv[slot] = { ...newCharOv[slot], image: img };
          }
        }
      }
    }
    if (Object.keys(newCharOv).length > 0) {
      cleaned[charId] = newCharOv;
    }
  }
  return cleaned;
}

export async function loadAllAssetOverrides(): Promise<AllAssetOverrides> {
  const idbData = sanitizeOverrides(await loadIndexedDbOverrides());
  try {
    const resp = await fetch('/api/gallery-overrides');
    const contentType = resp.headers.get('content-type') || '';
    if (resp.ok && contentType.includes('application/json')) {
      const body = (await resp.json()) as {
        initialized?: boolean;
        overrides?: AllAssetOverrides;
      };
      if (body.initialized && body.overrides && typeof body.overrides === 'object') {
        const cleanedServer = sanitizeOverrides(body.overrides);
        await saveIndexedDbOverrides(cleanedServer);
        return cleanedServer;
      }
      if (!body.initialized && Object.keys(idbData).length > 0) {
        void persistServerOverrides(idbData);
      }
    }
  } catch {
    // Fall back to local IndexedDB cache when offline
  }
  return idbData;
}

async function persistServerOverrides(next: AllAssetOverrides): Promise<void> {
  try {
    const isClear = Object.keys(next).length === 0;
    await fetch('/api/gallery-overrides', {
      method: isClear ? 'DELETE' : 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-gallery-passcode': GALLERY_API_PASSCODE,
      },
      body: isClear ? undefined : JSON.stringify({ overrides: next }),
    });
  } catch {
    // Ignore transient network errors; local IndexedDB still holds the latest state
  }
}

export async function persistAllAssetOverrides(next: AllAssetOverrides): Promise<void> {
  await Promise.all([saveIndexedDbOverrides(next), persistServerOverrides(next)]);
}

export function getSlotFramingClasses(
  zoom?: ImageZoomLevel,
  align?: ImageAlignPosition,
  fallbackAlign: ImageAlignPosition = 'top',
  fallbackZoom: ImageZoomLevel = '100',
): string {
  const activeZoom = zoom ?? fallbackZoom;
  const activeAlign = align ?? fallbackAlign;

  const alignClass =
    activeAlign === 'bottom'
      ? 'object-bottom origin-bottom'
      : activeAlign === 'center'
        ? 'object-center origin-center'
        : 'object-top origin-top';

  const zoomClass =
    activeZoom === '175'
      ? 'scale-[1.75]'
      : activeZoom === '150'
        ? 'scale-150'
        : activeZoom === '125'
          ? 'scale-125'
          : 'scale-100';

  return `${alignClass} ${zoomClass}`;
}

export function resolveCharacterTexts(
  characterId: string,
  overrides: AllAssetOverrides,
): CharacterDefaultTexts {
  const defaults = getDefaultCharacterTexts(characterId);
  const custom = overrides[characterId]?.texts;
  return {
    catchphrase: custom?.catchphrase !== undefined && custom.catchphrase.trim() !== ''
      ? custom.catchphrase
      : defaults.catchphrase,
    winTaunt: custom?.winTaunt !== undefined && custom.winTaunt.trim() !== ''
      ? custom.winTaunt
      : defaults.winTaunt,
    lossTaunt: custom?.lossTaunt !== undefined && custom.lossTaunt.trim() !== ''
      ? custom.lossTaunt
      : defaults.lossTaunt,
  };
}

export function getCustomCharacterTextsOnly(
  characterId: string,
  overrides: AllAssetOverrides,
): CharacterTextConfig | undefined {
  const custom = overrides[characterId]?.texts;
  if (!custom) return undefined;
  return {
    catchphrase: custom.catchphrase?.trim() ? custom.catchphrase.trim() : undefined,
    winTaunt: custom.winTaunt?.trim() ? custom.winTaunt.trim() : undefined,
    lossTaunt: custom.lossTaunt?.trim() ? custom.lossTaunt.trim() : undefined,
  };
}

export function resolveBossAccuracy(boss: BossProfile, overrides: AllAssetOverrides): number {
  const custom = overrides[boss.id]?.accuracy;
  if (typeof custom === 'number' && Number.isFinite(custom)) {
    return Math.max(0.1, Math.min(1, custom));
  }
  return boss.accuracy;
}

export function resolveProtagonistWithOverrides(
  role: ProtagonistRole,
  overrides: AllAssetOverrides,
): ProtagonistRole & {
  avatarClass: string;
  awkwardClass: string;
  punishClass: string;
  specialPunishClass: string;
} {
  const charOv = overrides[role.id];
  const avatarOv = charOv?.AVATAR;
  const awkwardOv = charOv?.AWKWARD;
  const punishOv = charOv?.PUNISH;
  const specialOv = charOv?.SPECIAL_PUNISH;

  const avatar = resolveAssetPath(avatarOv?.image || role.avatar);
  const awkwardAvatar = resolveAssetPath(awkwardOv?.image || role.awkwardAvatar);
  const rearImage = resolveAssetPath(punishOv?.image || role.rearPunish.image);
  const specialImage = resolveAssetPath(specialOv?.image || role.specialPunish.image);
  const autoZoomAwkward =
    !awkwardOv?.zoom && (awkwardAvatar === rearImage || awkwardAvatar === avatar) ? '150' : '100';

  return {
    ...role,
    avatar,
    awkwardAvatar,
    rearPunish: {
      image: rearImage,
      cx: punishOv?.cx ?? role.rearPunish.cx,
      cy: punishOv?.cy ?? role.rearPunish.cy,
    },
    specialPunish: {
      image: specialImage,
      cx: specialOv?.cx ?? role.specialPunish.cx,
      cy: specialOv?.cy ?? role.specialPunish.cy,
    },
    avatarClass: getSlotFramingClasses(avatarOv?.zoom, avatarOv?.align, 'top', '100'),
    awkwardClass: getSlotFramingClasses(awkwardOv?.zoom, awkwardOv?.align, 'top', autoZoomAwkward),
    punishClass: getSlotFramingClasses(punishOv?.zoom, punishOv?.align, 'center', '100'),
    specialPunishClass: getSlotFramingClasses(specialOv?.zoom, specialOv?.align, 'center', '100'),
  };
}

export function resolveBossAssetsWithOverrides(
  bossId: string,
  overrides: AllAssetOverrides,
): {
  avatar: string;
  awkwardAvatar: string;
  rearPunish: RearPunishAsset;
  specialPunish: RearPunishAsset;
  avatarClass: string;
  awkwardClass: string;
  punishClass: string;
  specialPunishClass: string;
} {
  const charOv = overrides[bossId];
  const avatarOv = charOv?.AVATAR;
  const awkwardOv = charOv?.AWKWARD;
  const punishOv = charOv?.PUNISH;
  const specialOv = charOv?.SPECIAL_PUNISH;

  const defaultAvatar = BOSS_AVATAR_MAP[bossId] ?? '';
  const defaultAwkward = BOSS_AWKWARD_MAP[bossId] ?? defaultAvatar;
  const defaultRear = BOSS_PUNISH_REAR_MAP[bossId] ?? { image: defaultAwkward, cx: 150, cy: 260 };
  const defaultSpecial = BOSS_SPECIAL_PUNISH_MAP[bossId] ?? defaultRear;

  const avatar = resolveAssetPath(avatarOv?.image || defaultAvatar);
  const awkwardAvatar = resolveAssetPath(awkwardOv?.image || defaultAwkward);
  const rearImage = resolveAssetPath(punishOv?.image || defaultRear.image);
  const specialImage = resolveAssetPath(specialOv?.image || defaultSpecial.image);
  const autoZoomAwkward =
    !awkwardOv?.zoom &&
    (awkwardAvatar === avatar || awkwardAvatar === rearImage || awkwardAvatar === specialImage)
      ? '150'
      : '100';

  return {
    avatar,
    awkwardAvatar,
    rearPunish: {
      image: rearImage,
      cx: punishOv?.cx ?? defaultRear.cx,
      cy: punishOv?.cy ?? defaultRear.cy,
    },
    specialPunish: {
      image: specialImage,
      cx: specialOv?.cx ?? defaultSpecial.cx,
      cy: specialOv?.cy ?? defaultSpecial.cy,
    },
    avatarClass: getSlotFramingClasses(avatarOv?.zoom, avatarOv?.align, 'top', '100'),
    awkwardClass: getSlotFramingClasses(awkwardOv?.zoom, awkwardOv?.align, 'top', autoZoomAwkward),
    punishClass: getSlotFramingClasses(punishOv?.zoom, punishOv?.align, 'center', '100'),
    specialPunishClass: getSlotFramingClasses(specialOv?.zoom, specialOv?.align, 'center', '100'),
  };
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('圖片內容為空'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 1200;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        if (ratio >= 0.99 && file.size <= 900_000) {
          resolve(rawUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.9));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
