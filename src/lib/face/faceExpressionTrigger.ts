export type FaceExpressionTrigger =
  | 'always'
  | 'smile'
  | 'mouthOpen'
  | 'blink'
  | 'browRaise';

export const FACE_EXPRESSION_TRIGGERS: Array<{
  id: FaceExpressionTrigger;
  label: string;
  shortLabel: string;
}> = [
  { id: 'always', label: 'Always On', shortLabel: 'Always' },
  { id: 'smile', label: 'On Smile', shortLabel: 'Smile' },
  { id: 'mouthOpen', label: 'On Open Mouth', shortLabel: 'Mouth' },
  { id: 'blink', label: 'On Blink', shortLabel: 'Blink' },
  { id: 'browRaise', label: 'On Brow Raise', shortLabel: 'Brows' },
];

/**
 * Evaluates a normalized 0..1 activation weight for an expression-reactive trigger
 * using the live ARKit blendshape map from settings.faceExpressions.
 */
export function evaluateFaceTriggerWeight(
  trigger: FaceExpressionTrigger | string | undefined,
  expressions?: Record<string, number>
): number {
  if (!trigger || trigger === 'always') return 1;
  if (!expressions) return 0;

  const v = (key: string) => Math.max(0, Math.min(1, Number(expressions[key] ?? 0)));

  switch (trigger) {
    case 'smile': {
      const s = Math.max(v('mouthSmile_L'), v('mouthSmile_R'), v('mouthSmileLeft'), v('mouthSmileRight'));
      return s > 0.22 ? Math.min(1, (s - 0.15) / 0.55) : 0;
    }
    case 'mouthOpen': {
      const j = Math.max(v('jawOpen'), v('mouthOpen'));
      return j > 0.18 ? Math.min(1, (j - 0.12) / 0.45) : 0;
    }
    case 'blink': {
      const b = Math.max(v('eyeBlink_L'), v('eyeBlink_R'), v('eyeBlinkLeft'), v('eyeBlinkRight'));
      return b > 0.35 ? Math.min(1, (b - 0.25) / 0.5) : 0;
    }
    case 'browRaise': {
      const r = Math.max(v('browInnerUp'), v('browOuterUp_L'), v('browOuterUp_R'), v('browOuterUpLeft'), v('browOuterUpRight'));
      return r > 0.2 ? Math.min(1, (r - 0.15) / 0.45) : 0;
    }
    default:
      return 1;
  }
}

export function getTriggerShortLabel(trigger?: string): string {
  const found = FACE_EXPRESSION_TRIGGERS.find((t) => t.id === trigger);
  return found ? found.shortLabel : 'Always';
}
