export type FaceMaskKind =
  | 'kitsune'
  | 'cyber_circuit'
  | 'neon_skull'
  | 'day_of_dead'
  | 'gold_pharaoh'
  | 'tiger_stripes'
  | 'leopard_glam'
  | 'panda_cute'
  | 'puppy_snout'
  | 'galaxy_stars'
  | 'tribal_war'
  | 'comic_pop'
  | 'cracked_porcelain'
  | 'iridescent_chrome'
  | 'joker_clown'
  | 'venetian_lace'
  | 'beauty_blush_freckles'
  | 'beauty_winged_liner'
  | 'beauty_glitter_tears'
  | 'beauty_rose_lip'
  | 'beauty_contour_glow'
  | 'beauty_sun_kissed'
  | 'beauty_star_freckles'
  | 'beauty_hologram_highlight';

const maskCache = new Map<string, string>();

/**
 * Generates a high-resolution 512x512 frontal-UV aligned Snapchat-style face mask
 * or beauty/makeup overlay as a transparent PNG data URL (or SVG data URL in non-DOM envs).
 * Coordinate guide in frontal UV space (0..512, top=forehead, bottom=chin):
 *   Eyes:    y ≈ 205, x ≈ 168 (L), 344 (R)
 *   Nose:    x = 256, tip y ≈ 290
 *   Cheeks:  y ≈ 272, x ≈ 145 (L), 367 (R)
 *   Mouth:   x = 256, y ≈ 368
 */
export function buildFaceMaskDataUrl(
  kind: FaceMaskKind,
  primary: string,
  secondary: string,
  accent: string
): string {
  const key = `${kind}|${primary}|${secondary}|${accent}`;
  const cached = maskCache.get(key);
  if (cached) return cached;

  const svgBody = renderMaskSvgBody(kind, primary, secondary, accent);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <radialGradient id="gBlush" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.72"/>
        <stop offset="60%" stop-color="${primary}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${primary}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gMask" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="${secondary}" stop-opacity="0.88"/>
      </linearGradient>
      <linearGradient id="gDiag" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.88"/>
        <stop offset="50%" stop-color="${accent}" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="${secondary}" stop-opacity="0.88"/>
      </linearGradient>
      <radialGradient id="gGlow" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.48"/>
        <stop offset="55%" stop-color="${primary}" stop-opacity="0.25"/>
        <stop offset="100%" stop-color="${secondary}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${svgBody}
  </svg>`;

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  maskCache.set(key, url);
  return url;
}

function sym(inner: string): string {
  return `${inner}<g transform="translate(512,0) scale(-1,1)">${inner}</g>`;
}

function renderMaskSvgBody(
  kind: FaceMaskKind,
  primary: string,
  secondary: string,
  accent: string
): string {
  switch (kind) {
    case 'kitsune':
      return `
        <path d="M88,190 Q98,62 256,56 Q414,62 424,190 Q432,340 356,430 Q256,492 156,430 Q80,340 88,190 Z" fill="#f8fafc" fill-opacity="0.9" stroke="${primary}" stroke-width="5"/>
        ${sym(`
          <path d="M126,205 Q168,176 214,202 Q178,220 126,205 Z" fill="#0f172a"/>
          <path d="M116,162 Q168,128 228,158" fill="none" stroke="${primary}" stroke-width="11" stroke-linecap="round"/>
          <path d="M108,262 Q156,288 212,256" fill="none" stroke="${primary}" stroke-width="9" stroke-linecap="round"/>
          <path d="M122,302 Q164,322 204,296" fill="none" stroke="${secondary}" stroke-width="7" stroke-linecap="round"/>
        `)}
        <path d="M256,96 L278,136 L256,168 L234,136 Z" fill="${primary}"/>
        <circle cx="256" cy="134" r="10" fill="${accent}"/>
        <path d="M242,292 Q256,274 270,292 Q256,312 242,292 Z" fill="${primary}"/>
        <path d="M222,366 Q256,392 290,366" fill="none" stroke="${primary}" stroke-width="8" stroke-linecap="round"/>`;

    case 'cyber_circuit':
      return `
        <path d="M98,156 Q256,66 414,156 Q430,305 360,425 Q256,480 152,425 Q82,305 98,156 Z" fill="url(#gGlow)"/>
        ${sym(`
          <polyline points="110,165 150,165 178,195 225,195" fill="none" stroke="${primary}" stroke-width="5"/>
          <polyline points="105,220 142,220 170,250 190,315 225,355" fill="none" stroke="${secondary}" stroke-width="4"/>
          <circle cx="150" cy="165" r="6" fill="${accent}"/>
          <circle cx="170" cy="250" r="6" fill="${primary}"/>
          <circle cx="225" cy="355" r="5" fill="${accent}"/>
          <rect x="136" y="188" width="66" height="30" rx="6" fill="none" stroke="${accent}" stroke-width="3.5"/>
          <line x1="120" y1="292" x2="188" y2="292" stroke="${primary}" stroke-width="3" stroke-dasharray="10 6"/>
        `)}
        <line x1="256" y1="88" x2="256" y2="290" stroke="${accent}" stroke-width="3"/>
        <polygon points="256,118 274,140 256,162 238,140" fill="none" stroke="${primary}" stroke-width="4"/>`;

    case 'neon_skull':
      return `
        <path d="M110,192 Q115,66 256,66 Q397,66 402,192 Q408,332 348,430 Q256,478 164,430 Q104,332 110,192 Z" fill="#090d16" fill-opacity="0.82" stroke="${primary}" stroke-width="5"/>
        ${sym(`
          <ellipse cx="172" cy="208" rx="44" ry="38" fill="#05070c" stroke="${primary}" stroke-width="7"/>
          <ellipse cx="172" cy="208" rx="28" ry="22" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="8 6"/>
          <path d="M126,296 Q178,308 214,344" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
          <line x1="176" y1="354" x2="176" y2="394" stroke="${primary}" stroke-width="5"/>
          <line x1="202" y1="350" x2="202" y2="398" stroke="${primary}" stroke-width="5"/>
          <line x1="228" y1="348" x2="228" y2="400" stroke="${primary}" stroke-width="5"/>
        `)}
        <path d="M256,264 L236,308 L256,302 L276,308 Z" fill="#05070c" stroke="${accent}" stroke-width="4"/>
        <line x1="256" y1="348" x2="256" y2="402" stroke="${primary}" stroke-width="5"/>
        <path d="M168,374 Q256,386 344,374" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;

    case 'day_of_dead':
      return `
        <path d="M108,195 Q114,68 256,68 Q398,68 404,195 Q408,335 348,430 Q256,478 164,430 Q104,335 108,195 Z" fill="#f8fafc" fill-opacity="0.86" stroke="${primary}" stroke-width="5"/>
        ${sym(`
          <circle cx="172" cy="208" r="36" fill="#0f172a" stroke="${primary}" stroke-width="6"/>
          ${[0,1,2,3,4,5,6,7,8,9].map((i) => {
            const a = (i / 10) * Math.PI * 2;
            return `<circle cx="${172 + Math.cos(a) * 44}" cy="${208 + Math.sin(a) * 44}" r="9" fill="${i % 2 === 0 ? primary : secondary}"/>`;
          }).join('')}
          <path d="M132,302 Q166,326 202,356" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
          <circle cx="145" cy="285" r="7" fill="${accent}"/>
        `)}
        <path d="M256,112 L276,136 L256,162 L236,136 Z" fill="${primary}" stroke="#0f172a" stroke-width="3"/>
        <path d="M256,266 L236,306 L276,306 Z" fill="#0f172a"/>
        <path d="M188,370 Q256,378 324,370" fill="none" stroke="#0f172a" stroke-width="6"/>
        ${[208,232,256,280,304].map((x) => `<line x1="${x}" y1="352" x2="${x}" y2="390" stroke="#0f172a" stroke-width="4.5"/>`).join('')}`;

    case 'gold_pharaoh':
      return `
        <path d="M98,176 Q116,66 256,66 Q396,66 414,176 L396,262 L352,434 Q256,482 160,434 L116,262 Z" fill="url(#gMask)" stroke="${accent}" stroke-width="5"/>
        ${sym(`
          <path d="M116,120 L240,120" stroke="${secondary}" stroke-width="10"/>
          <path d="M110,148 L244,148" stroke="${secondary}" stroke-width="8"/>
          <path d="M130,198 Q172,174 218,198 L206,220 Q172,232 134,218 Z" fill="#0f172a" stroke="${accent}" stroke-width="3"/>
          <path d="M126,208 L92,226" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/>
        `)}
        <path d="M236,88 Q256,56 276,88 L266,138 L246,138 Z" fill="${secondary}" stroke="${accent}" stroke-width="3"/>
        <rect x="240" y="394" width="32" height="72" rx="8" fill="${secondary}" stroke="${accent}" stroke-width="4"/>`;

    case 'tiger_stripes':
    case 'leopard_glam':
      return kind === 'tiger_stripes'
        ? `
          <path d="M106,184 Q122,72 256,72 Q390,72 406,184 Q414,328 352,428 Q256,478 160,428 Q98,328 106,184 Z" fill="url(#gGlow)"/>
          ${sym(`
            <path d="M120,136 Q168,144 202,162" stroke="#18181b" stroke-width="12" fill="none" stroke-linecap="round"/>
            <path d="M106,196 Q142,202 154,216" stroke="#18181b" stroke-width="11" fill="none" stroke-linecap="round"/>
            <path d="M108,262 Q158,264 196,282" stroke="#18181b" stroke-width="13" fill="none" stroke-linecap="round"/>
            <path d="M128,318 Q168,316 200,332" stroke="#18181b" stroke-width="11" fill="none" stroke-linecap="round"/>
          `)}
          <path d="M232,276 Q256,262 280,276 Q256,310 232,276 Z" fill="#18181b"/>`
        : sym(`
          ${[[136,158,14],[178,136,11],[128,258,15],[162,288,12],[188,262,10],[146,336,12]].map(([x,y,r]) =>
            `<circle cx="${x}" cy="${y}" r="${r}" fill="${secondary}" stroke="${primary}" stroke-width="5"/>`
          ).join('')}
        `);

    case 'panda_cute':
      return `
        <path d="M108,195 Q116,74 256,74 Q396,74 404,195 Q412,332 350,426 Q256,476 162,426 Q100,332 108,195 Z" fill="#ffffff" fill-opacity="0.88"/>
        ${sym(`
          <ellipse cx="170" cy="212" rx="44" ry="38" transform="rotate(-14 170 212)" fill="#18181b"/>
          <circle cx="144" cy="280" r="24" fill="url(#gBlush)"/>
        `)}
        <ellipse cx="256" cy="292" rx="26" ry="18" fill="#18181b"/>
        <path d="M256,310 L256,342 M224,352 Q240,368 256,342 Q272,368 288,352" fill="none" stroke="#18181b" stroke-width="7" stroke-linecap="round"/>`;

    case 'puppy_snout':
      return `
        ${sym(`
          <circle cx="148" cy="272" r="46" fill="url(#gBlush)"/>
          <circle cx="198" cy="316" r="3" fill="#451a03"/>
          <circle cx="212" cy="328" r="3" fill="#451a03"/>
          <circle cx="186" cy="332" r="3" fill="#451a03"/>
        `)}
        <ellipse cx="256" cy="288" rx="34" ry="24" fill="#3b1d0a"/>
        <ellipse cx="246" cy="280" rx="10" ry="6" fill="#ffffff" fill-opacity="0.5"/>
        <path d="M234,378 Q256,436 278,378 Z" fill="#fb7185" stroke="#be123c" stroke-width="3"/>`;

    case 'galaxy_stars':
      return `
        <path d="M104,185 Q118,68 256,68 Q394,68 408,185 Q414,328 352,428 Q256,480 160,428 Q98,328 104,185 Z" fill="url(#gDiag)" opacity="0.72"/>
        ${[[164,140,8],[256,112,12],[348,144,7],[148,268,9],[364,274,10],[208,322,6],[304,316,6],[256,412,9],[192,262,5],[320,262,5]].map(([x,y,r]) =>
          `<path d="M${x},${y-r*2} L${x+r*0.5},${y-r*0.5} L${x+r*2},${y} L${x+r*0.5},${y+r*0.5} L${x},${y+r*2} L${x-r*0.5},${y+r*0.5} L${x-r*2},${y} L${x-r*0.5},${y-r*0.5} Z" fill="${accent}"/>`
        ).join('')}`;

    case 'tribal_war':
      return sym(`
        <rect x="116" y="250" width="96" height="16" rx="4" fill="${primary}"/>
        <rect x="128" y="278" width="76" height="12" rx="4" fill="${secondary}"/>
        <path d="M148,128 L174,158 L200,128" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
        <circle cx="174" cy="306" r="6" fill="${accent}"/>
      `);

    case 'comic_pop':
      return `
        <path d="M108,195 Q116,74 256,74 Q396,74 404,195 Q412,332 350,426 Q256,476 162,426 Q100,332 108,195 Z" fill="none" stroke="#09090b" stroke-width="9"/>
        ${sym(`
          <path d="M132,162 Q174,142 220,164" fill="none" stroke="#09090b" stroke-width="10" stroke-linecap="round"/>
          <path d="M126,272 L152,258 L146,282 L172,268" fill="none" stroke="${primary}" stroke-width="6" stroke-linecap="round"/>
          <line x1="128" y1="322" x2="178" y2="356" stroke="#09090b" stroke-width="5"/>
        `)}
        <path d="M222,366 Q256,390 290,366" fill="none" stroke="${secondary}" stroke-width="12" stroke-linecap="round"/>`;

    case 'cracked_porcelain':
      return `
        <path d="M108,195 Q116,74 256,74 Q396,74 404,195 Q412,332 350,426 Q256,476 162,426 Q100,332 108,195 Z" fill="#f8fafc" fill-opacity="0.82"/>
        <polyline points="172,110 198,164 176,208 214,264 188,332 218,392" fill="none" stroke="${primary}" stroke-width="5"/>
        <polyline points="198,164 242,188 264,154" fill="none" stroke="${secondary}" stroke-width="3.5"/>
        <polyline points="338,242 308,292 342,356" fill="none" stroke="${primary}" stroke-width="4.5"/>`;

    case 'iridescent_chrome':
      return `
        <path d="M104,190 Q116,66 256,66 Q396,66 408,190 Q416,332 352,430 Q256,482 160,430 Q96,332 104,190 Z" fill="url(#gDiag)" opacity="0.65"/>
        ${sym(`
          <path d="M138,150 Q168,240 144,344" fill="none" stroke="#ffffff" stroke-width="9" stroke-opacity="0.55" stroke-linecap="round"/>
        `)}`;

    case 'joker_clown':
      return `
        <path d="M108,195 Q116,74 256,74 Q396,74 404,195 Q412,332 350,426 Q256,476 162,426 Q100,332 108,195 Z" fill="#f8fafc" fill-opacity="0.82"/>
        ${sym(`
          <path d="M172,158 L142,208 L172,258 L202,208 Z" fill="none" stroke="${secondary}" stroke-width="8"/>
          <path d="M148,144 L196,144" stroke="${primary}" stroke-width="9" stroke-linecap="round"/>
        `)}
        <circle cx="256" cy="292" r="22" fill="${primary}"/>
        <path d="M190,348 Q256,408 322,348 Q256,374 190,348 Z" fill="${primary}"/>`;

    case 'venetian_lace':
      return sym(`
        <path d="M110,178 Q174,140 248,184 Q256,220 236,240 Q176,264 114,226 Z" fill="${primary}" fill-opacity="0.86" stroke="${accent}" stroke-width="4"/>
        <ellipse cx="176" cy="206" rx="34" ry="20" fill="#000000" fill-opacity="0.01" stroke="${accent}" stroke-width="4"/>
        <circle cx="136" cy="186" r="5" fill="${accent}"/>
        <circle cx="218" cy="196" r="5" fill="${accent}"/>
      `);

    // ======================== BEAUTY & MAKEUP OVERLAYS ========================
    case 'beauty_blush_freckles':
      return `
        ${sym(`
          <ellipse cx="152" cy="272" rx="56" ry="38" fill="url(#gBlush)"/>
          ${[[138,264],[156,278],[172,262],[146,284],[182,276],[164,256],[194,268]].map(([x,y]) =>
            `<circle cx="${x}" cy="${y}" r="2.8" fill="${secondary}" fill-opacity="0.65"/>`
          ).join('')}
        `)}
        <ellipse cx="256" cy="276" rx="36" ry="18" fill="url(#gBlush)"/>`;

    case 'beauty_winged_liner':
      return sym(`
        <path d="M110,188 Q166,184 216,204 Q168,200 124,202 Z" fill="${primary}"/>
        <path d="M138,176 Q172,168 212,184" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round"/>
      `);

    case 'beauty_glitter_tears':
      return sym(`
        <path d="M158,228 Q154,282 162,334" fill="none" stroke="${primary}" stroke-width="10" stroke-opacity="0.65" stroke-linecap="round"/>
        ${[[158,236,6],[154,264,5],[162,286,7],[158,314,5],[146,246,4],[174,254,4]].map(([x,y,r]) =>
          `<circle cx="${x}" cy="${y}" r="${r}" fill="${accent}" fill-opacity="0.9"/>`
        ).join('')}
      `);

    case 'beauty_rose_lip':
      return `
        <path d="M210,368 Q236,348 256,362 Q276,348 302,368 Q256,396 210,368 Z" fill="${primary}" fill-opacity="0.82"/>
        <ellipse cx="248" cy="364" rx="14" ry="4" fill="#ffffff" fill-opacity="0.45"/>`;

    case 'beauty_contour_glow':
      return `
        ${sym(`
          <ellipse cx="142" cy="296" rx="54" ry="26" transform="rotate(-24 142 296)" fill="${secondary}" fill-opacity="0.32"/>
          <ellipse cx="152" cy="258" rx="42" ry="16" transform="rotate(-16 152 258)" fill="${accent}" fill-opacity="0.38"/>
        `)}
        <rect x="246" y="182" width="20" height="106" rx="10" fill="${accent}" fill-opacity="0.38"/>`;

    case 'beauty_sun_kissed':
      return `
        <path d="M108,266 Q256,226 404,266 Q390,320 256,296 Q122,320 108,266 Z" fill="url(#gBlush)"/>
        ${[[240,264],[256,274],[272,262],[248,284],[264,282]].map(([x,y]) =>
          `<circle cx="${x}" cy="${y}" r="2.6" fill="${secondary}" fill-opacity="0.65"/>`
        ).join('')}`;

    case 'beauty_star_freckles':
      return sym(
        [[142,266,8],[168,282,6],[192,264,5],[152,292,5]].map(([x,y,r]) =>
          `<path d="M${x},${y-r} L${x+r*0.35},${y-r*0.35} L${x+r},${y} L${x+r*0.35},${y+r*0.35} L${x},${y+r} L${x-r*0.35},${y+r*0.35} L${x-r},${y} L${x-r*0.35},${y-r*0.35} Z" fill="${primary}"/>`
        ).join('')
      );

    case 'beauty_hologram_highlight':
      return sym(`
        <ellipse cx="146" cy="252" rx="46" ry="20" transform="rotate(-18 146 252)" fill="url(#gDiag)" opacity="0.65"/>
        <circle cx="144" cy="244" r="5" fill="${accent}"/>
      `);

    default:
      return '';
  }
}

const thumbCache = new Map<string, string>();

/**
 * Generates a crisp stylized SVG preview thumbnail for sculpted 3D wearables & FX cards.
 */
export function buildFaceAssetCardThumb(
  kind: string,
  primary: string,
  secondary: string,
  accent: string,
  icon: string
): string {
  const key = `thumb|${kind}|${primary}|${secondary}|${accent}|${icon}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84" width="120" height="84">
    <defs>
      <radialGradient id="bg" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="${secondary}" stop-opacity="0.1"/>
      </radialGradient>
    </defs>
    <rect width="120" height="84" rx="10" fill="url(#bg)"/>
    <circle cx="60" cy="42" r="29" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5"/>
    <text x="60" y="51" font-size="32" text-anchor="middle" dominant-baseline="auto">${icon}</text>
  </svg>`;

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  thumbCache.set(key, url);
  return url;
}
