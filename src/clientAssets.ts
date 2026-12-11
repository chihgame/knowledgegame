const BASE_PREFIX = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

export function resolveAssetPath(url: string): string {
  if (!url) return url;
  if (!url.startsWith('/src/assets/')) return url;
  return BASE_PREFIX ? `${BASE_PREFIX}${url}` : url;
}

export const STAGE_BG_IMAGE = resolveAssetPath('/src/assets/images/quiz_stage_bg_1796405848430.jpg');

export interface RearPunishAsset {
  image: string;
  cx: number;
  cy: number;
}

export interface ProtagonistRole {
  id: string;
  name: string;
  tagline: string;
  avatar: string;
  awkwardAvatar: string;
  rearPunish: RearPunishAsset;
  specialPunish: RearPunishAsset;
}

export interface GalleryPresetImage {
  label: string;
  url: string;
}

export const PROTAGONIST_ROLES: ProtagonistRole[] = [
  {
    id: 'protag_1',
    name: '星野遙',
    tagline: '全方位學霸',
    avatar: '/src/assets/images/challenger_jp_field_1796410692959.jpg',
    awkwardAvatar: '/src/assets/images/haruka_awkward_closeup_1796414447852.jpg',
    rearPunish: {
      image: '/src/assets/images/punish_rear_challenger_1796410693843.jpg',
      cx: 178,
      cy: 324,
    },
    specialPunish: {
      image: '/src/assets/images/haruka_swimsuit_1796442445810.jpg',
      cx: 138,
      cy: 292,
    },
  },
  {
    id: 'protag_2',
    name: '水瀨葵',
    tagline: '可愛開朗學妹',
    avatar: '/src/assets/images/protag_2_student_avatar_1796953107949.jpg',
    awkwardAvatar: '/src/assets/images/protag_2_student_awkward_1796953107884.jpg',
    rearPunish: {
      image: '/src/assets/images/protag_2_student_punish_1796953110054.jpg',
      cx: 158,
      cy: 228,
    },
    specialPunish: {
      image: '/src/assets/images/punish_rear_protag2_beach_1796412289343.jpg',
      cx: 158,
      cy: 208,
    },
  },
  {
    id: 'protag_3',
    name: '白石雪乃',
    tagline: '高冷知識生',
    avatar: '/src/assets/images/protag_3_silver_1796411373897.jpg',
    awkwardAvatar: '/src/assets/images/punish_rear_protag3_1796411374734.jpg',
    rearPunish: {
      image: '/src/assets/images/punish_rear_protag3_1796411374734.jpg',
      cx: 152,
      cy: 318,
    },
    specialPunish: {
      image: '/src/assets/images/protag_3_gallery_special.png',
      cx: 125,
      cy: 325,
    },
  },
  {
    id: 'protag_4',
    name: '日向陽葵',
    tagline: '開朗活力',
    avatar: '/src/assets/images/protag_4_blonde_1796411375068.jpg',
    awkwardAvatar: '/src/assets/images/punish_rear_protag4_1796411376689.jpg',
    rearPunish: {
      image: '/src/assets/images/punish_rear_protag4_1796411376689.jpg',
      cx: 150,
      cy: 326,
    },
    specialPunish: {
      image: '/src/assets/images/protag_4_gallery_special.png',
      cx: 141,
      cy: 336,
    },
  },
  {
    id: 'protag_5',
    name: '黑崎凜',
    tagline: '田徑校隊生',
    avatar: '/src/assets/images/protag_5_track_shorts_1796412741862.jpg',
    awkwardAvatar: '/src/assets/images/protag_5_track_shorts_1796412741862.jpg',
    rearPunish: {
      image: '/src/assets/images/punish_rear_protag5_track_1796412742722.jpg',
      cx: 152,
      cy: 230,
    },
    specialPunish: {
      image: '/src/assets/images/protag_5_gallery_special.png',
      cx: 155,
      cy: 200,
    },
  },
  {
    id: 'protag_6',
    name: '森川千夏',
    tagline: '弓道社王牌',
    avatar: '/src/assets/images/protag_6_avatar_1796461556795.jpg',
    awkwardAvatar: '/src/assets/images/protag_6_awkward_1796461556192.jpg',
    rearPunish: {
      image: '/src/assets/images/protag_6_punish_rear_1796461557916.jpg',
      cx: 132,
      cy: 215,
    },
    specialPunish: {
      image: '/src/assets/images/protag_6_punish_rear_new.jpg',
      cx: 132,
      cy: 215,
    },
  },
];

for (const role of PROTAGONIST_ROLES) {
  role.avatar = resolveAssetPath(role.avatar);
  role.awkwardAvatar = resolveAssetPath(role.awkwardAvatar);
  role.rearPunish.image = resolveAssetPath(role.rearPunish.image);
  role.specialPunish.image = resolveAssetPath(role.specialPunish.image);
}

export const DEFAULT_PROTAGONIST = PROTAGONIST_ROLES[0];

export function getProtagonistById(id?: string | null): ProtagonistRole {
  return PROTAGONIST_ROLES.find((r) => r.id === id) ?? DEFAULT_PROTAGONIST;
}

export const CHALLENGER_AVATAR_IMAGE = DEFAULT_PROTAGONIST.avatar;
export const CHALLENGER_AWKWARD_IMAGE = DEFAULT_PROTAGONIST.awkwardAvatar;
export const CHALLENGER_PUNISH_REAR = DEFAULT_PROTAGONIST.rearPunish;

export const BOSS_AVATAR_MAP: Record<string, string> = {
  boss_mai: '/src/assets/images/boss_mai_student_skirt_1796438830661.jpg',
  boss_student: '/src/assets/images/boss_student_summer_1796407114851.jpg',
  boss_saori: '/src/assets/images/boss_saori_teacher_skirt_1796438830666.jpg',
  boss_teacher: '/src/assets/images/jp_teacher_miniskirt_1796414846890.jpg',
  boss_mio: '/src/assets/images/boss_mio_esports_skirt_1796438832237.jpg',
  boss_anchor: '/src/assets/images/boss_anchor_skirt_1796408499579.jpg',
  boss_kotone: '/src/assets/images/boss_kotone_heiress_skirt_1796438832307.jpg',
  boss_queen: '/src/assets/images/boss_queen_bikini_resort_1796412739523.jpg',
  boss_luna: '/src/assets/images/boss_luna_avatar_1796460886023.jpg',
  boss_reina: '/src/assets/images/boss_reina_avatar_1796460887155.jpg',
  boss_final_random: '/src/assets/images/quiz_stage_bg_1796405848430.jpg',
};

export const BOSS_AWKWARD_MAP: Record<string, string> = {
  boss_mai: '/src/assets/images/mai_awkward_closeup_1796442308406.jpg',
  boss_student: '/src/assets/images/boss_student_awkward_1796409480637.jpg',
  boss_saori: '/src/assets/images/saori_awkward_skirt_1796442757378.jpg',
  boss_teacher: '/src/assets/images/jp_teacher_awkward_1796414848167.jpg',
  boss_mio: '/src/assets/images/mio_awkward_closeup_1796442323682.jpg',
  boss_anchor: '/src/assets/images/boss_anchor_awkward_1796409479073.jpg',
  boss_kotone: '/src/assets/images/kotone_awkward_closeup_1796442353094.jpg',
  boss_queen: '/src/assets/images/boss_queen_bikini_awkward_1796413179912.jpg',
  boss_luna: '/src/assets/images/boss_luna_awkward_1796460886227.jpg',
  boss_reina: '/src/assets/images/boss_reina_awkward_1796460887209.jpg',
  boss_final_random: '/src/assets/images/boss_queen_bikini_awkward_1796413179912.jpg',
};

export const BOSS_PUNISH_REAR_MAP: Record<string, RearPunishAsset> = {
  boss_mai: {
    image: '/src/assets/images/mai_punish_rear_1796442307255.jpg',
    cx: 158,
    cy: 228,
  },
  boss_student: {
    image: '/src/assets/images/punish_rear_student_1796410695718.jpg',
    cx: 172,
    cy: 326,
  },
  boss_saori: {
    image: '/src/assets/images/saori_punish_rear_1796442338908.jpg',
    cx: 140,
    cy: 214,
  },
  boss_teacher: {
    image: '/src/assets/images/jp_teacher_punish_rear_1796414849311.jpg',
    cx: 134,
    cy: 228,
  },
  boss_mio: {
    image: '/src/assets/images/boss_mio_gallery_punish.webp',
    cx: 107,
    cy: 246,
  },
  boss_anchor: {
    image: '/src/assets/images/punish_rear_anchor_skirt_1796413178062.jpg',
    cx: 152,
    cy: 214,
  },
  boss_kotone: {
    image: '/src/assets/images/kotone_punish_style_1796443176965.jpg',
    cx: 152,
    cy: 206,
  },
  boss_queen: {
    image: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg',
    cx: 165,
    cy: 302,
  },
  boss_luna: {
    image: '/src/assets/images/boss_luna_punish_rear_1796460886779.jpg',
    cx: 154,
    cy: 238,
  },
  boss_reina: {
    image: '/src/assets/images/boss_reina_punish_rear_1796460887645.jpg',
    cx: 146,
    cy: 276,
  },
  boss_final_random: {
    image: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg',
    cx: 165,
    cy: 302,
  },
};

export const BOSS_SPECIAL_PUNISH_MAP: Record<string, RearPunishAsset> = {
  boss_mai: {
    image: '/src/assets/images/boss_mai_gallery_special.png',
    cx: 150,
    cy: 218,
  },
  boss_student: {
    image: '/src/assets/images/special_rear_student_1796414450367.jpg',
    cx: 158,
    cy: 225,
  },
  boss_saori: {
    image: '/src/assets/images/saori_special_style_1796443177594.jpg',
    cx: 144,
    cy: 204,
  },
  boss_teacher: {
    image: '/src/assets/images/jp_teacher_special_bikini_1796414849448.jpg',
    cx: 154,
    cy: 194,
  },
  boss_mio: {
    image: '/src/assets/images/boss_mio_gallery_special.webp',
    cx: 118,
    cy: 254,
  },
  boss_anchor: {
    image: '/src/assets/images/anchor_special_bikini_rear_1796455601765.jpg',
    cx: 145,
    cy: 212,
  },
  boss_kotone: {
    image: '/src/assets/images/kotone_special_style_1796443176961.jpg',
    cx: 156,
    cy: 204,
  },
  boss_queen: {
    image: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg',
    cx: 165,
    cy: 302,
  },
  boss_luna: {
    image: '/src/assets/images/boss_luna_special_bikini_1796461556290.jpg',
    cx: 152,
    cy: 300,
  },
  boss_reina: {
    image: '/src/assets/images/boss_reina_special_bikini_1796461557211.jpg',
    cx: 154,
    cy: 205,
  },
  boss_final_random: {
    image: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg',
    cx: 165,
    cy: 302,
  },
};

export const CHARACTER_IMAGE_PRESETS: Record<string, GalleryPresetImage[]> = {
  protag_1: [
    { label: '運動場短裙立繪', url: '/src/assets/images/challenger_jp_field_1796410692959.jpg' },
    { label: '運動場苦笑特寫', url: '/src/assets/images/haruka_awkward_closeup_1796414447852.jpg' },
    { label: '運動場懲罰背影', url: '/src/assets/images/punish_rear_challenger_1796410693843.jpg' },
    { label: '泳池比基尼特殊懲罰', url: '/src/assets/images/haruka_swimsuit_1796442445810.jpg' },
  ],
  protag_2: [
    { label: '學生制服立繪', url: '/src/assets/images/protag_2_student_avatar_1796953107949.jpg' },
    { label: '學生制服苦笑特寫', url: '/src/assets/images/protag_2_student_awkward_1796953107884.jpg' },
    { label: '學生制服懲罰背影', url: '/src/assets/images/protag_2_student_punish_1796953110054.jpg' },
    { label: '海邊比基尼特殊懲罰', url: '/src/assets/images/punish_rear_protag2_beach_1796412289343.jpg' },
    { label: '海邊比基尼立繪', url: '/src/assets/images/protag_2_bikini_beach_1796412288515.jpg' },
  ],
  protag_3: [
    { label: '櫻花中庭立繪', url: '/src/assets/images/protag_3_silver_1796411373897.jpg' },
    { label: '中庭懲罰背影', url: '/src/assets/images/punish_rear_protag3_1796411374734.jpg' },
    { label: '泳池淺藍比基尼特殊懲罰', url: '/src/assets/images/yukino_special_bikini_1796442371341.jpg' },
    { label: '藝廊更新特殊懲罰', url: '/src/assets/images/protag_3_gallery_special.png' },
  ],
  protag_4: [
    { label: '頂樓露台立繪', url: '/src/assets/images/protag_4_blonde_1796411375068.jpg' },
    { label: '露台懲罰背影', url: '/src/assets/images/punish_rear_protag4_1796411376689.jpg' },
    { label: '露台泳池雛菊比基尼', url: '/src/assets/images/himari_bikini_1796442421219.jpg' },
    { label: '藝廊更新特殊懲罰', url: '/src/assets/images/protag_4_gallery_special.png' },
  ],
  protag_5: [
    { label: '田徑短褲立繪', url: '/src/assets/images/protag_5_track_shorts_1796412741862.jpg' },
    { label: '田徑懲罰背影', url: '/src/assets/images/punish_rear_protag5_track_1796412742722.jpg' },
    { label: '田徑場純藍比基尼特殊懲罰', url: '/src/assets/images/rin_special_style_1796443259976.jpg' },
    { label: '藝廊更新特殊懲罰', url: '/src/assets/images/protag_5_gallery_special.png' },
  ],
  protag_6: [
    { label: '弓道社王牌立繪', url: '/src/assets/images/protag_6_avatar_1796461556795.jpg' },
    { label: '弓道場苦笑特寫', url: '/src/assets/images/protag_6_awkward_1796461556192.jpg' },
    { label: '弓道場短裙懲罰背影', url: '/src/assets/images/protag_6_punish_rear_1796461557916.jpg' },
    { label: '弓道場特殊懲罰', url: '/src/assets/images/protag_6_punish_rear_new.jpg' },
  ],
  boss_mai: [
    { label: '體育股長短裙立繪', url: '/src/assets/images/boss_mai_student_skirt_1796438830661.jpg' },
    { label: '走廊苦笑特寫', url: '/src/assets/images/mai_awkward_closeup_1796442308406.jpg' },
    { label: '綠格短裙懲罰背影', url: '/src/assets/images/mai_punish_rear_1796442307255.jpg' },
    { label: '泳池運動比基尼特殊懲罰', url: '/src/assets/images/mai_special_bikini_1796442370093.jpg' },
    { label: '藝廊更新特殊懲罰', url: '/src/assets/images/boss_mai_gallery_special.png' },
  ],
  boss_student: [
    { label: '圖書館學霸立繪', url: '/src/assets/images/boss_student_summer_1796407114851.jpg' },
    { label: '學霸苦笑特寫', url: '/src/assets/images/boss_student_awkward_1796409480637.jpg' },
    { label: '圖書館懲罰背影', url: '/src/assets/images/punish_rear_student_1796410695718.jpg' },
    { label: '日系運動短褲(深藍)', url: '/src/assets/images/special_rear_student_1796414450367.jpg' },
  ],
  boss_saori: [
    { label: '國語教師包臀短裙立繪', url: '/src/assets/images/boss_saori_teacher_skirt_1796438830666.jpg' },
    { label: '教職員室原裙裝苦笑特寫', url: '/src/assets/images/saori_awkward_skirt_1796442757378.jpg' },
    { label: '教室窄裙懲罰背影', url: '/src/assets/images/saori_punish_rear_1796442338908.jpg' },
    { label: '教職員室純粉比基尼特殊懲罰', url: '/src/assets/images/saori_special_style_1796443177594.jpg' },
  ],
  boss_teacher: [
    { label: '日系無鏡包臀短裙立繪', url: '/src/assets/images/jp_teacher_miniskirt_1796414846890.jpg' },
    { label: '日系無鏡苦笑特寫', url: '/src/assets/images/jp_teacher_awkward_1796414848167.jpg' },
    { label: '日系包臀短裙懲罰背影', url: '/src/assets/images/jp_teacher_punish_rear_1796414849311.jpg' },
    { label: '日系教師純色比基尼', url: '/src/assets/images/jp_teacher_special_bikini_1796414849448.jpg' },
  ],
  boss_mio: [
    { label: '電競女神短裙立繪', url: '/src/assets/images/boss_mio_esports_skirt_1796438832237.jpg' },
    { label: '電競舞台苦笑特寫', url: '/src/assets/images/mio_awkward_closeup_1796442323682.jpg' },
    { label: '電競短裙懲罰背影', url: '/src/assets/images/mio_punish_rear_1796442323692.jpg' },
    { label: '紫黑電競比基尼特殊懲罰', url: '/src/assets/images/mio_special_bikini_1796442288583.jpg' },
    { label: '藝廊更新懲罰圖', url: '/src/assets/images/boss_mio_gallery_punish.webp' },
    { label: '藝廊更新特殊懲罰', url: '/src/assets/images/boss_mio_gallery_special.webp' },
  ],
  boss_anchor: [
    { label: '短裙主播立繪', url: '/src/assets/images/boss_anchor_skirt_1796408499579.jpg' },
    { label: '主播苦笑特寫', url: '/src/assets/images/boss_anchor_awkward_1796409479073.jpg' },
    { label: '短裙主播懲罰背影', url: '/src/assets/images/punish_rear_anchor_skirt_1796413178062.jpg' },
    { label: '純白比基尼特殊懲罰', url: '/src/assets/images/anchor_special_bikini_rear_1796455601765.jpg' },
  ],
  boss_kotone: [
    { label: '千金理事短裙立繪', url: '/src/assets/images/boss_kotone_heiress_skirt_1796438832307.jpg' },
    { label: '私人會所苦笑特寫', url: '/src/assets/images/kotone_awkward_closeup_1796442353094.jpg' },
    { label: '格紋短裙懲罰背影', url: '/src/assets/images/kotone_punish_style_1796443176965.jpg' },
    { label: '米白西裝純黑比基尼特殊懲罰', url: '/src/assets/images/kotone_special_style_1796443176961.jpg' },
  ],
  boss_queen: [
    { label: '度假比基尼立繪', url: '/src/assets/images/boss_queen_bikini_resort_1796412739523.jpg' },
    { label: '比基尼苦笑特寫', url: '/src/assets/images/boss_queen_bikini_awkward_1796413179912.jpg' },
    { label: '比基尼懲罰背影', url: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg' },
  ],
  boss_luna: [
    { label: '星象占卜師立繪', url: '/src/assets/images/boss_luna_avatar_1796460886023.jpg' },
    { label: '星象殿堂苦笑特寫', url: '/src/assets/images/boss_luna_awkward_1796460886227.jpg' },
    { label: '占星短裙懲罰背影', url: '/src/assets/images/boss_luna_punish_rear_1796460886779.jpg' },
    { label: '純紫比基尼特殊懲罰', url: '/src/assets/images/boss_luna_special_bikini_1796461556290.jpg' },
  ],
  boss_reina: [
    { label: '量子駭客總裁立繪', url: '/src/assets/images/boss_reina_avatar_1796460887155.jpg' },
    { label: '實驗室苦笑特寫', url: '/src/assets/images/boss_reina_awkward_1796460887209.jpg' },
    { label: '特戰短裙懲罰背影', url: '/src/assets/images/boss_reina_punish_rear_1796460887645.jpg' },
    { label: '純青藍比基尼特殊懲罰', url: '/src/assets/images/boss_reina_special_bikini_1796461557211.jpg' },
  ],
  boss_final_random: [
    { label: '終極試煉舞台', url: '/src/assets/images/quiz_stage_bg_1796405848430.jpg' },
    { label: '女王比基尼替換', url: '/src/assets/images/punish_rear_queen_bikini_1796412740868.jpg' },
  ],
};

export const SHARED_ARCHIVE_IMAGES: GalleryPresetImage[] = [
  { label: '超級智慧王主舞台背景', url: '/src/assets/images/quiz_stage_bg_1796405848430.jpg' },
];

for (const key of Object.keys(BOSS_AVATAR_MAP)) {
  BOSS_AVATAR_MAP[key] = resolveAssetPath(BOSS_AVATAR_MAP[key]);
}
for (const key of Object.keys(BOSS_AWKWARD_MAP)) {
  BOSS_AWKWARD_MAP[key] = resolveAssetPath(BOSS_AWKWARD_MAP[key]);
}
for (const key of Object.keys(BOSS_PUNISH_REAR_MAP)) {
  BOSS_PUNISH_REAR_MAP[key].image = resolveAssetPath(BOSS_PUNISH_REAR_MAP[key].image);
}
for (const key of Object.keys(BOSS_SPECIAL_PUNISH_MAP)) {
  BOSS_SPECIAL_PUNISH_MAP[key].image = resolveAssetPath(BOSS_SPECIAL_PUNISH_MAP[key].image);
}
for (const list of Object.values(CHARACTER_IMAGE_PRESETS)) {
  for (const item of list) {
    item.url = resolveAssetPath(item.url);
  }
}
for (const item of SHARED_ARCHIVE_IMAGES) {
  item.url = resolveAssetPath(item.url);
}
