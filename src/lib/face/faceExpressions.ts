/**
 * ARKit-compatible facial expression presets & morph-target slider metadata
 * mapped to `facecap.glb` (Three.js official ARKit 52-blendshape head scan).
 */

export type FaceExpressionPresetId =
  | 'neutral'
  | 'smile'
  | 'surprised'
  | 'winkLeft'
  | 'winkRight'
  | 'angry'
  | 'kiss'
  | 'browRaise'
  | 'blink';

export interface FaceExpressionPreset {
  id: FaceExpressionPresetId;
  label: string;
  values: Record<string, number>;
}

export interface FaceMorphControl {
  key: string;
  label: string;
  group: 'Eyes' | 'Brows' | 'Mouth' | 'Jaw & Cheeks';
}

export const FACE_EXPRESSION_PRESETS: FaceExpressionPreset[] = [
  {
    id: 'neutral',
    label: 'Neutral',
    values: {},
  },
  {
    id: 'smile',
    label: 'Smile',
    values: {
      mouthSmile_L: 0.85,
      mouthSmile_R: 0.85,
      cheekSquint_L: 0.35,
      cheekSquint_R: 0.35,
      eyeSquint_L: 0.28,
      eyeSquint_R: 0.28,
      browOuterUp_L: 0.15,
      browOuterUp_R: 0.15,
    },
  },
  {
    id: 'surprised',
    label: 'Surprised',
    values: {
      jawOpen: 0.65,
      browInnerUp: 0.85,
      browOuterUp_L: 0.7,
      browOuterUp_R: 0.7,
      eyeWide_L: 0.8,
      eyeWide_R: 0.8,
      mouthFunnel: 0.25,
    },
  },
  {
    id: 'winkLeft',
    label: 'Wink L',
    values: {
      eyeBlink_L: 1,
      mouthSmile_L: 0.65,
      mouthSmile_R: 0.45,
      cheekSquint_L: 0.5,
      browOuterUp_R: 0.35,
    },
  },
  {
    id: 'winkRight',
    label: 'Wink R',
    values: {
      eyeBlink_R: 1,
      mouthSmile_R: 0.65,
      mouthSmile_L: 0.45,
      cheekSquint_R: 0.5,
      browOuterUp_L: 0.35,
    },
  },
  {
    id: 'angry',
    label: 'Fierce',
    values: {
      browDown_L: 0.9,
      browDown_R: 0.9,
      eyeSquint_L: 0.45,
      eyeSquint_R: 0.45,
      noseSneer_L: 0.4,
      noseSneer_R: 0.4,
      mouthFrown_L: 0.55,
      mouthFrown_R: 0.55,
    },
  },
  {
    id: 'kiss',
    label: 'Pucker',
    values: {
      mouthPucker: 0.9,
      mouthFunnel: 0.3,
      cheekSquint_L: 0.15,
      cheekSquint_R: 0.15,
    },
  },
  {
    id: 'browRaise',
    label: 'Brow Up',
    values: {
      browInnerUp: 0.8,
      browOuterUp_L: 0.85,
      browOuterUp_R: 0.85,
      eyeWide_L: 0.3,
      eyeWide_R: 0.3,
    },
  },
  {
    id: 'blink',
    label: 'Blink',
    values: {
      eyeBlink_L: 1,
      eyeBlink_R: 1,
    },
  },
];

export const FACE_MORPH_CONTROLS: FaceMorphControl[] = [
  { key: 'jawOpen', label: 'Jaw Open', group: 'Jaw & Cheeks' },
  { key: 'cheekPuff', label: 'Cheek Puff', group: 'Jaw & Cheeks' },
  { key: 'mouthSmile_L', label: 'Smile Left', group: 'Mouth' },
  { key: 'mouthSmile_R', label: 'Smile Right', group: 'Mouth' },
  { key: 'mouthPucker', label: 'Pucker', group: 'Mouth' },
  { key: 'mouthFrown_L', label: 'Frown Left', group: 'Mouth' },
  { key: 'mouthFrown_R', label: 'Frown Right', group: 'Mouth' },
  { key: 'browInnerUp', label: 'Brow Inner Up', group: 'Brows' },
  { key: 'browDown_L', label: 'Brow Down L', group: 'Brows' },
  { key: 'browDown_R', label: 'Brow Down R', group: 'Brows' },
  { key: 'eyeBlink_L', label: 'Blink Left', group: 'Eyes' },
  { key: 'eyeBlink_R', label: 'Blink Right', group: 'Eyes' },
  { key: 'eyeWide_L', label: 'Eye Wide L', group: 'Eyes' },
  { key: 'eyeWide_R', label: 'Eye Wide R', group: 'Eyes' },
];

/**
 * Resolves a morph target value from either exact `facecap.glb` underscore style
 * (e.g. `mouthSmile_L`) or camelCase ARKit style (e.g. `mouthSmileLeft`).
 */
export function resolveMorphTargetValue(
  morphName: string,
  values?: Record<string, number>
): number {
  if (!values) return 0;
  if (typeof values[morphName] === 'number') return values[morphName];

  const altLeftRight = morphName
    .replace(/_L$/, 'Left')
    .replace(/_R$/, 'Right');
  if (typeof values[altLeftRight] === 'number') return values[altLeftRight];

  const altUnderscore = morphName
    .replace(/Left$/, '_L')
    .replace(/Right$/, '_R');
  if (typeof values[altUnderscore] === 'number') return values[altUnderscore];

  return 0;
}

export interface FaceSkinPreset {
  id: string;
  label: string;
  hex: string;
}

export const FACE_SKIN_PRESETS: FaceSkinPreset[] = [
  { id: 'porcelain', label: 'Porcelain', hex: '#f3d8c7' },
  { id: 'warm-ivory', label: 'Warm Ivory', hex: '#e8be9e' },
  { id: 'sand', label: 'Sand', hex: '#d7a27e' },
  { id: 'caramel', label: 'Caramel', hex: '#b67b56' },
  { id: 'chestnut', label: 'Chestnut', hex: '#8b573c' },
  { id: 'espresso', label: 'Espresso', hex: '#5c3827' },
  { id: 'clay', label: 'Studio Clay', hex: '#c8c4be' },
  { id: 'obsidian', label: 'Sculpt Slate', hex: '#464a54' },
];

export type FaceLightPresetId = 'studio' | 'warm' | 'cool' | 'dramatic' | 'neon';

export interface FaceLightPreset {
  id: FaceLightPresetId;
  label: string;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  fillPos: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  rimPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
}

export const FACE_LIGHT_PRESETS: FaceLightPreset[] = [
  {
    id: 'studio',
    label: 'Studio',
    keyColor: '#fff8ee',
    keyIntensity: 2.3,
    keyPos: [0.65, -0.85, 0.75],
    fillColor: '#dce9ff',
    fillIntensity: 1.0,
    fillPos: [-0.8, -0.65, 0.2],
    rimColor: '#9ec5ff',
    rimIntensity: 1.35,
    rimPos: [0.1, 0.9, 0.65],
    hemiSky: '#eef4ff',
    hemiGround: '#2f2930',
    hemiIntensity: 0.75,
  },
  {
    id: 'warm',
    label: 'Golden',
    keyColor: '#ffd2a1',
    keyIntensity: 2.6,
    keyPos: [0.8, -0.75, 0.45],
    fillColor: '#d9b5c9',
    fillIntensity: 0.85,
    fillPos: [-0.75, -0.55, 0.25],
    rimColor: '#ffae66',
    rimIntensity: 1.4,
    rimPos: [-0.2, 0.85, 0.55],
    hemiSky: '#ffebd2',
    hemiGround: '#3d2820',
    hemiIntensity: 0.65,
  },
  {
    id: 'cool',
    label: 'Daylight',
    keyColor: '#f2f7ff',
    keyIntensity: 2.2,
    keyPos: [0.4, -0.95, 0.9],
    fillColor: '#bcd7ff',
    fillIntensity: 1.15,
    fillPos: [-0.75, -0.7, 0.3],
    rimColor: '#7be0ff',
    rimIntensity: 1.1,
    rimPos: [0.35, 0.85, 0.55],
    hemiSky: '#dcecff',
    hemiGround: '#252f3a',
    hemiIntensity: 0.85,
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    keyColor: '#fff1e0',
    keyIntensity: 3.1,
    keyPos: [0.95, -0.35, 0.55],
    fillColor: '#2d3a5c',
    fillIntensity: 0.4,
    fillPos: [-0.9, -0.5, 0.1],
    rimColor: '#ff8a4c',
    rimIntensity: 1.8,
    rimPos: [-0.45, 0.85, 0.45],
    hemiSky: '#5c667a',
    hemiGround: '#141318',
    hemiIntensity: 0.35,
  },
  {
    id: 'neon',
    label: 'Cyber',
    keyColor: '#38bdf8',
    keyIntensity: 2.4,
    keyPos: [0.85, -0.65, 0.45],
    fillColor: '#f472b6',
    fillIntensity: 1.9,
    fillPos: [-0.85, -0.65, 0.25],
    rimColor: '#a78bfa',
    rimIntensity: 2.1,
    rimPos: [0.0, 0.95, 0.5],
    hemiSky: '#312e81',
    hemiGround: '#18181b',
    hemiIntensity: 0.55,
  },
];

export function getFaceLightPreset(id?: string): FaceLightPreset {
  return FACE_LIGHT_PRESETS.find((p) => p.id === id) || FACE_LIGHT_PRESETS[0];
}
