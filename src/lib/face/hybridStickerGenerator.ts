export type StickerArtworkKind =
  | 'aviator'
  | 'wayfarer'
  | 'visor'
  | 'cateye'
  | 'monocle'
  | 'pixel'
  | 'goggles'
  | 'heartglasses'
  | 'roundglasses'
  | 'starglasses'
  | 'shutter'
  | 'shield'
  | 'mask_kitsune'
  | 'mask_oni'
  | 'mask_venetian'
  | 'mask_respirator'
  | 'mask_phantom'
  | 'mask_surgical'
  | 'mask_skull'
  | 'mask_butterfly'
  | 'mask_glitch'
  | 'mask_pharaoh'
  | 'crown'
  | 'tiara'
  | 'flowercrown'
  | 'laurel'
  | 'hat_cowboy'
  | 'hat_cap'
  | 'hat_wizard'
  | 'hat_party'
  | 'hat_top'
  | 'hat_fedora'
  | 'hat_pirate'
  | 'hat_chef'
  | 'ears_bunny'
  | 'ears_cat'
  | 'horns_devil'
  | 'halo'
  | 'antlers'
  | 'ears_elf'
  | 'horn_unicorn'
  | 'ears_bear'
  | 'earring_drop'
  | 'earring_hoop'
  | 'earring_cuff'
  | 'earring_moon'
  | 'earring_cyber'
  | 'mustache'
  | 'beard'
  | 'eyeliner'
  | 'glitter_tears'
  | 'warpaint'
  | 'whiskers'
  | 'lips_glam'
  | 'cheek_blush'
  | 'cheek_stars'
  | 'cheek_bandaid'
  | 'cheek_patch'
  | 'cheek_barcode'
  | 'frame_reticle'
  | 'frame_neon'
  | 'frame_kawaii'
  | 'frame_comic'
  | 'frame_vhs';

export interface StickerArtworkConfig {
  kind: StickerArtworkKind;
  primary: string;
  secondary: string;
  accent: string;
  text?: string;
  viewBox?: [number, number];
}

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

export function buildHybridStickerDataUrl(cfg: StickerArtworkConfig): string {
  const { kind, primary, secondary, accent, text = 'AR' } = cfg;
  const [w, h] = cfg.viewBox || [256, 256];
  const gid = `g_${kind}_${primary.replace('#', '')}`;

  const defs = `<defs>
    <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
    <linearGradient id="${gid}_shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.7"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>`;

  let body = '';

  switch (kind) {
    case 'aviator':
      body = `
        <path d="M22 92 Q68 82 110 100 Q114 148 76 160 Q32 162 22 116 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6"/>
        <path d="M234 92 Q188 82 146 100 Q142 148 180 160 Q224 162 234 116 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6"/>
        <path d="M104 94 Q128 84 152 94 M110 104 Q128 100 146 104" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
        <path d="M36 104 L62 144 M160 104 L186 144" stroke="#ffffff" stroke-opacity="0.55" stroke-width="5" stroke-linecap="round"/>
      `;
      break;
    case 'wayfarer':
      body = `
        <rect x="18" y="84" width="98" height="68" rx="14" fill="${primary}" stroke="${accent}" stroke-width="8"/>
        <rect x="140" y="84" width="98" height="68" rx="14" fill="${primary}" stroke="${accent}" stroke-width="8"/>
        <rect x="28" y="94" width="78" height="48" rx="8" fill="url(#${gid}_shine)"/>
        <rect x="150" y="94" width="78" height="48" rx="8" fill="url(#${gid}_shine)"/>
        <path d="M114 98 L142 98" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
        <circle cx="28" cy="96" r="3" fill="${secondary}"/>
        <circle cx="228" cy="96" r="3" fill="${secondary}"/>
      `;
      break;
    case 'visor':
      body = `
        <path d="M16 92 Q128 74 240 92 L226 154 Q176 168 144 144 L128 134 L112 144 Q80 168 30 154 Z" fill="url(#${gid})" fill-opacity="0.82" stroke="${accent}" stroke-width="5"/>
        <path d="M34 106 L96 106 M160 106 L222 106" stroke="#ffffff" stroke-opacity="0.7" stroke-width="3" stroke-dasharray="10 6"/>
        <circle cx="48" cy="128" r="7" fill="none" stroke="${accent}" stroke-width="2.5"/>
        <circle cx="208" cy="128" r="7" fill="none" stroke="${accent}" stroke-width="2.5"/>
        <path d="M88 124 L168 124" stroke="${accent}" stroke-opacity="0.7" stroke-width="2"/>
      `;
      break;
    case 'cateye':
      body = `
        <path d="M12 78 L108 102 Q108 152 62 152 Q20 148 12 78 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="7"/>
        <path d="M244 78 L148 102 Q148 152 194 152 Q236 148 244 78 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="7"/>
        <path d="M108 106 Q128 98 148 106" fill="none" stroke="${accent}" stroke-width="6"/>
        <circle cx="28" cy="90" r="4" fill="#ffffff"/>
        <circle cx="228" cy="90" r="4" fill="#ffffff"/>
      `;
      break;
    case 'monocle':
      body = `
        <circle cx="128" cy="110" r="54" fill="url(#${gid})" fill-opacity="0.45" stroke="${accent}" stroke-width="9"/>
        <circle cx="128" cy="110" r="64" fill="none" stroke="${secondary}" stroke-width="3" stroke-dasharray="6 5"/>
        <path d="M102 82 L148 134" stroke="#ffffff" stroke-opacity="0.6" stroke-width="5" stroke-linecap="round"/>
        <path d="M182 116 Q198 168 188 228" fill="none" stroke="${accent}" stroke-width="4" stroke-dasharray="4 4"/>
        <circle cx="182" cy="114" r="6" fill="${accent}"/>
      `;
      break;
    case 'pixel':
      body = `
        <path d="M16 92 H240 V112 H224 V148 H152 V132 H140 V112 H116 V132 H104 V148 H32 V112 H16 Z" fill="${primary}" stroke="${accent}" stroke-width="4"/>
        <rect x="44" y="106" width="14" height="14" fill="#ffffff"/>
        <rect x="64" y="106" width="10" height="10" fill="#ffffff" fill-opacity="0.7"/>
        <rect x="164" y="106" width="14" height="14" fill="#ffffff"/>
        <rect x="184" y="106" width="10" height="10" fill="#ffffff" fill-opacity="0.7"/>
      `;
      break;
    case 'goggles':
      body = `
        <rect x="16" y="76" width="224" height="96" rx="44" fill="${secondary}" stroke="${accent}" stroke-width="9"/>
        <rect x="28" y="88" width="200" height="72" rx="34" fill="url(#${gid})"/>
        <path d="M44 104 L92 146 M112 96 L166 150" stroke="#ffffff" stroke-opacity="0.5" stroke-width="10" stroke-linecap="round"/>
      `;
      break;
    case 'heartglasses':
      body = `
        <path d="M68 156 C32 132 18 98 36 82 C52 70 68 84 68 96 C68 84 84 70 100 82 C118 98 104 132 68 156 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="7"/>
        <path d="M188 156 C152 132 138 98 156 82 C172 70 188 84 188 96 C188 84 204 70 220 82 C238 98 224 132 188 156 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="7"/>
        <path d="M106 100 Q128 92 150 100" fill="none" stroke="${accent}" stroke-width="6"/>
      `;
      break;
    case 'roundglasses':
      body = `
        <circle cx="70" cy="122" r="46" fill="url(#${gid})" fill-opacity="0.65" stroke="${accent}" stroke-width="7"/>
        <circle cx="186" cy="122" r="46" fill="url(#${gid})" fill-opacity="0.65" stroke="${accent}" stroke-width="7"/>
        <path d="M116 120 Q128 110 140 120" fill="none" stroke="${accent}" stroke-width="6"/>
        <path d="M48 104 L74 136 M164 104 L190 136" stroke="#ffffff" stroke-opacity="0.6" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'starglasses':
      body = `
        <polygon points="70,74 84,104 116,108 92,130 98,162 70,146 42,162 48,130 24,108 56,104" fill="url(#${gid})" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <polygon points="186,74 200,104 232,108 208,130 214,162 186,146 158,162 164,130 140,108 172,104" fill="url(#${gid})" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M112 114 H144" stroke="${accent}" stroke-width="6"/>
      `;
      break;
    case 'shutter':
      body = `
        <rect x="20" y="88" width="96" height="62" rx="12" fill="none" stroke="${primary}" stroke-width="7"/>
        <rect x="140" y="88" width="96" height="62" rx="12" fill="none" stroke="${primary}" stroke-width="7"/>
        <path d="M24 104 H112 M24 118 H112 M24 134 H112 M144 104 H232 M144 118 H232 M144 134 H232" stroke="${accent}" stroke-width="6"/>
        <path d="M116 106 H140" stroke="${primary}" stroke-width="8"/>
      `;
      break;
    case 'shield':
      body = `
        <path d="M20 82 H236 L222 152 Q128 170 34 152 Z" fill="url(#${gid})" fill-opacity="0.72" stroke="${accent}" stroke-width="6"/>
        <path d="M36 96 H220" stroke="#ffffff" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'mask_kitsune':
      body = `
        <path d="M44 76 L62 22 L100 66 Q128 58 156 66 L194 22 L212 76 Q226 146 128 228 Q30 146 44 76 Z" fill="#f8fafc" stroke="${primary}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M68 42 L88 68 L62 72 Z M188 42 L168 68 L194 72 Z" fill="${primary}"/>
        <path d="M62 114 Q86 98 106 116 Q84 128 62 114 Z M194 114 Q170 98 150 116 Q172 128 194 114 Z" fill="#0f172a"/>
        <path d="M110 82 L128 96 L146 82 M60 148 Q88 156 96 172 M196 148 Q168 156 160 172" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
        <circle cx="128" cy="186" r="8" fill="${primary}"/>
      `;
      break;
    case 'mask_oni':
      body = `
        <path d="M38 112 Q128 92 218 112 L204 196 Q128 238 52 196 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6"/>
        <path d="M72 152 L84 118 L96 154 M160 154 L172 118 L184 152" fill="#f8fafc" stroke="#0f172a" stroke-width="3"/>
        <path d="M98 154 H158 L148 178 H108 Z" fill="#0f172a"/>
        <path d="M108 156 V176 M128 156 V176 M148 156 V176" stroke="#f8fafc" stroke-width="4"/>
      `;
      break;
    case 'mask_venetian':
      body = `
        <path d="M24 102 Q72 68 128 96 Q184 68 232 102 Q220 158 164 148 Q128 134 92 148 Q36 158 24 102 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6"/>
        <ellipse cx="78" cy="116" rx="26" ry="14" fill="#0b0b10"/>
        <ellipse cx="178" cy="116" rx="26" ry="14" fill="#0b0b10"/>
        <circle cx="128" cy="88" r="9" fill="${accent}" stroke="#ffffff" stroke-width="2"/>
        <path d="M38 106 Q58 84 82 92 M218 106 Q198 84 174 92" fill="none" stroke="#ffffff" stroke-opacity="0.65" stroke-width="3"/>
      `;
      break;
    case 'mask_respirator':
      body = `
        <path d="M44 126 Q128 104 212 126 L196 206 Q128 234 60 206 Z" fill="#18181b" stroke="${primary}" stroke-width="6"/>
        <circle cx="72" cy="164" r="24" fill="#09090b" stroke="${accent}" stroke-width="5"/>
        <circle cx="184" cy="164" r="24" fill="#09090b" stroke="${accent}" stroke-width="5"/>
        <circle cx="72" cy="164" r="10" fill="${primary}"/>
        <circle cx="184" cy="164" r="10" fill="${primary}"/>
        <path d="M108 156 H148 M108 170 H148 M108 184 H148" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'mask_phantom':
      body = `
        <path d="M128 46 Q204 54 206 124 Q202 186 128 214 Q112 152 128 110 Q144 76 128 46 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <ellipse cx="164" cy="112" rx="22" ry="13" fill="#0b0b10"/>
        <path d="M136 74 Q168 68 188 86" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'mask_surgical':
      body = `
        <path d="M40 120 Q128 102 216 120 L204 198 Q128 220 52 198 Z" fill="url(#${gid})" stroke="#ffffff" stroke-width="4"/>
        <path d="M56 144 H200 M56 164 H200 M56 184 H200" stroke="#ffffff" stroke-opacity="0.55" stroke-width="3"/>
      `;
      break;
    case 'mask_skull':
      body = `
        <path d="M44 122 Q128 108 212 122 L198 206 Q128 232 58 206 Z" fill="#18181b" stroke="${accent}" stroke-width="5"/>
        <path d="M96 140 L128 122 L160 140 L152 188 H104 Z" fill="#f8fafc"/>
        <path d="M108 156 V186 M120 156 V186 M136 156 V186 M148 156 V186 M102 170 H154" stroke="#18181b" stroke-width="4"/>
      `;
      break;
    case 'mask_butterfly':
      body = `
        <path d="M128 118 Q74 44 26 84 Q12 132 70 152 Q98 160 128 134 Q158 160 186 152 Q244 132 230 84 Q182 44 128 118 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <ellipse cx="82" cy="112" rx="18" ry="12" fill="#0b0b10"/>
        <ellipse cx="174" cy="112" rx="18" ry="12" fill="#0b0b10"/>
      `;
      break;
    case 'mask_glitch':
      body = `
        <rect x="34" y="88" width="188" height="84" rx="14" fill="#09090b" stroke="${primary}" stroke-width="5"/>
        <rect x="52" y="114" width="64" height="14" fill="${primary}"/>
        <rect x="140" y="114" width="64" height="14" fill="${accent}"/>
        <path d="M44 148 H212" stroke="${secondary}" stroke-width="4" stroke-dasharray="14 6 6 6"/>
      `;
      break;
    case 'mask_pharaoh':
      body = `
        <path d="M36 90 L76 48 H180 L220 90 L196 190 L128 220 L60 190 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6"/>
        <path d="M52 108 H204 M60 132 H196 M68 156 H188" stroke="#1e293b" stroke-width="5"/>
        <ellipse cx="88" cy="108" rx="20" ry="11" fill="#0b0b10"/>
        <ellipse cx="168" cy="108" rx="20" ry="11" fill="#0b0b10"/>
      `;
      break;
    case 'crown':
      body = `
        <path d="M36 168 L26 84 L82 122 L128 56 L174 122 L230 84 L220 168 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <rect x="36" y="164" width="184" height="24" rx="6" fill="${secondary}" stroke="${accent}" stroke-width="5"/>
        <circle cx="128" cy="56" r="10" fill="${accent}"/>
        <circle cx="26" cy="82" r="8" fill="${accent}"/>
        <circle cx="230" cy="82" r="8" fill="${accent}"/>
        <circle cx="128" cy="136" r="10" fill="#ef4444" stroke="#ffffff" stroke-width="2"/>
      `;
      break;
    case 'tiara':
      body = `
        <path d="M32 162 Q128 112 224 162 Q178 96 128 66 Q78 96 32 162 Z" fill="url(#${gid})" fill-opacity="0.85" stroke="${accent}" stroke-width="5"/>
        <polygon points="128,48 142,84 128,118 114,84" fill="#ffffff" stroke="${accent}" stroke-width="3"/>
        <circle cx="82" cy="118" r="8" fill="#ffffff"/>
        <circle cx="174" cy="118" r="8" fill="#ffffff"/>
      `;
      break;
    case 'flowercrown':
      body = `
        <path d="M34 150 Q128 106 222 150" fill="none" stroke="#15803d" stroke-width="14" stroke-linecap="round"/>
        <circle cx="56" cy="136" r="20" fill="${primary}"/>
        <circle cx="98" cy="118" r="24" fill="${secondary}"/>
        <circle cx="128" cy="112" r="26" fill="${accent}"/>
        <circle cx="158" cy="118" r="24" fill="${secondary}"/>
        <circle cx="200" cy="136" r="20" fill="${primary}"/>
        <circle cx="128" cy="112" r="8" fill="#fde047"/>
        <circle cx="98" cy="118" r="7" fill="#fde047"/>
        <circle cx="158" cy="118" r="7" fill="#fde047"/>
      `;
      break;
    case 'laurel':
      body = `
        <path d="M52 174 Q24 114 78 66 M204 174 Q232 114 178 66" fill="none" stroke="${primary}" stroke-width="8" stroke-linecap="round"/>
        <ellipse cx="44" cy="134" rx="16" ry="9" transform="rotate(-35 44 134)" fill="${accent}"/>
        <ellipse cx="52" cy="96" rx="16" ry="9" transform="rotate(-10 52 96)" fill="${accent}"/>
        <ellipse cx="212" cy="134" rx="16" ry="9" transform="rotate(35 212 134)" fill="${accent}"/>
        <ellipse cx="204" cy="96" rx="16" ry="9" transform="rotate(10 204 96)" fill="${accent}"/>
        <polygon points="128,44 138,68 164,70 144,86 150,112 128,98 106,112 112,86 92,70 118,68" fill="${primary}"/>
      `;
      break;
    case 'hat_cowboy':
      body = `
        <path d="M58 140 L74 66 Q128 84 182 66 L198 140 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M16 138 Q128 176 240 138 Q198 122 128 134 Q58 122 16 138 Z" fill="${secondary}" stroke="${accent}" stroke-width="5"/>
        <rect x="64" y="122" width="128" height="14" fill="${accent}"/>
      `;
      break;
    case 'hat_cap':
      body = `
        <path d="M44 146 Q44 62 128 62 Q212 62 212 146 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M36 146 Q128 126 226 152 Q164 174 36 146 Z" fill="${secondary}" stroke="${accent}" stroke-width="5"/>
        <circle cx="128" cy="104" r="14" fill="${accent}"/>
      `;
      break;
    case 'hat_wizard':
      body = `
        <path d="M68 164 L132 24 L188 164 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5" stroke-linejoin="round"/>
        <ellipse cx="128" cy="168" rx="98" ry="22" fill="${secondary}" stroke="${accent}" stroke-width="5"/>
        <polygon points="128,84 134,98 148,100 138,110 140,124 128,116 116,124 118,110 108,100 122,98" fill="#fde047"/>
      `;
      break;
    case 'hat_party':
      body = `
        <path d="M68 184 L128 42 L188 184 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5" stroke-linejoin="round"/>
        <circle cx="128" cy="36" r="16" fill="${accent}"/>
        <circle cx="114" cy="112" r="8" fill="#ffffff"/>
        <circle cx="144" cy="138" r="9" fill="#fde047"/>
        <circle cx="104" cy="156" r="8" fill="#38bdf8"/>
      `;
      break;
    case 'hat_top':
      body = `
        <rect x="66" y="42" width="124" height="122" rx="8" fill="${primary}" stroke="${accent}" stroke-width="5"/>
        <rect x="66" y="138" width="124" height="22" fill="${secondary}"/>
        <ellipse cx="128" cy="168" rx="98" ry="18" fill="${primary}" stroke="${accent}" stroke-width="5"/>
      `;
      break;
    case 'hat_fedora':
      body = `
        <path d="M62 146 L80 68 Q128 80 176 68 L194 146 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <rect x="64" y="128" width="128" height="16" fill="${accent}"/>
        <ellipse cx="128" cy="152" rx="98" ry="18" fill="${secondary}" stroke="${accent}" stroke-width="5"/>
      `;
      break;
    case 'hat_pirate':
      body = `
        <path d="M24 152 Q52 72 128 64 Q204 72 232 152 Q128 134 24 152 Z" fill="${primary}" stroke="${accent}" stroke-width="6"/>
        <circle cx="128" cy="106" r="18" fill="#f8fafc"/>
        <path d="M106 126 L150 94 M106 94 L150 126" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/>
      `;
      break;
    case 'hat_chef':
      body = `
        <path d="M66 116 C40 104 42 56 80 54 C96 28 160 28 176 54 C214 56 216 104 190 116 L184 182 H72 Z" fill="#f8fafc" stroke="${primary}" stroke-width="6"/>
        <path d="M94 128 V172 M128 122 V172 M162 128 V172" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case 'ears_bunny':
      body = `
        <ellipse cx="82" cy="96" rx="26" ry="74" transform="rotate(-12 82 96)" fill="${primary}" stroke="${accent}" stroke-width="6"/>
        <ellipse cx="84" cy="102" rx="13" ry="50" transform="rotate(-12 84 102)" fill="${secondary}"/>
        <ellipse cx="174" cy="96" rx="26" ry="74" transform="rotate(12 174 96)" fill="${primary}" stroke="${accent}" stroke-width="6"/>
        <ellipse cx="172" cy="102" rx="13" ry="50" transform="rotate(12 172 102)" fill="${secondary}"/>
        <path d="M46 184 Q128 156 210 184" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
      `;
      break;
    case 'ears_cat':
      body = `
        <path d="M36 168 L52 62 L112 128 Z" fill="${primary}" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M220 168 L204 62 L144 128 Z" fill="${primary}" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M50 150 L60 88 L98 130 Z M206 150 L196 88 L158 130 Z" fill="${secondary}"/>
        <circle cx="58" cy="170" r="10" fill="#fde047" stroke="#0f172a" stroke-width="3"/>
        <circle cx="198" cy="170" r="10" fill="#fde047" stroke="#0f172a" stroke-width="3"/>
      `;
      break;
    case 'horns_devil':
      body = `
        <path d="M42 162 Q18 104 62 46 Q56 102 88 148 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M214 162 Q238 104 194 46 Q200 102 168 148 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
      `;
      break;
    case 'halo':
      body = `
        <ellipse cx="128" cy="128" rx="92" ry="30" fill="none" stroke="${accent}" stroke-width="20" stroke-opacity="0.3"/>
        <ellipse cx="128" cy="128" rx="92" ry="30" fill="none" stroke="url(#${gid})" stroke-width="11"/>
        <ellipse cx="128" cy="128" rx="92" ry="30" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="3"/>
      `;
      break;
    case 'antlers':
      body = `
        <path d="M90 172 L62 114 L34 86 M62 114 L76 62 M76 92 L98 76" fill="none" stroke="${primary}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M166 172 L194 114 L222 86 M194 114 L180 62 M180 92 L158 76" fill="none" stroke="${primary}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="114" cy="170" r="9" fill="#ef4444"/>
        <circle cx="142" cy="170" r="9" fill="#10b981"/>
      `;
      break;
    case 'ears_elf':
      body = `
        <path d="M24 118 L128 90 L114 156 Q68 160 24 118 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <circle cx="88" cy="148" r="10" fill="${accent}"/>
      `;
      break;
    case 'horn_unicorn':
      body = `
        <path d="M98 194 L128 32 L158 194 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M106 160 H150 M112 128 H144 M118 96 H138" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
      `;
      break;
    case 'ears_bear':
      body = `
        <circle cx="64" cy="108" r="40" fill="${primary}" stroke="${accent}" stroke-width="6"/>
        <circle cx="64" cy="112" r="22" fill="${secondary}"/>
        <circle cx="192" cy="108" r="40" fill="${primary}" stroke="${accent}" stroke-width="6"/>
        <circle cx="192" cy="112" r="22" fill="${secondary}"/>
      `;
      break;
    case 'earring_drop':
      body = `
        <circle cx="128" cy="48" r="12" fill="${accent}"/>
        <polygon points="128,68 164,132 128,214 92,132" fill="url(#${gid})" stroke="#ffffff" stroke-width="5"/>
        <polygon points="128,88 148,132 128,186 108,132" fill="#ffffff" fill-opacity="0.35"/>
      `;
      break;
    case 'earring_hoop':
      body = `
        <circle cx="128" cy="134" r="64" fill="none" stroke="url(#${gid})" stroke-width="18"/>
        <circle cx="128" cy="134" r="64" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4" stroke-dasharray="30 90"/>
      `;
      break;
    case 'earring_cuff':
      body = `
        <path d="M150 56 C100 56 84 126 126 154 L154 202" fill="none" stroke="url(#${gid})" stroke-width="14" stroke-linecap="round"/>
        <polygon points="110,126 144,116 126,162" fill="${accent}"/>
      `;
      break;
    case 'earring_moon':
      body = `
        <circle cx="128" cy="44" r="10" fill="${accent}"/>
        <path d="M148 82 A56 56 0 1 0 148 188 A40 48 0 1 1 148 82 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="4"/>
        <circle cx="152" cy="134" r="7" fill="#ffffff"/>
      `;
      break;
    case 'earring_cyber':
      body = `
        <rect x="104" y="64" width="48" height="118" rx="18" fill="#0f172a" stroke="${primary}" stroke-width="6"/>
        <path d="M128 182 Q128 214 96 218" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
        <circle cx="128" cy="108" r="10" fill="${primary}"/>
      `;
      break;
    case 'mustache':
      body = `
        <path d="M128 124 Q96 92 56 120 Q28 140 20 118 Q18 148 56 154 Q96 156 128 138 Q160 156 200 154 Q238 148 236 118 Q228 140 200 120 Q160 92 128 124 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="4"/>
      `;
      break;
    case 'beard':
      body = `
        <path d="M44 76 L62 178 Q128 238 194 178 L212 76 Q180 124 128 120 Q76 124 44 76 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M98 118 Q128 106 158 118" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="5"/>
      `;
      break;
    case 'eyeliner':
      body = `
        <path d="M22 142 Q66 106 110 132 L120 126 Q72 86 14 134 Z" fill="${primary}"/>
        <path d="M234 142 Q190 106 146 132 L136 126 Q184 86 242 134 Z" fill="${primary}"/>
        <circle cx="34" cy="112" r="5" fill="${accent}"/>
        <circle cx="222" cy="112" r="5" fill="${accent}"/>
      `;
      break;
    case 'glitter_tears':
      body = `
        <path d="M84 96 Q74 146 84 188 M172 96 Q182 146 172 188" fill="none" stroke="url(#${gid})" stroke-width="14" stroke-linecap="round"/>
        <circle cx="84" cy="128" r="6" fill="#ffffff"/>
        <circle cx="84" cy="166" r="5" fill="${accent}"/>
        <circle cx="172" cy="128" r="6" fill="#ffffff"/>
        <circle cx="172" cy="166" r="5" fill="${accent}"/>
      `;
      break;
    case 'warpaint':
      body = `
        <path d="M24 104 L98 124 L92 148 L18 128 Z" fill="${primary}"/>
        <path d="M232 104 L158 124 L164 148 L238 128 Z" fill="${primary}"/>
        <path d="M36 142 L94 156 M220 142 L162 156" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
      `;
      break;
    case 'whiskers':
      body = `
        <path d="M24 108 L92 122 M18 134 L90 136 M28 160 L92 148" stroke="${primary}" stroke-width="6" stroke-linecap="round"/>
        <path d="M232 108 L164 122 M238 134 L166 136 M228 160 L164 148" stroke="${primary}" stroke-width="6" stroke-linecap="round"/>
        <polygon points="128,136 112,118 144,118" fill="${secondary}"/>
      `;
      break;
    case 'lips_glam':
      body = `
        <path d="M44 128 Q88 94 128 116 Q168 94 212 128 Q170 176 128 174 Q86 176 44 128 Z" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <path d="M88 122 Q112 118 124 124" stroke="#ffffff" stroke-opacity="0.7" stroke-width="5" stroke-linecap="round" fill="none"/>
      `;
      break;
    case 'cheek_blush':
      body = `
        <ellipse cx="128" cy="134" rx="84" ry="52" fill="url(#${gid})" fill-opacity="0.65"/>
        <path d="M128 152 C108 136 96 118 108 108 C116 102 128 112 128 120 C128 112 140 102 148 108 C160 118 148 136 128 152 Z" fill="${accent}"/>
      `;
      break;
    case 'cheek_stars':
      body = `
        <polygon points="92,72 100,92 122,94 106,108 110,130 92,118 74,130 78,108 62,94 84,92" fill="${primary}"/>
        <polygon points="168,118 174,132 190,134 178,144 182,160 168,152 154,160 158,144 146,134 162,132" fill="${secondary}"/>
        <polygon points="118,156 124,168 136,170 126,178 128,190 118,184 108,190 110,178 100,170 112,168" fill="${accent}"/>
      `;
      break;
    case 'cheek_bandaid':
      body = `
        <rect x="44" y="96" width="168" height="64" rx="28" transform="rotate(-14 128 128)" fill="url(#${gid})" stroke="${accent}" stroke-width="5"/>
        <rect x="98" y="102" width="60" height="52" rx="8" transform="rotate(-14 128 128)" fill="#ffffff" fill-opacity="0.75"/>
      `;
      break;
    case 'cheek_patch':
      body = `
        <circle cx="128" cy="128" r="68" fill="url(#${gid})" stroke="${accent}" stroke-width="8"/>
        <text x="128" y="142" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="38" fill="#ffffff">${text}</text>
      `;
      break;
    case 'cheek_barcode':
      body = `
        <rect x="38" y="76" width="180" height="96" rx="12" fill="#09090b" fill-opacity="0.88" stroke="${primary}" stroke-width="4"/>
        <path d="M62 94 V146 M76 94 V146 M84 94 V146 M98 94 V146 M114 94 V146 M124 94 V146 M142 94 V146 M156 94 V146 M174 94 V146 M190 94 V146" stroke="${accent}" stroke-width="5"/>
      `;
      break;
    case 'frame_reticle':
      body = `
        <circle cx="128" cy="128" r="88" fill="none" stroke="${primary}" stroke-width="6" stroke-dasharray="28 12"/>
        <circle cx="128" cy="128" r="60" fill="none" stroke="${accent}" stroke-width="4"/>
        <path d="M128 24 V52 M128 204 V232 M24 128 H52 M204 128 H232" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
      `;
      break;
    case 'frame_neon':
      body = `
        <rect x="20" y="20" width="216" height="216" rx="28" fill="none" stroke="url(#${gid})" stroke-width="10"/>
        <rect x="34" y="34" width="188" height="188" rx="18" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="14 10"/>
        <rect x="64" y="186" width="128" height="32" rx="10" fill="${primary}"/>
        <text x="128" y="208" text-anchor="middle" font-family="monospace" font-weight="800" font-size="18" fill="#ffffff">${text}</text>
      `;
      break;
    case 'frame_kawaii':
      body = `
        <rect x="22" y="22" width="212" height="212" rx="34" fill="none" stroke="${primary}" stroke-width="12"/>
        <circle cx="48" cy="48" r="18" fill="${accent}"/>
        <circle cx="208" cy="48" r="18" fill="${secondary}"/>
        <circle cx="48" cy="208" r="18" fill="${secondary}"/>
        <circle cx="208" cy="208" r="18" fill="${accent}"/>
      `;
      break;
    case 'frame_comic':
      body = `
        <polygon points="128,18 156,64 212,46 194,98 240,128 194,158 212,210 156,192 128,238 100,192 44,210 62,158 16,128 62,98 44,46 100,64" fill="url(#${gid})" stroke="#0f172a" stroke-width="8" stroke-linejoin="round"/>
        <text x="128" y="142" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="40" fill="#ffffff" stroke="#0f172a" stroke-width="2">${text}</text>
      `;
      break;
    case 'frame_vhs':
      body = `
        <path d="M24 64 V28 H64 M192 28 H232 V64 M24 192 V228 H64 M192 228 H232 V192" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
        <circle cx="54" cy="54" r="9" fill="#ef4444"/>
        <text x="74" y="60" font-family="monospace" font-weight="800" font-size="20" fill="#ffffff">${text}</text>
      `;
      break;
  }

  return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`);
}
