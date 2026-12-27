import { useEditorStore } from '../store/useEditorStore';

export function useTheme() {
  const theme = useEditorStore(state => state.editorTheme);
  const isLight = theme === 'light';

  return {
    isLight,
    theme,
    // Crisp Neutral Slate Surfaces (WCAG AA+ contrast in both Light & Dark)
    bgMain: isLight ? 'bg-[#EEF2F7]' : 'bg-[#090D16]',
    bgPanel: isLight ? 'bg-white' : 'bg-[#111827]',
    bgPanelHeader: isLight ? 'bg-[#E2E8F0]' : 'bg-[#1B2436]',
    bgElevated: isLight ? 'bg-[#F8FAFC]' : 'bg-[#182132]',
    bgInput: isLight
      ? 'bg-white text-[#0F172A] border-[#94A3B8] placeholder:text-[#475569] focus:border-[#1D4ED8]'
      : 'bg-[#0B1220] text-[#F8FAFC] border-[#334155] placeholder:text-[#94A3B8] focus:border-[#60A5FA]',
    bgDropdown: isLight
      ? 'bg-white border-[#CBD5E1] text-[#0F172A] shadow-xl shadow-slate-900/10'
      : 'bg-[#1B2436] border-[#334155] text-[#F8FAFC] shadow-2xl shadow-black/60',
    bgItemHover: isLight ? 'hover:bg-[#E2E8F0]' : 'hover:bg-[#1E293B]',
    bgActive: isLight
      ? 'bg-[#DBEAFE] text-[#1E3A8A] border-[#60A5FA]'
      : 'bg-[#1E3A8A]/45 text-[#93C5FD] border-[#3B82F6]/60',

    // Deep Cobalt Brand Tokens (high contrast in both Light and Dark)
    brandBtn: isLight
      ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
      : 'bg-[#2563EB] hover:bg-[#3B82F6] text-white',
    brandText: isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]',
    brandIcon: isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]',
    brandSoft: isLight
      ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#93C5FD]'
      : 'bg-[#2563EB]/22 text-[#BFDBFE] border-[#60A5FA]/45',

    // Semantic Mode Accents (calibrated for Light & Dark legibility)
    modeSurfaceText: isLight ? 'text-[#047857]' : 'text-[#34D399]',
    modeSurfaceSoft: isLight
      ? 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]'
      : 'bg-emerald-500/18 text-emerald-200 border-emerald-400/45',
    modeSurfaceBtn: isLight
      ? 'bg-[#047857] hover:bg-[#065F46] text-white'
      : 'bg-emerald-600 hover:bg-emerald-500 text-white',

    modeWorldText: isLight ? 'text-[#0E7490]' : 'text-[#22D3EE]',
    modeWorldSoft: isLight
      ? 'bg-[#ECFEFF] text-[#155E75] border-[#67E8F9]'
      : 'bg-cyan-500/18 text-cyan-200 border-cyan-400/45',
    modeWorldBtn: isLight
      ? 'bg-[#0E7490] hover:bg-[#155E75] text-white'
      : 'bg-cyan-600 hover:bg-cyan-500 text-white',

    modeFaceText: isLight ? 'text-[#4338CA]' : 'text-[#A5B4FC]',
    modeFaceSoft: isLight
      ? 'bg-[#EEF2FF] text-[#3730A3] border-[#A5B4FC]'
      : 'bg-indigo-500/20 text-indigo-200 border-indigo-400/45',

    // High-contrast Text Tokens
    textMain: isLight ? 'text-[#0F172A]' : 'text-[#F1F5F9]',
    textHeading: isLight ? 'text-[#020617]' : 'text-white',
    textMuted: isLight ? 'text-[#475569]' : 'text-[#94A3B8]',
    textSub: isLight ? 'text-[#334155]' : 'text-[#CBD5E1]',

    // Crisp Borders
    border: isLight ? 'border-[#CBD5E1]' : 'border-[#334155]',
    borderDarker: isLight ? 'border-[#94A3B8]' : 'border-[#1E293B]',
    borderLight: isLight ? 'border-[#E2E8F0]' : 'border-[#475569]',

    // Status
    statusSuccessText: isLight ? 'text-[#047857]' : 'text-emerald-300',
    statusWarningText: isLight ? 'text-[#B45309]' : 'text-amber-300',
    statusErrorText: isLight ? 'text-[#B91C1C]' : 'text-red-300',
  };
}
