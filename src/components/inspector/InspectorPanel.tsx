import { playCachedAudio } from '../../lib/audioManager';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEditorStore } from '../../store/useEditorStore';
import { DEFAULT_ART_POSTER_TEXTURE, SAMPLE_TARGET_TEXTURES } from '../../lib/arTargetTexture';
import { fileToDataUrl } from '../../lib/fileUtils';
import { SupabaseService } from '../../services/supabaseService';
import { Upload, Layers, Printer, Link, Unlink, RotateCcw, Move, Maximize2, Globe, Car, Shield, Scan } from 'lucide-react';
import { PhysicsCollisionSection } from './PhysicsCollisionSection';
import { TextureOptimizerPanel } from './TextureOptimizerPanel';
import { ModelMaterialEditor } from './ModelMaterialEditor';
import { MaterialColorPicker } from './MaterialColorPicker';
import { MarkerManagerModal } from '../toolbar/MarkerManagerModal';
import { PrintMediaPresetPicker } from '../ui/PrintMediaPresetPicker';
import { useScrollMemory } from '../../lib/scrollMemory';
import { FaceStickerInspectorSection } from './FaceStickerInspectorSection';
import { FaceStudioInspectorSection } from './FaceStudioInspectorSection';
import { ScenePropertiesPanel } from './ScenePropertiesPanel';
import { FloatingInspectorFlyout } from './FloatingInspectorFlyout';
import { MindARFilterControls } from './MindARFilterControls';
import { FACE_LANDMARK_LIST } from '../../lib/face/faceLandmarks';
import { MODEL_ORIENTATION_OPTIONS } from '../../lib/PivotNormalizationService';

function cubicBezier(t: number, x1: number, y1: number, x2: number, y2: number): number {
  let low = 0;
  let high = 1;
  let x = t;
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    const sampleX = 3 * Math.pow(1 - mid, 2) * mid * x1 + 3 * (1 - mid) * Math.pow(mid, 2) * x2 + Math.pow(mid, 3);
    if (sampleX < x) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const mid = (low + high) / 2;
  const y = 3 * Math.pow(1 - mid, 2) * mid * y1 + 3 * (1 - mid) * Math.pow(mid, 2) * y2 + Math.pow(mid, 3);
  return y;
}

function getEasingValue(type: string, t: number): number {
  if (type.startsWith('cubic-bezier(')) {
    const match = type.match(/cubic-bezier\(([^,]+),([^,]+),([^,]+),([^)]+)\)/);
    if (match) {
      const x1 = parseFloat(match[1]);
      const y1 = parseFloat(match[2]);
      const x2 = parseFloat(match[3]);
      const y2 = parseFloat(match[4]);
      if (!isNaN(x1) && !isNaN(y1) && !isNaN(x2) && !isNaN(y2)) {
        return cubicBezier(t, x1, y1, x2, y2);
      }
    }
  }

  switch (type) {
    case 'ease-in':
      return t * t;
    case 'ease-out':
      return t * (2 - t);
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
    case 'elastic': {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t - 0.075) * (2 * Math.PI) / 0.3) + 1;
    }
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      let tempT = t;
      if (tempT < 1 / d1) {
        return n1 * tempT * tempT;
      } else if (tempT < 2 / d1) {
        return n1 * (tempT -= 1.5 / d1) * tempT + 0.75;
      } else if (tempT < 2.5 / d1) {
        return n1 * (tempT -= 2.25 / d1) * tempT + 0.9375;
      } else {
        return n1 * (tempT -= 2.625 / d1) * tempT + 0.984375;
      }
    }
    case 'linear':
    default:
      return t;
  }
}

function EasingCurveCanvas({ transitionEasing, isCubicBezier, x1, y1, x2, y2 }: {
  transitionEasing?: string;
  isCubicBezier?: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}) {
  const [curveProgress, setCurveProgress] = useState(0);

  useEffect(() => {
    let animId: number;
    const startTime = performance.now();
    const tick = () => {
      const elapsed = (performance.now() - startTime) / 1000;
      setCurveProgress((elapsed % 2.0) / 2.0);
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative h-24 bg-[#080808] rounded-lg border border-[#222] overflow-hidden flex items-center justify-center">
      <svg className="w-full h-full" viewBox="0 0 120 90">
        <line x1="10" y1="10" x2="110" y2="10" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="2,2" />
        <line x1="10" y1="80" x2="110" y2="80" stroke="#1A1A1A" strokeWidth="0.5" />
        <line x1="10" y1="10" x2="10" y2="80" stroke="#1A1A1A" strokeWidth="0.5" />
        <line x1="110" y1="10" x2="110" y2="80" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="2,2" />

        {isCubicBezier && (
          <>
            <line x1="10" y1="80" x2={10 + x1 * 100} y2={80 - y1 * 60} stroke="#f43f5e" strokeWidth="1" strokeDasharray="1,1" />
            <circle cx={10 + x1 * 100} cy={80 - y1 * 60} r="3" fill="#f43f5e" />
            
            <line x1="110" y1="10" x2={10 + x2 * 100} y2={80 - y2 * 60} stroke="#3b82f6" strokeWidth="1" strokeDasharray="1,1" />
            <circle cx={10 + x2 * 100} cy={80 - y2 * 60} r="3" fill="#3b82f6" />
          </>
        )}

        <path 
          d={(() => {
            const pts = [];
            for (let i = 0; i <= 40; i++) {
              const ratio = i / 40;
              const eased = getEasingValue(transitionEasing || 'linear', ratio);
              const px = 10 + ratio * 100;
              const py = 80 - eased * 60;
              pts.push(`${px},${py}`);
            }
            return `M ${pts.join(' L ')}`;
          })()}
          fill="none"
          stroke="#22d3ee"
          strokeWidth="1.5"
          className="opacity-80"
        />

        <circle 
          cx={10 + curveProgress * 100} 
          cy={80 - getEasingValue(transitionEasing || 'linear', curveProgress) * 60} 
          r="3.5" 
          fill="#f97316"
        />
      </svg>

      <div className="absolute bottom-1 right-1 px-1 bg-black/60 rounded text-[7px] text-gray-500 font-mono uppercase">
        t: {curveProgress.toFixed(2)}
      </div>
    </div>
  );
}

const MEDIA_PRESETS: Record<string, Array<{ name: string; url: string }>> = {
  model: [
    { name: 'Astronaut 🚀', url: 'https://modelviewer.dev/shared-assets/models/Astronaut.glb' },
    { name: 'Toy Retro Car 🚗', url: 'https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/ToyCar/glTF-Binary/ToyCar.glb' },
    { name: 'Expressive Robot 🤖', url: 'https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb' },
    { name: 'Cyber Helmet 🪖', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/DamagedHelmet/glTF-Binary/DamagedHelmet.glb' },
    { name: 'Vintage Lantern 🏮', url: 'https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/Lantern/glTF-Binary/Lantern.glb' },
    { name: 'E-Comm Sneaker 👟', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb' },
  ],
  image: [
    { name: 'Magazine Cover 📖', url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop' },
    { name: 'Abstract Art 🎨', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600&auto=format&fit=crop' },
    { name: 'Contour Map 🗺️', url: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?q=80&w=600&auto=format&fit=crop' },
    { name: 'Blueprint Grid 📐', url: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?q=80&w=600&auto=format&fit=crop' },
  ],
  audio: [
    { name: 'Cyber Click 🎵', url: '/sounds/cyber_click.wav' },
    { name: 'Success Chime ✨', url: '/sounds/success_chime.wav' },
    { name: 'Robot Beep 🤖', url: '/sounds/robot_beep.wav' },
    { name: 'Forest Ambient 🌲', url: '/sounds/forest_ambient.wav' },
    
    // New UI/Feedback Sounds
    { name: 'Soft Click 🖱️', url: '/sounds/ui/click_soft.wav' },
    { name: 'Hard Click 🖱️', url: '/sounds/ui/click_hard.wav' },
    { name: 'Error Buzz ❌', url: '/sounds/ui/error_buzz.wav' },
    { name: 'Success Bell ✅', url: '/sounds/ui/success_bell.wav' },
    { name: 'Notification 💬', url: '/sounds/ui/notification.wav' },
    { name: 'Pop 💥', url: '/sounds/ui/pop.wav' },
    { name: 'Swoosh 💨', url: '/sounds/ui/swoosh.wav' },
    { name: 'Whoosh 💨', url: '/sounds/ui/whoosh.wav' },
    { name: 'Magic Wand 🪄', url: '/sounds/ui/magic_wand.wav' },
    { name: 'Arcade Coin 🪙', url: '/sounds/ui/arcade_coin.wav' },
    { name: 'Level Up 🆙', url: '/sounds/ui/level_up.wav' },
    { name: 'Game Over 💀', url: '/sounds/ui/game_over.wav' },

    // Ambient & Atmospheric
    { name: 'Ocean Waves 🌊', url: '/sounds/ambient/ocean_waves.wav' },
    { name: 'Light Rain 🌧️', url: '/sounds/ambient/rain_light.wav' },
    { name: 'Thunder ⚡', url: '/sounds/ambient/thunder.wav' },
    { name: 'Howling Wind 🌬️', url: '/sounds/ambient/wind_howl.wav' },
    { name: 'Campfire 🔥', url: '/sounds/ambient/fire_crackle.wav' },
    { name: 'Space Drone 🚀', url: '/sounds/ambient/space_drone.wav' },
    { name: 'City Traffic 🏙️', url: '/sounds/ambient/city_traffic.wav' },

    // Object Sounds
    { name: 'Door Open 🚪', url: '/sounds/objects/door_open.wav' },
    { name: 'Door Close 🚪', url: '/sounds/objects/door_close.wav' },
    { name: 'Glass Break 🥛', url: '/sounds/objects/glass_break.wav' },
    { name: 'Metal Clank 🔨', url: '/sounds/objects/metal_clank.wav' },
    { name: 'Wood Thud 🪵', url: '/sounds/objects/wood_thud.wav' },
    
    // Sci-fi & Magic
    { name: 'Laser Pew 🔫', url: '/sounds/fx/laser_pew.wav' },
    { name: 'Teleport ✨', url: '/sounds/fx/teleport.wav' },
    { name: 'Energy Hum ⚡', url: '/sounds/fx/energy_hum.wav' },
    { name: 'Shield Up 🛡️', url: '/sounds/fx/shield_up.wav' },
    
    // Instrument/Musical
    { name: 'Piano Chord 🎹', url: '/sounds/music/piano_chord.wav' },
    { name: 'Guitar Strum 🎸', url: '/sounds/music/guitar_strum.wav' },
    { name: 'Drum Beat 🥁', url: '/sounds/music/drum_beat.wav' },
  ],
  video: [
    { name: 'Abstract Tunnel 🌀', url: 'https://player.vimeo.com/external/371433846.sd.mp4?s=236da2f3c05c5c839d39e7fa17b4474775836a0c&profile_id=139&oauth2_token_id=57447761' },
    { name: 'Nature Forest 🌲', url: 'https://player.vimeo.com/external/435674703.sd.mp4?s=6f4188cbcd97ec1994e66699319e0094038a306f&profile_id=139&oauth2_token_id=57447761' },
    { name: 'Tech Matrix 💻', url: 'https://player.vimeo.com/external/430810795.sd.mp4?s=d740c83a15af820c7cc61899532551e18cc8ef24&profile_id=139&oauth2_token_id=57447761' }
  ]
};

interface DraggableNumberInputProps {
  label?: string;
  value: number;
  onChange: (val: number) => void;
  step?: number;
  precision?: number;
  disabled?: boolean;
  className?: string;
  labelClass?: string;
  min?: number;
  max?: number;
}

function DraggableNumberInput({
  label,
  value,
  onChange,
  step = 0.1,
  precision = 2,
  disabled = false,
  className = "",
  labelClass = "text-gray-500 font-bold bg-black/40 border-r border-[#222]/50 px-1.5",
  min,
  max
}: DraggableNumberInputProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [inputText, setInputText] = useState("");
  const dragStartPos = useRef<number>(0);
  const dragStartValue = useRef<number>(0);

  const safeVal = isNaN(value) ? 0 : value;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartPos.current = e.clientX;
    dragStartValue.current = safeVal;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - dragStartPos.current;
      const multiplier = moveEvent.shiftKey ? 0.05 : moveEvent.altKey ? 5 : 1;
      let newValue = dragStartValue.current + deltaX * step * multiplier * 0.5;
      if (precision === 0) {
        newValue = Math.round(newValue);
      }
      if (min !== undefined) newValue = Math.max(min, newValue);
      if (max !== undefined) newValue = Math.min(max, newValue);
      onChange(Number(newValue.toFixed(precision)));
    };

    const onMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleFocus = () => {
    setIsEditing(true);
    setInputText(safeVal.toString());
  };

  const handleBlur = () => {
    setIsEditing(false);
    const parsed = parseFloat(inputText);
    if (!isNaN(parsed)) {
      let finalVal = parsed;
      if (min !== undefined) finalVal = Math.max(min, finalVal);
      if (max !== undefined) finalVal = Math.min(max, finalVal);
      onChange(Number(finalVal.toFixed(precision)));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <div className={cn(
      "flex items-center bg-[#0A0A0A] rounded border border-[#222] overflow-hidden focus-within:border-blue-500 transition-colors select-none",
      isDragging && "border-blue-500 bg-blue-950/20",
      className
    )}>
      {label && (
        <span 
          onMouseDown={handleMouseDown}
          className={cn(
            "cursor-ew-resize select-none shrink-0 transition-colors hover:text-white flex items-center justify-center",
            labelClass
          )}
          title="Click & drag left/right to adjust value (Hold Shift for fine, Alt for fast)"
        >
          {label}
        </span>
      )}
      <input
        type="text"
        disabled={disabled}
        value={isEditing ? inputText : Number(safeVal.toFixed(precision)).toString()}
        onFocus={handleFocus}
        onChange={(e) => setInputText(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className="w-full bg-transparent p-1.5 text-white outline-none disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-center font-mono text-[10px] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );
}

interface MediaAssetPickerProps {
  value: string;
  onChange: (url: string) => void;
  type: 'model' | 'image' | 'video' | 'audio';
  accept: string;
  placeholder?: string;
  label?: string;
}

interface LocalUrlInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}

function LocalUrlInput({ value, onChange, placeholder = "https://wikipedia.org" }: LocalUrlInputProps) {
  const [localVal, setLocalVal] = useState(value);

  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleBlur = () => {
    if (localVal !== value) {
      onChange(localVal);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (localVal !== value) {
        onChange(localVal);
      }
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type="text"
      value={localVal}
      onChange={(e) => setLocalVal(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none font-mono"
    />
  );
}

interface BufferedTextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChange: (val: string) => void;
}

function BufferedTextInput({ value, onChange, className, onFocus, ...props }: BufferedTextInputProps) {
  const [localVal, setLocalVal] = useState(value);

  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = e.target.value;
    setLocalVal(newVal);
    onChange(newVal);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    e.stopPropagation();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLInputElement>) => {
    e.stopPropagation();
  };

  const handleFocusInternal = (e: React.FocusEvent<HTMLInputElement>) => {
    if (e.target && typeof e.target.scrollIntoView === 'function') {
      try {
        e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) {}
    }
    if (onFocus) onFocus(e);
  };

  return (
    <input
      {...props}
      value={localVal}
      onChange={handleChange}
      onPointerDown={handlePointerDown}
      onTouchStart={handleTouchStart}
      onFocus={handleFocusInternal}
      className={className}
    />
  );
}

interface BufferedTextAreaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  value: string;
  onChange: (val: string) => void;
}

function BufferedTextArea({ value, onChange, className, onFocus, ...props }: BufferedTextAreaProps) {
  const [localVal, setLocalVal] = useState(value);

  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    setLocalVal(newVal);
    onChange(newVal);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
  };

  const handleFocusInternal = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    if (e.target && typeof e.target.scrollIntoView === 'function') {
      try {
        e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) {}
    }
    if (onFocus) onFocus(e);
  };

  return (
    <textarea
      {...props}
      value={localVal}
      onChange={handleChange}
      onPointerDown={handlePointerDown}
      onTouchStart={handleTouchStart}
      onFocus={handleFocusInternal}
      className={className}
    />
  );
}

export function MediaAssetPicker({ value, onChange, type, accept, placeholder = "Paste URL or Select...", label }: MediaAssetPickerProps) {
  const [uploading, setUploading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const { assets, addAsset, settings } = useEditorStore();
  const projectName = settings?.projectName || 'AR Experience';

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      let fileUrl = '';
      if (SupabaseService.isConfigured()) {
        fileUrl = await SupabaseService.uploadAsset(file, projectName);
      } else {
        fileUrl = await fileToDataUrl(file);
      }
      
      onChange(fileUrl);

      const newAsset = {
        id: Math.random().toString(36).substring(2, 9),
        name: file.name,
        type: type,
        url: fileUrl
      };
      addAsset(newAsset);
    } catch (err) {
      console.error("Asset upload failed:", err);
      try {
        const fallbackUrl = await fileToDataUrl(file);
        onChange(fallbackUrl);
        const newAsset = {
          id: Math.random().toString(36).substring(2, 9),
          name: file.name,
          type: type,
          url: fallbackUrl
        };
        addAsset(newAsset);
      } catch (fallbackErr) {
        console.error("DataURL fallback failed:", fallbackErr);
      }
    } finally {
      setUploading(false);
    }
  };

  const matchingStudioAssets = assets.filter(a => a.type === type);
  const presetsList = MEDIA_PRESETS[type] || [];

  return (
    <div className="flex flex-col gap-1 w-full relative" ref={dropdownRef}>
      {label && <label className="text-[10px] text-[#666] font-medium">{label}</label>}
      <div className="flex gap-1.5 items-center">
        <input 
          type="text" 
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="bg-[#0A0A0A] text-[10px] font-mono p-2 rounded flex-1 border border-[#222] focus:border-blue-500 text-white outline-none min-w-0"
        />

        <button
          type="button"
          onClick={() => setShowDropdown(!showDropdown)}
          className="flex items-center gap-1 px-2.5 py-2 bg-[#1C1C1C] hover:bg-[#262626] border border-[#2C2C2C] rounded text-[10px] text-gray-300 font-bold font-sans transition-colors cursor-pointer shrink-0"
          title="Select from Asset Studio or Presets"
        >
          <Folder size={11} className="text-blue-400" />
          <span>Pick</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1 px-2.5 py-2 bg-[#1C1C1C] hover:bg-[#262626] border border-[#2C2C2C] disabled:opacity-50 rounded text-[10px] font-bold font-mono transition-colors text-white cursor-pointer shrink-0"
        >
          {uploading ? (
            <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          ) : (
            <Upload size={11} className="text-gray-400" />
          )}
          <span>{uploading ? "..." : "Upload"}</span>
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept={accept}
          className="hidden"
        />
      </div>

      {showDropdown && (
        <div className="absolute right-0 top-full mt-1 w-64 bg-[#141414] border border-[#2A2A2A] rounded-md shadow-2xl z-50 flex flex-col max-h-60 overflow-hidden font-sans">
          
          <div className="flex-1 overflow-y-auto p-1 border-b border-[#222]">
            <div className="px-2 py-1 text-[9px] font-bold text-blue-400 uppercase tracking-wider">Asset Studio (My Uploads)</div>
            {matchingStudioAssets.length === 0 ? (
              <div className="px-2 py-1.5 text-[10px] text-[#666] italic">No uploads yet. Upload a file above!</div>
            ) : (
              matchingStudioAssets.map(asset => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    onChange(asset.url);
                    setShowDropdown(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#222] rounded text-[10px] text-white flex items-center justify-between group transition-colors"
                >
                  <span className="truncate flex-1 pr-2 text-left">{asset.name}</span>
                  <span className="text-[8px] bg-[#222] group-hover:bg-[#333] px-1 py-0.5 rounded text-gray-500 font-mono">My Asset</span>
                </button>
              ))
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-1 max-h-40">
            <div className="px-2 py-1 text-[9px] font-bold text-green-400 uppercase tracking-wider">Asset Presets Library</div>
            {presetsList.map(preset => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  onChange(preset.url);
                  setShowDropdown(false);
                }}
                className="w-full text-left px-2 py-1.5 hover:bg-[#222] rounded text-[10px] text-white flex items-center justify-between transition-colors"
              >
                <span className="truncate">{preset.name}</span>
              </button>
            ))}
          </div>

        </div>
      )}
    </div>
  );
}

// REUSABLE TEXTURE THUMBNAIL GRID COMPONENT WITH CUSTOM UPLOADS SUPPORT
interface TextureThumbnailGridProps {
  value: string;
  onChange: (url: string) => void;
  presets: Array<{ name: string; url: string }>;
  label?: string;
}

export function TextureThumbnailGrid({ value, onChange, presets, label }: TextureThumbnailGridProps) {
  const { assets, addAsset, settings } = useEditorStore();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const projectName = settings?.projectName || 'AR Experience';

  // Get custom uploaded images
  const customImages = assets.filter(a => a.type === 'image');

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      let fileUrl = '';
      if (SupabaseService.isConfigured()) {
        fileUrl = await SupabaseService.uploadAsset(file, projectName);
      } else {
        fileUrl = await fileToDataUrl(file);
      }
      
      onChange(fileUrl);
      useEditorStore.getState().addToast(`Uploaded custom image texture`);

      const newAsset = {
        id: Math.random().toString(36).substring(2, 9),
        name: file.name,
        type: 'image' as const,
        url: fileUrl
      };
      addAsset(newAsset);
    } catch (err) {
      console.error("Asset upload failed:", err);
      try {
        const fallbackUrl = await fileToDataUrl(file);
        onChange(fallbackUrl);
        useEditorStore.getState().addToast(`Loaded image texture (offline mode)`);
        const newAsset = {
          id: Math.random().toString(36).substring(2, 9),
          name: file.name,
          type: 'image' as const,
          url: fallbackUrl
        };
        addAsset(newAsset);
      } catch (fallbackErr) {
        console.error("DataURL fallback failed:", fallbackErr);
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">{label}</label>}
      
      <div className="flex gap-2 items-center overflow-x-auto pb-1.5 max-w-full scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent">
        {/* Upload + Button Card */}
        <button
          type="button"
          onClick={handleUploadClick}
          disabled={uploading}
          className="w-12 h-12 shrink-0 rounded-lg bg-[#0F0F0F] hover:bg-[#151515] border border-dashed border-[#2A2A2A] hover:border-blue-500/50 flex flex-col items-center justify-center text-gray-400 hover:text-white transition-all cursor-pointer relative"
          title="Upload Custom Image File"
        >
          {uploading ? (
            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          ) : (
            <>
              <Plus size={14} className="mb-0.5 text-gray-500" />
              <span className="text-[7px] font-bold text-gray-400">Add</span>
            </>
          )}
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          className="hidden"
        />

        {/* Custom Uploaded Images */}
        {customImages.map(asset => {
          const isSelected = value === asset.url;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => onChange(asset.url)}
              className={`w-12 h-12 shrink-0 rounded-lg overflow-hidden border transition-all cursor-pointer relative group ${
                isSelected 
                  ? 'border-blue-500 ring-1 ring-blue-500/50 bg-blue-950/20' 
                  : 'border-[#222] hover:border-[#444] bg-black/40'
              }`}
              title={`Custom: ${asset.name}`}
            >
              <img src={asset.url} alt={asset.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
              <span className="absolute bottom-0 inset-x-0 bg-blue-600/80 text-[6px] text-white py-0.5 font-bold text-center truncate">
                My Asset
              </span>
            </button>
          );
        })}

        {/* Presets List */}
        {presets.map(preset => {
          const isSelected = value === preset.url;
          return (
            <button
              key={preset.url}
              type="button"
              onClick={() => onChange(preset.url)}
              className={`w-12 h-12 shrink-0 rounded-lg overflow-hidden border transition-all cursor-pointer relative group ${
                isSelected 
                  ? 'border-blue-500 ring-1 ring-blue-500/50 bg-blue-950/20' 
                  : 'border-[#222] hover:border-[#444] bg-black/40'
              }`}
              title={preset.name}
            >
              <img src={preset.url} alt={preset.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
              <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[6px] text-gray-300 py-0.5 text-center truncate group-hover:text-white">
                {preset.name.replace(/[^\w\s]/g, '').trim()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { 
  Trash2, 
  Play, 
  Pause,
  VolumeX, 
  PlusCircle, 
  Sparkles, 
  RotateCw, 
  Check, 
  Video, 
  Tv,
  Volume2, 
  Zap,
  HelpCircle,
  Lock,
  Unlock,
  Code,
  Plus,
  ExternalLink,
  Eye,
  EyeOff,
  Magnet,
  Sun,
  Sunset,
  Sliders,
  Moon,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  ChevronsDown,
  ChevronRight,
  ChevronLeft,
  Edit2,
  Lightbulb,
  Folder,
  FolderMinus,
  MousePointerClick,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  LayoutGrid,
  Palette,
  MoveHorizontal,
  MoveVertical,
  Maximize,
  Copy,
  RefreshCw,
  ClipboardCheck,
  Camera,
  X,
  Smile,
  Image as ImageIcon,
  User,
  Compass,
  Box,
  Target,
  GitFork
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useTheme } from '../../lib/theme';
import { Vector3Data } from '../../types';

export const FONT_LIBRARY = [
  { name: 'Default (Inter)', url: '' },
  { name: 'Poppins', url: 'https://unpkg.com/@fontsource/poppins/files/poppins-latin-400-normal.woff' },
  { name: 'Plus Jakarta Sans', url: 'https://unpkg.com/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff' },
  { name: 'Outfit', url: 'https://unpkg.com/@fontsource/outfit/files/outfit-latin-400-normal.woff' },
  { name: 'Montserrat', url: 'https://unpkg.com/@fontsource/montserrat/files/montserrat-latin-400-normal.woff' },
  { name: 'Roboto', url: 'https://unpkg.com/@fontsource/roboto/files/roboto-latin-400-normal.woff' },
  { name: 'Open Sans', url: 'https://unpkg.com/@fontsource/open-sans/files/open-sans-latin-400-normal.woff' },
  { name: 'Playfair Display', url: 'https://unpkg.com/@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff' },
  { name: 'Cinzel', url: 'https://unpkg.com/@fontsource/cinzel/files/cinzel-latin-400-normal.woff' },
  { name: 'Lora', url: 'https://unpkg.com/@fontsource/lora/files/lora-latin-400-normal.woff' },
  { name: 'Abril Fatface', url: 'https://unpkg.com/@fontsource/abril-fatface/files/abril-fatface-latin-400-normal.woff' },
  { name: 'Oswald', url: 'https://unpkg.com/@fontsource/oswald/files/oswald-latin-400-normal.woff' },
  { name: 'Bebas Neue', url: 'https://unpkg.com/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff' },
  { name: 'Anton', url: 'https://unpkg.com/@fontsource/anton/files/anton-latin-400-normal.woff' },
  { name: 'Syne', url: 'https://unpkg.com/@fontsource/syne/files/syne-latin-700-normal.woff' },
  { name: 'Space Grotesk', url: 'https://unpkg.com/@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff' },
  { name: 'Orbitron', url: 'https://unpkg.com/@fontsource/orbitron/files/orbitron-latin-400-normal.woff' },
  { name: 'Righteous', url: 'https://unpkg.com/@fontsource/righteous/files/righteous-latin-400-normal.woff' },
  { name: 'JetBrains Mono', url: 'https://unpkg.com/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff' },
  { name: 'Caveat', url: 'https://unpkg.com/@fontsource/caveat/files/caveat-latin-400-normal.woff' },
  { name: 'Dancing Script', url: 'https://unpkg.com/@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff' },
  { name: 'Pacifico', url: 'https://unpkg.com/@fontsource/pacifico/files/pacifico-latin-400-normal.woff' },
  { name: 'Great Vibes', url: 'https://unpkg.com/@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff' },
  { name: 'Lobster', url: 'https://unpkg.com/@fontsource/lobster/files/lobster-latin-400-normal.woff' },
  { name: 'Bangers', url: 'https://unpkg.com/@fontsource/bangers/files/bangers-latin-400-normal.woff' },
];

// Helper predicates for context-aware property visibility
export const isTextOrUIObject = (type?: string): boolean => 
  Boolean(type && ['text', 'text3d', 'curved-text', 'hudText', 'hudButton', 'button', 'card', 'banner', 'badge', 'callout'].includes(type));

export const isLightObject = (type?: string): boolean => 
  Boolean(type && ['light', 'directionalLight', 'ambientLight', 'pointLight', 'spotLight'].includes(type));

export const isThemeRelevantObject = (type?: string): boolean => 
  Boolean(type && ['hudText', 'hudButton', 'hudImage', 'hudEmbed', 'hudCanvas', 'button', 'card', 'banner', 'badge', 'callout'].includes(type));

export const isVisual3DObject = (type?: string): boolean => 
  Boolean(type && !['imageTarget', 'light', 'directionalLight', 'ambientLight', 'pointLight', 'spotLight', 'audio', 'empty', 'hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(type));

export const canReceiveTapEvents = (type?: string): boolean => 
  Boolean(type && !['imageTarget', 'light', 'directionalLight', 'ambientLight', 'pointLight', 'spotLight', 'audio', 'empty'].includes(type));

export interface TextPresetStyle {
  id: string;
  name: string;
  category: string;
  badge: string;
  properties: {
    color: string;
    outlineColor: string;
    outlineWidth: number;
    letterSpacing: number;
    lineHeight: number;
    fontUrl?: string;
    billboard?: boolean;
  };
}

export const PRESET_TEXT_STYLES: TextPresetStyle[] = [
  {
    id: 'neon-cyber',
    name: 'Neon Cyberpunk',
    category: 'Glow / Sci-Fi',
    badge: '⚡ Cyan & Magenta',
    properties: {
      color: '#00F3FF',
      outlineColor: '#FF007F',
      outlineWidth: 0.025,
      letterSpacing: 0.08,
      lineHeight: 1.2,
      fontUrl: 'https://unpkg.com/@fontsource/orbitron/files/orbitron-latin-400-normal.woff',
      billboard: true
    }
  },
  {
    id: 'gold-empire',
    name: 'Golden Empire',
    category: 'Metallic / Luxury',
    badge: '👑 Gold & Bronze',
    properties: {
      color: '#FFD700',
      outlineColor: '#8B6508',
      outlineWidth: 0.018,
      letterSpacing: 0.04,
      lineHeight: 1.2,
      fontUrl: 'https://unpkg.com/@fontsource/cinzel/files/cinzel-latin-400-normal.woff',
      billboard: false
    }
  },
  {
    id: 'emerald-matrix',
    name: 'Matrix Emerald',
    category: 'Hologram',
    badge: '💚 Neon Green',
    properties: {
      color: '#10B981',
      outlineColor: '#064E3B',
      outlineWidth: 0.02,
      letterSpacing: 0.1,
      lineHeight: 1.25,
      fontUrl: 'https://unpkg.com/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff',
      billboard: true
    }
  },
  {
    id: 'sunset-vapor',
    name: 'Vaporwave Sunset',
    category: 'Retro Glow',
    badge: '🔮 Pink & Purple',
    properties: {
      color: '#EC4899',
      outlineColor: '#8B5CF6',
      outlineWidth: 0.022,
      letterSpacing: 0.06,
      lineHeight: 1.2,
      fontUrl: 'https://unpkg.com/@fontsource/righteous/files/righteous-latin-400-normal.woff',
      billboard: true
    }
  },
  {
    id: 'bold-clean',
    name: 'Bold Display',
    category: 'Modern / Clean',
    badge: '🤍 White & Black',
    properties: {
      color: '#FFFFFF',
      outlineColor: '#000000',
      outlineWidth: 0.025,
      letterSpacing: 0.02,
      lineHeight: 1.1,
      fontUrl: 'https://unpkg.com/@fontsource/montserrat/files/montserrat-latin-400-normal.woff',
      billboard: false
    }
  },
  {
    id: 'slate-sub',
    name: 'Minimal Subtitle',
    category: 'HUD Label',
    badge: '🌙 Slate & Dark',
    properties: {
      color: '#E2E8F0',
      outlineColor: '#0F172A',
      outlineWidth: 0.012,
      letterSpacing: 0.05,
      lineHeight: 1.3,
      fontUrl: 'https://unpkg.com/@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff',
      billboard: true
    }
  },
  {
    id: 'blaze-orange',
    name: 'Blaze Fire',
    category: 'High Impact',
    badge: '🔥 Orange & Crimson',
    properties: {
      color: '#F97316',
      outlineColor: '#DC2626',
      outlineWidth: 0.02,
      letterSpacing: 0.04,
      lineHeight: 1.2,
      fontUrl: 'https://unpkg.com/@fontsource/oswald/files/oswald-latin-400-normal.woff',
      billboard: true
    }
  },
  {
    id: 'arcade-retro',
    name: 'Arcade Pixel',
    category: 'Retro Gaming',
    badge: '🎮 Yellow & Indigo',
    properties: {
      color: '#FACC15',
      outlineColor: '#4338CA',
      outlineWidth: 0.03,
      letterSpacing: 0.08,
      lineHeight: 1.15,
      fontUrl: 'https://unpkg.com/@fontsource/bangers/files/bangers-latin-400-normal.woff',
      billboard: false
    }
  },
  {
    id: 'diamond-ice',
    name: 'Diamond Ice',
    category: 'Frost',
    badge: '💎 Ice Blue & Navy',
    properties: {
      color: '#38BDF8',
      outlineColor: '#1E3A8A',
      outlineWidth: 0.02,
      letterSpacing: 0.07,
      lineHeight: 1.2,
      fontUrl: 'https://unpkg.com/@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff',
      billboard: true
    }
  }
];

const MATERIAL_LIBRARY: Array<{
  id: string;
  name: string;
  category: string;
  description: string;
  previewUrl: string;
  properties: Record<string, any>;
}> = [
  {
    id: 'toon_cel',
    name: '🎨 Toon Anime Pink',
    category: 'Toon & Comic',
    description: 'Flat, high-contrast outline shading in soft pastel pink.',
    previewUrl: 'https://images.unsplash.com/photo-1507608869274-d3177c8bb4c7?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#f472b6',
      shaderType: 'toon',
      roughness: 0.8,
      metalness: 0.0,
      clearcoat: 0,
      transmission: 0,
      flatShading: true,
    }
  },
  {
    id: 'toon_green',
    name: '🌿 Toon Grass Green',
    category: 'Toon & Comic',
    description: 'Illustrative cartoon shading on vibrant leaf green.',
    previewUrl: 'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#4ade80',
      shaderType: 'toon',
      roughness: 0.6,
      metalness: 0.0,
      clearcoat: 0,
      transmission: 0,
      flatShading: true,
    }
  },
  {
    id: 'toon_blue',
    name: '🌀 Toon Cyber Blue',
    category: 'Toon & Comic',
    description: 'Cyberpunk manga bright neon sky-blue shading.',
    previewUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#38bdf8',
      shaderType: 'toon',
      roughness: 0.7,
      metalness: 0.0,
      clearcoat: 0,
      transmission: 0,
      flatShading: true,
    }
  },
  {
    id: 'toon_yellow',
    name: '🍋 Toon Pop Lemon',
    category: 'Toon & Comic',
    description: 'Bright comic-book style pop-art yellow base.',
    previewUrl: 'https://images.unsplash.com/photo-1601004890684-d8cbf643f5f2?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#facc15',
      shaderType: 'toon',
      roughness: 0.5,
      metalness: 0.0,
      clearcoat: 0,
      transmission: 0,
      flatShading: true,
    }
  },
  {
    id: 'gold',
    name: '🏆 Polished Gold',
    category: 'Metals',
    description: 'Highly reflective, rich gold metallic finish.',
    previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#ffd700',
      roughness: 0.08,
      metalness: 1.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.05,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'copper',
    name: '🪙 Polished Copper',
    category: 'Metals',
    description: 'Shiny warm copper metallic finish.',
    previewUrl: 'https://images.unsplash.com/photo-1605557626697-2e87166a88f9?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#b87333',
      roughness: 0.12,
      metalness: 1.0,
      clearcoat: 0.4,
      clearcoatRoughness: 0.08,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'chrome',
    name: '🪞 Chrome Mirror',
    category: 'Metals',
    description: 'Perfect mirror-like metallic reflection.',
    previewUrl: 'https://images.unsplash.com/photo-1614850523459-c2f4c699c52e?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#ffffff',
      roughness: 0.01,
      metalness: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'brushed_steel',
    name: '⚙️ Brushed Steel',
    category: 'Metals',
    description: 'Anisotropic brushed industrial steel look.',
    previewUrl: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#a1a1aa',
      roughness: 0.35,
      metalness: 0.95,
      clearcoat: 0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'rusty_iron',
    name: '🏚️ Rusty Iron',
    category: 'Metals',
    description: 'Rough, oxidized dark rusty iron plate.',
    previewUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#451a03',
      roughness: 0.85,
      metalness: 0.3,
      clearcoat: 0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'glass',
    name: '💎 Pure Glass',
    category: 'Glass & Gems',
    description: 'Physical transmissive clear solid glass.',
    previewUrl: 'https://images.unsplash.com/photo-1598432439360-504c32e93cc3?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#ffffff',
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transmission: 1.0,
      thickness: 1.5,
      ior: 1.52,
      opacity: 1.0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      flatShading: false,
    }
  },
  {
    id: 'frozen_glass',
    name: '❄️ Frost Glass',
    category: 'Glass & Gems',
    description: 'Rough translucent frosted glass pane.',
    previewUrl: 'https://images.unsplash.com/photo-1528459801416-a9e53bbf4e17?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#e0f2fe',
      roughness: 0.45,
      metalness: 0.0,
      clearcoat: 0.2,
      clearcoatRoughness: 0.2,
      transmission: 0.85,
      thickness: 1.0,
      ior: 1.45,
      opacity: 0.9,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      flatShading: false,
    }
  },
  {
    id: 'ruby',
    name: '❤️ Ruby Crystal',
    category: 'Glass & Gems',
    description: 'Translucent rich red polished gemstone.',
    previewUrl: 'https://images.unsplash.com/photo-1551376347-075b0121a65b?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#dc2626',
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      transmission: 0.92,
      thickness: 2.0,
      ior: 1.76,
      opacity: 1.0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      flatShading: false,
    }
  },
  {
    id: 'emerald',
    name: '💚 Emerald Gem',
    category: 'Glass & Gems',
    description: 'Translucent glowing deep green precious gem.',
    previewUrl: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#059669',
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      transmission: 0.9,
      thickness: 2.0,
      ior: 1.57,
      opacity: 1.0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      flatShading: false,
    }
  },
  {
    id: 'polished_marble',
    name: '🏺 Polished Marble',
    category: 'Stone & Ceramic',
    description: 'Ultra-glossy white ceramic marble material.',
    previewUrl: 'https://images.unsplash.com/photo-1533090161767-e6ffed986c88?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#fafaf9',
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'obsidian',
    name: '🌋 Dark Obsidian',
    category: 'Stone & Ceramic',
    description: 'Glossy pitch-black volcanic glass rock.',
    previewUrl: 'https://images.unsplash.com/photo-1611085583191-a3b1a30a8a0a?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#0c0a09',
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 0.9,
      clearcoatRoughness: 0.05,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'matte_ceramic',
    name: '☕ Matte Ceramic',
    category: 'Stone & Ceramic',
    description: 'Soft matte earthenware porous ceramic body.',
    previewUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#f5f5f4',
      roughness: 0.6,
      metalness: 0.0,
      clearcoat: 0,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'carbon_fiber',
    name: '🏁 Carbon Fiber',
    category: 'Sci-Fi',
    description: 'Specular black checkered weave composites.',
    previewUrl: 'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#18181b',
      roughness: 0.25,
      metalness: 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'pink_neon',
    name: '💖 Pink Neon Glow',
    category: 'Sci-Fi',
    description: 'Deep emissive electric magenta glowing body.',
    previewUrl: 'https://images.unsplash.com/photo-1507608869274-d3177c8bb4c7?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#ec4899',
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0,
      emissiveColor: '#ec4899',
      emissiveIntensity: 2.5,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'cyan_glow',
    name: '🌐 Cyber Cyan Glow',
    category: 'Sci-Fi',
    description: 'Bright cybernetic neon light source.',
    previewUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#06b6d4',
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 0,
      emissiveColor: '#06b6d4',
      emissiveIntensity: 3.0,
      transmission: 0,
      flatShading: false,
    }
  },
  {
    id: 'hologram',
    name: '📡 Ghost Hologram',
    category: 'Sci-Fi',
    description: 'Wireframe blue transparent hologram shell.',
    previewUrl: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=120&q=80',
    properties: {
      color: '#06b6d4',
      roughness: 0.2,
      metalness: 0.2,
      opacity: 0.45,
      wireframe: true,
      emissiveColor: '#06b6d4',
      emissiveIntensity: 1.5,
      transmission: 0,
      flatShading: false,
    }
  }
];

// Preset lists for easy dropdown matching
const BEHAVIOR_OPTIONS = [
  { value: '', label: 'None (Static)' },
  { value: 'spin', label: '🔄 Continuous Spin' },
  { value: 'hover', label: '🎈 Gentle Float' },
  { value: 'float', label: '🎈 Gentle Float (float)' },
  { value: 'pulse', label: '💓 Rhythmic Pulse' },
  { value: 'bounce', label: '🏀 Bounce' },
  { value: 'shake', label: '📳 Shake' },
  { value: 'spin-fast', label: '🌀 Fast Spin' },
  { value: 'pendulum', label: '🕰️ Pendulum Swing' },
  { value: 'orbit', label: '🌍 Orbit' },
  { value: 'draggable', label: '🖐️ Draggable' },
  { value: 'play-sound', label: '🔊 Play Sound (On Tap)' },
  { value: 'fade-in', label: '👻 Fade In (On Load)' },
  { value: 'fade-out', label: '👻 Fade Out' },
  { value: 'scale-up', label: '📈 Scale Up' },
  { value: 'scale-down', label: '📉 Scale Down' },
  { value: 'look-at-camera', label: '👁️ Look At Camera' }
];

export const QUICK_INTERACTIONS_PRESETS = [
  {
    id: 'spin',
    name: 'Continuous Spin',
    shortName: 'Spin',
    icon: '🔄',
    description: 'Smooth rotation around 3D axis',
    badge: 'Loop',
    color: 'hover:border-blue-500/50 hover:bg-blue-500/10 text-blue-400',
    activeBg: 'bg-blue-500/20 border-blue-500 text-blue-300 font-semibold shadow-[0_0_12px_rgba(59,130,246,0.2)]',
    props: { behavior: 'spin', spinAxis: 'z', behaviorSpeed: 1.0, behaviorIntensity: 1.0 }
  },
  {
    id: 'hover',
    name: 'Gentle Float',
    shortName: 'Float',
    icon: '🎈',
    description: 'Oscillating floating hover animation',
    badge: 'Loop',
    color: 'hover:border-emerald-500/50 hover:bg-emerald-500/10 text-emerald-400',
    activeBg: 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-semibold shadow-[0_0_12px_rgba(16,185,129,0.2)]',
    props: { behavior: 'hover', behaviorSpeed: 1.0, behaviorIntensity: 1.0 }
  },
  {
    id: 'pulse',
    name: 'Rhythmic Pulse',
    shortName: 'Pulse',
    icon: '💓',
    description: 'Smooth rhythmic scaling pulse',
    badge: 'Loop',
    color: 'hover:border-purple-500/50 hover:bg-purple-500/10 text-purple-400',
    activeBg: 'bg-purple-500/20 border-purple-500 text-purple-300 font-semibold shadow-[0_0_12px_rgba(168,85,247,0.2)]',
    props: { behavior: 'pulse', behaviorSpeed: 1.0, behaviorIntensity: 1.0 }
  },
  {
    id: 'bounce',
    name: 'Bounce Animation',
    shortName: 'Bounce',
    icon: '🏀',
    description: 'Dynamic spring bouncing movement',
    badge: 'Loop',
    color: 'hover:border-amber-500/50 hover:bg-amber-500/10 text-amber-400',
    activeBg: 'bg-amber-500/20 border-amber-500 text-amber-300 font-semibold shadow-[0_0_12px_rgba(245,158,11,0.2)]',
    props: { behavior: 'bounce', behaviorSpeed: 1.0, behaviorIntensity: 1.0 }
  },
  {
    id: 'play-sound',
    name: 'On Tap Sound SFX',
    shortName: 'Tap Sound',
    icon: '🔊',
    description: 'Plays audio effect when tapped',
    badge: 'On Tap',
    color: 'hover:border-pink-500/50 hover:bg-pink-500/10 text-pink-400',
    activeBg: 'bg-pink-500/20 border-pink-500 text-pink-300 font-semibold shadow-[0_0_12px_rgba(236,72,153,0.2)]',
    props: { behavior: 'play-sound', interactionSoundUrl: '/sounds/ui/click_soft.wav', interactionSoundVolume: 0.5 }
  },
  {
    id: 'draggable',
    name: 'Draggable in AR',
    shortName: 'Draggable',
    icon: '🖐️',
    description: 'Drag & reposition freely in 3D AR space',
    badge: 'Touch',
    color: 'hover:border-cyan-500/50 hover:bg-cyan-500/10 text-cyan-400',
    activeBg: 'bg-cyan-500/20 border-cyan-500 text-cyan-300 font-semibold shadow-[0_0_12px_rgba(6,182,212,0.2)]',
    props: { behavior: 'draggable' }
  },
  {
    id: 'look-at-camera',
    name: 'Look At Camera',
    shortName: 'Billboard',
    icon: '👁️',
    description: 'Always billboard-faces the camera',
    badge: 'Orientation',
    color: 'hover:border-indigo-500/50 hover:bg-indigo-500/10 text-indigo-400',
    activeBg: 'bg-indigo-500/20 border-indigo-500 text-indigo-300 font-semibold shadow-[0_0_12px_rgba(99,102,241,0.2)]',
    props: { behavior: 'look-at-camera' }
  },
  {
    id: 'shake',
    name: 'Shake Vibration',
    shortName: 'Shake',
    icon: '📳',
    description: 'High-frequency tremor animation',
    badge: 'Loop',
    color: 'hover:border-red-500/50 hover:bg-red-500/10 text-red-400',
    activeBg: 'bg-red-500/20 border-red-500 text-red-300 font-semibold shadow-[0_0_12px_rgba(239,68,68,0.2)]',
    props: { behavior: 'shake', behaviorSpeed: 1.5, behaviorIntensity: 0.8 }
  },
  {
    id: 'orbit',
    name: 'Orbit Revolution',
    shortName: 'Orbit',
    icon: '🌍',
    description: 'Continuous circular orbit motion',
    badge: 'Loop',
    color: 'hover:border-teal-500/50 hover:bg-teal-500/10 text-teal-400',
    activeBg: 'bg-teal-500/20 border-teal-500 text-teal-300 font-semibold shadow-[0_0_12px_rgba(20,184,166,0.2)]',
    props: { behavior: 'orbit', behaviorSpeed: 1.0, behaviorIntensity: 1.0 }
  }
];

const SOUND_OPTIONS = [
  { value: '', label: 'No sound attached' },
  { value: '/sounds/cyber_click.wav', label: '🎵 Cyber Click' },
  { value: '/sounds/success_chime.wav', label: '✨ Success Chime' },
  { value: '/sounds/robot_beep.wav', label: '🤖 Robot Beep' },
  { value: '/sounds/forest_ambient.wav', label: '🌲 Forest Ambient' },
  
  // New UI/Feedback Sounds
  { value: '/sounds/ui/click_soft.wav', label: '🖱️ Soft Click' },
  { value: '/sounds/ui/click_hard.wav', label: '🖱️ Hard Click' },
  { value: '/sounds/ui/error_buzz.wav', label: '❌ Error Buzz' },
  { value: '/sounds/ui/success_bell.wav', label: '✅ Success Bell' },
  { value: '/sounds/ui/notification.wav', label: '💬 Notification' },
  { value: '/sounds/ui/pop.wav', label: '💥 Pop' },
  { value: '/sounds/ui/swoosh.wav', label: '💨 Swoosh' },
  { value: '/sounds/ui/whoosh.wav', label: '💨 Whoosh' },
  { value: '/sounds/ui/magic_wand.wav', label: '🪄 Magic Wand' },
  { value: '/sounds/ui/arcade_coin.wav', label: '🪙 Arcade Coin' },
  { value: '/sounds/ui/level_up.wav', label: '🆙 Level Up' },
  { value: '/sounds/ui/game_over.wav', label: '💀 Game Over' },

  // Ambient & Atmospheric
  { value: '/sounds/ambient/ocean_waves.wav', label: '🌊 Ocean Waves' },
  { value: '/sounds/ambient/rain_light.wav', label: '🌧️ Light Rain' },
  { value: '/sounds/ambient/thunder.wav', label: '⚡ Thunder' },
  { value: '/sounds/ambient/wind_howl.wav', label: '🌬️ Howling Wind' },
  { value: '/sounds/ambient/fire_crackle.wav', label: '🔥 Campfire' },
  { value: '/sounds/ambient/space_drone.wav', label: '🚀 Space Drone' },
  { value: '/sounds/ambient/city_traffic.wav', label: '🏙️ City Traffic' },

  // Object Sounds
  { value: '/sounds/objects/door_open.wav', label: '🚪 Door Open' },
  { value: '/sounds/objects/door_close.wav', label: '🚪 Door Close' },
  { value: '/sounds/objects/glass_break.wav', label: '🥛 Glass Break' },
  { value: '/sounds/objects/metal_clank.wav', label: '🔨 Metal Clank' },
  { value: '/sounds/objects/wood_thud.wav', label: '🪵 Wood Thud' },
  
  // Sci-fi & Magic
  { value: '/sounds/fx/laser_pew.wav', label: '🔫 Laser Pew' },
  { value: '/sounds/fx/teleport.wav', label: '✨ Teleport' },
  { value: '/sounds/fx/energy_hum.wav', label: '⚡ Energy Hum' },
  { value: '/sounds/fx/shield_up.wav', label: '🛡️ Shield Up' },
  
  // Instrument/Musical
  { value: '/sounds/music/piano_chord.wav', label: '🎹 Piano Chord' },
  { value: '/sounds/music/guitar_strum.wav', label: '🎸 Guitar Strum' },
  { value: '/sounds/music/drum_beat.wav', label: '🥁 Drum Beat' },
];

function VisualCheckbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode }) {
  return (
    <button 
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 cursor-pointer select-none group text-left outline-none border-none bg-transparent p-0"
    >
      <div 
        className={cn(
          "w-4 h-4 rounded border flex items-center justify-center transition-all duration-150 shrink-0",
          checked 
            ? "bg-blue-600 border-blue-500 text-white shadow-sm shadow-blue-500/10" 
            : "bg-black/40 border-[#333] group-hover:border-[#555] text-transparent"
        )}
      >
        <Check size={10} strokeWidth={3} className={cn("transition-transform duration-150 scale-0", checked && "scale-100")} />
      </div>
      {label && <span className="text-[10px] text-gray-300 font-medium select-none">{label}</span>}
    </button>
  );
}

function InspectorSection({ title, defaultOpen = true, isOpen, children, rightElement }: { title: React.ReactNode, defaultOpen?: boolean, isOpen?: boolean, children: React.ReactNode, rightElement?: React.ReactNode }) {
  const [open, setOpen] = useState(isOpen !== undefined ? isOpen : defaultOpen);
  
  useEffect(() => {
    if (isOpen !== undefined) {
      setOpen(isOpen);
    }
  }, [isOpen]);

  return (
    <details 
      className="group [&_summary::-webkit-details-marker]:hidden border-t border-[#222] pt-4 first:border-0 first:pt-0" 
      open={open}
      onToggle={(e: any) => {
        setOpen(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer list-none flex items-center justify-between select-none mb-3">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#888] uppercase tracking-wider">
          {title}
        </div>
        <div className="flex items-center gap-2">
          {rightElement}
          <ChevronDown className="w-3 h-3 text-[#555] transition-transform group-open:-rotate-180" />
        </div>
      </summary>
      <div className="flex flex-col gap-3 animate-in slide-in-from-top-1 fade-in duration-200">
        {children}
      </div>
    </details>
  );
}

const LIGHTING_PRESETS = {
  studio: {
    name: 'Studio',
    icon: Sparkles,
    ambientColor: '#ffffff',
    ambientIntensity: 0.6,
    directionalColor: '#ffffff',
    directionalIntensity: 1.2,
    directionalPosition: [10, 10, 5],
    description: 'Clean neutral white studio lights'
  },
  daylight: {
    name: 'Daylight',
    icon: Sun,
    ambientColor: '#e0f2fe',
    ambientIntensity: 0.5,
    directionalColor: '#fef08a',
    directionalIntensity: 1.5,
    directionalPosition: [8, 12, 8],
    description: 'Bright warm sunlight & cool sky fill'
  },
  sunset: {
    name: 'Sunset',
    icon: Sunset,
    ambientColor: '#312e81',
    ambientIntensity: 0.3,
    directionalColor: '#f97316',
    directionalIntensity: 2.0,
    directionalPosition: [12, 5, 4],
    description: 'Warm dramatic golden hour glow'
  }
} as const;

function isDescendant(potentialDescendantId: string, ancestorId: string, objects: Record<string, any>): boolean {
  let current = objects[potentialDescendantId];
  while (current) {
    if (current.parentId === ancestorId) return true;
    current = current.parentId ? objects[current.parentId] : null;
  }
  return false;
}

export function InspectorPanel({ width, onClose }: { width?: number; onClose?: () => void }) {
  const t = useTheme();
  const { 
    objects, 
    scenes,
    selectedObjectId, selectedObjectIds, 
    selectObject,
    updateObject, 
    removeObject, 
    addObject,
    ungroupObject,
    editingScriptObjectId, 
    setEditingScriptObjectId,
    gridSnapEnabled,
    gridSnapIncrement,
    rotationSnapEnabled,
    rotationSnapIncrement,
    setGridSnapEnabled,
    setGridSnapIncrement,
    setRotationSnapEnabled,
    setRotationSnapIncrement,
    hudDebugGridEnabled,
    setHudDebugGridEnabled,
    settings,
    updateSettings,
    duplicateSelection,
    alignSelectedObjects,
    distributeSelectedObjects,
    centerGroupPivot,
    activeStateId,
    setActiveStateId,
    copiedStates,
    copyObjectStates,
    pasteObjectStates,
    setIsAssetBrowserOpen,
    setReplaceTargetObjectId,
    addToast,
    liveInteractionsInDesign,
    setLiveInteractionsInDesign,
    transformSpace,
    setTransformSpace,
    lockedAxes,
    toggleLockAxis
  } = useEditorStore();

  const [activeFlyout, setActiveFlyout] = useState<'none' | 'lighting' | 'typography' | 'theme'>('none');

  const inspectorScrollKey = selectedObjectId ? `inspector_obj_${selectedObjectId}` : 'inspector_workspace';
  const mainInspectorScroll = useScrollMemory<HTMLDivElement>(inspectorScrollKey);
  const flyoutScroll = useScrollMemory<HTMLDivElement>(activeFlyout !== 'none' ? `inspector_flyout_${activeFlyout}` : null);

  // Close flyout on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeFlyout !== 'none') {
        setActiveFlyout('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeFlyout]);
  const linkAxes = useEditorStore((s) => s.uniformScaleLocked);
  const toggleUniformScaleLocked = useEditorStore((s) => s.toggleUniformScaleLocked);
  const setLinkAxes = (next: boolean) => useEditorStore.getState().setUniformScaleLocked(next);
  const selectionMetrics = useEditorStore((s) => s.selectionMetrics);
  const editorTheme = useEditorStore((s) => s.editorTheme);
  const [objectSubPanel, setObjectSubPanel] = useState<null | 'submesh' | 'material' | 'behavior' | 'animation' | 'interactions' | 'physics' | 'code'>(null);
  const [inspectorAsideEl, setInspectorAsideEl] = useState<HTMLElement | null>(null);
  const [flyoutBodyEl, setFlyoutBodyEl] = useState<HTMLDivElement | null>(null);
  const [showMarkerStudio, setShowMarkerStudio] = useState(false);

  useEffect(() => {
    setObjectSubPanel(null);
  }, [selectedObjectId]);

  const activeSubMeshPath = selectedObjectId ? objects[selectedObjectId]?.properties?.selectedSubObjectPath : undefined;
  useEffect(() => {
    if (activeSubMeshPath) {
      setActiveFlyout('none');
      setObjectSubPanel('submesh');
    }
  }, [activeSubMeshPath]);
  const [previewingPresetId, setPreviewingPresetId] = useState<string | null>(null);
  const [originalTextProps, setOriginalTextProps] = useState<any | null>(null);

  const [textStyles, setTextStyles] = useState<Array<{
    id: string;
    name: string;
    fontFamily: string;
    fontWeight: string;
    fontSize: number;
    letterSpacing: number;
  }>>(() => {
    const saved = localStorage.getItem('ar_forge_text_styles');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved text styles:', e);
      }
    }
    return [
      { id: 'style-header', name: 'Header Bold', fontFamily: 'sans-serif', fontWeight: 'bold', fontSize: 32, letterSpacing: 1 },
      { id: 'style-subheader', name: 'Subheader Medium', fontFamily: 'sans-serif', fontWeight: 'semibold', fontSize: 20, letterSpacing: 0.5 },
      { id: 'style-body', name: 'Body Regular', fontFamily: 'sans-serif', fontWeight: 'normal', fontSize: 14, letterSpacing: 0 },
      { id: 'style-caption', name: 'Caption Light', fontFamily: 'sans-serif', fontWeight: '300', fontSize: 12, letterSpacing: -0.2 }
    ];
  });

  useEffect(() => {
    localStorage.setItem('ar_forge_text_styles', JSON.stringify(textStyles));
  }, [textStyles]);

  const [newStyleName, setNewStyleName] = useState('New Custom Style');
  const [newFontFamily, setNewFontFamily] = useState('sans-serif');
  const [newFontWeight, setNewFontWeight] = useState('normal');
  const [newFontSize, setNewFontSize] = useState(24);
  const [newLetterSpacing, setNewLetterSpacing] = useState(0);
  const [checkedHudIds, setCheckedHudIds] = useState<Record<string, boolean>>({});

  const [materialTab, setMaterialTab] = useState<'presets' | 'base' | 'specular' | 'emissive' | 'transmission' | 'textures'>('presets');
  const [selectedMaterialCategory, setSelectedMaterialCategory] = useState<string>('All');
  const [fontSearch, setFontSearch] = useState('');
  const [isFontDropdownOpen, setIsFontDropdownOpen] = useState(false);
  const [expandedRules, setExpandedRules] = useState<Record<string, boolean>>({});
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [expandedActions, setExpandedActions] = useState<Record<string, boolean>>({});
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [isEventsSectionOpen, setIsEventsSectionOpen] = useState(false);
  useEffect(() => {
    setIsEventsSectionOpen(false);
  }, [selectedObjectId]);

  const toggleRuleExpansion = (ruleId: string) => {
    setExpandedRules(prev => ({
      ...prev,
      [ruleId]: prev[ruleId] === undefined ? false : !prev[ruleId]
    }));
  };

  const toggleActionExpansion = (actionId: string) => {
    setExpandedActions(prev => ({
      ...prev,
      [actionId]: prev[actionId] === undefined ? false : !prev[actionId]
    }));
  };

  const handleAddLightObject = (lightType: 'point' | 'spot' | 'directional') => {
    const id = Math.random().toString(36).substring(2, 9);
    const lightNames = {
      point: 'Point Light',
      spot: 'Spot Light',
      directional: 'Directional Light'
    };
    
    let parentId = selectedObjectId;
    if (!parentId) {
      const imageTarget = Object.values(objects).find(o => o.type === 'imageTarget');
      if (imageTarget) parentId = imageTarget.id;
    }

    const newObj = {
      id,
      name: `${lightNames[lightType]} ${Object.values(objects).filter(o => o.type === 'light').length + 1}`,
      type: 'light' as const,
      position: [0, 2, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
      visible: true,
      children: [],
      parentId: parentId || null,
      properties: {
        lightType,
        color: lightType === 'directional' ? '#ffffff' : '#ffedd5',
        intensity: lightType === 'directional' ? 2.0 : 3.0,
        distance: 12.0,
        decay: 1.5,
        angle: 0.78
      }
    };

    addObject(newObj, parentId || undefined);
    selectObject(id);
  };

  const handleAddState = () => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const states = obj.states || [];
    const newState = {
      id: Math.random().toString(36).substring(2, 9),
      name: `State ${states.length + 1}`,
      position: [...obj.position] as Vector3Data,
      rotation: [...obj.rotation] as Vector3Data,
      scale: [...obj.scale] as Vector3Data,
    };
    
    updateObject(selectedObjectId, {
      states: [...states, newState]
    });
    setActiveStateId(newState.id);
  };

  const handleUpdateState = (id: string, updates: any) => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const states = obj.states || [];
    const updated = states.map((s: any) => s.id === id ? { ...s, ...updates } : s);
    updateObject(selectedObjectId, {
      states: updated
    });
  };

  const handleRemoveState = (id: string) => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const states = obj.states || [];
    const updated = states.filter((s: any) => s.id !== id);
    updateObject(selectedObjectId, {
      states: updated
    });
    if (activeStateId === id) {
      setActiveStateId(null);
    }
  };

  const handleAddEvent = () => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const events = obj.events || [];
    const actionId = Math.random().toString(36).substring(2, 9);
    const newEvent = {
      id: Math.random().toString(36).substring(2, 9),
      name: 'New Event',
      trigger: 'onTap',
      actions: [{
        id: actionId,
        type: 'transition',
        transitionTargetStateId: '',
        transitionDuration: 1.0,
      }]
    };
    
    setIsEventsSectionOpen(true);
    setExpandedRules(prev => ({ ...prev, [newEvent.id]: true }));
    setExpandedActions(prev => ({ ...prev, [actionId]: true }));
    updateObject(selectedObjectId, {
      events: [...events, newEvent as any]
    });
  };

  const handleUpdateEvent = (id: string, updates: any) => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const events = obj.events || [];
    const updated = events.map((e: any) => e.id === id ? { ...e, ...updates } : e);
    updateObject(selectedObjectId, {
      events: updated
    });
  };

  const handleRemoveEvent = (id: string) => {
    if (!selectedObjectId || !objects[selectedObjectId]) return;
    const obj = objects[selectedObjectId];
    const events = obj.events || [];
    const updated = events.filter((e: any) => e.id !== id);
    updateObject(selectedObjectId, {
      events: updated
    });
  };

  const obj = selectedObjectId ? objects[selectedObjectId] : null;
  const parentObj = obj?.parentId ? objects[obj.parentId] : null;
  const isParentAutoLayout = parentObj && parentObj.type === 'hudCanvas' && ['row', 'column'].includes(parentObj.properties?.layoutMode || '');

  const activeStateObj = (activeStateId && activeStateId !== 'base' && obj?.states)
    ? obj.states.find((s: any) => s.id === activeStateId)
    : null;

  const currentPos = activeStateObj?.position || obj?.position || [0, 0, 0];
  const currentRot = activeStateObj?.rotation || obj?.rotation || [0, 0, 0];
  const currentScl = activeStateObj?.scale || obj?.scale || [1, 1, 1];
  const currentPvt = obj?.pivot || [0, 0, 0];

  const handleVectorChange = (prop: 'position' | 'rotation' | 'scale' | 'pivot', index: number, value: string | number) => {
    if (!obj) return;
    const numValue = typeof value === 'number' ? (isNaN(value) ? 0 : value) : (parseFloat(value) || 0);

    if (prop === 'pivot') {
      const v = [...(obj.pivot || [0, 0, 0])] as Vector3Data;
      v[index] = numValue;
      updateObject(obj.id, { pivot: v });
      return;
    }

    const calcNewVector = (currentVec: Vector3Data): Vector3Data => {
      const newVec = [...currentVec] as Vector3Data;
      if (prop === 'scale' && linkAxes) {
        const oldVal = currentVec[index];
        if (oldVal !== 0 && Math.abs(oldVal) > 0.0001) {
          const ratio = numValue / oldVal;
          newVec[0] = Number((currentVec[0] * ratio).toFixed(4));
          newVec[1] = Number((currentVec[1] * ratio).toFixed(4));
          newVec[2] = Number((currentVec[2] * ratio).toFixed(4));
        } else {
          newVec[0] = numValue;
          newVec[1] = numValue;
          newVec[2] = numValue;
        }
      } else {
        newVec[index] = numValue;
      }
      return newVec;
    };

    if (activeStateId && activeStateId !== 'base' && obj.states) {
      const currentStates = obj.states || [];
      const targetState = currentStates.find((s: any) => s.id === activeStateId);
      if (targetState) {
        const baseVec = targetState[prop] ? [...targetState[prop]] : [...obj[prop]];
        const newVec = calcNewVector(baseVec as Vector3Data);
        const updatedStates = currentStates.map((s: any) => s.id === activeStateId ? { ...s, [prop]: newVec } : s);
        updateObject(selectedObjectId!, { states: updatedStates });
        return;
      }
    }

    if (selectedObjectIds && selectedObjectIds.length > 0) {
      selectedObjectIds.forEach(id => {
        if (objects[id]) {
           const o = objects[id];
           const v = calcNewVector(o[prop] as Vector3Data);
           updateObject(id, { [prop]: v });
        }
      });
    } else {
      const newVec = calcNewVector(obj[prop] as Vector3Data);
      updateObject(selectedObjectId!, { [prop]: newVec });
    }
  };

  const handleResetTransform = () => {
    if (selectedObjectIds && selectedObjectIds.length > 0) {
      selectedObjectIds.forEach(id => {
        updateObject(id, {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1]
        });
      });
      addToast(`↺ Reset Transform for ${selectedObjectIds.length} object(s): Pos (0,0,0), Rot (0,0,0), Scale (1,1,1)`);
    } else if (obj) {
      updateObject(obj.id, {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1]
      });
      addToast(`↺ Reset Transform for ${obj.name || 'Object'}: Pos (0,0,0), Rot (0,0,0), Scale (1,1,1)`);
    }
  };

  const handlePropertyChange = (key: string, value: any) => {
    if (!obj) return;
    if (selectedObjectIds && selectedObjectIds.length > 0) {
      selectedObjectIds.forEach(id => {
        if (objects[id]) {
          updateObject(id, {
            properties: { ...objects[id].properties, [key]: value }
          });
        }
      });
    } else {
      updateObject(selectedObjectId!, {
        properties: { ...obj.properties, [key]: value }
      });
    }
  };

  const handleMultiplePropertiesChange = (updates: Record<string, any>) => {
    if (!obj) return;
    if (selectedObjectIds && selectedObjectIds.length > 0) {
      selectedObjectIds.forEach(id => {
        if (objects[id]) {
          updateObject(id, {
            properties: { ...objects[id].properties, ...updates }
          });
        }
      });
    } else {
      updateObject(selectedObjectId!, {
        properties: { ...obj.properties, ...updates }
      });
    }
  };

  const handleDelete = () => {
    if (selectedObjectIds && selectedObjectIds.length > 0) {
      selectedObjectIds.forEach(id => removeObject(id));
    } else if (selectedObjectId) {
      removeObject(selectedObjectId);
    }
  };

  const playPreviewSound = (url: string) => {
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.5;
    audio.play().catch(err => console.log('Audio playback preview failed', err));
  };

  const applyQuickInteraction = (presetId: string) => {
    if (!obj) return;
    const preset = QUICK_INTERACTIONS_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    
    // If this preset is already active, clicking it clears it back to static
    if (obj.properties.behavior === preset.props.behavior) {
      handleMultiplePropertiesChange({
        behavior: '',
        interactionSoundUrl: undefined,
        interactionSoundVolume: undefined,
      });
    } else {
      // Apply full preset atomically in a single state update
      const updates: Record<string, any> = { ...preset.props };
      if (preset.id === 'play-sound' && obj.properties.interactionSoundUrl) {
        updates.interactionSoundUrl = obj.properties.interactionSoundUrl;
        updates.interactionSoundVolume = obj.properties.interactionSoundVolume ?? 0.5;
      }
      handleMultiplePropertiesChange(updates);
    }
  };

  const addInteractiveTrait = (type: 'behavior' | 'sound') => {
    if (type === 'behavior') {
      applyQuickInteraction('spin');
    } else if (type === 'sound') {
      applyQuickInteraction('play-sound');
    }
  };

  const renderThemePanel = () => {
    // Presets definitions
    const THEME_PRESETS = [
      {
        name: 'Cosmic Slate',
        icon: '🌌',
        config: {
          themeFontFamily: 'Space Grotesk',
          themePrimaryColor: '#38bdf8',
          themeTextColor: '#ffffff',
          themeBackgroundColor: '#090d16',
          themeBorderColor: '#1e293b',
          themeGap: 12,
          themePadding: 16,
          themeBorderRadius: 12,
          themeBlur: 12
        }
      },
      {
        name: 'Tactical Orange',
        icon: '🛰️',
        config: {
          themeFontFamily: 'JetBrains Mono',
          themePrimaryColor: '#f97316',
          themeTextColor: '#f2f2f2',
          themeBackgroundColor: '#0c0a09',
          themeBorderColor: '#292524',
          themeGap: 8,
          themePadding: 14,
          themeBorderRadius: 4,
          themeBlur: 0
        }
      },
      {
        name: 'Calm Sage',
        icon: '🌿',
        config: {
          themeFontFamily: 'Inter',
          themePrimaryColor: '#10b981',
          themeTextColor: '#f4f3f2',
          themeBackgroundColor: '#1c1e1b',
          themeBorderColor: '#2f332d',
          themeGap: 16,
          themePadding: 20,
          themeBorderRadius: 16,
          themeBlur: 8
        }
      },
      {
        name: 'Cyberpunk Neon',
        icon: '🧬',
        config: {
          themeFontFamily: 'Fira Code',
          themePrimaryColor: '#ec4899',
          themeTextColor: '#ffffff',
          themeBackgroundColor: '#030008',
          themeBorderColor: '#3b0764',
          themeGap: 10,
          themePadding: 16,
          themeBorderRadius: 0,
          themeBlur: 16
        }
      }
    ];

    const applyPreset = (preset: typeof THEME_PRESETS[0]) => {
      updateSettings(preset.config);
      useEditorStore.getState().addToast(`Applied global theme preset "${preset.name}"!`);
    };

    return (
      <div className="p-4 flex flex-col gap-5 animate-in fade-in">
        <div>
          <h3 className="text-xs font-bold text-[#06b6d4] uppercase tracking-wider mb-1">Global 2D HUD Theme</h3>
          <p className="text-[10px] text-gray-400 leading-snug">
            Customize typography, color palettes, spacing, and borders globally. HUD objects fallback to these unless local overrides are set.
          </p>
        </div>

        {/* PRESETS */}
        <div className="flex flex-col gap-2">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Aesthetic Theme Presets</span>
          <div className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p)}
                className="flex items-center gap-2 p-2 rounded bg-[#1f1f1f] hover:bg-[#252525] border border-[#2d2d2d] hover:border-[#06b6d4]/50 text-left transition-all cursor-pointer group"
              >
                <span className="text-lg group-hover:scale-125 transition-transform">{p.icon}</span>
                <div className="flex flex-col min-w-0">
                  <span className="text-[10px] font-bold text-white truncate">{p.name}</span>
                  <span className="text-[8px] text-gray-500 truncate font-mono">{p.config.themeFontFamily}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* TYPOGRAPHY */}
        <div className="flex flex-col gap-3 border-t border-[#222] pt-3.5">
          <div className="flex items-center gap-1.5">
            <Type size={11} className="text-[#06b6d4]" />
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Typography Settings</span>
          </div>

          <div className="flex flex-col gap-1 bg-[#161616] p-2.5 rounded border border-[#222]">
            <label className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Global Font Family</label>
            <select
              value={settings.themeFontFamily || 'Inter'}
              onChange={(e) => updateSettings({ themeFontFamily: e.target.value })}
              className="bg-black/50 text-[10px] p-1.5 rounded border border-[#2a2a2a] text-white focus:border-[#06b6d4] outline-none mt-1 cursor-pointer font-medium w-full"
            >
              <option value="Inter">Inter (Clean Sans)</option>
              <option value="Space Grotesk">Space Grotesk (Tech-forward Display)</option>
              <option value="Outfit">Outfit (Geometric Minimalist)</option>
              <option value="Fira Code">Fira Code (Developer Mono)</option>
              <option value="JetBrains Mono">JetBrains Mono (Sleek Tactical)</option>
              <option value="Playfair Display">Playfair Display (Serif Editorial)</option>
            </select>
          </div>
        </div>

        {/* PALETTE */}
        <div className="flex flex-col gap-3 border-t border-[#222] pt-3.5">
          <div className="flex items-center gap-1.5">
            <Palette size={11} className="text-[#06b6d4]" />
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Color Palette</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Accent Color */}
            <div className="flex flex-col gap-1 bg-[#161616] p-2 rounded border border-[#222]">
              <label className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Accent Color</label>
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="color"
                  value={settings.themePrimaryColor || '#3b82f6'}
                  onChange={(e) => updateSettings({ themePrimaryColor: e.target.value })}
                  className="w-5 h-5 rounded border border-[#2a2a2a] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={settings.themePrimaryColor || '#3b82f6'}
                  onChange={(e) => updateSettings({ themePrimaryColor: e.target.value })}
                  className="bg-transparent text-[9px] text-white font-mono w-full focus:outline-none"
                />
              </div>
            </div>

            {/* Foreground Text */}
            <div className="flex flex-col gap-1 bg-[#161616] p-2 rounded border border-[#222]">
              <label className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Text Color</label>
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="color"
                  value={settings.themeTextColor || '#ffffff'}
                  onChange={(e) => updateSettings({ themeTextColor: e.target.value })}
                  className="w-5 h-5 rounded border border-[#2a2a2a] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={settings.themeTextColor || '#ffffff'}
                  onChange={(e) => updateSettings({ themeTextColor: e.target.value })}
                  className="bg-transparent text-[9px] text-white font-mono w-full focus:outline-none"
                />
              </div>
            </div>

            {/* Card Background */}
            <div className="flex flex-col gap-1 bg-[#161616] p-2 rounded border border-[#222]">
              <label className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Canvas Bg</label>
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="color"
                  value={settings.themeBackgroundColor || '#1c1917'}
                  onChange={(e) => updateSettings({ themeBackgroundColor: e.target.value })}
                  className="w-5 h-5 rounded border border-[#2a2a2a] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={settings.themeBackgroundColor || '#1c1917'}
                  onChange={(e) => updateSettings({ themeBackgroundColor: e.target.value })}
                  className="bg-transparent text-[9px] text-white font-mono w-full focus:outline-none"
                />
              </div>
            </div>

            {/* Screen Border */}
            <div className="flex flex-col gap-1 bg-[#161616] p-2 rounded border border-[#222]">
              <label className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Border Color</label>
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="color"
                  value={settings.themeBorderColor || '#2a2a2a'}
                  onChange={(e) => updateSettings({ themeBorderColor: e.target.value })}
                  className="w-5 h-5 rounded border border-[#2a2a2a] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={settings.themeBorderColor || '#2a2a2a'}
                  onChange={(e) => updateSettings({ themeBorderColor: e.target.value })}
                  className="bg-transparent text-[9px] text-white font-mono w-full focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* SPACING, BORDERS & SHADOW */}
        <div className="flex flex-col gap-3 border-t border-[#222] pt-3.5 pb-6">
          <div className="flex items-center gap-1.5">
            <LayoutGrid size={11} className="text-[#06b6d4]" />
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Spacing & Borders</span>
          </div>

          <div className="flex flex-col gap-3.5 bg-[#161616] p-3 rounded border border-[#222]">
            {/* Gap */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[8px] text-gray-400 font-bold uppercase tracking-wider">
                <span>Layout Gap</span>
                <span className="font-mono text-[#06b6d4]">{settings.themeGap !== undefined ? settings.themeGap : 8}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="64"
                value={settings.themeGap !== undefined ? settings.themeGap : 8}
                onChange={(e) => updateSettings({ themeGap: parseInt(e.target.value) })}
                className="w-full accent-[#06b6d4] bg-black/40 h-1 rounded cursor-pointer mt-1"
              />
            </div>

            {/* Padding */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[8px] text-gray-400 font-bold uppercase tracking-wider">
                <span>Layout Padding</span>
                <span className="font-mono text-[#06b6d4]">{settings.themePadding !== undefined ? settings.themePadding : 16}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="64"
                value={settings.themePadding !== undefined ? settings.themePadding : 16}
                onChange={(e) => updateSettings({ themePadding: parseInt(e.target.value) })}
                className="w-full accent-[#06b6d4] bg-black/40 h-1 rounded cursor-pointer mt-1"
              />
            </div>

            {/* Corner Radius */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[8px] text-gray-400 font-bold uppercase tracking-wider">
                <span>Corner Radius</span>
                <span className="font-mono text-[#06b6d4]">{settings.themeBorderRadius !== undefined ? settings.themeBorderRadius : 8}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="48"
                value={settings.themeBorderRadius !== undefined ? settings.themeBorderRadius : 8}
                onChange={(e) => updateSettings({ themeBorderRadius: parseInt(e.target.value) })}
                className="w-full accent-[#06b6d4] bg-[#06b6d4]/10 rounded cursor-pointer mt-1 h-1.5"
              />
            </div>

            {/* Backdrop Blur */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[8px] text-gray-400 font-bold uppercase tracking-wider">
                <span>Backdrop Blur</span>
                <span className="font-mono text-[#06b6d4]">{settings.themeBlur !== undefined ? settings.themeBlur : 4}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="24"
                value={settings.themeBlur !== undefined ? settings.themeBlur : 4}
                onChange={(e) => updateSettings({ themeBlur: parseInt(e.target.value) })}
                className="w-full accent-[#06b6d4] bg-black/40 h-1 rounded cursor-pointer mt-1"
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTypographyPanel = () => {
    // Find all 2D HUD text components in the active scene
    const textHUDComponents = Object.values(objects).filter(
      (o: any) => o.type === 'hudText'
    );

    const handleCreateStyle = () => {
      if (!newStyleName.trim()) return;
      const id = 'style-' + Math.random().toString(36).substring(2, 9);
      const newStyle = {
        id,
        name: newStyleName,
        fontFamily: newFontFamily,
        fontWeight: newFontWeight,
        fontSize: newFontSize,
        letterSpacing: newLetterSpacing
      };
      setTextStyles(prev => [...prev, newStyle]);
      setNewStyleName('New Custom Style');
    };

    const handleDeleteStyle = (id: string) => {
      setTextStyles(prev => prev.filter(s => s.id !== id));
    };

    const applyStyleToComponents = (style: typeof textStyles[0], targetIds: string[]) => {
      if (targetIds.length === 0) {
        addToast("Please select or check some 2D Text components first.");
        return;
      }

      // Batch update these components using updateObject
      targetIds.forEach(id => {
        const component = objects[id];
        if (component) {
          updateObject(id, {
            properties: {
              ...component.properties,
              fontFamily: style.fontFamily,
              fontWeight: style.fontWeight,
              fontSize: style.fontSize,
              letterSpacing: style.letterSpacing
            }
          });
        }
      });
    };

    // Gather currently selected text component IDs in the editor
    const selectedTextIds = (selectedObjectIds || []).concat(selectedObjectId ? [selectedObjectId] : [])
      .filter(id => objects[id]?.type === 'hudText');

    // Gather checked component IDs
    const checkedIds = Object.keys(checkedHudIds).filter(id => checkedHudIds[id] && objects[id]?.type === 'hudText');

    return (
      <div className="p-4 flex flex-col gap-5">
        {/* Intro */}
        <div className="bg-[#1A1A1A] p-3 rounded-lg border border-[#222]">
          <h3 className="text-[11px] font-bold text-white flex items-center gap-1.5 mb-1">
            <Type size={12} className="text-cyan-400" />
            Typography Studio
          </h3>
          <p className="text-[9px] text-[#888] leading-relaxed">
            Create, save, and batch-apply consistent typography styles (font-family, weight, size, letter-spacing) to multiple 2D HUD text components at once.
          </p>
        </div>

        {/* Existing / Saved Styles */}
        <div className="flex flex-col gap-2 bg-[#1A1A1A]/20 p-2.5 rounded-lg border border-[#222]/60">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Saved Text Styles</span>
          
          <div className="flex flex-col gap-2 mt-1">
            {textStyles.map((style) => (
              <div 
                key={style.id}
                className="bg-[#161616] p-2.5 rounded border border-[#262626] flex flex-col gap-2 hover:border-[#333] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[11px] font-semibold text-white">{style.name}</span>
                    <span className="text-[8px] text-gray-400 font-mono">
                      {style.fontFamily} • {style.fontWeight} • {style.fontSize}px • {style.letterSpacing}px
                    </span>
                  </div>
                  {/* Delete button if not default styles */}
                  {!['style-header', 'style-subheader', 'style-body', 'style-caption'].includes(style.id) && (
                    <button
                      onClick={() => handleDeleteStyle(style.id)}
                      className="text-[#666] hover:text-red-400 p-1 hover:bg-red-500/10 rounded transition-all cursor-pointer"
                      title="Delete Style"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>

                {/* Apply controls */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#222]">
                  <button
                    onClick={() => {
                      applyStyleToComponents(style, selectedTextIds);
                    }}
                    className="py-1 px-1.5 bg-[#222] hover:bg-[#2A2A2A] text-gray-300 hover:text-white rounded border border-[#2D2D30] transition-colors text-[9px] font-medium text-center flex items-center justify-center gap-1 cursor-pointer"
                    title={selectedTextIds.length > 0 ? `Apply to ${selectedTextIds.length} selected text components` : "Select text components in preview first"}
                  >
                    Apply Selected ({selectedTextIds.length})
                  </button>
                  <button
                    onClick={() => {
                      applyStyleToComponents(style, checkedIds);
                    }}
                    className="py-1 px-1.5 bg-cyan-950/20 hover:bg-cyan-900/30 border border-cyan-500/20 text-cyan-400 rounded transition-colors text-[9px] font-bold text-center flex items-center justify-center gap-1 cursor-pointer"
                    title={checkedIds.length > 0 ? `Apply to ${checkedIds.length} checked text components` : "Check some components below first"}
                  >
                    Apply Checked ({checkedIds.length})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2D Text components checklist */}
        <div className="flex flex-col gap-2 bg-[#1A1A1A]/20 p-2.5 rounded-lg border border-[#222]/60">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">HUD Text Elements</span>
            {textHUDComponents.length > 0 && (
              <div className="flex gap-1.5">
                <button
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    textHUDComponents.forEach(c => { next[c.id] = true; });
                    setCheckedHudIds(next);
                  }}
                  className="text-[8px] text-cyan-400 hover:underline cursor-pointer"
                >
                  All
                </button>
                <span className="text-[8px] text-[#444]">|</span>
                <button
                  onClick={() => setCheckedHudIds({})}
                  className="text-[8px] text-gray-400 hover:underline cursor-pointer"
                >
                  None
                </button>
              </div>
            )}
          </div>

          {textHUDComponents.length === 0 ? (
            <span className="text-[9px] text-[#666] italic py-1 text-center">No 2D HUD text components in the scene.</span>
          ) : (
            <div className="flex flex-col gap-1 max-h-[120px] overflow-y-auto mt-1 border border-[#222] bg-[#0A0A0A] rounded p-1.5">
              {textHUDComponents.map((comp) => {
                const isChecked = !!checkedHudIds[comp.id];
                const isSel = selectedTextIds.includes(comp.id);
                return (
                  <label 
                    key={comp.id}
                    className={`flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer text-[9px] transition-colors ${isSel ? 'border border-blue-500/30 bg-blue-500/5' : ''}`}
                  >
                    <div className="flex items-center gap-1.5 truncate mr-2">
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          setCheckedHudIds(prev => ({
                            ...prev,
                            [comp.id]: e.target.checked
                          }));
                        }}
                        className="rounded bg-[#111] border-[#333] text-cyan-500 focus:ring-cyan-500 cursor-pointer h-3 w-3"
                      />
                      <span className="font-medium text-gray-300 truncate">{comp.name}</span>
                    </div>
                    <span className="text-[8px] font-mono text-gray-600 shrink-0">
                      {comp.properties?.fontSize || 24}px
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Create Custom Style Form */}
        <div className="flex flex-col gap-3 bg-[#1A1A1A]/50 border border-[#222] p-3 rounded-lg">
          <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Create Custom Text Style</span>
          
          <div className="flex flex-col gap-1">
            <label className="text-[10px] text-[#666] font-medium">Style Name</label>
            <input 
              type="text"
              value={newStyleName}
              onChange={(e) => setNewStyleName(e.target.value)}
              className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
              placeholder="e.g. Elegant Display Header"
            />
          </div>

          <div className="flex gap-2">
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[10px] text-[#666] font-medium">Font Family</label>
              <select
                value={newFontFamily}
                onChange={(e) => setNewFontFamily(e.target.value)}
                className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
              >
                <option value="sans-serif">sans-serif (Inter)</option>
                <option value="serif">serif (Georgia)</option>
                <option value="monospace">monospace (Courier)</option>
                {FONT_LIBRARY.filter(f => f.url).map(f => (
                  <option key={f.name} value={f.name}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[10px] text-[#666] font-medium">Font Weight</label>
              <select
                value={newFontWeight}
                onChange={(e) => setNewFontWeight(e.target.value)}
                className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
              >
                <option value="normal">Normal</option>
                <option value="medium">Medium (500)</option>
                <option value="semibold">Semibold (600)</option>
                <option value="bold">Bold</option>
                <option value="100">Thin (100)</option>
                <option value="300">Light (300)</option>
                <option value="900">Heavy (900)</option>
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[10px] text-[#666] font-medium">Font Size: {newFontSize}px</label>
              <input 
                type="range"
                min="8"
                max="120"
                value={newFontSize}
                onChange={(e) => setNewFontSize(parseInt(e.target.value))}
                className="w-full h-1 bg-[#222] rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[10px] text-[#666] font-medium">Letter Spacing: {newLetterSpacing}px</label>
              <input 
                type="range"
                min="-5"
                max="20"
                step="0.5"
                value={newLetterSpacing}
                onChange={(e) => setNewLetterSpacing(parseFloat(e.target.value))}
                className="w-full h-1 bg-[#222] rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>
          </div>

          <button
            onClick={handleCreateStyle}
            disabled={!newStyleName.trim()}
            className="mt-1 py-2 bg-cyan-950/40 hover:bg-cyan-900/40 border border-cyan-500/30 hover:border-cyan-400 text-cyan-400 hover:text-cyan-200 disabled:opacity-50 disabled:cursor-not-allowed rounded transition-all text-[10px] font-bold text-center flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PlusCircle size={12} />
            Save Text Style Preset
          </button>
        </div>
      </div>
    );
  };

  const renderLightingPanel = () => {
    const ambientColor = settings.ambientColor || '#ffffff';
    const ambientIntensity = settings.ambientIntensity ?? 0.5;
    const directionalColor = settings.directionalColor || '#ffffff';
    const directionalIntensity = settings.directionalIntensity ?? 1.0;
    const shadowsEnabled = settings.shadowsEnabled ?? true;

    const dynamicLights = Object.values(objects).filter(o => o.type === 'light');

    return (
      <div className="p-4 flex flex-col gap-5">
        <div className="bg-[#1A1A1A] p-3 rounded-lg border border-[#222]">
          <h3 className="text-[11px] font-bold text-white flex items-center gap-1.5 mb-1">
            <Sparkles size={12} className="text-yellow-400 animate-pulse" />
            Lighting Studio
          </h3>
          <p className="text-[9px] text-[#888] leading-relaxed">
            Configure global ambient environment illumination, primary direct sunlight, and spawn dynamic 3D light objects with custom colors, distance limits, and intensities.
          </p>
        </div>

        <div className="flex flex-col gap-2 bg-[#1A1A1A]/20 p-2.5 rounded-lg border border-[#222]/60">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Atmosphere Presets</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(LIGHTING_PRESETS) as Array<keyof typeof LIGHTING_PRESETS>).map((key) => {
              const preset = LIGHTING_PRESETS[key];
              const IconComp = preset.icon;
              const isSelected = settings.lightingPreset === key || (
                settings.ambientColor === preset.ambientColor &&
                settings.ambientIntensity === preset.ambientIntensity &&
                settings.directionalColor === preset.directionalColor &&
                settings.directionalIntensity === preset.directionalIntensity
              );

              return (
                <button
                  key={key}
                  onClick={() => {
                    updateSettings({
                      lightingPreset: key,
                      ambientColor: preset.ambientColor,
                      ambientIntensity: preset.ambientIntensity,
                      directionalColor: preset.directionalColor,
                      directionalIntensity: preset.directionalIntensity,
                      directionalPosition: preset.directionalPosition as unknown as [number, number, number],
                    });
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center p-2 rounded-lg border transition-all cursor-pointer text-center group",
                    isSelected 
                      ? "bg-blue-600/10 border-blue-500 text-blue-400 font-bold" 
                      : "bg-[#111] border-[#222] text-gray-400 hover:bg-[#222] hover:text-white"
                  )}
                  title={preset.description}
                >
                  <IconComp size={15} className={cn(
                    "mb-1 group-hover:scale-110 transition-transform duration-100",
                    isSelected ? "text-blue-400" : "text-gray-400 group-hover:text-white"
                  )} />
                  <span className="text-[9px] font-semibold leading-none">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Add Dynamic Light</span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => handleAddLightObject('point')}
              className="flex flex-col items-center justify-center py-2 px-1 bg-[#1A1A1A] hover:bg-[#222] hover:border-yellow-500/40 border border-[#262626] rounded-lg transition-all group cursor-pointer"
              title="Add a dynamic point light casting glow in all directions"
            >
              <Lightbulb size={14} className="text-yellow-400 group-hover:scale-110 transition-transform duration-100" />
              <span className="text-[8px] font-bold text-gray-400 group-hover:text-white mt-1">Point Light</span>
            </button>

            <button
              onClick={() => handleAddLightObject('spot')}
              className="flex flex-col items-center justify-center py-2 px-1 bg-[#1A1A1A] hover:bg-[#222] hover:border-blue-500/40 border border-[#262626] rounded-lg transition-all group cursor-pointer"
              title="Add a spotlight casting focused light cones"
            >
              <Zap size={14} className="text-blue-400 group-hover:scale-110 transition-transform duration-100" />
              <span className="text-[8px] font-bold text-gray-400 group-hover:text-white mt-1">Spot Light</span>
            </button>

            <button
              onClick={() => handleAddLightObject('directional')}
              className="flex flex-col items-center justify-center py-2 px-1 bg-[#1A1A1A] hover:bg-[#222] hover:border-amber-500/40 border border-[#262626] rounded-lg transition-all group cursor-pointer"
              title="Add directional parallel key light sources"
            >
              <Sun size={14} className="text-amber-400 group-hover:scale-110 transition-transform duration-100" />
              <span className="text-[8px] font-bold text-gray-400 group-hover:text-white mt-1">Sun Light</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3.5 border-t border-[#222] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles size={11} className="text-blue-400 animate-pulse" />
              HDR Environment Reflections
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] text-[#666] font-semibold font-mono">ENABLE</span>
              <input 
                type="checkbox" 
                checked={settings.hdrEnvironmentEnabled ?? false}
                onChange={(e) => updateSettings({ hdrEnvironmentEnabled: e.target.checked })}
                className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
              />
            </div>
          </div>

          {(settings.hdrEnvironmentEnabled ?? false) && (
            <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-gray-300">Environment Source</span>
                <div className="flex rounded overflow-hidden border border-[#2A2A2A] bg-black">
                  <button
                    onClick={() => updateSettings({ hdrEnvironmentType: 'preset' })}
                    className={cn(
                      "px-2 py-0.5 text-[8px] font-bold uppercase transition-colors cursor-pointer",
                      settings.hdrEnvironmentType !== 'custom'
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-white"
                    )}
                  >
                    Presets
                  </button>
                  <button
                    onClick={() => updateSettings({ hdrEnvironmentType: 'custom' })}
                    className={cn(
                      "px-2 py-0.5 text-[8px] font-bold uppercase transition-colors cursor-pointer",
                      settings.hdrEnvironmentType === 'custom'
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-white"
                    )}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {settings.hdrEnvironmentType !== 'custom' ? (
                <div className="flex flex-col gap-1">
                  <label className="text-[8px] text-[#666] font-semibold uppercase tracking-wider">Reflection Studio Preset</label>
                  <select
                    value={settings.hdrPreset || 'studio'}
                    onChange={(e) => updateSettings({ hdrPreset: e.target.value as any })}
                    className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-blue-500 outline-none"
                  >
                    <option value="studio">Studio Light (Royal Esplanade)</option>
                    <option value="apartment">Apartment (High Contrast Interior)</option>
                    <option value="lobby">Lobby (Soft Indoor Reflections)</option>
                    <option value="city">City Plaza (Dusk Urban Sky)</option>
                    <option value="forest">Forest (Organic Leaves Filter)</option>
                    <option value="sunset">Sunset (Warm Golden Sky)</option>
                    <option value="warehouse">Warehouse (Industrial Lighting)</option>
                    <option value="park">Park (Natural Daylight Reflections)</option>
                  </select>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <label className="text-[8px] text-[#666] font-semibold uppercase tracking-wider">Custom .hdr Reflection File</label>
                  <MediaAssetPicker
                    type="image"
                    accept=".hdr"
                    value={settings.hdrEnvironmentUrl || ''}
                    onChange={(url) => updateSettings({ hdrEnvironmentUrl: url })}
                    placeholder="Upload or paste custom .hdr URL..."
                  />
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] border-t border-[#222]/40 pt-2 mt-0.5">
                <span className="text-[#666]">Draw HDR Map as Sky Background</span>
                <input 
                  type="checkbox" 
                  checked={settings.hdrBackgroundEnabled ?? false}
                  onChange={(e) => updateSettings({ hdrBackgroundEnabled: e.target.checked })}
                  className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3.5 border-t border-[#222] pt-4">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Global Atmosphere</span>
          
          <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-300">Ambient Color</span>
              <span className="text-[8px] px-1.5 py-0.5 bg-yellow-500/10 text-yellow-400 rounded-full uppercase font-bold tracking-wider">Global</span>
            </div>
            <div className="flex items-center gap-2">
              <input 
                type="color" 
                value={ambientColor}
                onChange={(e) => updateSettings({ ambientColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
              />
              <input 
                type="text" 
                value={ambientColor}
                onChange={(e) => updateSettings({ ambientColor: e.target.value })}
                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#666]">Ambient Intensity</span>
                <span className="text-yellow-400 font-mono">{ambientIntensity.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="4.0" 
                step="0.05" 
                value={ambientIntensity} 
                onChange={(e) => updateSettings({ ambientIntensity: parseFloat(e.target.value) })}
                className="accent-yellow-500 w-full h-1 cursor-pointer"
              />
            </div>
          </div>

          <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-300">Direct Key Sunlight</span>
              <span className="text-[8px] px-1.5 py-0.5 bg-blue-500/10 text-blue-400 rounded-full uppercase font-bold tracking-wider">Global</span>
            </div>
            <div className="flex items-center gap-2">
              <input 
                type="color" 
                value={directionalColor}
                onChange={(e) => updateSettings({ directionalColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
              />
              <input 
                type="text" 
                value={directionalColor}
                onChange={(e) => updateSettings({ directionalColor: e.target.value })}
                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#666]">Sunlight Intensity</span>
                <span className="text-blue-400 font-mono">{directionalIntensity.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="4.0" 
                step="0.05" 
                value={directionalIntensity} 
                onChange={(e) => updateSettings({ directionalIntensity: parseFloat(e.target.value) })}
                className="accent-blue-500 w-full h-1 cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] border-t border-black/20 pt-2">
              <span className="text-[#666]">Render Shadow Maps</span>
              <input 
                type="checkbox" 
                checked={shadowsEnabled}
                onChange={(e) => updateSettings({ shadowsEnabled: e.target.checked })}
                className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
              />
            </div>
          </div>

          {/* Shadow settings panel */}
          <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-300 flex items-center gap-1.5">
                <Moon size={11} className="text-blue-400" />
                Shadow Tuning Panel
              </span>
              <span className="text-[8px] px-1.5 py-0.5 bg-blue-500/10 text-blue-400 rounded-full uppercase font-bold tracking-wider font-mono">Precision</span>
            </div>

            <div className="flex items-center justify-between text-[10px] border-b border-black/10 pb-2">
              <span className="text-[#666]">Caster Enabled</span>
              <input 
                type="checkbox" 
                checked={shadowsEnabled}
                onChange={(e) => updateSettings({ shadowsEnabled: e.target.checked })}
                className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
              />
            </div>

            {shadowsEnabled && (
              <div className="flex flex-col gap-3 mt-1">
                {/* Shadow Intensity */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Opacity / Intensity</span>
                    <span className="text-blue-400 font-mono">{(settings.shadowIntensity ?? 0.6).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="1.0" 
                    step="0.05" 
                    value={settings.shadowIntensity ?? 0.6} 
                    onChange={(e) => updateSettings({ shadowIntensity: parseFloat(e.target.value) })}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Shadow Softness */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Softness (Blur radius)</span>
                    <span className="text-blue-400 font-mono">{(settings.shadowSoftness ?? 3.0).toFixed(1)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="10.0" 
                    step="0.5" 
                    value={settings.shadowSoftness ?? 3.0} 
                    onChange={(e) => updateSettings({ shadowSoftness: parseFloat(e.target.value) })}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Shadow Map Resolution */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[9px] text-[#666] font-medium">Map Map Size</label>
                  <select
                    value={settings.shadowResolution ?? 1024}
                    onChange={(e) => updateSettings({ shadowResolution: parseInt(e.target.value) })}
                    className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-blue-500 font-mono outline-none"
                  >
                    <option value="512">512 px (Low - Fast)</option>
                    <option value="1024">1024 px (Balanced)</option>
                    <option value="2048">2048 px (High - Sharp)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-300">Ambient Soundtrack</span>
              <span className="text-[8px] px-1.5 py-0.5 bg-green-500/10 text-green-400 rounded-full uppercase font-bold tracking-wider">Audio</span>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[9px] text-[#666]">Sound URL (MP3/WAV)</label>
              <input 
                type="text" 
                placeholder="https://.../ambient.mp3"
                value={settings.ambientSoundUrl || ''}
                onChange={(e) => updateSettings({ ambientSoundUrl: e.target.value })}
                className="bg-[#0A0A0A] text-[10px] p-2 rounded border border-[#222] outline-none font-mono text-white focus:border-green-500"
              />
            </div>
          </div>

          {/* Post-Processing Bloom Effects */}
          <div className="bg-[#1A1A1A]/40 border border-[#222] p-3 rounded-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-300 flex items-center gap-1.5">
                <Sparkles size={11} className="text-purple-400 animate-pulse" />
                Post-Processing Bloom (Glow)
              </span>
              <span className="text-[8px] px-1.5 py-0.5 bg-purple-500/10 text-purple-400 rounded-full uppercase font-bold tracking-wider">Effects</span>
            </div>

            <p className="text-[8px] text-gray-500 leading-normal">
              Applies a post-processing bloom filter to the scene, causing emissive materials and light sources to radiate a cinematic volumetric glow.
            </p>

            <div className="flex items-center justify-between text-[10px] border-b border-black/10 pb-2">
              <span className="text-[#666]">Enable Bloom Effect</span>
              <input 
                type="checkbox" 
                checked={settings.bloomEnabled ?? false}
                onChange={(e) => updateSettings({ bloomEnabled: e.target.checked })}
                className="accent-purple-500 cursor-pointer w-3.5 h-3.5"
              />
            </div>

            {(settings.bloomEnabled ?? false) && (
              <div className="flex flex-col gap-3.5 mt-1">
                {/* Intensity Slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Glow Intensity</span>
                    <span className="text-purple-400 font-mono">{(settings.bloomIntensity ?? 1.2).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.1" 
                    max="3.0" 
                    step="0.05" 
                    value={settings.bloomIntensity ?? 1.2} 
                    onChange={(e) => updateSettings({ bloomIntensity: parseFloat(e.target.value) })}
                    className="accent-purple-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Radius Slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Glow Radius (Spread)</span>
                    <span className="text-purple-400 font-mono">{(settings.bloomRadius ?? 0.5).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="2.0" 
                    step="0.05" 
                    value={settings.bloomRadius ?? 0.5} 
                    onChange={(e) => updateSettings({ bloomRadius: parseFloat(e.target.value) })}
                    className="accent-purple-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Threshold Slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Luminance Threshold</span>
                    <span className="text-purple-400 font-mono">{(settings.bloomThreshold ?? 0.5).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="1.0" 
                    step="0.05" 
                    value={settings.bloomThreshold ?? 0.5} 
                    onChange={(e) => updateSettings({ bloomThreshold: parseFloat(e.target.value) })}
                    className="accent-purple-500 w-full h-1 cursor-pointer"
                  />
                  <p className="text-[7.5px] text-gray-600 mt-0.5 leading-relaxed">
                    Lower threshold makes more parts of the scene glow; higher threshold restricts glow only to bright lights/emissives.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 border-t border-[#222] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Active Scene Lights</span>
            <span className="text-[9px] font-mono text-gray-400">{dynamicLights.length} in scene</span>
          </div>

          {dynamicLights.length === 0 ? (
            <div className="text-center py-6 border border-dashed border-[#222] rounded-lg bg-[#111]/30">
              <Lightbulb size={18} className="text-[#333] mx-auto mb-1.5" />
              <p className="text-[9px] text-[#555] max-w-[180px] mx-auto leading-relaxed">
                No custom light objects placed yet. Tap any button above to light up your scene!
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {dynamicLights.map(light => {
                const lightType = light.properties.lightType || 'point';
                const lColor = light.properties.color || '#ffedd5';
                const lIntensity = light.properties.intensity ?? 3.0;
                const lDistance = light.properties.distance ?? 12.0;
                const lAngle = light.properties.angle ?? Math.PI / 4;

                const isLightSelected = selectedObjectId === light.id;

                return (
                  <div 
                    key={light.id} 
                    className={cn(
                      "bg-[#1A1A1A]/60 border rounded-lg p-3 flex flex-col gap-2.5 transition-all",
                      isLightSelected ? "border-blue-500/50 bg-[#1A1A1A]" : "border-[#222]"
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-black/10 pb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button 
                          onClick={() => selectObject(light.id)}
                          className={cn(
                            "text-[10px] font-bold hover:text-white text-left transition-colors truncate block max-w-[100px]",
                            isLightSelected ? "text-blue-400" : "text-gray-300"
                          )}
                        >
                          {light.name}
                        </button>
                        <span className="text-[8px] px-1 bg-black/40 text-gray-500 rounded font-mono capitalize">
                          {lightType}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => selectObject(isLightSelected ? null : light.id)}
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider transition-colors",
                            isLightSelected ? "bg-blue-500/20 text-blue-400" : "text-gray-500 hover:text-white hover:bg-black/40"
                          )}
                        >
                          Focus
                        </button>
                        <button
                          onClick={() => removeObject(light.id)}
                          className="p-1 rounded text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-[8px] text-[#666] font-medium uppercase tracking-wider">Illumination Color</label>
                        <div className="flex items-center gap-1.5">
                          <input 
                            type="color" 
                            value={lColor}
                            onChange={(e) => updateObject(light.id, {
                              properties: { ...light.properties, color: e.target.value }
                            })}
                            className="w-6 h-6 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
                          />
                          <input 
                            type="text" 
                            value={lColor}
                            onChange={(e) => updateObject(light.id, {
                              properties: { ...light.properties, color: e.target.value }
                            })}
                            className="bg-[#0A0A0A] text-[9px] p-1 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[9px]">
                          <span className="text-[#666]">Luminous Intensity</span>
                          <span className="text-yellow-400 font-mono">{lIntensity.toFixed(1)} lm</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="10" 
                          step="0.1" 
                          value={lIntensity} 
                          onChange={(e) => updateObject(light.id, {
                            properties: { ...light.properties, intensity: parseFloat(e.target.value) }
                          })}
                          className="accent-yellow-500 w-full h-1 cursor-pointer"
                        />
                      </div>

                      {lightType !== 'directional' && (
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[9px]">
                            <span className="text-[#666]">Max Range Distance</span>
                            <span className="text-gray-400 font-mono">{lDistance.toFixed(1)}m</span>
                          </div>
                          <input 
                            type="range" 
                            min="1" 
                            max="30" 
                            step="0.5" 
                            value={lDistance} 
                            onChange={(e) => updateObject(light.id, {
                              properties: { ...light.properties, distance: parseFloat(e.target.value) }
                            })}
                            className="accent-blue-500 w-full h-1 cursor-pointer"
                          />
                        </div>
                      )}

                      {lightType === 'spot' && (
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[9px]">
                            <span className="text-[#666]">Beam Spread Angle</span>
                            <span className="text-gray-400 font-mono">{Math.round((lAngle * 180) / Math.PI)}°</span>
                          </div>
                          <input 
                            type="range" 
                            min="0.1" 
                            max="1.5" 
                            step="0.05" 
                            value={lAngle} 
                            onChange={(e) => updateObject(light.id, {
                              properties: { ...light.properties, angle: parseFloat(e.target.value) }
                            })}
                            className="accent-blue-500 w-full h-1 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside 
      ref={setInspectorAsideEl}
      data-inspector-sidebar="true"
      style={{ width: width ? `${width}px` : '100%' }}
      className={cn(
        "border-l flex flex-col shrink-0 relative z-[45] transition-colors duration-200 h-full w-full",
        t.bgPanel,
        t.border
      )}
    >
      {/* Floating Fly-Out Panel for Lighting, Typography, and HUD Theme Studios */}
      <FloatingInspectorFlyout
        open={activeFlyout !== 'none'}
        onClose={() => setActiveFlyout('none')}
        anchorEl={inspectorAsideEl}
        width={370}
        title={activeFlyout === 'lighting' ? 'Lighting Studio' : activeFlyout === 'typography' ? 'Typography Studio' : 'HUD Theme Studio'}
        subtitle={activeFlyout === 'lighting' ? 'Atmosphere, sun angle, shadows & lights' : activeFlyout === 'typography' ? 'Curated font pairings, scales & styling' : 'Aesthetic presets & color systems'}
        icon={
          activeFlyout === 'lighting' ? <Lightbulb size={14} className="text-yellow-400" />
            : activeFlyout === 'typography' ? <Type size={14} className="text-cyan-400" />
              : <Palette size={14} className="text-purple-400" />
        }
        testId="inspector"
      >
        <div ref={flyoutScroll.ref} onScroll={flyoutScroll.onScroll}>
          {activeFlyout === 'lighting' && renderLightingPanel()}
          {activeFlyout === 'typography' && renderTypographyPanel()}
          {activeFlyout === 'theme' && renderThemePanel()}
        </div>
      </FloatingInspectorFlyout>

      {/* Inspector Panel Top Header */}
      <div className={cn("px-3 py-2.5 border-b shrink-0 flex items-center justify-between gap-2 transition-colors duration-200", t.bgPanelHeader, t.border)}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Sliders size={11} />
          </div>
          <div className="truncate">
            <h3 className="text-[11px] font-bold text-white uppercase tracking-wider truncate">
              {obj ? obj.name : 'Scene Workspace'}
            </h3>
            <span className="text-[9px] text-gray-500 font-mono">
              {obj ? `${obj.type} properties` : 'Global configuration'}
            </span>
          </div>
        </div>

        {/* Context-Aware Flyout Triggers */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Typography Studio Trigger (Only shown on text/UI objects or global) */}
          {(isTextOrUIObject(obj?.type) || !obj) && (
            <button
              onClick={() => {
                setObjectSubPanel(null);
                setActiveFlyout(f => f === 'typography' ? 'none' : 'typography');
              }}
              className={cn(
                "px-2 py-1 text-[10px] font-semibold rounded border flex items-center gap-1 transition-all cursor-pointer",
                activeFlyout === 'typography'
                  ? "bg-cyan-500/20 border-cyan-500 text-cyan-400 font-bold shadow-sm"
                  : "bg-[#18181B] border-[#2A2A2E] text-gray-400 hover:text-white hover:border-[#444]"
              )}
              title="Open Typography Studio Flyout"
            >
              <Type size={11} className={activeFlyout === 'typography' ? "text-cyan-400" : "text-gray-400"} />
              <span className="hidden sm:inline">Type</span>
            </button>
          )}

          {/* Lighting Studio Trigger (Only shown on light objects or global) */}
          {(isLightObject(obj?.type) || !obj) && (
            <button
              onClick={() => {
                setObjectSubPanel(null);
                setActiveFlyout(f => f === 'lighting' ? 'none' : 'lighting');
              }}
              className={cn(
                "px-2 py-1 text-[10px] font-semibold rounded border flex items-center gap-1 transition-all cursor-pointer",
                activeFlyout === 'lighting'
                  ? "bg-yellow-500/20 border-yellow-500 text-yellow-400 font-bold shadow-sm"
                  : "bg-[#18181B] border-[#2A2A2E] text-gray-400 hover:text-white hover:border-[#444]"
              )}
              title="Open Lighting Studio Flyout"
            >
              <Lightbulb size={11} className={activeFlyout === 'lighting' ? "text-yellow-400" : "text-gray-400"} />
              <span className="hidden sm:inline">Light</span>
            </button>
          )}

          {/* Theme Studio Trigger (Only shown on HUD/UI objects or global) */}
          {(isThemeRelevantObject(obj?.type) || !obj) && (
            <button
              onClick={() => {
                setObjectSubPanel(null);
                setActiveFlyout(f => f === 'theme' ? 'none' : 'theme');
              }}
              className={cn(
                "px-2 py-1 text-[10px] font-semibold rounded border flex items-center gap-1 transition-all cursor-pointer",
                activeFlyout === 'theme'
                  ? "bg-purple-500/20 border-purple-500 text-purple-400 font-bold shadow-sm"
                  : "bg-[#18181B] border-[#2A2A2E] text-gray-400 hover:text-white hover:border-[#444]"
              )}
              title="Open HUD Theme Studio Flyout"
            >
              <Palette size={11} className={activeFlyout === 'theme' ? "text-purple-400" : "text-gray-400"} />
              <span className="hidden sm:inline">Theme</span>
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer ml-0.5"
              title="Close panel"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div 
        ref={mainInspectorScroll.ref}
        onScroll={mainInspectorScroll.onScroll}
        className="flex-1 overflow-y-auto"
      >
        {!selectedObjectId || !objects[selectedObjectId] ? (
            <ScenePropertiesPanel
              anchorEl={inspectorAsideEl}
              onFlyoutOpenChange={(open) => {
                if (open) setActiveFlyout('none');
              }}
              trackingControls={
                <div className="flex flex-col gap-2.5">
                  {/* Target Mode Capacity for Image Tracking */}
                  {(settings.trackingMode || 'image') === 'image' && (
                    <div className="flex flex-col gap-1.5 bg-[#141418] p-2.5 rounded-lg border border-[#222]">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="font-bold text-gray-300 uppercase tracking-wider">Image Target Mode</span>
                        <span className="font-mono text-blue-400">
                          {(settings.targetMode || 'single') === 'single' ? 'Single Target (1/1)' : 'Multi-Target'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 mt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings({ targetMode: 'single' });
                            useEditorStore.getState().addToast("Set Image Target Mode to Single Target");
                          }}
                          className={cn(
                            "py-1.5 px-2 rounded text-[10px] font-bold transition-all border flex items-center justify-center gap-1 cursor-pointer",
                            (settings.targetMode || 'single') === 'single'
                              ? "bg-blue-600/20 border-blue-500/40 text-blue-300"
                              : "bg-[#1C1C20] border-[#2A2A30] text-gray-400 hover:text-white"
                          )}
                        >
                          <Lock size={10} />
                          <span>Single Target</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            updateSettings({ targetMode: 'multi' });
                            useEditorStore.getState().addToast("Enabled Multi-Target Image Mode. You can now add image targets.");
                          }}
                          className={cn(
                            "py-1.5 px-2 rounded text-[10px] font-bold transition-all border flex items-center justify-center gap-1 cursor-pointer",
                            settings.targetMode === 'multi'
                              ? "bg-blue-600/20 border-blue-500/40 text-blue-300"
                              : "bg-[#1C1C20] border-[#2A2A30] text-gray-400 hover:text-white"
                          )}
                        >
                          <Layers size={10} />
                          <span>Multi-Target</span>
                        </button>
                      </div>
                      <p className="text-[8px] text-gray-500 mt-0.5 leading-tight">
                        {(settings.targetMode || 'single') === 'single'
                          ? "Single target mode limits target count to 1. Change to Multi-Target to enable adding image targets."
                          : "Multi-Target mode is active. You can add image targets in the scene hierarchy."}
                      </p>
                    </div>
                  )}

                  {(settings.trackingMode || 'image') === 'image' && (
                    <MindARFilterControls />
                  )}

                  {settings.trackingMode === 'face' && (
                    <FaceStudioInspectorSection />
                  )}

                  {settings.trackingMode === 'surface' && (
                    <div className="flex flex-col gap-2.5 bg-[#141418] p-2.5 rounded-lg border border-emerald-500/20">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                          <Scan size={12} />
                          Surface Environment Tracking
                        </span>
                        <span className="font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                          WebXR Hit-Test
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] text-[#888] font-medium">Surface Plane Orientation</label>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'horizontal', label: 'Horizontal' },
                            { id: 'vertical', label: 'Vertical' },
                            { id: 'any', label: 'Any Plane' }
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => updateSettings({ surfaceOrientation: item.id as any })}
                              className={cn(
                                "py-1 px-1.5 rounded text-[9px] font-bold transition-all border text-center cursor-pointer",
                                (settings.surfaceOrientation || 'horizontal') === item.id
                                  ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                                  : "bg-[#1C1C20] border-[#2A2A30] text-gray-400 hover:text-white"
                              )}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] text-[#888] font-medium">Placement Trigger</label>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'tap', label: 'Tap Screen' },
                            { id: 'reticle', label: 'Reticle Aim' },
                            { id: 'instant', label: 'Auto Instant' }
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => updateSettings({ surfacePlacementMethod: item.id as any })}
                              className={cn(
                                "py-1 px-1.5 rounded text-[9px] font-bold transition-all border text-center cursor-pointer",
                                (settings.surfacePlacementMethod || 'tap') === item.id
                                  ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                                  : "bg-[#1C1C20] border-[#2A2A30] text-gray-400 hover:text-white"
                              )}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] text-[#888] font-medium">Reticle Cursor Design</label>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'modern_ring', label: 'Laser Ring' },
                            { id: 'cyber_bracket', label: 'Cyber Box' },
                            { id: 'minimal_dot', label: 'Minimal Dot' }
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => updateSettings({ surfaceReticleStyle: item.id as any })}
                              className={cn(
                                "py-1 px-1.5 rounded text-[9px] font-bold transition-all border text-center cursor-pointer",
                                (settings.surfaceReticleStyle || 'modern_ring') === item.id
                                  ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                                  : "bg-[#1C1C20] border-[#2A2A30] text-gray-400 hover:text-white"
                              )}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-[#222]">
                        <span className="text-[9px] text-gray-300">Show Surface Plane Metric Grid</span>
                        <button
                          type="button"
                          onClick={() => updateSettings({ surfaceShowGrid: !(settings.surfaceShowGrid ?? true) })}
                          className={cn(
                            "w-8 h-4 rounded-full transition-colors relative cursor-pointer",
                            (settings.surfaceShowGrid ?? true) ? "bg-emerald-600" : "bg-gray-700"
                          )}
                        >
                          <div className={cn(
                            "w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform",
                            (settings.surfaceShowGrid ?? true) ? "left-4.5" : "left-0.5"
                          )} />
                        </button>
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[9px]">
                          <span className="text-gray-400">Surface Grid Dimensions</span>
                          <span className="text-emerald-400 font-mono">{(settings.surfaceGridSize || 2).toFixed(1)}m x {(settings.surfaceGridSize || 2).toFixed(1)}m</span>
                        </div>
                        <input
                          type="range"
                          min="0.5"
                          max="8"
                          step="0.5"
                          value={settings.surfaceGridSize || 2}
                          onChange={(e) => updateSettings({ surfaceGridSize: parseFloat(e.target.value) })}
                          className="accent-emerald-500 w-full h-1 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              }
            />
          ) : (
            <>
              <div className={cn("p-2.5 border-b flex items-center justify-between shrink-0", editorTheme === 'light' ? 'border-black/10 bg-zinc-100' : 'border-white/[0.08] bg-[#16161b]')}>
                <span className={cn("text-[10px] uppercase tracking-widest font-bold truncate", editorTheme === 'light' ? 'text-zinc-600' : 'text-zinc-400')}>
                  {obj!.name || 'Object Inspector'}
                </span>
                {obj!.type !== 'imageTarget' && (
                  <button 
                    onClick={handleDelete} 
                    className="text-red-400 hover:text-red-300 p-1 hover:bg-red-500/10 rounded transition-colors cursor-pointer shrink-0"
                    title="Delete Object"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <FloatingInspectorFlyout
                open={Boolean(objectSubPanel && activeFlyout === 'none')}
                onClose={() => setObjectSubPanel(null)}
                anchorEl={inspectorAsideEl}
                width={
                  objectSubPanel === 'interactions' || objectSubPanel === 'code'
                    ? 420
                    : objectSubPanel === 'material' || objectSubPanel === 'behavior' || objectSubPanel === 'animation'
                      ? 380
                      : 340
                }
                title={
                  objectSubPanel === 'submesh'
                    ? 'Sub-Mesh'
                    : objectSubPanel === 'material'
                      ? (obj!.type === 'imageTarget' ? 'AR Target & Tracking' : 'Material & Style')
                      : objectSubPanel === 'behavior'
                        ? 'AR Behavior'
                        : objectSubPanel === 'animation'
                          ? 'Animation & States'
                          : objectSubPanel === 'interactions'
                            ? 'Interactions & Events'
                            : objectSubPanel === 'physics'
                              ? 'Physics & Rig'
                              : 'Script & Code'
                }
                subtitle={obj!.name || 'Selected object'}
                icon={
                  objectSubPanel === 'submesh' ? <Box size={14} className="text-sky-400" />
                    : objectSubPanel === 'material'
                      ? (obj!.type === 'imageTarget' ? <ImageIcon size={14} className="text-blue-400" /> : <Palette size={14} className="text-indigo-400" />)
                      : objectSubPanel === 'behavior' ? <Sparkles size={14} className="text-amber-400" />
                        : objectSubPanel === 'animation' ? <Layers size={14} className="text-purple-400" />
                          : objectSubPanel === 'interactions' ? <Zap size={14} className="text-blue-400" />
                            : objectSubPanel === 'physics' ? <Car size={14} className="text-cyan-400" />
                              : <Code size={14} className="text-emerald-400" />
                }
                testId="inspector"
              >
                <div ref={setFlyoutBodyEl} className="p-3.5 flex flex-col gap-4" />
              </FloatingInspectorFlyout>
              <div className="p-3.5 flex flex-col gap-4">
                {/* Layout Alignment & Distribution Panel */}
                {(() => {
                  const targetObjects = (selectedObjectIds.length > 0 ? selectedObjectIds : [selectedObjectId!])
                    .map(id => objects[id])
                    .filter(Boolean);
                  if (targetObjects.length === 0) return null;

                  const isAll2D = targetObjects.every(o => 
                    ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(o.type)
                  );

                  if (!isAll2D) return null;

                  return (
                    <div className="flex flex-col gap-3 bg-[#1A1A1A]/40 p-3 rounded-lg border border-[#2A2A2A]/60">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 select-none">
                          <LayoutGrid size={11} className="text-blue-400" />
                          <span>Align & Distribute</span>
                        </span>
                        {selectedObjectIds.length > 1 && (
                          <span className="text-[9px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded-full font-semibold border border-blue-500/30 select-none">
                            {selectedObjectIds.length} Selected
                          </span>
                        )}
                      </div>

                      {/* Alignment Button Grid */}
                      <div className="flex flex-col gap-2">
                        {/* Horizontal Alignments */}
                        <div className="grid grid-cols-4 gap-1">
                          <button
                            onClick={() => alignSelectedObjects('x', 'min')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Left (Edges)" : "Align Left (X Min)"}
                          >
                            <AlignLeft size={14} className="text-blue-400/80 group-hover:text-blue-400" />
                            <span className="text-[8px] font-mono opacity-60">Left</span>
                          </button>
                          <button
                            onClick={() => alignSelectedObjects('x', 'center')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Horizontal Center" : "Align Center (X)"}
                          >
                            <AlignCenter size={14} className="text-blue-400/80 group-hover:text-blue-400" />
                            <span className="text-[8px] font-mono opacity-60">Center X</span>
                          </button>
                          <button
                            onClick={() => alignSelectedObjects('x', 'max')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Right (Edges)" : "Align Right (X Max)"}
                          >
                            <AlignRight size={14} className="text-blue-400/80 group-hover:text-blue-400" />
                            <span className="text-[8px] font-mono opacity-60">Right</span>
                          </button>
                          <button
                            onClick={() => duplicateSelection()}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title="Duplicate Selection (Offset Clone)"
                          >
                            <Copy size={13} className="text-emerald-400/80 group-hover:text-emerald-400" />
                            <span className="text-[8px] font-mono opacity-60 text-emerald-400/80">Clone</span>
                          </button>
                        </div>

                        {/* Vertical Alignments */}
                        <div className="grid grid-cols-4 gap-1">
                          <button
                            onClick={() => alignSelectedObjects('y', 'min')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Top (Edges)" : "Align Bottom (Y Min)"}
                          >
                            <AlignLeft size={14} className="rotate-90 text-cyan-400/80 group-hover:text-cyan-400" />
                            <span className="text-[8px] font-mono opacity-60">{isAll2D ? "Top" : "Min Y"}</span>
                          </button>
                          <button
                            onClick={() => alignSelectedObjects('y', 'center')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Vertical Center" : "Align Center (Y)"}
                          >
                            <AlignCenter size={14} className="rotate-90 text-cyan-400/80 group-hover:text-cyan-400" />
                            <span className="text-[8px] font-mono opacity-60">Center Y</span>
                          </button>
                          <button
                            onClick={() => alignSelectedObjects('y', 'max')}
                            className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                            title={isAll2D ? "Align Bottom (Edges)" : "Align Top (Y Max)"}
                          >
                            <AlignRight size={14} className="rotate-90 text-cyan-400/80 group-hover:text-cyan-400" />
                            <span className="text-[8px] font-mono opacity-60">{isAll2D ? "Bottom" : "Max Y"}</span>
                          </button>

                          {/* Distribute X button */}
                          <button
                            onClick={() => distributeSelectedObjects('x')}
                            disabled={selectedObjectIds.length < 3}
                            className={cn(
                              "p-2 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer",
                              selectedObjectIds.length >= 3 
                                ? "bg-black/40 hover:bg-white/5 text-gray-300 hover:text-white" 
                                : "bg-black/10 text-gray-600 border-gray-800/40 cursor-not-allowed opacity-40"
                            )}
                            title="Distribute Horizontally (Needs at least 3 selected)"
                          >
                            <MoveHorizontal size={13} className={selectedObjectIds.length >= 3 ? "text-purple-400/80 group-hover:text-purple-400" : "text-gray-600"} />
                            <span className="text-[8px] font-mono opacity-60">Dist X</span>
                          </button>
                        </div>

                        {/* Z-Depth Alignment & Distribute Y (for 3D Objects only) */}
                        {!isAll2D && (
                          <div className="grid grid-cols-4 gap-1 border-t border-[#222]/40 pt-1.5 mt-0.5">
                            <button
                              onClick={() => alignSelectedObjects('z', 'min')}
                              className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                              title="Align Front (Z Min)"
                            >
                              <AlignLeft size={14} className="rotate-180 text-indigo-400/80 group-hover:text-indigo-400" />
                              <span className="text-[8px] font-mono opacity-60">Front Z</span>
                            </button>
                            <button
                              onClick={() => alignSelectedObjects('z', 'center')}
                              className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                              title="Align Center (Z)"
                            >
                              <AlignCenter size={14} className="rotate-180 text-indigo-400/80 group-hover:text-indigo-400" />
                              <span className="text-[8px] font-mono opacity-60">Center Z</span>
                            </button>
                            <button
                              onClick={() => alignSelectedObjects('z', 'max')}
                              className="p-2 bg-black/40 hover:bg-white/5 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 text-gray-300 hover:text-white transition-all group cursor-pointer"
                              title="Align Back (Z Max)"
                            >
                              <AlignRight size={14} className="rotate-180 text-indigo-400/80 group-hover:text-indigo-400" />
                              <span className="text-[8px] font-mono opacity-60">Back Z</span>
                            </button>

                            {/* Distribute Y button */}
                            <button
                              onClick={() => distributeSelectedObjects('y')}
                              disabled={selectedObjectIds.length < 3}
                              className={cn(
                                "p-2 border border-[#2A2A2A] rounded flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer",
                                selectedObjectIds.length >= 3 
                                  ? "bg-black/40 hover:bg-white/5 text-gray-300 hover:text-white" 
                                  : "bg-black/10 text-gray-600 border-gray-800/40 cursor-not-allowed opacity-40"
                              )}
                              title="Distribute Vertically (Needs at least 3 selected)"
                            >
                              <MoveVertical size={13} className={selectedObjectIds.length >= 3 ? "text-purple-400/80 group-hover:text-purple-400" : "text-gray-600"} />
                              <span className="text-[8px] font-mono opacity-60">Dist Y</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Contextual actions */}
                      {obj.type === 'group' && (
                        <button
                          onClick={() => centerGroupPivot(selectedObjectId!)}
                          className="w-full py-2 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 rounded border border-blue-500/20 text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer mt-1"
                          title="Center the group's pivot point to the absolute center of its child objects, maintaining their world positions intact."
                        >
                          <Maximize size={12} className="rotate-45" />
                          Center Group Pivot Point
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Entity Name & Type */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 bg-[#1A1A1A] p-3 rounded border border-[#2A2A2A]">
            <div className="w-9 h-9 bg-black/40 rounded flex items-center justify-center border border-[#333] text-blue-400 font-mono text-base font-bold shrink-0">
              {obj.type === 'imageTarget' ? '🖼️' : obj.type === 'model' ? '📦' : obj.type === 'group' ? <Folder size={18} /> : '◈'}
            </div>
            <div className="flex-1 min-w-0">
              <BufferedTextInput 
                type="text" 
                value={obj.name || ''}
                onChange={(val) => updateObject(selectedObjectId, { name: val })}
                className="bg-transparent text-xs font-bold text-white border-b border-transparent hover:border-[#333] focus:border-blue-500 outline-none w-full py-0.5"
              />
              <div className="text-[9px] text-[#666] font-mono capitalize tracking-wider mt-0.5">{obj.type} Object</div>
            </div>
          </div>
          {obj.type === 'imageTarget' && (
            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-between text-blue-300 shadow-sm">
              <div className="flex items-center gap-2">
                <Lock size={13} className="text-blue-400 shrink-0" />
                <span className="text-[10px] font-bold">Fixed AR Anchor (Not Transformable)</span>
              </div>
              <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-blue-400/20 text-blue-300 border border-blue-400/30 font-bold">
                Anchor [0, 0, 0]
              </span>
            </div>
          )}
          {obj.type !== 'imageTarget' && obj.type !== 'group' && obj.type !== 'hudCanvas' && (
            <button
              onClick={() => {
                setReplaceTargetObjectId(selectedObjectId);
                setIsAssetBrowserOpen(true);
              }}
              className="w-full py-2 px-3 bg-gradient-to-r from-blue-600/20 via-cyan-600/20 to-purple-600/20 hover:from-blue-600/35 hover:to-purple-600/35 border border-cyan-500/30 hover:border-cyan-400 text-cyan-300 rounded-lg text-[10px] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm group"
              title="Replace this object with another 3D asset, image, texture or media from Asset Browser while keeping exact Position, Rotation & Scale"
            >
              <RefreshCw size={13} className="text-cyan-400 group-hover:rotate-180 transition-transform duration-500" />
              <span>Replace Asset (Keep Transform)</span>
            </button>
          )}
          {obj.type === 'group' && (
            <button
              onClick={() => ungroupObject(selectedObjectId)}
              className="flex items-center justify-center gap-1.5 p-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 rounded border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <FolderMinus size={12} />
              Ungroup HUD Elements
            </button>
          )}
        </div>

        {/* Dynamic Parenting Control */}
        {obj.type !== 'imageTarget' && (
          <div className="bg-[#1A1A1A] p-3 rounded-xl border border-[#2A2A2A] flex flex-col gap-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5 select-none">
              <Link size={11} className="text-cyan-400" />
              <span>Dynamic Parenting</span>
            </span>
            <div className="flex items-center gap-2">
              <select
                value={obj.parentId || 'root'}
                onChange={(e) => {
                  const newParentId = e.target.value === 'root' ? 'root' : e.target.value;
                  useEditorStore.getState().moveObject(obj.id, newParentId);
                  useEditorStore.getState().addToast(`Parented ${obj.name} to ${newParentId === 'root' ? 'Root AR Target' : (objects[newParentId]?.name || 'new parent')}`);
                }}
                className="flex-1 bg-black/40 text-[11px] text-white border border-[#2A2A2A] hover:border-gray-700 rounded-lg p-2 focus:border-cyan-500 outline-none cursor-pointer"
              >
                <option value="root">Root AR Target (No parent)</option>
                {Object.values(objects)
                  .filter((o: any) => {
                    if (o.id === obj.id) return false;
                    // Don't list imageTarget as option, as we have 'root' representing the base Target
                    if (o.type === 'imageTarget') return false;
                    // Prevent circular parenting (cannot parent to its own descendants)
                    if (isDescendant(o.id, obj.id, objects)) return false;
                    // Don't mix HUD and 3D parenting
                    const isHudType = ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(o.type);
                    const isSelfHud = ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type);
                    if (isHudType !== isSelfHud) return false;
                    return true;
                  })
                  .map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.type})
                    </option>
                  ))
                }
              </select>
            </div>
          </div>
        )}

        {/* Prominent Sub-Mesh Properties Card portaled into Floating Fly-Out */}
        {objectSubPanel === 'submesh' && activeFlyout === 'none' && flyoutBodyEl && obj.type === 'model' && obj.properties?.selectedSubObjectPath && createPortal((() => {
          const path = obj.properties.selectedSubObjectPath as string;
          const findSubNode = (node: any, targetPath: string): any => {
            if (!node) return null;
            if (node.id === targetPath) return node;
            if (node.children) {
              for (const child of node.children) {
                const found = findSubNode(child, targetPath);
                if (found) return found;
              }
            }
            return null;
          };
          const subNode = findSubNode(obj.properties.discoveredSubObjects, path);
          const overrides = obj.properties.subObjectOverrides || {};
          const nodeOverride = overrides[path] || {};
          const subName = subNode?.name || path;
          const subVisible = nodeOverride.visible !== undefined ? nodeOverride.visible : (subNode?.visible !== false);
          const subPos: [number, number, number] = nodeOverride.position || [0, 0, 0];
          const subRot: [number, number, number] = nodeOverride.rotation || [0, 0, 0];
          const subScl: [number, number, number] = nodeOverride.scale || [1, 1, 1];
          const subMat = nodeOverride.material || {};
          const subColor = subMat.color || '#ffffff';
          const subRoughness = subMat.roughness ?? 0.5;
          const subMetalness = subMat.metalness ?? 0.1;
          const subOpacity = subMat.opacity ?? 1.0;
          const subEmissiveColor = subMat.emissiveColor || '#000000';
          const subEmissiveIntensity = subMat.emissiveIntensity ?? 0;
          const subWireframe = subMat.wireframe ?? false;

          const patchOverride = (patch: Record<string, any>) => {
            handlePropertyChange('subObjectOverrides', {
              ...overrides,
              [path]: {
                ...nodeOverride,
                ...patch,
              },
            });
          };

          const patchSubMat = (field: string, value: any) => {
            patchOverride({
              material: {
                ...subMat,
                [field]: value,
              },
            });
          };

          const updateSubVec = (field: 'position' | 'rotation' | 'scale', idx: number, val: number) => {
            const safeVal = Number.isFinite(val) ? val : (field === 'scale' ? 1 : 0);
            const base: [number, number, number] = field === 'scale' ? [...subScl] : field === 'rotation' ? [...subRot] : [...subPos];
            if (field === 'scale' && linkAxes && Math.abs(base[idx]) > 0.0001) {
              const ratio = safeVal / base[idx];
              base[0] = Number((base[0] * ratio).toFixed(3));
              base[1] = Number((base[1] * ratio).toFixed(3));
              base[2] = Number((base[2] * ratio).toFixed(3));
            } else {
              base[idx] = safeVal;
            }
            patchOverride({ [field]: base });
          };

          const clearSubMesh = () => {
            const next = { ...overrides };
            delete next[path];
            handlePropertyChange('subObjectOverrides', next);
          };

          return (
            <div className="mb-3 rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-500/20">
                <div className="min-w-0">
                  <div className="text-[9.5px] font-medium text-cyan-400 truncate">
                    {obj.name} › Sub-Mesh
                  </div>
                  <div className="text-xs font-semibold text-white truncate">
                    {subName}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={clearSubMesh}
                    className="px-2 py-1 rounded-md text-[10px] font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 transition-colors cursor-pointer"
                    title="Reset all overrides for this sub-mesh"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handlePropertyChange('selectedSubObjectPath', null);
                      useEditorStore.getState().setSelectedSubMesh(null);
                    }}
                    className="px-2 py-1 rounded-md text-[10px] font-medium bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </div>

              {/* Visibility */}
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-300">Visible</span>
                <VisualCheckbox checked={subVisible} onChange={(v) => patchOverride({ visible: v })} />
              </div>

              {/* Transform Overrides */}
              <div className="flex flex-col gap-1.5 pt-2 border-t border-white/8">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Local Offset</span>
                  <button
                    type="button"
                    onClick={() => toggleUniformScaleLocked()}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium cursor-pointer ${
                      linkAxes ? 'bg-cyan-500/20 text-cyan-300' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                    title="Lock sub-mesh scale ratio"
                  >
                    {linkAxes ? <Link size={9} /> : <Unlink size={9} />}
                    <span>Ratio</span>
                  </button>
                </div>
                {([
                  { key: 'position', label: 'Pos', vals: subPos, step: 0.05 },
                  { key: 'rotation', label: 'Rot', vals: subRot, step: 1 },
                  { key: 'scale', label: 'Scl', vals: subScl, step: 0.05 },
                ] as const).map((row) => (
                  <div key={row.key} className="grid grid-cols-[30px_1fr_1fr_1fr] items-center gap-1">
                    <span className="text-[9.5px] font-mono text-zinc-500">{row.label}</span>
                    {['X', 'Y', 'Z'].map((axis, i) => (
                      <div key={axis} className="flex items-center bg-black/35 rounded border border-white/10 px-1.5 py-0.5">
                        <span className="text-[8.5px] font-mono text-zinc-500 mr-1">{axis}</span>
                        <input
                          type="number"
                          step={row.step}
                          value={row.vals[i] ?? (row.key === 'scale' ? 1 : 0)}
                          onChange={(e) => updateSubVec(row.key, i, parseFloat(e.target.value))}
                          className="w-full bg-transparent text-[10px] font-mono text-white outline-none tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Material & Color Overrides */}
              <div className="flex flex-col gap-2 pt-2 border-t border-white/8">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Material & Color</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-300">Base Color</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={subColor}
                      onChange={(e) => patchSubMat('color', e.target.value)}
                      className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
                    />
                    <span className="text-[10px] font-mono text-zinc-400 uppercase">{subColor}</span>
                  </div>
                </div>
                {([
                  { label: 'Opacity', field: 'opacity', val: subOpacity, min: 0, max: 1, step: 0.01 },
                  { label: 'Roughness', field: 'roughness', val: subRoughness, min: 0, max: 1, step: 0.01 },
                  { label: 'Metalness', field: 'metalness', val: subMetalness, min: 0, max: 1, step: 0.01 },
                  { label: 'Glow', field: 'emissiveIntensity', val: subEmissiveIntensity, min: 0, max: 5, step: 0.1 },
                ] as const).map((s) => (
                  <div key={s.field} className="flex flex-col gap-0.5">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-zinc-400">{s.label}</span>
                      <span className="font-mono text-zinc-300 tabular-nums">{s.val.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={s.val}
                      onChange={(e) => patchSubMat(s.field, parseFloat(e.target.value))}
                      className="accent-cyan-400 w-full h-1 cursor-pointer"
                    />
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-zinc-400">Emissive Color</span>
                  <input
                    type="color"
                    value={subEmissiveColor}
                    onChange={(e) => patchSubMat('emissiveColor', e.target.value)}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border border-white/15"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-300">Wireframe</span>
                  <VisualCheckbox checked={subWireframe} onChange={(v) => patchSubMat('wireframe', v)} />
                </div>
              </div>
            </div>
          );
        })(), flyoutBodyEl)}

        {/* Transform Component (Always visible at the top of the right sidebar) */}
        {(() => {
          const isAmbientLight = obj.type === 'light' && obj.properties.lightType === 'ambient';
          if (isAmbientLight) return null;

          const showRotation = obj.type !== 'audio' && !(obj.type === 'light' && obj.properties.lightType === 'point');
          const showScale = obj.type !== 'audio' && obj.type !== 'light' && obj.type !== 'imageTarget';
          
          return !obj.type.startsWith('hud') ? (
            <InspectorSection 
              title={
                <div className="flex items-center justify-between w-full pr-1">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-xs">
                      <Move size={12} className="text-blue-400" />
                      Transform
                    </span>
                    <div className="flex items-center bg-[#181822] p-0.5 rounded-lg border border-white/10" title="Transform Coordinate Space">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setTransformSpace('local');
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold flex items-center gap-1 transition-all ${
                          transformSpace === 'local'
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'text-gray-400 hover:text-white'
                        }`}
                        title="Local Space"
                      >
                        <Box size={9} />
                        Local
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setTransformSpace('world');
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold flex items-center gap-1 transition-all ${
                          transformSpace === 'world'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-gray-400 hover:text-white'
                        }`}
                        title="World Space"
                      >
                        <Globe size={9} />
                        World
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeStateObj && (
                      <span className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[9px] font-mono px-1.5 py-0.5 rounded font-bold flex items-center gap-1">
                        <Sparkles size={9} /> State: {activeStateObj.name}
                      </span>
                    )}
                    <button
                      onClick={handleResetTransform}
                      className="p-1 text-gray-400 hover:text-white hover:bg-white/10 rounded transition-all cursor-pointer"
                      title="Reset Position, Rotation & Scale to Default"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
              } 
              rightElement={obj.locked && <span className="text-[9px] font-mono text-red-400/80 uppercase font-bold flex items-center gap-1"><Lock size={9} /> Locked</span>}
            >
              <div className="flex flex-col gap-2">
                {/* Axis Lock Toggles Bar */}
                <div className="flex items-center justify-between bg-[#121215] p-2 rounded-xl border border-[#222]/80 text-[10px]">
                  <div className="flex items-center gap-1 font-bold text-gray-400 uppercase tracking-wider select-none">
                    <Lock size={11} className="text-amber-400 animate-pulse" />
                    <span>Axis Lock</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        toggleLockAxis('x');
                        addToast(!lockedAxes?.x ? 'X Axis Locked' : 'X Axis Unlocked');
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded font-mono font-extrabold text-[10px] transition-all border cursor-pointer active:scale-95 flex items-center gap-1 select-none",
                        lockedAxes?.x
                          ? "bg-red-600/40 text-white border-red-400 font-extrabold shadow-xs ring-1 ring-red-400/30"
                          : "bg-red-950/20 text-red-400 border-red-500/30 hover:bg-red-500/20"
                      )}
                      title="Toggle Lock X Axis (Red)"
                    >
                      <span>X</span>
                      {lockedAxes?.x ? <Lock size={9} className="text-white" /> : <Unlock size={9} className="opacity-40" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleLockAxis('y');
                        addToast(!lockedAxes?.y ? 'Y Axis Locked' : 'Y Axis Unlocked');
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded font-mono font-extrabold text-[10px] transition-all border cursor-pointer active:scale-95 flex items-center gap-1 select-none",
                        lockedAxes?.y
                          ? "bg-emerald-600/40 text-white border-emerald-400 font-extrabold shadow-xs ring-1 ring-emerald-400/30"
                          : "bg-emerald-950/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                      )}
                      title="Toggle Lock Y Axis (Green)"
                    >
                      <span>Y</span>
                      {lockedAxes?.y ? <Lock size={9} className="text-white" /> : <Unlock size={9} className="opacity-40" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleLockAxis('z');
                        addToast(!lockedAxes?.z ? 'Z Axis Locked' : 'Z Axis Unlocked');
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded font-mono font-extrabold text-[10px] transition-all border cursor-pointer active:scale-95 flex items-center gap-1 select-none",
                        lockedAxes?.z
                          ? "bg-blue-600/40 text-white border-blue-400 font-extrabold shadow-xs ring-1 ring-blue-400/30"
                          : "bg-blue-950/20 text-blue-400 border-blue-500/30 hover:bg-blue-500/20"
                      )}
                      title="Toggle Lock Z Axis (Blue)"
                    >
                      <span>Z</span>
                      {lockedAxes?.z ? <Lock size={9} className="text-white" /> : <Unlock size={9} className="opacity-40" />}
                    </button>
                  </div>
                </div>

                {/* Position Row */}
                <div className="flex flex-col gap-1 bg-[#121215] p-2 rounded-xl border border-[#222]/80">
                  <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                    <span className="flex items-center gap-1">
                      <Move size={10} className="text-blue-400" />
                      Position
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                    <DraggableNumberInput
                      label="X"
                      step={0.1}
                      disabled={obj.locked}
                      value={currentPos[0] ?? 0}
                      onChange={(v) => handleVectorChange('position', 0, v)}
                      labelClass="px-1.5 text-red-400 font-bold border-r border-[#2A2A32] bg-red-500/10"
                      className="focus-within:border-red-500/50"
                    />
                    <DraggableNumberInput
                      label="Y"
                      step={0.1}
                      disabled={obj.locked}
                      value={currentPos[1] ?? 0}
                      onChange={(v) => handleVectorChange('position', 1, v)}
                      labelClass="px-1.5 text-emerald-400 font-bold border-r border-[#2A2A32] bg-emerald-500/10"
                      className="focus-within:border-emerald-500/50"
                    />
                    <DraggableNumberInput
                      label="Z"
                      step={0.1}
                      disabled={obj.locked}
                      value={currentPos[2] ?? 0}
                      onChange={(v) => handleVectorChange('position', 2, v)}
                      labelClass="px-1.5 text-blue-400 font-bold border-r border-[#2A2A32] bg-blue-500/10"
                      className="focus-within:border-blue-500/50"
                    />
                  </div>
                </div>

                {/* Rotation Row */}
                {showRotation && (
                  <div className="flex flex-col gap-1 bg-[#121215] p-2 rounded-xl border border-[#222]/80">
                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                      <span className="flex items-center gap-1">
                        <RotateCw size={10} className="text-emerald-400" />
                        Rotation (deg)
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                      <DraggableNumberInput
                        label="X"
                        step={1}
                        disabled={obj.locked}
                        value={currentRot[0] ?? 0}
                        onChange={(v) => handleVectorChange('rotation', 0, v)}
                        labelClass="px-1.5 text-red-400/80 font-bold border-r border-[#2A2A32] bg-red-500/5"
                        className="focus-within:border-red-500/50"
                      />
                      <DraggableNumberInput
                        label="Y"
                        step={1}
                        disabled={obj.locked}
                        value={currentRot[1] ?? 0}
                        onChange={(v) => handleVectorChange('rotation', 1, v)}
                        labelClass="px-1.5 text-emerald-400/80 font-bold border-r border-[#2A2A32] bg-emerald-500/5"
                        className="focus-within:border-emerald-500/50"
                      />
                      <DraggableNumberInput
                        label="Z"
                        step={1}
                        disabled={obj.locked}
                        value={currentRot[2] ?? 0}
                        onChange={(v) => handleVectorChange('rotation', 2, v)}
                        labelClass="px-1.5 text-blue-400/80 font-bold border-r border-[#2A2A32] bg-blue-500/5"
                        className="focus-within:border-blue-500/50"
                      />
                    </div>
                  </div>
                )}

                {/* Scale Row */}
                {showScale && (
                  <div className="flex flex-col gap-1 bg-[#121215] p-2 rounded-xl border border-[#222]/80">
                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                      <span className="flex items-center gap-1">
                        <Maximize2 size={10} className="text-purple-400" />
                        Scale
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleUniformScaleLocked()}
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold transition-all cursor-pointer ${
                          linkAxes
                            ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'
                            : 'bg-white/5 text-zinc-400 hover:text-white border border-transparent'
                        }`}
                        title={
                          linkAxes
                            ? 'Aspect Ratio Locked across Inspector & 3D Gizmo (hold Shift while dragging to override)'
                            : 'Free Axis Scaling (hold Shift while dragging to lock aspect ratio)'
                        }
                      >
                        {linkAxes ? <Link size={10} /> : <Unlink size={10} />}
                        <span>{linkAxes ? 'Lock Ratio' : 'Unlocked'}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                      <DraggableNumberInput
                        label="X"
                        step={0.1}
                        disabled={obj.locked}
                        value={currentScl[0] ?? 1}
                        onChange={(v) => handleVectorChange('scale', 0, v)}
                        labelClass="px-1.5 text-red-400/80 font-bold border-r border-[#2A2A32] bg-red-500/5"
                        className="focus-within:border-red-500/50"
                      />
                      <DraggableNumberInput
                        label="Y"
                        step={0.1}
                        disabled={obj.locked}
                        value={currentScl[1] ?? 1}
                        onChange={(v) => handleVectorChange('scale', 1, v)}
                        labelClass="px-1.5 text-emerald-400/80 font-bold border-r border-[#2A2A32] bg-emerald-500/5"
                        className="focus-within:border-emerald-500/50"
                      />
                      <DraggableNumberInput
                        label="Z"
                        step={0.1}
                        disabled={obj.locked}
                        value={currentScl[2] ?? 1}
                        onChange={(v) => handleVectorChange('scale', 2, v)}
                        labelClass="px-1.5 text-blue-400/80 font-bold border-r border-[#2A2A32] bg-blue-500/5"
                        className="focus-within:border-blue-500/50"
                      />
                    </div>
                    {selectionMetrics && selectionMetrics.objectId === obj.id && (
                      <div className="mt-1 pt-1.5 border-t border-white/6 flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-400">
                        <span>
                          {selectionMetrics.width.toFixed(2)} × {selectionMetrics.height.toFixed(2)} ×{' '}
                          {selectionMetrics.depth.toFixed(2)} m
                        </span>
                        <span className="text-indigo-300">
                          {selectionMetrics.coveragePercent}% {selectionMetrics.referenceLabel}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Model Up-Axis Orientation Override */}
                {obj.type === 'model' && (
                  <div className={cn(
                    "p-2 rounded-lg border flex flex-col gap-1.5",
                    editorTheme === 'light'
                      ? "bg-black/[0.03] border-black/[0.08]"
                      : "bg-white/[0.03] border-white/[0.08]"
                  )}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn(
                        "text-[10px] font-medium",
                        editorTheme === 'light' ? "text-zinc-700" : "text-zinc-300"
                      )}>
                        Up-Axis Alignment
                      </span>
                      <button
                        type="button"
                        disabled={obj.locked}
                        onClick={() => {
                          updateObject(obj.id, {
                            rotation: [0, 0, obj.rotation[2] ?? 0],
                            properties: {
                              ...obj.properties,
                              modelOrientationMode: 'auto',
                            },
                          });
                          addToast('Model aligned upright to scene +Z up', 'success', 'Orientation');
                        }}
                        className="text-[10px] font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        title="Reset X/Y tilt and align upright to the scene vertical axis (+Z)"
                      >
                        Align Upright
                      </button>
                    </div>
                    <select
                      value={obj.properties?.modelOrientationMode || 'auto'}
                      disabled={obj.locked}
                      onChange={(e) => {
                        updateObject(obj.id, {
                          properties: {
                            ...obj.properties,
                            modelOrientationMode: e.target.value,
                          },
                        });
                      }}
                      className={cn(
                        "w-full rounded-md border px-2 py-1.5 text-[10px] outline-none cursor-pointer transition-colors disabled:opacity-50",
                        editorTheme === 'light'
                          ? "bg-white border-zinc-300 text-zinc-900"
                          : "bg-[#12131a] border-white/10 text-zinc-100"
                      )}
                    >
                      {MODEL_ORIENTATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Reset Transform & One-Click Fit to Target */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetTransform}
                    disabled={obj.locked}
                    className="py-1.5 px-2 bg-[#161722] hover:bg-[#202235] text-zinc-300 hover:text-white border border-white/10 rounded-lg text-[10px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    title="Reset position (0,0,0), rotation (0,0,0), and scale (1,1,1)"
                  >
                    <RotateCcw size={11} className="text-cyan-400 shrink-0" />
                    <span className="truncate">Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('trigger-fit-to-target'))}
                    disabled={obj.locked || obj.type === 'imageTarget'}
                    className="py-1.5 px-2 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 hover:text-white border border-indigo-400/30 rounded-lg text-[10px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40"
                    title="Scale uniformly to the ideal tracking-target proportion (Image 40%, Face 85%, Surface 0.5m)"
                  >
                    <Maximize2 size={11} className="text-indigo-300 shrink-0" />
                    <span className="truncate">Fit to Target</span>
                  </button>
                </div>
              </div>
            </InspectorSection>
          ) : (
            <InspectorSection 
              title={
                <div className="flex items-center justify-between w-full">
                  <span className="flex items-center gap-1.5">
                    <Move size={12} className="text-blue-400" />
                    Transform
                  </span>
                </div>
              }
            >
              <div className="bg-cyan-950/20 border border-cyan-500/20 rounded p-2.5 text-center">
                <p className="text-[10px] text-cyan-300 font-semibold leading-normal">
                  📐 Responsive 2D Coordinates
                </p>
                <p className="text-[9px] text-gray-500 mt-1 leading-relaxed">
                  This entity's layout, margins, and position are managed dynamically in the <b>Entity Parameters</b> section below.
                </p>
              </div>
            </InspectorSection>
          );
        })()}

        {/* Compact Floating Fly-Out Property Summary Rows (Always visible in sidebar) */}
        {(() => {
          const isLight = editorTheme === 'light';
          const cardBg = isLight ? 'bg-black/[0.03] border-black/[0.08]' : 'bg-white/[0.03] border-white/[0.08]';
          const divider = isLight ? 'border-black/[0.07]' : 'border-white/[0.07]';
          const rowHover = isLight ? 'hover:bg-black/[0.05]' : 'hover:bg-white/[0.06]';
          const titleText = isLight ? 'text-zinc-900' : 'text-zinc-100';
          const mutedText = 'text-zinc-500';
          const swatchColor = obj.properties?.color || obj.properties?.tintColor || '#6366f1';
          const statesCount = Array.isArray(obj.states) ? obj.states.length : 0;
          const eventsCount = Array.isArray(obj.events) ? obj.events.length : 0;
          const hasAnim = Boolean((obj.properties?.entranceAnimation && obj.properties.entranceAnimation !== 'none') || (obj.properties?.exitAnimation && obj.properties.exitAnimation !== 'none'));
          const behaviorLabel = obj.properties?.behavior ? String(obj.properties.behavior) : (obj.properties?.billboard ? 'Billboard' : 'Static');
          const hasPhysics = Boolean(obj.properties?.physicsEnabled || obj.properties?.isDrivable);

          const rows: Array<{
            id: Exclude<typeof objectSubPanel, null>;
            title: string;
            value: string;
            preview: React.ReactNode;
            show: boolean;
          }> = [
            {
              id: 'submesh',
              title: 'Sub-Mesh',
              value: obj.properties?.selectedSubObjectPath ? 'Override active' : 'Select child',
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Box size={12} className="text-sky-400" />
                </div>
              ),
              show: Boolean(obj.type === 'model' && obj.properties?.selectedSubObjectPath),
            },
            {
              id: 'material',
              title: obj.type === 'imageTarget' ? 'AR Target & Tracking' : 'Material & Style',
              value: obj.type === 'imageTarget'
                ? ((obj.properties?.targetType || settings.trackingMode || 'image') === 'image'
                    ? `CF ${obj.properties?.filterMinCF ?? 0.0001} · β ${obj.properties?.filterBeta ?? 0.001} · Miss ${obj.properties?.missTolerance ?? 5}`
                    : `${obj.properties?.targetType || settings.trackingMode} target`)
                : `${obj.type} · ${obj.properties?.color ? String(obj.properties.color) : 'Default'}`,
              preview: obj.type === 'imageTarget' ? (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <ImageIcon size={12} className="text-blue-400" />
                </div>
              ) : (
                <div
                  className="w-6 h-6 rounded-md border border-white/15 shrink-0"
                  style={{ backgroundColor: swatchColor }}
                />
              ),
              show: true,
            },
            {
              id: 'behavior',
              title: 'AR Behavior',
              value: behaviorLabel,
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Sparkles size={12} className="text-amber-400" />
                </div>
              ),
              show: obj.type !== 'imageTarget' && obj.type !== 'audio' && obj.type !== 'light',
            },
            {
              id: 'animation',
              title: 'Animation & States',
              value: `${statesCount} state${statesCount === 1 ? '' : 's'}${hasAnim ? ' · Transition' : ''}`,
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Layers size={12} className="text-purple-400" />
                </div>
              ),
              show: obj.type !== 'imageTarget' && obj.type !== 'light' && obj.type !== 'audio',
            },
            {
              id: 'interactions',
              title: 'Interactions & Events',
              value: `${eventsCount} event${eventsCount === 1 ? '' : 's'}`,
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Zap size={12} className="text-blue-400" />
                </div>
              ),
              show: obj.type !== 'imageTarget' && obj.type !== 'light' && obj.type !== 'audio',
            },
            {
              id: 'physics',
              title: 'Physics & Rig',
              value: obj.properties?.isDrivable ? 'Drivable Rig' : hasPhysics ? 'Active' : 'Off',
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Car size={12} className="text-cyan-400" />
                </div>
              ),
              show: obj.type !== 'imageTarget' && obj.type !== 'audio' && obj.type !== 'light',
            },
            {
              id: 'code',
              title: 'Script & Code',
              value: obj.properties?.scriptCode ? 'Custom JS' : 'Empty',
              preview: (
                <div className={cn("w-6 h-6 rounded-md border flex items-center justify-center shrink-0", cardBg)}>
                  <Code size={12} className="text-emerald-400" />
                </div>
              ),
              show: obj.type !== 'imageTarget',
            },
          ];

          return (
            <div className="flex flex-col gap-1.5 pt-1">
              <span className={cn("text-[10px] font-semibold uppercase tracking-wider px-0.5", mutedText)}>
                Properties
              </span>
              <div className={cn("rounded-xl border overflow-hidden divide-y", cardBg, divider)}>
                {rows.filter((r) => r.show).map((row) => {
                  const isActive = objectSubPanel === row.id && activeFlyout === 'none';
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        setActiveFlyout('none');
                        setObjectSubPanel(isActive ? null : row.id);
                      }}
                      className={cn(
                        "w-full px-2.5 py-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer",
                        isActive
                          ? isLight
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-blue-500/15 text-blue-200'
                          : rowHover
                      )}
                    >
                      {row.preview}
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-[11px] font-medium truncate", isActive ? '' : titleText)}>{row.title}</p>
                        <p className={cn("text-[10px] truncate capitalize tabular-nums", isActive ? 'opacity-80' : mutedText)}>{row.value}</p>
                      </div>
                      <ChevronRight size={13} className={isActive ? 'text-blue-400' : mutedText} />
                    </button>
                  );
                })}
              </div>
              {obj.type === 'imageTarget' && (obj.properties?.targetType || settings.trackingMode || 'image') === 'image' && (
                <div className="pt-2">
                  <MindARFilterControls targetId={obj.id} />
                </div>
              )}
            </div>
          );
        })()}

        {/* Heavy Property Sections portaled into Floating Fly-Out left of Properties sidebar */}
        {objectSubPanel && objectSubPanel !== 'submesh' && activeFlyout === 'none' && flyoutBodyEl && createPortal(
          <div className="flex flex-col gap-4">

        {/* Context-Aware Interaction & Camera Facing */}
        {objectSubPanel === 'behavior' && isVisual3DObject(obj.type) && (
          <div className="flex flex-col gap-2">
            {/* Billboard Toggle Panel */}
            <div className="flex items-center justify-between bg-[#1A1A1A]/50 p-2.5 px-3 rounded border border-[#2A2A2A] text-xs">
              <span className="text-[#888] font-medium flex items-center gap-1.5 select-none" title="Keep this 3D object dynamically rotated toward the active camera (Billboard)">
                <Camera size={12} className={obj.properties.billboard ? "text-cyan-400" : "text-[#555]"} />
                <span className="text-[11px] font-semibold text-gray-200">Billboard</span>
              </span>
              <button
                onClick={() => handlePropertyChange('billboard', !obj.properties.billboard)}
                className={cn(
                  "w-8 h-4 rounded-full transition-colors relative cursor-pointer",
                  obj.properties.billboard ? "bg-cyan-600" : "bg-[#333]"
                )}
                title="Toggle Billboard mode (face active camera in 3D scene)"
              >
                <div className={cn(
                  "w-3 h-3 rounded-full bg-white absolute top-0.5 transition-all",
                  obj.properties.billboard ? "left-[18px]" : "left-0.5"
                )} />
              </button>
            </div>
          </div>
        )}

        {canReceiveTapEvents(obj.type) && (
          <div className="flex flex-col gap-2">
            {/* Ignore Clicks Toggle Panel */}
            <div className="flex items-center justify-between bg-[#1A1A1A]/50 p-2.5 px-3 rounded border border-[#2A2A2A] text-xs">
              <span className="text-[#888] font-medium flex items-center gap-1.5 select-none" title="Ignore pointer events on this object (raycast pass-through)">
                <MousePointerClick size={12} className={obj.properties.ignoreClicks ? "text-[#555]" : "text-blue-400"} />
                <span className="text-[11px]">Receive Tap Events</span>
              </span>
              <button
                onClick={() => handlePropertyChange('ignoreClicks', !obj.properties.ignoreClicks)}
                className={cn(
                  "w-8 h-4 rounded-full transition-colors relative",
                  !obj.properties.ignoreClicks ? "bg-blue-600" : "bg-[#333]"
                )}
              >
                <div className={cn(
                  "w-3 h-3 rounded-full bg-white absolute top-0.5 transition-all",
                  !obj.properties.ignoreClicks ? "left-[18px]" : "left-0.5"
                )} />
              </button>
            </div>
            
            {/* Mouse Cursor Selector */}
            {!obj.properties.ignoreClicks && (
              <div className="flex items-center justify-between bg-[#1A1A1A]/50 p-2.5 px-3 rounded border border-[#2A2A2A] text-xs">
                <span className="text-[#888] font-medium flex items-center gap-1.5 select-none">
                  <span className="text-[11px]">Custom AR Cursor</span>
                </span>
                <select
                  value={obj.properties.cursor || 'pointer'}
                  onChange={(e) => handlePropertyChange('cursor', e.target.value)}
                  className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1 focus:border-blue-500 outline-none w-28"
                >
                  <option value="pointer">👆 Default Tap</option>
                  <option value="grab">🖐️ Grab</option>
                  <option value="zoom-in">🔍 Zoom</option>
                  <option value="crosshair">🎯 Target</option>
                  <option value="help">❓ Help</option>
                  <option value="not-allowed">🚫 Blocked</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Physics, Bounding Box Collision & Vehicle Driving Section */}
        {objectSubPanel === 'physics' && obj.type !== 'imageTarget' && obj.type !== 'audio' && obj.type !== 'light' && (
          <InspectorSection
            title={
              <div className="flex items-center justify-between w-full pr-1">
                <span className="flex items-center gap-1.5">
                  <Car size={11} className="text-cyan-400" />
                  Physics & Vehicle Driving
                </span>
                {(obj.properties.isDrivable || obj.properties.physicsEnabled) && (
                  <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase font-semibold">
                    {obj.properties.isDrivable ? 'Drivable Rig' : 'Physics Rig'}
                  </span>
                )}
              </div>
            }
            defaultOpen={Boolean(obj.properties.isDrivable || obj.properties.physicsEnabled || (obj.tags && obj.tags.includes('vehicle')) || /car|vehicle|truck|van|auto|bike|sedan|coupe|suv|rover/i.test(obj.name))}
          >
            <PhysicsCollisionSection
              obj={obj}
              onPropertyChange={handlePropertyChange}
              onMultiplePropertiesChange={handleMultiplePropertiesChange}
            />
          </InspectorSection>
        )}

        {/* AR Properties / Interactivity Panel */}
        {objectSubPanel === 'behavior' && obj.type !== 'imageTarget' && obj.type !== 'audio' && obj.type !== 'light' && (
          <InspectorSection 
            title={
              <div className="flex items-center justify-between w-full pr-1">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={11} className="text-orange-400 animate-pulse" />
                  Live Behaviors & Interactivity
                </span>
                {obj.properties.behavior && (
                  <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 uppercase font-semibold">
                    {obj.properties.behavior}
                  </span>
                )}
              </div>
            }
            defaultOpen={Boolean(obj.properties.behavior)}
          >
            <div className="flex flex-col gap-4">
              {/* Live Interactions in Design Mode Toggle */}
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#0E0E0E] border border-[#222]">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-medium text-gray-200 flex items-center gap-1.5">
                    <Play size={10} className={liveInteractionsInDesign ? 'text-emerald-400 fill-emerald-400' : 'text-gray-400'} />
                    Play in Design View
                  </span>
                  <span className="text-[9px] text-[#666]">
                    {liveInteractionsInDesign ? 'Live in design & preview' : 'Plays in preview only (default)'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={liveInteractionsInDesign}
                  onChange={(e) => setLiveInteractionsInDesign(e.target.checked)}
                  className="accent-emerald-500 w-3.5 h-3.5 rounded cursor-pointer"
                  title="Toggle live interactions in design view"
                />
              </div>

              {/* Children Cascading Notice */}
              {Boolean(obj.properties.behavior && obj.children && obj.children.length > 0) && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-2 flex items-center gap-2 text-[9px] text-blue-300">
                  <Layers size={11} className="text-blue-400 shrink-0" />
                  <span>Cascading: This behavior automatically animates all {obj.children.length} child {obj.children.length === 1 ? 'object' : 'objects'}.</span>
                </div>
              )}

              {/* 1. Quick Preset Action Buttons */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Zap size={10} className="text-orange-400" />
                    Quick Interactions & Motion
                  </span>
                  {obj.properties.behavior && (
                    <button
                      onClick={() => handlePropertyChange('behavior', '')}
                      className="text-[9px] text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                      title="Clear behavior to static"
                    >
                      Reset to Static
                    </button>
                  )}
                </label>
                
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_INTERACTIONS_PRESETS.map((preset) => {
                    const isActive = obj.properties.behavior === preset.props.behavior;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => applyQuickInteraction(preset.id)}
                        className={cn(
                          "flex flex-col items-center justify-center p-2 rounded-lg border transition-all text-center gap-0.5 cursor-pointer relative overflow-hidden",
                          isActive 
                            ? preset.activeBg
                            : cn("bg-[#121212] border-[#222] text-gray-300", preset.color)
                        )}
                        title={preset.description}
                      >
                        <span className="text-base leading-none mb-0.5">{preset.icon}</span>
                        <span className="text-[9px] font-medium truncate w-full">{preset.shortName}</span>
                        {isActive && (
                          <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Detailed Behavior Dropdown */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-[#666] font-medium flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Sliders size={10} className="text-blue-400" />
                    Custom Behavior Mode
                  </span>
                </label>
                <select
                  value={obj.properties.behavior || ''}
                  onChange={(e) => handlePropertyChange('behavior', e.target.value)}
                  className="bg-[#0A0A0A] text-[11px] p-2 rounded border border-[#222] text-white focus:border-blue-500 outline-none cursor-pointer"
                >
                  {BEHAVIOR_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value} className="bg-[#141414]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {['spin', 'spin-fast', 'pendulum'].includes(obj.properties.behavior) && (
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#666] font-medium flex items-center gap-1">
                    <Zap size={10} className="text-blue-400" />
                    Spin / Oscillation Axis
                  </label>
                  <select
                    value={obj.properties.spinAxis || 'z'}
                    onChange={(e) => handlePropertyChange('spinAxis', e.target.value)}
                    className="bg-[#0A0A0A] text-[11px] p-2 rounded border border-[#222] text-white focus:border-blue-500 outline-none cursor-pointer"
                  >
                    <option value="x">X Axis (Pitch)</option>
                    <option value="y">Y Axis (Yaw)</option>
                    <option value="z">Z Axis (Roll)</option>
                  </select>
                </div>
              )}

              {Boolean(obj.properties.behavior && obj.properties.behavior !== 'play-sound' && obj.properties.behavior !== 'draggable') && (
                <div className="grid grid-cols-2 gap-2 bg-[#0A0A0A] p-2 rounded border border-[#222]">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-gray-400">Motion Speed</span>
                      <span className="text-blue-400 font-mono">{(obj.properties.behaviorSpeed ?? 1.0).toFixed(1)}x</span>
                    </div>
                    <input 
                      type="range"
                      min="0.2"
                      max="3.0"
                      step="0.1"
                      value={obj.properties.behaviorSpeed ?? 1.0}
                      onChange={(e) => handlePropertyChange('behaviorSpeed', parseFloat(e.target.value))}
                      className="accent-blue-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-gray-400">Motion Amplitude</span>
                      <span className="text-orange-400 font-mono">{(obj.properties.behaviorIntensity ?? 1.0).toFixed(1)}x</span>
                    </div>
                    <input 
                      type="range"
                      min="0.2"
                      max="3.0"
                      step="0.1"
                      value={obj.properties.behaviorIntensity ?? 1.0}
                      onChange={(e) => handlePropertyChange('behaviorIntensity', parseFloat(e.target.value))}
                      className="accent-orange-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* On Tap Audio Clip Configuration (when behavior === 'play-sound') */}
              {obj.properties.behavior === 'play-sound' && (
                <div className="flex flex-col gap-2.5 p-2.5 bg-[#0A0A0A] rounded border border-[#222]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#888] font-medium flex items-center gap-1">
                      <Volume2 size={11} className="text-pink-400" />
                      On Tap Audio Clip
                    </span>
                    {(obj.properties.interactionSoundUrl || obj.properties.soundUrl) && (
                      <button
                        onClick={() => playPreviewSound(obj.properties.interactionSoundUrl || obj.properties.soundUrl)}
                        className="flex items-center gap-1 px-1.5 py-0.5 bg-pink-600/10 hover:bg-pink-600/20 text-pink-400 border border-pink-500/20 rounded text-[8px] uppercase font-bold transition-colors"
                        title="Play Preview Sound"
                      >
                        <Play size={8} className="fill-pink-400/20" />
                        <span>Test Play</span>
                      </button>
                    )}
                  </div>
                  <MediaAssetPicker 
                    value={obj.properties.interactionSoundUrl || obj.properties.soundUrl || '/sounds/ui/click_soft.wav'}
                    onChange={(url) => {
                      handlePropertyChange('interactionSoundUrl', url);
                    }}
                    type="audio"
                    accept="audio/*"
                    placeholder="Select SFX or Paste URL..."
                  />
                  <div className="flex flex-col gap-1 mt-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-gray-400">Audio Volume</span>
                      <span className="text-pink-400 font-mono">{Math.round((obj.properties.interactionSoundVolume ?? 0.5) * 100)}%</span>
                    </div>
                    <input 
                      type="range"
                      min="0.0"
                      max="1.0"
                      step="0.05"
                      value={obj.properties.interactionSoundVolume ?? 0.5}
                      onChange={(e) => handlePropertyChange('interactionSoundVolume', parseFloat(e.target.value))}
                      className="accent-pink-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          </InspectorSection>
        )}

        {/* Entrance & Exit Transitions Section */}
        {objectSubPanel === 'animation' && obj.type !== 'imageTarget' && obj.type !== 'audio' && obj.type !== 'light' && (
          <InspectorSection
            title={
              <div className="flex items-center justify-between w-full pr-1">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={11} className="text-emerald-400" />
                  Entrance & Exit Transitions
                </span>
                {(obj.properties.entranceAnimation && obj.properties.entranceAnimation !== 'none') || (obj.properties.exitAnimation && obj.properties.exitAnimation !== 'none') ? (
                  <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase font-semibold animate-pulse">
                    Active
                  </span>
                ) : null}
              </div>
            }
            defaultOpen={Boolean(obj.properties.entranceAnimation && obj.properties.entranceAnimation !== 'none')}
          >
            <div className="flex flex-col gap-4">
              {/* Entrance Animation Configuration */}
              <div className="flex flex-col gap-2.5 p-2 rounded-lg bg-[#0E0E0E] border border-[#222]">
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                  🎬 Entrance Transition
                </span>
                
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[8px] text-gray-400 font-mono uppercase">Animation</label>
                    <select
                      value={obj.properties.entranceAnimation || 'none'}
                      onChange={(e) => handlePropertyChange('entranceAnimation', e.target.value)}
                      className="bg-[#141414] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      <option value="none">None (Instant)</option>
                      <option value="fade">Fade In</option>
                      <option value="zoom">Zoom / Scale Up</option>
                      <option value="bounce">Elastic Bounce</option>
                      <option value="spin">Spin & Scale In</option>
                      <option value="slide">Slide Up & Fade</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[8px] text-gray-400 font-mono uppercase">Trigger Event</label>
                    <select
                      value={obj.properties.entranceTrigger || 'auto'}
                      onChange={(e) => handlePropertyChange('entranceTrigger', e.target.value)}
                      className="bg-[#141414] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      <option value="auto">🚀 Auto (On Found)</option>
                      <option value="onTargetFound">🎯 Target Found</option>
                      <option value="onARSessionStart">🖥️ Session Start</option>
                      <option value="onSurfacePlaced">📍 Surface Placed</option>
                      <option value="onInteract">🖐️ Interactive Tap</option>
                    </select>
                  </div>
                </div>

                {obj.properties.entranceAnimation && obj.properties.entranceAnimation !== 'none' && (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-gray-400">Duration</span>
                      <span className="text-emerald-400 font-mono">{obj.properties.entranceDuration ?? 1000}ms</span>
                    </div>
                    <input 
                      type="range"
                      min="200"
                      max="5000"
                      step="100"
                      value={obj.properties.entranceDuration ?? 1000}
                      onChange={(e) => handlePropertyChange('entranceDuration', parseInt(e.target.value))}
                      className="accent-emerald-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Exit Animation Configuration */}
              <div className="flex flex-col gap-2.5 p-2 rounded-lg bg-[#0E0E0E] border border-[#222]">
                <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-1">
                  🎬 Exit Transition
                </span>
                
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[8px] text-gray-400 font-mono uppercase">Animation</label>
                    <select
                      value={obj.properties.exitAnimation || 'none'}
                      onChange={(e) => handlePropertyChange('exitAnimation', e.target.value)}
                      className="bg-[#141414] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-red-500 outline-none cursor-pointer"
                    >
                      <option value="none">None (Instant)</option>
                      <option value="fade">Fade Out</option>
                      <option value="zoom">Zoom / Scale Down</option>
                      <option value="bounce">Elastic Shrink</option>
                      <option value="spin">Spin & Shrink Out</option>
                      <option value="slide">Slide Down & Fade</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[8px] text-gray-400 font-mono uppercase">Trigger Event</label>
                    <select
                      value={obj.properties.exitTrigger || 'auto'}
                      onChange={(e) => handlePropertyChange('exitTrigger', e.target.value)}
                      className="bg-[#141414] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-red-500 outline-none cursor-pointer"
                    >
                      <option value="auto">🚀 Auto (On Lost)</option>
                      <option value="onTargetLost">🎯 Target Lost</option>
                      <option value="onARSessionEnd">🖥️ Session Ended</option>
                      <option value="onInteract">🖐️ Interactive Tap</option>
                    </select>
                  </div>
                </div>

                {obj.properties.exitAnimation && obj.properties.exitAnimation !== 'none' && (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-gray-400">Duration</span>
                      <span className="text-red-400 font-mono">{obj.properties.exitDuration ?? 1000}ms</span>
                    </div>
                    <input 
                      type="range"
                      min="200"
                      max="5000"
                      step="100"
                      value={obj.properties.exitDuration ?? 1000}
                      onChange={(e) => handlePropertyChange('exitDuration', parseInt(e.target.value))}
                      className="accent-red-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          </InspectorSection>
        )}

        {/* States Section */}
        {objectSubPanel === 'animation' && obj.type !== 'imageTarget' && obj.type !== 'light' && obj.type !== 'audio' && (
          <InspectorSection
            title={
              <>
                <Layers size={11} className="text-purple-400 fill-purple-500/20" />
                States
              </>
            }
            defaultOpen={true}
            rightElement={
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    copyObjectStates(selectedObjectId!);
                  }}
                  disabled={!obj.states || obj.states.length === 0}
                  className="p-1 rounded text-gray-400 hover:text-white bg-white/5 disabled:opacity-30 disabled:hover:text-gray-400 hover:bg-white/10 transition-all cursor-pointer select-none"
                  title="Copy all state configurations of this object"
                >
                  <Copy size={11} />
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    pasteObjectStates(selectedObjectId!);
                  }}
                  disabled={!copiedStates || copiedStates.length === 0}
                  className="p-1 rounded text-purple-400 hover:text-purple-300 bg-purple-500/10 disabled:opacity-30 disabled:hover:text-purple-400 disabled:bg-transparent hover:bg-purple-500/15 transition-all cursor-pointer select-none"
                  title="Paste copied state configurations to this object"
                >
                  <ClipboardCheck size={11} />
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    handleAddState();
                  }}
                  className="p-1 rounded text-purple-400 hover:text-purple-300 bg-purple-500/10 hover:bg-purple-500/15 transition-all cursor-pointer select-none"
                  title="Add new keyframe state"
                >
                  <Plus size={11} />
                </button>
              </div>
            }
          >
            <div className="flex flex-col gap-3">
              {/* Compact State Tabs Selector */}
              <div className="flex items-center gap-1.5 flex-wrap bg-[#111] p-1.5 rounded-lg border border-[#222]">
                {/* Base State Pill */}
                <button
                  onClick={() => setActiveStateId(null)}
                  className={cn(
                    "px-2.5 py-1 rounded text-[10px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer select-none",
                    (!activeStateId || activeStateId === 'base')
                      ? "bg-purple-600 text-white font-bold shadow-sm shadow-purple-500/30"
                      : "bg-[#1C1C1C] text-[#888] hover:text-white hover:bg-[#252525]"
                  )}
                >
                  <div className={cn("w-1.5 h-1.5 rounded-full", (!activeStateId || activeStateId === 'base') ? "bg-white" : "bg-purple-400")} />
                  Base State
                </button>

                {/* Custom State Pills */}
                {(obj.states || []).map((state: any) => {
                  const isActive = activeStateId === state.id;
                  return (
                    <button
                      key={state.id}
                      onClick={() => setActiveStateId(state.id)}
                      className={cn(
                        "px-2.5 py-1 rounded text-[10px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer select-none group",
                        isActive
                          ? "bg-purple-600 text-white font-bold shadow-sm shadow-purple-500/30"
                          : "bg-[#1C1C1C] text-[#888] hover:text-white hover:bg-[#252525]"
                      )}
                    >
                      <div className={cn("w-1.5 h-1.5 rounded-full", isActive ? "bg-white animate-pulse" : "bg-purple-400")} />
                      <span>{state.name}</span>
                    </button>
                  );
                })}

                {/* Add State Pill */}
                <button
                  onClick={handleAddState}
                  className="px-2 py-1 rounded text-[10px] font-bold text-purple-400 hover:text-white bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 transition-all flex items-center gap-1 cursor-pointer"
                  title="Add New Keyframe State"
                >
                  <Plus size={10} />
                  <span>New</span>
                </button>
              </div>

              {/* Active State Details Panel */}
              {(!activeStateId || activeStateId === 'base') ? (
                <div className="bg-[#161616] border border-[#262626] rounded-lg p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-purple-300 flex items-center gap-1.5">
                      <Sparkles size={11} className="text-purple-400" /> Base State Active
                    </span>
                    <span className="text-[9px] font-mono text-[#666]">Default</span>
                  </div>
                  <p className="text-[9px] text-[#888] leading-relaxed">
                    Base State is the default transform of your object. Click any state pill above or press <strong>+ New</strong> to create keyframe states for transitions.
                  </p>
                </div>
              ) : (
                (() => {
                  const activeStateObj = (obj.states || []).find((s: any) => s.id === activeStateId);
                  if (!activeStateObj) return null;
                  return (
                    <div key={activeStateObj.id} className="bg-[#161616] border border-purple-500/30 rounded-lg p-3 flex flex-col gap-2.5 relative shadow-lg shadow-purple-950/20">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-purple-300 font-mono uppercase tracking-wider flex items-center gap-1">
                            {editingRuleId === activeStateObj.id ? (
                              <input
                                type="text"
                                autoFocus
                                defaultValue={activeStateObj.name}
                                onBlur={(e) => {
                                  handleUpdateState(activeStateObj.id, { name: e.target.value });
                                  setEditingRuleId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleUpdateState(activeStateObj.id, { name: e.currentTarget.value });
                                    setEditingRuleId(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingRuleId(null);
                                  }
                                }}
                                className="bg-black text-white px-1.5 py-0.5 border border-purple-500 rounded outline-none text-[10px] w-28"
                              />
                            ) : (
                              <span className="flex items-center gap-1.5 cursor-pointer" onDoubleClick={() => setEditingRuleId(activeStateObj.id)}>
                                <Layers size={12} className="text-purple-400" />
                                <span className="font-bold text-white text-[11px]">{activeStateObj.name}</span>
                              </span>
                            )}
                          </span>
                          {editingRuleId !== activeStateObj.id && (
                            <button onClick={() => setEditingRuleId(activeStateObj.id)} className="text-[#666] hover:text-white p-0.5" title="Rename State">
                              <Edit2 size={10} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              useEditorStore.getState().copySingleState(activeStateObj);
                            }}
                            className="p-1 rounded text-gray-400 hover:text-purple-300 bg-[#222] hover:bg-[#2A2A2A] transition-colors cursor-pointer select-none"
                            title="Copy this single state configuration"
                          >
                            <Copy size={11} />
                          </button>
                          <button
                            onClick={() => {
                              handleUpdateState(activeStateObj.id, {
                                position: [...obj.position],
                                rotation: [...obj.rotation],
                                scale: [...obj.scale]
                              });
                            }}
                            className="p-1 rounded text-gray-400 hover:text-purple-300 bg-[#222] hover:bg-[#2A2A2A] transition-colors cursor-pointer select-none"
                            title="Sync transforms with Base state"
                          >
                            <RefreshCw size={11} />
                          </button>
                          <button 
                            onClick={() => handleRemoveState(activeStateObj.id)}
                            className="p-1 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer select-none"
                            title="Remove State"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>

                      {/* Editing guidance banner */}
                      <div className="bg-purple-950/30 border border-purple-800/40 rounded p-2 text-[9px] text-purple-200/90 leading-relaxed flex items-start gap-1.5">
                        <Sparkles size={12} className="text-purple-400 shrink-0 mt-0.5" />
                        <span>
                          <strong>Active State Selected:</strong> Adjust Position, Rotation, or Scale in the <strong>Transform panel above</strong> or drag the <strong>3D Gizmo</strong> in the viewport to update <strong>{activeStateObj.name}</strong>.
                        </span>
                      </div>

                      {/* Transform Values Summary */}
                      <div className="grid grid-cols-3 gap-1.5 text-[8px] font-mono bg-[#0D0D0D] p-2 rounded border border-[#222]">
                        <div className="flex flex-col">
                          <span className="text-[#555] font-bold">POS</span>
                          <span className="text-purple-300">{(activeStateObj.position || obj.position).map((v: number) => v.toFixed(1)).join(', ')}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[#555] font-bold">ROT</span>
                          <span className="text-purple-300">{(activeStateObj.rotation || obj.rotation).map((v: number) => Math.round(v)).join('°, ')}°</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[#555] font-bold">SCL</span>
                          <span className="text-purple-300">{(activeStateObj.scale || obj.scale).map((v: number) => v.toFixed(1)).join(', ')}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </InspectorSection>
        )}

        {/* Events Section */}
        {objectSubPanel === 'interactions' && obj.type !== 'imageTarget' && obj.type !== 'light' && obj.type !== 'audio' && (
          <InspectorSection
            title={
              <>
                <Zap size={11} className="text-blue-400 fill-blue-500/20" />
                Events
              </>
            }
            isOpen={isEventsSectionOpen}
            rightElement={
              <button
                onClick={(e) => {
                  e.preventDefault();
                  handleAddEvent();
                }}
                className="text-[9px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-blue-500/10 px-2 py-1 rounded hover:bg-blue-500/15 transition-all"
              >
                <Plus size={10} /> Add Event
              </button>
            }
          >
            <div className="flex flex-col gap-2.5">
              {(obj.events || []).length === 0 ? (
                <div className="border border-[#222] border-dashed rounded p-3 text-center text-[9px] text-[#555]">
                  No custom events configured for this object yet.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {(obj.events || []).map((evt: any) => {
                    const isExpanded = expandedRules[evt.id] ?? true;
                    return (
                      <div key={evt.id} className="bg-[#181818] border border-[#262626] rounded-lg p-2 flex flex-col gap-2 relative">
                        <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => toggleRuleExpansion(evt.id)}>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => toggleRuleExpansion(evt.id)} className="text-[#888] hover:text-white transition-colors">
                              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                            <span className="text-[9px] font-bold text-blue-400 font-mono uppercase tracking-wider flex items-center gap-1">
                              ⚡ {editingRuleId === evt.id ? (
                                <input
                                  type="text"
                                  autoFocus
                                  defaultValue={evt.name || 'Event'}
                                  onBlur={(e) => {
                                    handleUpdateEvent(evt.id, { name: e.target.value });
                                    setEditingRuleId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      handleUpdateEvent(evt.id, { name: e.currentTarget.value });
                                      setEditingRuleId(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingRuleId(null);
                                    }
                                  }}
                                  className="bg-black/50 text-white px-1 border border-blue-500 rounded outline-none w-24"
                                />
                              ) : (
                                <span onDoubleClick={() => setEditingRuleId(evt.id)}>{evt.name || 'Event'}</span>
                              )}
                            </span>
                            {editingRuleId !== evt.id && (
                              <button onClick={() => setEditingRuleId(evt.id)} className="text-[#555] hover:text-white p-1 ml-1" title="Rename Event">
                                <Edit2 size={10} />
                              </button>
                            )}
                          </div>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveEvent(evt.id);
                            }}
                            className="text-[#555] hover:text-red-400 transition-colors p-1 rounded hover:bg-black/25"
                            title="Remove Event"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                        
                        {isExpanded && (
                          <div className="flex flex-col gap-2 mt-1 border-t border-[#222] pt-2">
                            <div className="flex flex-col gap-1">
                              <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Trigger Event</label>
                              <select
                                value={evt.trigger}
                                onChange={(e) => handleUpdateEvent(evt.id, { trigger: e.target.value })}
                                className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                              >
                                <optgroup label="Augmented Reality (AR)">
                                  <option value="onImageTargetFound">🎯 AR Image Target Found (Target Detected)</option>
                                  <option value="onImageTargetLost">💨 AR Image Target Lost (Target Lost)</option>
                                  <option value="onFaceTargetFound">👤 AR Face Target Found (Face Detected)</option>
                                  <option value="onFaceTargetLost">👤 AR Face Target Lost (Face Lost)</option>
                                  <option value="onTargetFound">🔍 Any AR Target Found</option>
                                  <option value="onTargetLost">💨 Any AR Target Lost</option>
                                  <option value="onARSessionStart">✨ AR Tracking Session Started</option>
                                  <option value="onARSessionEnd">⏹️ AR Tracking Session Ended</option>
                                </optgroup>
                                <optgroup label="Interaction & Gestures">
                                  <option value="onTap">👆 On Tap (Click)</option>
                                  <option value="onDoubleTap">✌️ On Double Tap (Double Click)</option>
                                  <option value="onLongPress">⏱️ On Long Press / Hold</option>
                                  <option value="onPointerDown">⬇️ On Pointer Down (Touch Start)</option>
                                  <option value="onPointerUp">⬆️ On Pointer Up (Touch End)</option>
                                  <option value="onHoverEnter">🖱️ On Hover Enter (Pointer Over)</option>
                                  <option value="onHoverExit">🚪 On Hover Exit (Pointer Out)</option>
                                  <option value="onPointerMove">🖐️ On Pointer Move / Drag</option>
                                  <option value="onScroll">📜 On Scroll / Wheel</option>
                                  <option value="onKeyDown">⌨️ Key Down (Press)</option>
                                  <option value="onKeyUp">⌨️ Key Up (Release)</option>
                                  <option value="onProximityEnter">📏 Proximity Enter (Close Range)</option>
                                  <option value="onProximityExit">📏 Proximity Exit (Far Range)</option>
                                </optgroup>
                                <optgroup label="Lifecycle & Media">
                                  <option value="start">🚀 On Start (Scene Load)</option>
                                  <option value="onMediaPlay">▶️ On Media / Video Play</option>
                                  <option value="onMediaPause">⏸️ On Media / Video Pause</option>
                                  <option value="onMediaEnd">🏁 On Media / Video End</option>
                                  <option value="onAnimationStart">🎬 On Animation Start</option>
                                  <option value="onAnimationComplete">🎬 On Animation Complete</option>
                                  <option value="onVisible">👁️ On Object Visible</option>
                                  <option value="onHidden">🙈 On Object Hidden</option>
                                </optgroup>
                              </select>
                            </div>

                            {(evt.trigger === 'onKeyDown' || evt.trigger === 'onKeyUp') && (
                              <div className="flex flex-col gap-1">
                                <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Target Key</label>
                                <input
                                  type="text"
                                  maxLength={10}
                                  value={evt.triggerKey ?? ''}
                                  onChange={(e) => handleUpdateEvent(evt.id, { triggerKey: e.target.value })}
                                  placeholder="e.g. Space, Enter, a..."
                                  className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                />
                              </div>
                            )}

                            {/* Render Actions */}
                            <div className="flex flex-col gap-2 mt-2">
                              <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider border-b border-[#222] pb-1">Actions</label>
                              {(evt.actions || []).map((action: any, idx: number) => {
                                const isActionExpanded = expandedActions[action.id] ?? false;
                                return (
                                  <div key={action.id} className="flex flex-col gap-2 bg-[#222] rounded p-2 border border-[#333]">
                                    <div className="flex items-center justify-between border-b border-[#333]/60 pb-1.5 cursor-pointer select-none" onClick={() => toggleActionExpansion(action.id)}>
                                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                        <button onClick={() => toggleActionExpansion(action.id)} className="text-[#888] hover:text-white transition-colors">
                                          {isActionExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                        </button>
                                        
                                        {editingActionId === action.id ? (
                                          <input
                                            type="text"
                                            autoFocus
                                            defaultValue={action.name || `Action ${idx + 1}`}
                                            onBlur={(e) => {
                                              const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, name: e.target.value } : a);
                                              handleUpdateEvent(evt.id, { actions: updatedActions });
                                              setEditingActionId(null);
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, name: e.currentTarget.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                                setEditingActionId(null);
                                              } else if (e.key === 'Escape') {
                                                setEditingActionId(null);
                                              }
                                            }}
                                            className="bg-black/50 text-[10px] text-white px-1 border border-blue-500 rounded outline-none w-28 font-semibold"
                                          />
                                        ) : (
                                          <span 
                                            onDoubleClick={() => setEditingActionId(action.id)}
                                            className="text-[9px] font-bold text-gray-300 hover:text-white transition-colors cursor-pointer truncate max-w-[120px]"
                                            title="Double click to rename action"
                                          >
                                            {action.name || `${action.type.toUpperCase()} (Action ${idx + 1})`}
                                          </span>
                                        )}
                                        
                                        {editingActionId !== action.id && (
                                          <button 
                                            onClick={() => setEditingActionId(action.id)} 
                                            className="text-[#666] hover:text-white p-0.5" 
                                            title="Rename Action"
                                          >
                                            <Edit2 size={8} />
                                          </button>
                                        )}
                                      </div>
                                      
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const updatedActions = evt.actions.filter((a: any) => a.id !== action.id);
                                          handleUpdateEvent(evt.id, { actions: updatedActions });
                                        }}
                                        className="text-gray-500 hover:text-red-400 p-0.5 rounded transition-colors"
                                        title="Remove Action"
                                      >
                                        <Trash2 size={10} />
                                      </button>
                                    </div>

                                    {isActionExpanded && (
                                      <>
                                        <select
                                          value={action.type}
                                          onChange={(e) => {
                                            const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, type: e.target.value } : a);
                                            handleUpdateEvent(evt.id, { actions: updatedActions });
                                          }}
                                          className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                        >
                                          <optgroup label="YouTube Video Controls">
                                            <option value="youtubePlay">▶ Play YouTube Video</option>
                                            <option value="youtubePause">⏸ Pause YouTube Video</option>
                                            <option value="youtubeTogglePlay">⏯ Toggle Play/Pause YouTube</option>
                                            <option value="youtubeStop">⏹ Stop & Rewind YouTube</option>
                                            <option value="youtubeMute">🔇 Mute YouTube Video</option>
                                            <option value="youtubeUnmute">🔊 Unmute YouTube Video</option>
                                            <option value="youtubeSetVolume">🎚 Set YouTube Volume</option>
                                            <option value="youtubeSetQuality">🎬 Set YouTube Quality</option>
                                            <option value="youtubeSetDisplayMode">📺 Set YouTube Display Mode (3D/2D)</option>
                                            <option value="youtubeOpenOverlay">🪟 Open 2D YouTube Overlay</option>
                                            <option value="youtubeCloseOverlay">✖ Close 2D YouTube Overlay</option>
                                            <option value="youtubeToggleOverlay">🔄 Toggle 2D YouTube Overlay</option>
                                            <option value="youtubeSeekTo">⏩ Seek YouTube Video</option>
                                          </optgroup>
                                          <optgroup label="Video & Audio Controls">
                                            <option value="playVideo">🎬 Play Video</option>
                                            <option value="pauseVideo">⏸ Pause Video</option>
                                            <option value="stopVideo">⏹ Stop Video</option>
                                            <option value="setVideoVolume">🎚 Set Video Volume</option>
                                            <option value="setVideoMuted">🔇 Mute / Unmute Video</option>
                                            <option value="seekVideo">⏩ Seek Video</option>
                                            <option value="playSound">🔊 Play Sound / Audio</option>
                                            <option value="pauseSound">⏸ Pause Sound</option>
                                            <option value="stopSound">⏹ Stop Sound</option>
                                            <option value="setSoundVolume">🎚 Set Sound Volume</option>
                                          </optgroup>
                                          <optgroup label="3D Animation & States">
                                            <option value="transition">🔄 Transition State</option>
                                            <option value="triggerEntrance">✨ Trigger Entrance Animation</option>
                                            <option value="triggerExit">💨 Trigger Exit Animation</option>
                                            <option value="playAnimation">🎬 Play 3D Animation Track</option>
                                            <option value="pauseAnimation">⏸ Pause 3D Animation Track</option>
                                            <option value="stopAnimation">⏹ Stop 3D Animation Track</option>
                                            <option value="playModelAnimation">🤖 Play Model Animation</option>
                                            <option value="pauseModelAnimation">🤖 Pause Model Animation</option>
                                            <option value="stopModelAnimation">🤖 Stop Model Animation</option>
                                            <option value="seekModelAnimation">⏩ Seek / Scrub Model Time</option>
                                            <option value="toggleAnimationPlayPause">⏯ Toggle Play / Pause Animation</option>
                                            <option value="setAnimationSpeed">⚡ Set Animation Speed</option>
                                          </optgroup>
                                          <optgroup label="Visibility & Appearance">
                                            <option value="show">👁 Show Object</option>
                                            <option value="hide">🙈 Hide Object</option>
                                            <option value="toggleVisibility">🔄 Toggle Visibility</option>
                                            <option value="setColor">🎨 Set Color / Tint</option>
                                            <option value="setOpacity">🌫 Set Opacity</option>
                                            <option value="fadeIn">✨ Fade In</option>
                                            <option value="fadeOut">💨 Fade Out</option>
                                            <option value="setTextureUrl">🖼 Set Texture URL</option>
                                            <option value="centerTexture">🎯 Center Texture Alignment</option>
                                            <option value="toggleHideOverlap">💧 Toggle Hide Overlap</option>
                                            <option value="setHideOverlap">👁 Set Hide Overlap</option>
                                          </optgroup>
                                          <optgroup label="System & Interactivity">
                                            <option value="takeScreenshot">📸 Take AR Screenshot / Snapshot</option>
                                            <option value="openUrl">🌐 Open URL Link</option>
                                            <option value="toast">💬 Show Toast Notification</option>
                                            <option value="loadScene">🗺️ Load Scene</option>
                                            <option value="triggerHaptic">📳 Trigger Haptic Vibration</option>
                                            <option value="copyToClipboard">📋 Copy to Clipboard</option>
                                          </optgroup>
                                        </select>
                                        
                                        <div className="flex flex-col gap-1 mt-1">
                                          <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Target Object</label>
                                          <select
                                            value={action.targetId ?? ''}
                                            onChange={(e) => {
                                              const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, targetId: e.target.value } : a);
                                              handleUpdateEvent(evt.id, { actions: updatedActions });
                                            }}
                                            className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                          >
                                            <option value="">Current Object (Self)</option>
                                            {Object.values(objects).map((o: any) => (
                                              <option key={o.id} value={o.id}>{o.name}</option>
                                            ))}
                                          </select>
                                        </div>

                                        {(action.type === 'youtubeSetVolume' || action.type === 'setSoundVolume' || action.type === 'setVideoVolume') && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <div className="flex justify-between items-center">
                                              <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Volume Level ({action.volumeValue ?? 100}%)</label>
                                            </div>
                                            <div className="flex items-center gap-2 mt-1">
                                              <input
                                                type="range"
                                                min="0"
                                                max="100"
                                                step="1"
                                                value={action.volumeValue ?? 100}
                                                onChange={(e) => {
                                                  const val = parseInt(e.target.value, 10);
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, volumeValue: val } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="flex-1 accent-blue-500 h-1 bg-neutral-800 rounded-lg cursor-pointer"
                                              />
                                              <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                value={action.volumeValue ?? 100}
                                                onChange={(e) => {
                                                  const val = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, volumeValue: val } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="w-12 bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1 text-center font-mono"
                                              />
                                            </div>
                                          </div>
                                        )}

                                        {(action.type === 'youtubeSeekTo' || action.type === 'seekVideo') && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Seek Time (Seconds)</label>
                                            <input
                                              type="number"
                                              min="0"
                                              step="0.5"
                                              value={action.seekTime ?? 0}
                                              onChange={(e) => {
                                                const val = parseFloat(e.target.value) || 0;
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, seekTime: val } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono mt-1"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'setColor' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Target Color / Tint</label>
                                            <div className="flex items-center gap-2 mt-1">
                                              <input
                                                type="color"
                                                value={action.colorValue || '#3b82f6'}
                                                onChange={(e) => {
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, colorValue: e.target.value } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="w-7 h-7 rounded border border-neutral-700 bg-transparent cursor-pointer"
                                              />
                                              <input
                                                type="text"
                                                value={action.colorValue || '#3b82f6'}
                                                onChange={(e) => {
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, colorValue: e.target.value } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="flex-1 bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 font-mono"
                                              />
                                            </div>
                                          </div>
                                        )}

                                        {action.type === 'setOpacity' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <div className="flex justify-between items-center">
                                              <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Opacity ({((action.opacityValue ?? 1.0) * 100).toFixed(0)}%)</label>
                                            </div>
                                            <input
                                              type="range"
                                              min="0"
                                              max="1"
                                              step="0.05"
                                              value={action.opacityValue ?? 1.0}
                                              onChange={(e) => {
                                                const val = parseFloat(e.target.value);
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, opacityValue: val } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="w-full accent-blue-500 h-1 bg-neutral-800 rounded-lg cursor-pointer mt-1"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'triggerHaptic' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Vibration Duration (ms)</label>
                                            <select
                                              value={action.hapticDuration ?? 50}
                                              onChange={(e) => {
                                                const val = parseInt(e.target.value, 10);
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, hapticDuration: val } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none mt-1"
                                            >
                                              <option value={20}>Light Tap (20ms)</option>
                                              <option value={50}>Medium Impact (50ms)</option>
                                              <option value={100}>Heavy Pulse (100ms)</option>
                                              <option value={200}>Strong Alert (200ms)</option>
                                            </select>
                                          </div>
                                        )}

                                        {action.type === 'takeScreenshot' && (
                                          <div className="flex flex-col gap-2 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <div className="flex items-center gap-1.5 text-blue-400 text-[9px] font-mono uppercase tracking-wider font-semibold">
                                              <span>📸 Screenshot Settings</span>
                                            </div>
                                            
                                            <div className="flex flex-col gap-1">
                                              <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Watermark Text</label>
                                              <input
                                                type="text"
                                                placeholder="e.g. Captured with AR Studio"
                                                value={action.screenshotWatermark ?? ''}
                                                onChange={(e) => {
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, screenshotWatermark: e.target.value } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                              />
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 mt-1">
                                              <label className="flex items-center gap-1.5 text-[9px] text-neutral-300 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={action.screenshotIncludeTimestamp !== false}
                                                  onChange={(e) => {
                                                    const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, screenshotIncludeTimestamp: e.target.checked } : a);
                                                    handleUpdateEvent(evt.id, { actions: updatedActions });
                                                  }}
                                                  className="rounded accent-blue-500"
                                                />
                                                <span>Include Timestamp</span>
                                              </label>

                                              <label className="flex items-center gap-1.5 text-[9px] text-neutral-300 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={action.screenshotSound !== false}
                                                  onChange={(e) => {
                                                    const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, screenshotSound: e.target.checked } : a);
                                                    handleUpdateEvent(evt.id, { actions: updatedActions });
                                                  }}
                                                  className="rounded accent-blue-500"
                                                />
                                                <span>Shutter Sound</span>
                                              </label>

                                              <label className="flex items-center gap-1.5 text-[9px] text-neutral-300 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={action.screenshotFlash !== false}
                                                  onChange={(e) => {
                                                    const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, screenshotFlash: e.target.checked } : a);
                                                    handleUpdateEvent(evt.id, { actions: updatedActions });
                                                  }}
                                                  className="rounded accent-blue-500"
                                                />
                                                <span>Camera Flash</span>
                                              </label>
                                            </div>

                                            <div className="flex flex-col gap-1 mt-1">
                                              <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Trigger Mode</label>
                                              <select
                                                value={action.screenshotDirectDownload ? 'download' : action.screenshotDirectShare ? 'share' : 'modal'}
                                                onChange={(e) => {
                                                  const val = e.target.value;
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { 
                                                    ...a, 
                                                    screenshotDirectDownload: val === 'download',
                                                    screenshotDirectShare: val === 'share'
                                                  } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                              >
                                                <option value="modal">🪟 Open Snapshot Preview & Share Suite</option>
                                                <option value="download">💾 Direct Download to Device Storage</option>
                                                <option value="share">📱 Direct Native Web Share Sheet</option>
                                              </select>
                                            </div>
                                          </div>
                                        )}

                                        {action.type === 'copyToClipboard' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Text to Copy</label>
                                            <input
                                              type="text"
                                              placeholder="Text to copy..."
                                              value={action.clipboardText ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, clipboardText: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono mt-1"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'youtubeSetQuality' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Target Resolution / Quality</label>
                                            <select
                                              value={action.qualityValue ?? '720p'}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, qualityValue: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none mt-1"
                                            >
                                              <option value="auto">Auto (Adaptive)</option>
                                              <option value="1080p">1080p Full HD</option>
                                              <option value="720p">720p HD</option>
                                              <option value="480p">480p SD</option>
                                              <option value="360p">360p Compact</option>
                                              <option value="240p">240p Low</option>
                                            </select>
                                          </div>
                                        )}

                                        {action.type === 'youtubeSetDisplayMode' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Target Display Mode</label>
                                            <select
                                              value={action.youtubeDisplayMode ?? '2d'}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, youtubeDisplayMode: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none mt-1"
                                            >
                                              <option value="3d">3D World Panel</option>
                                              <option value="2d">2D Screen Overlay</option>
                                            </select>
                                          </div>
                                        )}

                                        {action.type === 'setTextureUrl' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Texture Image URL</label>
                                            <input
                                              type="text"
                                              placeholder="https://..."
                                              value={action.textureUrl ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, textureUrl: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono mt-1"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'setHideOverlap' && (
                                          <div className="flex flex-col gap-1 mt-2 p-2 bg-[#141414] border border-[#222] rounded-lg">
                                            <label className="text-[8px] text-[#888] font-mono uppercase tracking-wider">Hide Overlap Mode</label>
                                            <select
                                              value={action.hideOverlapValue === false ? 'false' : 'true'}
                                              onChange={(e) => {
                                                const val = e.target.value === 'true';
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, hideOverlapValue: val } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none mt-1"
                                            >
                                              <option value="true">ON (Hide transparent square background)</option>
                                              <option value="false">OFF (Normal Rendering)</option>
                                            </select>
                                          </div>
                                        )}

                                        {action.type === 'transition' && (
                                          <>
                                            <div className="flex flex-col gap-1 mt-1">
                                              <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Target State</label>
                                              <select
                                                value={action.transitionTargetStateId ?? ''}
                                                onChange={(e) => {
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, transitionTargetStateId: e.target.value } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                              >
                                                <option value="">Base State</option>
                                                {((action.targetId ? objects[action.targetId] : obj)?.states || []).map((s: any) => (
                                                  <option key={s.id} value={s.id}>{s.name}</option>
                                                ))}
                                              </select>
                                            </div>
                                            <div className="flex flex-col gap-1 mt-1">
                                              <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Duration (s)</label>
                                              <input
                                                type="number"
                                                step="0.1"
                                                value={action.transitionDuration ?? 1.0}
                                                onChange={(e) => {
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, transitionDuration: parseFloat(e.target.value) || 0 } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                }}
                                                className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                              />
                                            </div>
                                            
                                            {/* Visual Curve Editor UI */}
                                            <div className="flex flex-col gap-1.5 mt-2 p-2.5 bg-[#141414]/90 border border-neutral-800 rounded-xl">
                                              <div className="flex justify-between items-center mb-1">
                                                <label className="text-[9px] text-cyan-400 font-bold uppercase tracking-wider">Visual Curve Editor</label>
                                                <span className="text-[7px] text-[#555] font-mono">Live Preview</span>
                                              </div>
                                              
                                              {(() => {
                                                const currentEasing = action.transitionEasing ?? 'linear';
                                                const isCubicBezier = currentEasing.startsWith('cubic-bezier(');
                                                
                                                let x1 = 0.25, y1 = 0.1, x2 = 0.25, y2 = 1.0;
                                                if (isCubicBezier) {
                                                  const match = currentEasing.match(/cubic-bezier\(([^,]+),([^,]+),([^,]+),([^)]+)\)/);
                                                  if (match) {
                                                    x1 = parseFloat(match[1]) || 0.25;
                                                    y1 = parseFloat(match[2]) || 0.1;
                                                    x2 = parseFloat(match[3]) || 0.25;
                                                    y2 = parseFloat(match[4]) || 1.0;
                                                  }
                                                }
                                                
                                                const selectValue = isCubicBezier ? 'custom' : currentEasing;

                                                const updateBezier = (newX1: number, newY1: number, newX2: number, newY2: number) => {
                                                  const str = `cubic-bezier(${newX1.toFixed(2)},${newY1.toFixed(2)},${newX2.toFixed(2)},${newY2.toFixed(2)})`;
                                                  const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, transitionEasing: str } : a);
                                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                                };

                                                return (
                                                  <div className="flex flex-col gap-2">
                                                    <select
                                                      value={selectValue}
                                                      onChange={(e) => {
                                                        let val = e.target.value;
                                                        if (val === 'custom') {
                                                          val = 'cubic-bezier(0.25,0.10,0.25,1.00)';
                                                        }
                                                        const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, transitionEasing: val } : a);
                                                        handleUpdateEvent(evt.id, { actions: updatedActions });
                                                      }}
                                                      className="bg-[#0A0A0A] text-[10px] text-white border border-[#222] rounded p-1.5 focus:border-cyan-500 outline-none w-full font-medium"
                                                    >
                                                      <option value="linear">Linear</option>
                                                      <option value="ease-in">Ease In (Quadratic)</option>
                                                      <option value="ease-out">Ease Out (Quadratic)</option>
                                                      <option value="ease-in-out">Ease In-Out</option>
                                                      <option value="elastic">Elastic Wobble</option>
                                                      <option value="bounce">Physics Bounce</option>
                                                      <option value="custom">Custom Cubic Bezier ✎</option>
                                                    </select>

                                                    {/* SVG Curve Canvas */}
                                                     <EasingCurveCanvas
                                                       transitionEasing={action.transitionEasing}
                                                       isCubicBezier={isCubicBezier}
                                                       x1={x1}
                                                       y1={y1}
                                                       x2={x2}
                                                       y2={y2}
                                                     />

                                                     {/* Interactive Bezier Sliders */}
                                                    {isCubicBezier && (
                                                      <div className="flex flex-col gap-1.5 bg-black/40 p-2 rounded border border-neutral-800 animate-in fade-in duration-150">
                                                        <div className="flex items-center justify-between gap-2">
                                                          <span className="text-[8px] text-pink-500 font-bold uppercase tracking-wider">C1 (X, Y):</span>
                                                          <div className="flex gap-1.5 flex-1 justify-end items-center">
                                                            <input 
                                                              type="range" 
                                                              min="0" 
                                                              max="1" 
                                                              step="0.05" 
                                                              value={x1} 
                                                              onChange={(e) => updateBezier(parseFloat(e.target.value), y1, x2, y2)} 
                                                              className="accent-pink-500 h-1 w-14 cursor-pointer"
                                                              title="Control Point 1 X"
                                                            />
                                                            <span className="text-[8px] font-mono text-gray-400 w-6 text-right">{x1.toFixed(2)}</span>
                                                            <input 
                                                              type="range" 
                                                              min="-1" 
                                                              max="2" 
                                                              step="0.05" 
                                                              value={y1} 
                                                              onChange={(e) => updateBezier(x1, parseFloat(e.target.value), x2, y2)} 
                                                              className="accent-pink-500 h-1 w-14 cursor-pointer"
                                                              title="Control Point 1 Y"
                                                            />
                                                            <span className="text-[8px] font-mono text-gray-400 w-6 text-right">{y1.toFixed(2)}</span>
                                                          </div>
                                                        </div>
                                                        
                                                        <div className="flex items-center justify-between gap-2">
                                                          <span className="text-[8px] text-blue-500 font-bold uppercase tracking-wider">C2 (X, Y):</span>
                                                          <div className="flex gap-1.5 flex-1 justify-end items-center">
                                                            <input 
                                                              type="range" 
                                                              min="0" 
                                                              max="1" 
                                                              step="0.05" 
                                                              value={x2} 
                                                              onChange={(e) => updateBezier(x1, y1, parseFloat(e.target.value), y2)} 
                                                              className="accent-blue-500 h-1 w-14 cursor-pointer"
                                                              title="Control Point 2 X"
                                                            />
                                                            <span className="text-[8px] font-mono text-gray-400 w-6 text-right">{x2.toFixed(2)}</span>
                                                            <input 
                                                              type="range" 
                                                              min="-1" 
                                                              max="2" 
                                                              step="0.05" 
                                                              value={y2} 
                                                              onChange={(e) => updateBezier(x1, y1, x2, parseFloat(e.target.value))} 
                                                              className="accent-blue-500 h-1 w-14 cursor-pointer"
                                                              title="Control Point 2 Y"
                                                            />
                                                            <span className="text-[8px] font-mono text-gray-400 w-6 text-right">{y2.toFixed(2)}</span>
                                                          </div>
                                                        </div>
                                                      </div>
                                                    )}

                                         {action.type === 'seekModelAnimation' && (
                                           <div className="flex flex-col gap-1 mt-1">
                                             <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Seek Time (Seconds)</label>
                                             <input
                                               type="number"
                                               step="0.05"
                                               min="0"
                                               value={action.seekTime ?? 0}
                                               onChange={(e) => {
                                                 const val = parseFloat(e.target.value) || 0;
                                                 const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, seekTime: val } : a);
                                                 handleUpdateEvent(evt.id, { actions: updatedActions });
                                               }}
                                               className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                             />
                                           </div>
                                         )}

                                         {action.type === 'setAnimationSpeed' && (
                                           <div className="flex flex-col gap-1 mt-1">
                                             <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Speed Multiplier (e.g. 0.5, 1.0, 2.0)</label>
                                             <input
                                               type="number"
                                               step="0.1"
                                               min="0.1"
                                               max="5.0"
                                               value={action.animationSpeedValue ?? 1.0}
                                               onChange={(e) => {
                                                 const val = parseFloat(e.target.value) || 1.0;
                                                 const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, animationSpeedValue: val } : a);
                                                 handleUpdateEvent(evt.id, { actions: updatedActions });
                                               }}
                                               className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                             />
                                           </div>
                                         )}
                                                  </div>
                                                );
                                              })()}
                                            </div>
                                          </>
                                        )}

                                        {action.type === 'playSound' && (
                                          <div className="flex flex-col gap-1 mt-1">
                                            <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Audio Sound</label>
                                            <select
                                              value={action.soundUrl ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, soundUrl: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                            >
                                              <option value="">(Select Sound)</option>
                                              {SOUND_OPTIONS.filter(opt => opt.value !== '').map(opt => (
                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                              ))}
                                              {useEditorStore.getState().assets.filter(a => a.type === 'audio').map(a => (
                                                <option key={a.id} value={a.url}>{a.name}</option>
                                              ))}
                                            </select>
                                          </div>
                                        )}

                                        {action.type === 'openUrl' && (
                                          <div className="flex flex-col gap-1 mt-1">
                                            <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">URL Link</label>
                                            <input
                                              type="text"
                                              value={action.url ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, url: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              placeholder="https://..."
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'toast' && (
                                          <div className="flex flex-col gap-1 mt-1">
                                            <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Message</label>
                                            <input
                                              type="text"
                                              value={action.toastMessage ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, toastMessage: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              placeholder="e.g. Hello!"
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                            />
                                          </div>
                                        )}

                                        {action.type === 'loadScene' && (
                                          <div className="flex flex-col gap-1 mt-1">
                                            <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Target Scene</label>
                                            <select
                                              value={action.targetSceneId ?? ''}
                                              onChange={(e) => {
                                                const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, targetSceneId: e.target.value } : a);
                                                handleUpdateEvent(evt.id, { actions: updatedActions });
                                              }}
                                              className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none"
                                            >
                                              <option value="">(Select Scene)</option>
                                              {scenes && Object.values(scenes).map((s: any) => (
                                                <option key={s.id} value={s.id}>{s.name || `Scene: ${s.id}`}</option>
                                              ))}
                                            </select>
                                          </div>
                                        )}

                                        {(action.type === 'playAnimation' || action.type === 'playModelAnimation') && (
                                          <div className="flex flex-col gap-1 mt-1">
                                            <label className="text-[8px] text-[#666] font-mono uppercase tracking-wider">Animation Track to Play</label>
                                            {(() => {
                                              const targetObj = action.targetId ? objects[action.targetId] : obj;
                                              const anims = targetObj?.properties?.discoveredAnimations || [];
                                              if (anims.length > 0) {
                                                return (
                                                  <select
                                                    value={action.animationClipName ?? ''}
                                                    onChange={(e) => {
                                                      const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, animationClipName: e.target.value } : a);
                                                      handleUpdateEvent(evt.id, { actions: updatedActions });
                                                    }}
                                                    className="bg-[#0A0A0A] text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                                  >
                                                    <option value="">Default / First Clip</option>
                                                    {anims.map((name: string) => (
                                                      <option key={name} value={name}>{name}</option>
                                                    ))}
                                                  </select>
                                                );
                                              } else {
                                                return (
                                                  <input
                                                    type="text"
                                                    value={action.animationClipName ?? ''}
                                                    onChange={(e) => {
                                                      const updatedActions = evt.actions.map((a: any) => a.id === action.id ? { ...a, animationClipName: e.target.value } : a);
                                                      handleUpdateEvent(evt.id, { actions: updatedActions });
                                                    }}
                                                    placeholder="Track name, e.g., Walk..."
                                                    className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-blue-500 outline-none font-mono"
                                                  />
                                                );
                                              }
                                            })()}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                              
                              <button
                                onClick={() => {
                                  const actionId = Math.random().toString(36).substring(2, 9);
                                  setExpandedActions(prev => ({ ...prev, [actionId]: true }));
                                  const updatedActions = [...(evt.actions || []), {
                                    id: actionId,
                                    type: 'transition',
                                    transitionTargetStateId: '',
                                    transitionDuration: 1.0,
                                  }];
                                  handleUpdateEvent(evt.id, { actions: updatedActions });
                                }}
                                className="w-full text-[9px] font-bold text-gray-400 hover:text-white flex items-center justify-center gap-1 bg-black/30 p-1.5 rounded transition-all mt-1 border border-[#333] hover:border-blue-500/50"
                              >
                                <Plus size={9} /> Add Action
                              </button>
                            </div>

                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </InspectorSection>
        )}



        {/* Core Geometry & Media Specific Custom UI */}
        {objectSubPanel === 'material' && (
        <InspectorSection title="Entity Parameters">
          
          <div className="flex flex-col gap-4">
            {/* --- 1. PRIMITIVES SECTION --- */}
            {['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'circle', 'pyramid', 'capsule', 'dodecahedron', 'octahedron', 'icosahedron', 'knot'].includes(obj.type) && (
              <>
                <ModelMaterialEditor 
                  obj={obj} 
                  handlePropertyChange={handlePropertyChange} 
                  handleMultiplePropertiesChange={handleMultiplePropertiesChange} 
                />
              </>
            )}

            {obj.type === 'circle' && (
              <div className="bg-[#141414] border border-[#222] p-3 rounded-xl flex flex-col gap-3">
                <span className="text-[10px] font-bold text-pink-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-[#222] pb-2">
                  <Compass size={13} /> Circle Geometry Options
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-400 font-medium">Radius</span>
                    <span className="text-pink-400 font-mono">{(obj.properties.radius ?? 0.5).toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="5.0"
                    step="0.05"
                    value={obj.properties.radius ?? 0.5}
                    onChange={(e) => handlePropertyChange('radius', parseFloat(e.target.value))}
                    className="accent-pink-500 w-full h-1 cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-gray-400 font-medium">Radial Segments</span>
                    <span className="text-pink-400 font-mono">{obj.properties.segments ?? 64}</span>
                  </div>
                  <input
                    type="range"
                    min="8"
                    max="128"
                    step="4"
                    value={obj.properties.segments ?? 64}
                    onChange={(e) => handlePropertyChange('segments', parseInt(e.target.value))}
                    className="accent-pink-500 w-full h-1 cursor-pointer"
                  />
                </div>
              </div>
            )}
            {false && ['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane'].includes(obj.type) && (
              <div className="bg-[#141414]/80 border border-[#222] rounded-xl p-3 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-[#222] pb-2">
                  <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Sliders size={12} className="text-blue-400" />
                    Material Studio
                  </span>
                  <span className="text-[9px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded font-mono font-bold tracking-wider uppercase">
                    {(obj.properties.shaderType || 'standard')} SHADER
                  </span>
                </div>

                {/* Material Editor Sub-tabs */}
                <div className="flex overflow-x-auto gap-1 pb-1 scrollbar-thin scrollbar-thumb-[#222]">
                  {[
                    { id: 'presets', label: 'Presets' },
                    { id: 'base', label: 'Base' },
                    { id: 'specular', label: 'Reflection' },
                    { id: 'emissive', label: 'Glow' },
                    { id: 'transmission', label: 'Glass' },
                    { id: 'textures', label: 'Maps' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setMaterialTab(tab.id as any)}
                      className={`px-2.5 py-1 rounded text-[9px] font-bold uppercase transition-all shrink-0 ${
                        materialTab === tab.id
                          ? 'bg-blue-600/10 text-blue-400 border border-blue-500/30 font-extrabold'
                          : 'bg-black/30 text-gray-500 hover:text-white border border-transparent'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Sub-tab content */}
                
                {/* 1. PRESETS TAB */}
                {materialTab === 'presets' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex gap-1 pb-1.5 overflow-x-auto scrollbar-none border-b border-[#222] -mx-1 px-1">
                      {['All', 'Metals', 'Glass & Gems', 'Toon & Comic', 'Stone & Ceramic', 'Sci-Fi'].map(category => (
                        <button
                          key={category}
                          onClick={() => setSelectedMaterialCategory(category)}
                          className={`px-2 py-0.5 rounded-full text-[8.5px] font-bold uppercase tracking-wider transition-all shrink-0 ${
                            selectedMaterialCategory === category
                              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                              : 'bg-black/30 text-gray-500 hover:text-white border border-transparent'
                          }`}
                        >
                          {category}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 max-h-[280px] overflow-y-auto pr-1">
                      {MATERIAL_LIBRARY.filter(preset => selectedMaterialCategory === 'All' || preset.category === selectedMaterialCategory).map(preset => {
                        const isCurrentlyApplied = 
                          obj.properties.color === preset.properties.color &&
                          (obj.properties.roughness ?? 0.5) === preset.properties.roughness &&
                          (obj.properties.metalness ?? 0.1) === preset.properties.metalness &&
                          (obj.properties.transmission ?? 0) === (preset.properties.transmission ?? 0) &&
                          (obj.properties.shaderType || 'standard') === (preset.properties.shaderType || 'standard');

                        const shaderType = preset.properties.shaderType || 'standard';
                        const shaderBadges: Record<string, string> = {
                          standard: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
                          physical: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
                          toon: 'bg-green-500/15 text-green-400 border-green-500/20',
                          basic: 'bg-orange-500/15 text-orange-400 border-orange-500/20',
                          normal: 'bg-rose-500/15 text-rose-400 border-rose-500/20',
                        };

                        return (
                          <button
                            key={preset.id}
                            onClick={() => {
                              // Build atomic batch updates
                              const updates: Record<string, any> = { ...preset.properties };
                              
                              // Reset maps that aren't defined in the preset to clear previous maps
                              const mapKeys = [
                                'textureUrl', 'normalMapUrl', 'roughnessMapUrl', 
                                'metalnessMapUrl', 'displacementMapUrl'
                              ];
                              mapKeys.forEach(key => {
                                if (!(key in updates)) {
                                  updates[key] = '';
                                }
                              });
                              
                              handleMultiplePropertiesChange(updates);
                            }}
                            className={`p-2 rounded-xl border text-left flex flex-col gap-1.5 transition-all duration-300 group ${
                              isCurrentlyApplied 
                                ? 'bg-blue-600/15 border-blue-500 shadow-lg shadow-blue-500/10' 
                                : 'bg-[#18181b]/50 border-[#222] hover:border-gray-500 hover:bg-black/30'
                            }`}
                          >
                            {/* Material Preview Thumbnail */}
                            <div className="w-full h-16 rounded-lg overflow-hidden shrink-0 border border-white/10 relative bg-[#111]">
                              <img 
                                src={preset.previewUrl} 
                                alt={preset.name} 
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                              <span className={`absolute bottom-1 left-1 text-[7px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider border backdrop-blur-[2px] ${shaderBadges[shaderType] || shaderBadges.standard}`}>
                                {shaderType}
                              </span>
                            </div>

                            <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                              <span className="text-[10px] font-extrabold text-white truncate leading-tight group-hover:text-blue-300 transition-colors">
                                {preset.name}
                              </span>
                              <span className="text-[8px] text-gray-500 line-clamp-2 leading-relaxed">
                                {preset.description}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 2. BASE PROPERTIES TAB */}
                {materialTab === 'base' && (
                  <div className="flex flex-col gap-3.5">
                    {/* Shader Model Selector */}
                    <div className="flex flex-col gap-1.5 pb-2.5 border-b border-[#222]">
                      <label className="text-[9px] text-[#888] font-bold uppercase tracking-wider">Shader Model</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'standard', name: 'Standard (PBR)', desc: 'Realistic lighting & shadows', activeColor: 'border-blue-500 text-blue-400 bg-blue-500/5' },
                          { id: 'physical', name: 'Physical', desc: 'Advanced clearcoat, glass', activeColor: 'border-purple-500 text-purple-400 bg-purple-500/5' },
                          { id: 'toon', name: 'Cel / Toon 🎨', desc: 'Sharp cartoon style rendering', activeColor: 'border-green-500 text-green-400 bg-green-500/5' },
                          { id: 'basic', name: 'Flat / Basic ⬜', desc: 'Unlit solid surface color', activeColor: 'border-orange-500 text-orange-400 bg-orange-500/5' },
                          { id: 'normal', name: 'Normals 🌀', desc: 'Renders face-direction vector', activeColor: 'border-rose-500 text-rose-400 bg-rose-500/5' }
                        ].map((s) => {
                          const isActive = (obj.properties.shaderType || 'standard') === s.id;
                          return (
                            <button
                              key={s.id}
                              onClick={() => handlePropertyChange('shaderType', s.id)}
                              className={`p-1.5 rounded-lg border text-left flex flex-col gap-0.5 transition-all duration-200 cursor-pointer ${
                                isActive 
                                  ? `${s.activeColor} shadow-md` 
                                  : 'bg-black/40 border-[#222] text-gray-400 hover:border-[#333] hover:text-white hover:bg-black/60'
                              }`}
                            >
                              <span className="text-[9.5px] font-extrabold leading-tight">
                                {s.name}
                              </span>
                              <span className="text-[7.5px] text-gray-500 leading-snug">
                                {s.desc}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Base Color */}
                    <MaterialColorPicker 
                      value={obj.properties.color || '#ffffff'}
                      onChange={(newHex) => handlePropertyChange('color', newHex)}
                      label="Base Color"
                      defaultExpanded={false}
                    />

                    {/* Opacity */}
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#666]">Opacity</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.opacity ?? 1.0).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.01" 
                        value={obj.properties.opacity ?? 1.0} 
                        onChange={(e) => handlePropertyChange('opacity', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Basic Toggles */}
                    <div className="flex flex-col gap-2 mt-1 border-t border-[#222] pt-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#666]">Wireframe Mode</span>
                        <VisualCheckbox 
                          checked={obj.properties.wireframe ?? false}
                          onChange={(v) => handlePropertyChange('wireframe', v)}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#666]">Double-Sided Render</span>
                        <VisualCheckbox 
                          checked={obj.properties.doubleSided ?? false}
                          onChange={(v) => handlePropertyChange('doubleSided', v)}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#666]">Low-Poly Flat Shading</span>
                        <VisualCheckbox 
                          checked={obj.properties.flatShading ?? false}
                          onChange={(v) => handlePropertyChange('flatShading', v)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. REFLECTION / SPECULAR TAB */}
                {materialTab === 'specular' && (
                  <div className="flex flex-col gap-3.5">
                    {/* Roughness */}
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Roughness</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.roughness ?? 0.5).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.01" 
                        value={obj.properties.roughness ?? 0.5} 
                        onChange={(e) => handlePropertyChange('roughness', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Metalness */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Metalness</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.metalness ?? 0.1).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.01" 
                        value={obj.properties.metalness ?? 0.1} 
                        onChange={(e) => handlePropertyChange('metalness', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Clearcoat */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Clearcoat Overlay</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.clearcoat ?? 0.0).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.01" 
                        value={obj.properties.clearcoat ?? 0.0} 
                        onChange={(e) => handlePropertyChange('clearcoat', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Clearcoat Roughness */}
                    { (obj.properties.clearcoat ?? 0) > 0 && (
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#666]">Clearcoat Roughness</span>
                          <span className="text-gray-400 font-mono">{(obj.properties.clearcoatRoughness ?? 0.1).toFixed(2)}</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="1" 
                          step="0.01" 
                          value={obj.properties.clearcoatRoughness ?? 0.1} 
                          onChange={(e) => handlePropertyChange('clearcoatRoughness', parseFloat(e.target.value))}
                          className="accent-blue-500 w-full h-1 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 4. GLOW / EMISSIVE TAB */}
                {materialTab === 'emissive' && (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Self-Emissive Glow</span>
                      <VisualCheckbox 
                        checked={!!obj.properties.emissiveIntensity && obj.properties.emissiveColor !== '#000000'}
                        onChange={(checked) => {
                          if (checked) {
                            handlePropertyChange('emissiveColor', obj.properties.color || '#3b82f6');
                            handlePropertyChange('emissiveIntensity', 1.5);
                          } else {
                            handlePropertyChange('emissiveColor', '#000000');
                            handlePropertyChange('emissiveIntensity', 0);
                          }
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-3 border-t border-[#222] pt-3">
                      {/* Emissive Color */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[9px] text-[#666]">Glow Color</label>
                        <div className="flex items-center gap-2">
                          <input 
                            type="color" 
                            value={obj.properties.emissiveColor || '#000000'}
                            onChange={(e) => handlePropertyChange('emissiveColor', e.target.value)}
                            className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0 outline-none animate-none"
                          />
                          <input 
                            type="text" 
                            value={obj.properties.emissiveColor || '#000000'}
                            onChange={(e) => handlePropertyChange('emissiveColor', e.target.value)}
                            className="bg-[#0A0A0A] text-[9px] p-2 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
                          />
                        </div>
                      </div>

                      {/* Emissive Intensity */}
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#666]">Glow Intensity</span>
                          <span className="text-gray-400 font-mono">{(obj.properties.emissiveIntensity ?? 0.0).toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="10" 
                          step="0.1" 
                          value={obj.properties.emissiveIntensity ?? 0.0} 
                          onChange={(e) => handlePropertyChange('emissiveIntensity', parseFloat(e.target.value))}
                          className="accent-blue-500 w-full h-1 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. GLASS / TRANSMISSION TAB */}
                {materialTab === 'transmission' && (
                  <div className="flex flex-col gap-3.5">
                    {/* Transmission slider */}
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Transmission (Transparency)</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.transmission ?? 0.0).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.01" 
                        value={obj.properties.transmission ?? 0.0} 
                        onChange={(e) => handlePropertyChange('transmission', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Thickness slider */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Glass Thickness</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.thickness ?? 0.0).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="10" 
                        step="0.1" 
                        value={obj.properties.thickness ?? 0.0} 
                        onChange={(e) => handlePropertyChange('thickness', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>

                    {/* Index of Refraction (IOR) */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#888] font-bold uppercase tracking-wider text-[9px]">Index of Refraction (IOR)</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.ior ?? 1.5).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="1" 
                        max="2.5" 
                        step="0.01" 
                        value={obj.properties.ior ?? 1.5} 
                        onChange={(e) => handlePropertyChange('ior', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                {/* 6. TEXTURES & MAPS TAB */}
                {materialTab === 'textures' && (
                  <div className="flex flex-col gap-4">
                    <p className="text-[8px] text-gray-500 leading-normal">
                      Map textures directly onto material channels. High-contrast images can act as roughness/metalness guides or surface normal dimples!
                    </p>

                    {/* Texture Map */}
                    <div className="flex flex-col gap-2">
                      <MediaAssetPicker 
                        value={obj.properties.textureUrl || ''}
                        onChange={(url) => handlePropertyChange('textureUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Select Image Asset..."
                        label="Texture Base Map"
                      />
                      <TextureThumbnailGrid
                        value={obj.properties.textureUrl || ''}
                        onChange={(url) => handlePropertyChange('textureUrl', url)}
                        presets={MEDIA_PRESETS['image']}
                      />
                    </div>

                    {/* Normal Map */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <MediaAssetPicker 
                        value={obj.properties.normalMapUrl || ''}
                        onChange={(url) => handlePropertyChange('normalMapUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Select Normal Map (Purple shape)..."
                        label="Normal Surface Bump Map"
                      />
                      {obj.properties.normalMapUrl && (
                        <div className="flex flex-col gap-1 mt-1">
                          <div className="flex justify-between text-[9px]">
                            <span className="text-gray-400">Normal Scale Intensity: {obj.properties.normalScale ?? 1}</span>
                          </div>
                          <input 
                            type="range" 
                            min="-2" 
                            max="2" 
                            step="0.1" 
                            value={obj.properties.normalScale ?? 1}
                            onChange={(e) => handlePropertyChange('normalScale', parseFloat(e.target.value))}
                            className="accent-blue-500 w-full h-1 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>

                    {/* Roughness Map */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <MediaAssetPicker 
                        value={obj.properties.roughnessMapUrl || ''}
                        onChange={(url) => handlePropertyChange('roughnessMapUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Select Roughness Grayscale Map..."
                        label="Roughness Channel Guide Map"
                      />
                    </div>

                    {/* Metalness Map */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <MediaAssetPicker 
                        value={obj.properties.metalnessMapUrl || ''}
                        onChange={(url) => handlePropertyChange('metalnessMapUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Select Metalness Grayscale Map..."
                        label="Metalness Channel Guide Map"
                      />
                    </div>

                    {/* Displacement Map */}
                    <div className="flex flex-col gap-1 border-t border-[#222] pt-2.5">
                      <MediaAssetPicker 
                        value={obj.properties.displacementMapUrl || ''}
                        onChange={(url) => handlePropertyChange('displacementMapUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Select Displacement Map..."
                        label="Displacement (Height) Map"
                      />
                      {obj.properties.displacementMapUrl && (
                        <div className="flex flex-col gap-1 mt-1">
                          <div className="flex justify-between text-[9px]">
                            <span className="text-gray-400">Height Displacement Scale: {obj.properties.displacementScale ?? 0.05}</span>
                          </div>
                          <input 
                            type="range" 
                            min="0" 
                            max="0.5" 
                            step="0.01" 
                            value={obj.properties.displacementScale ?? 0.05}
                            onChange={(e) => handlePropertyChange('displacementScale', parseFloat(e.target.value))}
                            className="accent-blue-500 w-full h-1 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>

                    {/* Texture Repeat Coordinates */}
                    {(obj.properties.textureUrl || obj.properties.normalMapUrl || obj.properties.roughnessMapUrl || obj.properties.metalnessMapUrl || obj.properties.displacementMapUrl) && (
                      <div className="bg-[#1A1A1A]/30 border border-[#222] rounded-lg p-2.5 mt-2 flex flex-col gap-2.5">
                        <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Map Wrapping & Repeat</span>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[8px] text-[#666]">Repeat X: {obj.properties.textureRepeatX ?? 1}</label>
                            <input 
                              type="range" 
                              min="1" 
                              max="10" 
                              step="1"
                              value={obj.properties.textureRepeatX ?? 1}
                              onChange={(e) => handlePropertyChange('textureRepeatX', parseInt(e.target.value))}
                              className="accent-blue-500 w-full h-1 cursor-pointer"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[8px] text-[#666]">Repeat Y: {obj.properties.textureRepeatY ?? 1}</label>
                            <input 
                              type="range" 
                              min="1" 
                              max="10" 
                              step="1"
                              value={obj.properties.textureRepeatY ?? 1}
                              onChange={(e) => handlePropertyChange('textureRepeatY', parseInt(e.target.value))}
                              className="accent-blue-500 w-full h-1 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Texture size performance optimizer */}
                    <TextureOptimizerPanel obj={obj} handlePropertyChange={handlePropertyChange} />
                  </div>
                )}
              </div>
            )}

            {/* --- 2. 3D TEXT SECTION --- */}
            {obj.type === 'text' && (
              <div className="flex flex-col gap-3">
                {/* Typography Studio Quick Flyout Launcher */}
                <div className="bg-cyan-500/10 border border-cyan-500/25 rounded-xl p-3 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shrink-0">
                      <Type size={14} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-[11px] font-bold text-white leading-tight">Typography Studio</h4>
                      <p className="text-[9px] text-gray-400 truncate">Font pairings, typographic hierarchy & styling</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveFlyout('typography')}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-cyan-500 hover:bg-cyan-400 text-black shrink-0 transition-all cursor-pointer shadow"
                  >
                    Open Studio ↗
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#666] font-medium">Text Content</label>
                  <BufferedTextArea 
                    value={obj.properties.text || ''}
                    onChange={(val) => handlePropertyChange('text', val)}
                    className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-blue-500 outline-none h-16 resize-none"
                  />
                </div>

                {/* Preset Text Styles Grid with Live Preview */}
                <div className="bg-[#141414] border border-[#262626] rounded-lg p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-purple-300 flex items-center gap-1.5">
                      <Sparkles size={11} className="text-purple-400" /> Preset 3D Text Styles
                    </span>
                    <span className="text-[9px] text-[#666] font-mono">Live Preview</span>
                  </div>

                  {/* Active Preview Banner */}
                  {previewingPresetId && (
                    <div className="bg-cyan-950/80 border border-cyan-500/40 rounded-md p-2 flex flex-col gap-1.5 animate-fadeIn">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-cyan-300 font-bold flex items-center gap-1">
                          <Eye size={12} className="text-cyan-400 animate-pulse" />
                          Previewing: <span className="text-white font-semibold">{PRESET_TEXT_STYLES.find(p => p.id === previewingPresetId)?.name}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <button
                          onClick={() => {
                            const preset = PRESET_TEXT_STYLES.find(p => p.id === previewingPresetId);
                            setPreviewingPresetId(null);
                            setOriginalTextProps(null);
                            if (preset) {
                              useEditorStore.getState().addToast(`Applied '${preset.name}' text preset!`);
                            }
                          }}
                          className="flex-1 py-1 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[9px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow"
                          title="Apply this preset permanently"
                        >
                          <Check size={10} /> Apply Preset
                        </button>
                        <button
                          onClick={() => {
                            if (originalTextProps) {
                              useEditorStore.getState().updateObject(obj.id, {
                                properties: {
                                  ...obj.properties,
                                  ...originalTextProps
                                }
                              });
                            }
                            setPreviewingPresetId(null);
                            setOriginalTextProps(null);
                          }}
                          className="px-2 py-1 bg-[#222] hover:bg-[#333] text-gray-300 hover:text-white rounded text-[9px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                          title="Cancel preview and revert properties"
                        >
                          <X size={10} /> Revert
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Preset Grid Cards */}
                  <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                    {PRESET_TEXT_STYLES.map((preset) => {
                      const isPreviewing = previewingPresetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={cn(
                            "p-2 rounded border transition-all flex flex-col gap-1 text-left relative group",
                            isPreviewing
                              ? "bg-cyan-950/40 border-cyan-500 text-white shadow-sm shadow-cyan-500/20"
                              : "bg-[#0A0A0A] border-[#222] text-gray-300 hover:border-purple-500/50 hover:bg-[#111]"
                          )}
                        >
                          <div className="flex items-center justify-between text-[9px] font-bold">
                            <span className="truncate text-white">{preset.name}</span>
                            <span className="text-[8px] opacity-75">{preset.badge.split(' ')[0]}</span>
                          </div>

                          {/* Color Swatch Preview Pill */}
                          <div className="flex items-center gap-1 bg-black/50 p-1 rounded border border-[#222]">
                            <div 
                              className="w-3 h-3 rounded-full border border-black shrink-0" 
                              style={{ 
                                backgroundColor: preset.properties.color,
                                boxShadow: `0 0 6px ${preset.properties.outlineColor}`
                              }} 
                            />
                            <span className="text-[8px] font-mono text-gray-400 truncate">
                              {preset.category}
                            </span>
                          </div>

                          {/* Action Buttons: Preview & Apply */}
                          <div className="flex items-center gap-1 mt-0.5">
                            <button
                              onClick={() => {
                                if (!originalTextProps) {
                                  setOriginalTextProps({
                                    color: obj.properties.color,
                                    outlineColor: obj.properties.outlineColor,
                                    outlineWidth: obj.properties.outlineWidth,
                                    letterSpacing: obj.properties.letterSpacing,
                                    lineHeight: obj.properties.lineHeight,
                                    fontUrl: obj.properties.fontUrl,
                                    billboard: obj.properties.billboard
                                  });
                                }
                                setPreviewingPresetId(preset.id);
                                useEditorStore.getState().updateObject(obj.id, {
                                  properties: {
                                    ...obj.properties,
                                    ...preset.properties
                                  }
                                });
                              }}
                              className={cn(
                                "flex-1 py-0.5 px-1 rounded text-[8px] font-bold flex items-center justify-center gap-0.5 transition-colors cursor-pointer",
                                isPreviewing
                                  ? "bg-cyan-600 text-white"
                                  : "bg-[#1A1A1A] hover:bg-[#2A2A2A] text-gray-300 hover:text-cyan-400"
                              )}
                              title="Live preview style in 3D scene before applying"
                            >
                              <Eye size={9} />
                              <span>Preview</span>
                            </button>
                            <button
                              onClick={() => {
                                setPreviewingPresetId(null);
                                setOriginalTextProps(null);
                                useEditorStore.getState().updateObject(obj.id, {
                                  properties: {
                                    ...obj.properties,
                                    ...preset.properties
                                  }
                                });
                                useEditorStore.getState().addToast(`Applied '${preset.name}' text preset!`);
                              }}
                              className="py-0.5 px-1.5 bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white rounded text-[8px] font-bold flex items-center justify-center transition-colors cursor-pointer"
                              title="Apply style immediately"
                            >
                              <Check size={9} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#666] font-medium">Font Family</label>
                  <div className="relative">
                    <div 
                      className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white cursor-pointer flex justify-between items-center hover:border-blue-500"
                      onClick={() => setIsFontDropdownOpen(!isFontDropdownOpen)}
                    >
                      <span>
                        {FONT_LIBRARY.find(f => f.url === (obj.properties.fontUrl || ''))?.name || 'Default (Inter)'}
                      </span>
                      <ChevronDown size={12} className="text-gray-500" />
                    </div>
                    
                    {isFontDropdownOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsFontDropdownOpen(false)} />
                        <div className="absolute top-full left-0 right-0 mt-1 bg-[#141414] border border-[#333] rounded-md shadow-xl z-50 overflow-hidden flex flex-col">
                        <div className="p-2 border-b border-[#222] flex items-center gap-2 bg-[#0A0A0A]">
                          <Search size={12} className="text-gray-500" />
                          <input 
                            type="text" 
                            placeholder="Search fonts..." 
                            value={fontSearch}
                            onChange={(e) => setFontSearch(e.target.value)}
                            className="bg-transparent border-none outline-none text-[10px] text-white w-full"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        <div className="max-h-48 overflow-y-auto p-1 flex flex-col">
                          {FONT_LIBRARY.filter(f => f.name.toLowerCase().includes(fontSearch.toLowerCase())).map((font) => (
                            <div 
                              key={font.name}
                              className={`p-2 text-[10px] cursor-pointer rounded hover:bg-blue-500/20 ${(obj.properties.fontUrl || '') === font.url ? 'text-blue-400 bg-blue-500/10' : 'text-gray-300'}`}
                              onClick={() => {
                                handlePropertyChange('fontUrl', font.url);
                                setIsFontDropdownOpen(false);
                                setFontSearch('');
                              }}
                            >
                              {font.name}
                            </div>
                          ))}
                          {FONT_LIBRARY.filter(f => f.name.toLowerCase().includes(fontSearch.toLowerCase())).length === 0 && (
                            <div className="p-2 text-[10px] text-gray-500 text-center">No fonts found</div>
                          )}
                        </div>
                      </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#666] font-medium">Text Color</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={obj.properties.color || '#ffffff'}
                      onChange={(e) => handlePropertyChange('color', e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 outline-none"
                    />
                    <input 
                      type="text" 
                      value={obj.properties.color || '#ffffff'}
                      onChange={(e) => handlePropertyChange('color', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-2 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Font Size</span>
                    <span className="text-gray-400 font-mono">{(obj.properties.fontSize ?? 0.25).toFixed(2)}m</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.05" 
                    max="2" 
                    step="0.01" 
                    value={obj.properties.fontSize ?? 0.25} 
                    onChange={(e) => handlePropertyChange('fontSize', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#666] font-medium">Text Alignment</label>
                  <div className="flex bg-[#0A0A0A] p-0.5 rounded border border-[#222]">
                    {[
                      { value: 'left', icon: <AlignLeft size={11} /> },
                      { value: 'center', icon: <AlignCenter size={11} /> },
                      { value: 'right', icon: <AlignRight size={11} /> },
                      { value: 'justify', icon: <AlignJustify size={11} /> },
                    ].map((align) => (
                      <button
                        key={align.value}
                        onClick={() => handlePropertyChange('textAlign', align.value)}
                        className={cn(
                          "flex-1 py-1 flex items-center justify-center rounded transition-all cursor-pointer",
                          (obj.properties.textAlign || 'center') === align.value
                            ? "bg-blue-500/20 text-blue-400 font-bold"
                            : "text-gray-400 hover:text-white hover:bg-white/5"
                        )}
                      >
                        {align.icon}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Line Height</span>
                    <span className="text-gray-400 font-mono">{(obj.properties.lineHeight ?? 1.2).toFixed(1)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.5" 
                    max="3.0" 
                    step="0.1" 
                    value={obj.properties.lineHeight ?? 1.2} 
                    onChange={(e) => handlePropertyChange('lineHeight', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Letter Spacing</span>
                    <span className="text-gray-400 font-mono">{(obj.properties.letterSpacing ?? 0).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="-0.1" 
                    max="0.5" 
                    step="0.01" 
                    value={obj.properties.letterSpacing ?? 0} 
                    onChange={(e) => handlePropertyChange('letterSpacing', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Max Width (m)</span>
                    <span className="text-gray-400 font-mono">{obj.properties.maxWidth ?? 4.0}m</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.5" 
                    max="10" 
                    step="0.1" 
                    value={obj.properties.maxWidth ?? 4.0} 
                    onChange={(e) => handlePropertyChange('maxWidth', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Text Outline config */}
                <div className="bg-[#1A1A1A]/30 border border-[#222] rounded-lg p-2.5 flex flex-col gap-2">
                  <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Outline Shadow</span>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={obj.properties.outlineColor || '#000000'}
                      onChange={(e) => handlePropertyChange('outlineColor', e.target.value)}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 outline-none"
                    />
                    <span className="text-[9px] text-[#666]">Stroke Color</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[8px]">
                      <span className="text-[#666]">Thickness</span>
                      <span className="text-gray-400 font-mono">{(obj.properties.outlineWidth ?? 0.01).toFixed(3)}</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.0" 
                      max="0.08" 
                      step="0.001" 
                      value={obj.properties.outlineWidth ?? 0.01} 
                      onChange={(e) => handlePropertyChange('outlineWidth', parseFloat(e.target.value))}
                      className="accent-blue-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                </div>

                {/* 3D Text Surface Texture & Material */}
                <div className="bg-[#1A1A1A]/30 border border-[#222] rounded-lg p-2.5 flex flex-col gap-2.5">
                  <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">3D Text Surface Texture & Material</span>
                  <MediaAssetPicker 
                    value={obj.properties.textureUrl || ''}
                    onChange={(url) => handlePropertyChange('textureUrl', url)}
                    type="image"
                    accept="image/*"
                    placeholder="Paste/Upload Text Texture Pattern..."
                    label="Surface Texture Map"
                  />
                  <TextureThumbnailGrid
                    value={obj.properties.textureUrl || ''}
                    onChange={(url) => handlePropertyChange('textureUrl', url)}
                    presets={MEDIA_PRESETS['image']}
                  />
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[8px]">
                        <span className="text-[#666]">Roughness</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.roughness ?? 0.4).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.05" 
                        value={obj.properties.roughness ?? 0.4} 
                        onChange={(e) => handlePropertyChange('roughness', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[8px]">
                        <span className="text-[#666]">Metalness</span>
                        <span className="text-gray-400 font-mono">{(obj.properties.metalness ?? 0.1).toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="1" 
                        step="0.05" 
                        value={obj.properties.metalness ?? 0.1} 
                        onChange={(e) => handlePropertyChange('metalness', parseFloat(e.target.value))}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --- 3. PHOTO BILLBOARD / 3D TEXTURE PLANE SECTION --- */}
            {(obj.type === 'image' || obj.type === 'plane') && (
              <div className="flex flex-col gap-3">
                <FaceStickerInspectorSection obj={obj} onChangeProp={handlePropertyChange} />

                <div className="flex flex-col gap-1">
                  <MediaAssetPicker 
                    value={obj.properties.textureUrl || obj.properties.imageUrl || obj.properties.url || ''}
                    onChange={(url) => {
                      handlePropertyChange('textureUrl', url);
                      handlePropertyChange('imageUrl', url);
                      handlePropertyChange('url', url);
                    }}
                    type="image"
                    accept="image/*"
                    placeholder="Paste Image URL (PNG/JPG)..."
                    label="2D Image / Texture Source"
                  />
                </div>

                {/* Visual Texture Preview Box */}
                <div className="flex flex-col gap-1">
                  <div className="relative w-full h-24 rounded-lg bg-[#080808] border border-[#222] overflow-hidden flex items-center justify-center group shadow-inner">
                    <div className="absolute inset-0 bg-[radial-gradient(#222_1px,transparent_1px)] [background-size:12px_12px] opacity-40" />
                    
                    {(obj.properties.textureUrl || obj.properties.imageUrl || obj.properties.url) ? (
                      <div className="relative w-full h-full flex items-center justify-center z-10 p-2">
                        <img 
                          src={obj.properties.textureUrl || obj.properties.imageUrl || obj.properties.url} 
                          alt="3D Texture Plane Preview" 
                          className="max-h-full max-w-full object-contain rounded shadow-lg border border-white/10 group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                    ) : (
                      <div className="relative flex flex-col items-center justify-center text-center p-2 z-10">
                        <div className="w-10 h-10 rounded-lg bg-[#111] border border-[#222] flex items-center justify-center text-gray-500 mb-1">
                          <ImageIcon size={20} />
                        </div>
                        <span className="text-[9px] font-semibold text-gray-400">No Texture Loaded</span>
                        <span className="text-[8px] text-gray-600">Enter a URL or pick a preset</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Surface Alignment & Plane Orientation Presets */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222]">
                  <label className="text-[10px] text-cyan-400 font-bold tracking-wider flex items-center justify-between">
                    <span>SURFACE ALIGNMENT & ORIENTATION</span>
                  </label>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      title="Align flat on Floor/Ground surface (Z-Up [0,0,0])"
                      onClick={() => {
                        handlePropertyChange('surfaceAlignment', 'ground');
                        updateObject(obj.id, { rotation: [0, 0, obj.rotation[2] || 0] });
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[9px] font-bold border transition-all flex flex-col items-center gap-0.5 cursor-pointer ${
                        (obj.properties.surfaceAlignment === 'ground' || (obj.rotation[0] === 0 && obj.rotation[1] === 0))
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                          : 'bg-[#15151A] text-gray-400 hover:text-white border-[#222]'
                      }`}
                    >
                      <Layers size={12} />
                      <span>Floor Plane</span>
                    </button>

                    <button
                      title="Align upright as Wall surface ([90,0,0])"
                      onClick={() => {
                        handlePropertyChange('surfaceAlignment', 'wall');
                        updateObject(obj.id, { rotation: [90, 0, obj.rotation[2] || 0] });
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[9px] font-bold border transition-all flex flex-col items-center gap-0.5 cursor-pointer ${
                        (obj.properties.surfaceAlignment === 'wall' || obj.rotation[0] === 90)
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                          : 'bg-[#15151A] text-gray-400 hover:text-white border-[#222]'
                      }`}
                    >
                      <Box size={12} />
                      <span>Wall Plane</span>
                    </button>

                    <button
                      title="Billboard mode: always faces active camera"
                      onClick={() => {
                        const nextB = !(obj.properties.billboard ?? false);
                        handlePropertyChange('billboard', nextB);
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[9px] font-bold border transition-all flex flex-col items-center gap-0.5 cursor-pointer ${
                        obj.properties.billboard
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-sm'
                          : 'bg-[#15151A] text-gray-400 hover:text-white border-[#222]'
                      }`}
                    >
                      <Eye size={12} />
                      <span>Billboard</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 mt-1">
                    <button
                      onClick={() => {
                        updateObject(obj.id, { position: [obj.position[0], obj.position[1], 0] });
                        addToast("Snapped texture plane to Ground (Z=0)");
                      }}
                      className="py-1 px-2 rounded bg-[#1A1A22] hover:bg-[#22222E] text-[9px] text-gray-300 font-bold border border-white/5 transition-colors cursor-pointer"
                    >
                      Snap Ground Z=0
                    </button>
                    <button
                      onClick={() => {
                        updateObject(obj.id, { position: [0, 0, 0], rotation: [0, 0, 0] });
                        addToast("Reset texture plane to Origin [0,0,0]");
                      }}
                      className="py-1 px-2 rounded bg-[#1A1A22] hover:bg-[#22222E] text-[9px] text-gray-300 font-bold border border-white/5 transition-colors cursor-pointer"
                    >
                      Reset Origin
                    </button>
                  </div>
                </div>

                <TextureThumbnailGrid
                  value={obj.properties.textureUrl || obj.properties.imageUrl || ''}
                  onChange={(url) => {
                    handlePropertyChange('textureUrl', url);
                    handlePropertyChange('imageUrl', url);
                  }}
                  presets={MEDIA_PRESETS['image']}
                  label="Quick Preset & Custom Textures"
                />

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Opacity & Transparency</span>
                    <span className="text-gray-400 font-mono">{(obj.properties.opacity ?? 1.0).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.01" 
                    value={obj.properties.opacity ?? 1.0} 
                    onChange={(e) => handlePropertyChange('opacity', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between text-xs mt-1 border-t border-[#222] pt-2.5">
                  <span className="text-[#666]">Double Sided Rendering</span>
                  <input 
                    type="checkbox" 
                    checked={obj.properties.doubleSided ?? true}
                    onChange={(e) => handlePropertyChange('doubleSided', e.target.checked)}
                    className="accent-blue-500 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between text-xs mt-0.5">
                  <span className="text-[#666]">Wireframe Mode</span>
                  <input 
                    type="checkbox" 
                    checked={obj.properties.wireframe ?? false}
                    onChange={(e) => handlePropertyChange('wireframe', e.target.checked)}
                    className="accent-blue-500 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* --- 4. VIDEO SCREEN SECTION --- */}
            {obj.type === 'video' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <MediaAssetPicker 
                    value={obj.properties.videoUrl || ''}
                    onChange={(url) => handlePropertyChange('videoUrl', url)}
                    type="video"
                    accept="video/mp4"
                    placeholder="Paste MP4 Video Link..."
                    label="MP4 Video Source Link"
                  />
                </div>

                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="text-[#888] font-semibold">Playing State</span>
                  <button
                    onClick={() => handlePropertyChange('playing', !(obj.properties.playing ?? true))}
                    className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all ${
                      (obj.properties.playing ?? true)
                        ? 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
                        : 'bg-[#222] text-[#888] border border-[#333]'
                    }`}
                  >
                    {(obj.properties.playing ?? true) ? 'Playing' : 'Paused'}
                  </button>
                </div>

                <div className="flex flex-col gap-1 mt-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Audio Volume</span>
                    <span className="text-gray-400 font-mono">{Math.round((obj.properties.volume ?? 0.5) * 100)}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.05" 
                    value={obj.properties.volume ?? 0.5} 
                    onChange={(e) => handlePropertyChange('volume', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-1.5 border-t border-[#222] pt-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#666]">Muted</span>
                    <input 
                      type="checkbox" 
                      checked={obj.properties.muted ?? true}
                      onChange={(e) => handlePropertyChange('muted', e.target.checked)}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#666]">Looping</span>
                    <input 
                      type="checkbox" 
                      checked={obj.properties.loop ?? true}
                      onChange={(e) => handlePropertyChange('loop', e.target.checked)}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs mt-1 border-t border-[#222] pt-2.5">
                  <span className="text-[#666]">Wireframe Mode</span>
                  <input 
                    type="checkbox" 
                    checked={obj.properties.wireframe ?? false}
                    onChange={(e) => handlePropertyChange('wireframe', e.target.checked)}
                    className="accent-blue-500 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* --- 5. SPATIAL SOUND EMITTER SECTION --- */}
            {obj.type === 'audio' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <MediaAssetPicker 
                    value={obj.properties.soundUrl || ''}
                    onChange={(url) => handlePropertyChange('soundUrl', url)}
                    type="audio"
                    accept="audio/*"
                    placeholder="Paste Sound Link (WAV/MP3)..."
                    label="Sound Track URL (WAV/MP3)"
                  />
                </div>

                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="text-[#888] font-semibold">Sound Active</span>
                  <button
                    onClick={() => handlePropertyChange('playing', !(obj.properties.playing ?? false))}
                    className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all ${
                      (obj.properties.playing ?? false)
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : 'bg-[#222] text-[#888] border border-[#333]'
                    }`}
                  >
                    {(obj.properties.playing ?? false) ? 'Active Playing' : 'Muted'}
                  </button>
                </div>

                <div className="flex flex-col gap-1 mt-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Sound Volume</span>
                    <span className="text-gray-400 font-mono">{Math.round((obj.properties.volume ?? 0.5) * 100)}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.05" 
                    value={obj.properties.volume ?? 0.5} 
                    onChange={(e) => handlePropertyChange('volume', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-1.5 border-t border-[#222] pt-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#666]">Autoplay</span>
                    <input 
                      type="checkbox" 
                      checked={obj.properties.autoplay ?? false}
                      onChange={(e) => handlePropertyChange('autoplay', e.target.checked)}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#666]">Looping</span>
                    <input 
                      type="checkbox" 
                      checked={obj.properties.loop ?? true}
                      onChange={(e) => handlePropertyChange('loop', e.target.checked)}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* --- 6. DYNAMIC LIGHTS SECTION --- */}
            {obj.type === 'light' && (
              <div className="flex flex-col gap-3.5">
                {/* Lighting Studio Quick Flyout Launcher */}
                <div className="bg-yellow-500/10 border border-yellow-500/25 rounded-xl p-3 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 flex items-center justify-center shrink-0">
                      <Lightbulb size={14} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-[11px] font-bold text-white leading-tight">Lighting Studio</h4>
                      <p className="text-[9px] text-gray-400 truncate">Atmosphere, sun angle, shadows & lights</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveFlyout('lighting')}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-yellow-500 hover:bg-yellow-400 text-black shrink-0 transition-all cursor-pointer shadow"
                  >
                    Open Studio ↗
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#666] font-medium">Light Source Node Type</label>
                  <select
                    value={obj.properties.lightType || 'point'}
                    onChange={(e) => handlePropertyChange('lightType', e.target.value)}
                    className="bg-[#0A0A0A] text-[11px] p-2 rounded border border-[#222] text-white focus:border-blue-500 outline-none cursor-pointer"
                  >
                    <option value="point">💡 Point Light (Omnidirectional)</option>
                    <option value="spot">🔦 Spot Light (Focused Cone)</option>
                    <option value="directional">☀️ Directional Light (Sunlight)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#666] font-medium">Illumination Color</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={obj.properties.color || '#ffedd5'}
                      onChange={(e) => handlePropertyChange('color', e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 outline-none"
                    />
                    <input 
                      type="text" 
                      value={obj.properties.color || '#ffedd5'}
                      onChange={(e) => handlePropertyChange('color', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-2 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#666]">Luminous Intensity</span>
                    <span className="text-yellow-400 font-mono">{(obj.properties.intensity ?? 3.0).toFixed(1)} lumens</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="10" 
                    step="0.1" 
                    value={obj.properties.intensity ?? 3.0} 
                    onChange={(e) => handlePropertyChange('intensity', parseFloat(e.target.value))}
                    className="accent-yellow-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {obj.properties.lightType !== 'directional' && (
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#666]">Max Range Distance</span>
                      <span className="text-gray-400 font-mono">{(obj.properties.distance ?? 12.0).toFixed(1)}m</span>
                    </div>
                    <input 
                      type="range" 
                      min="1" 
                      max="30" 
                      step="0.5" 
                      value={obj.properties.distance ?? 12.0} 
                      onChange={(e) => handlePropertyChange('distance', parseFloat(e.target.value))}
                      className="accent-blue-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                )}

                {obj.properties.lightType === 'spot' && (
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#666]">Beam Spread Angle</span>
                      <span className="text-gray-400 font-mono">{Math.round(((obj.properties.angle ?? Math.PI / 4) * 180) / Math.PI)}°</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.1" 
                      max="1.5" 
                      step="0.05" 
                      value={obj.properties.angle ?? Math.PI / 4} 
                      onChange={(e) => handlePropertyChange('angle', parseFloat(e.target.value))}
                      className="accent-blue-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Camera Object Inspector */}
            {obj.type === 'camera' && (
              <div className="flex flex-col gap-3.5">
                <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl p-3 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center shrink-0">
                      <Camera size={14} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-[11px] font-bold text-white leading-tight">Custom 3D Camera</h4>
                      <p className="text-[9px] text-gray-400 truncate">FOV, Projection & Active Scene View</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const isActive = !(obj.properties?.active);
                      handlePropertyChange('active', isActive);
                      useEditorStore.getState().addToast(isActive ? 'Set camera as active view' : 'Deactivated camera');
                    }}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded shrink-0 transition-all cursor-pointer shadow ${
                      obj.properties?.active ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                    }`}
                  >
                    {obj.properties?.active ? 'Active View ✓' : 'Set Active'}
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#888] font-medium">Field of View (FOV)</span>
                    <span className="text-blue-400 font-mono font-bold">{obj.properties.fov || 60}°</span>
                  </div>
                  <input 
                    type="range" 
                    min="15" 
                    max="120" 
                    step="1" 
                    value={obj.properties.fov || 60} 
                    onChange={(e) => handlePropertyChange('fov', parseInt(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#888] font-medium">Camera Aspect Ratio</label>
                  <select
                    value={obj.properties.aspectRatio || '16:9'}
                    onChange={(e) => handlePropertyChange('aspectRatio', e.target.value)}
                    className="bg-[#0A0A0A] text-[11px] p-2 rounded border border-[#222] text-white focus:border-blue-500 outline-none cursor-pointer"
                  >
                    <option value="16:9">16 : 9 (Standard Widescreen)</option>
                    <option value="4:3">4 : 3 (Classic Display)</option>
                    <option value="1:1">1 : 1 (Square Frame)</option>
                    <option value="9:16">9 : 16 (Portrait Mobile)</option>
                  </select>
                </div>

                <label className="p-2.5 rounded-lg border border-[#222] bg-[#0A0A0A] hover:bg-[#121212] transition-colors cursor-pointer flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                    <Video size={13} className="text-blue-400" />
                    Live Camera Preview PIP Window
                  </span>
                  <input
                    type="checkbox"
                    checked={obj.properties.showPreview ?? true}
                    onChange={(e) => handlePropertyChange('showPreview', e.target.checked)}
                    className="w-4 h-4 rounded border-[#333] text-blue-600 focus:ring-blue-500 bg-[#222] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* External Web 3D Embed Inspector */}
            {obj.type === 'web3dScene' && (
              <div className="flex flex-col gap-3.5">
                <div className="bg-purple-500/10 border border-purple-500/25 rounded-xl p-3 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center shrink-0">
                      <Globe size={14} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-[11px] font-bold text-white leading-tight">External Web 3D Embed</h4>
                      <p className="text-[9px] text-gray-400 truncate">WebGL, Three.js & Custom URLs</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      try {
                        window.open(obj.properties.url, '_blank', 'noopener,noreferrer');
                      } catch (err) {}
                    }}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-purple-600 hover:bg-purple-500 text-white shrink-0 transition-all cursor-pointer shadow"
                  >
                    Open URL ↗
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#888] font-medium">Custom Web 3D Scene URL</label>
                  <input
                    type="text"
                    value={obj.properties.url || ''}
                    onChange={(e) => handlePropertyChange('url', e.target.value)}
                    placeholder="https://example.com/3d-scene"
                    className="bg-[#0A0A0A] text-[10px] p-2 rounded border border-[#222] text-white focus:border-purple-500 outline-none font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#888] font-medium">Display Spatial Mode</label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#121212] rounded-lg border border-[#222]">
                    <button
                      type="button"
                      onClick={() => handlePropertyChange('displayMode', '3d')}
                      className={`py-1.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                        (obj.properties.displayMode || '3d') === '3d'
                          ? 'bg-purple-600 text-white shadow-md'
                          : 'text-[#888] hover:text-white'
                      }`}
                    >
                      3D World Plane
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePropertyChange('displayMode', '2d')}
                      className={`py-1.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                        obj.properties.displayMode === '2d'
                          ? 'bg-blue-600 text-white shadow-md'
                          : 'text-[#888] hover:text-white'
                      }`}
                    >
                      2D Screen HUD
                    </button>
                  </div>
                </div>

                <label className="p-2.5 rounded-lg border border-[#222] bg-[#0A0A0A] hover:bg-[#121212] transition-colors cursor-pointer flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                    <Sliders size={13} className="text-purple-400" />
                    Enable WebGL Orbit/Mouse Interaction
                  </span>
                  <input
                    type="checkbox"
                    checked={obj.properties.interactive ?? true}
                    onChange={(e) => handlePropertyChange('interactive', e.target.checked)}
                    className="w-4 h-4 rounded border-[#333] text-purple-600 focus:ring-purple-500 bg-[#222] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* --- 7. CANVA & SPATIAL BUTTON CONFIGURATION SECTION --- */}
            {obj.type === 'button' && (
              <div className="flex flex-col gap-3.5 bg-[#0F0F12] border border-[#222] p-3 rounded-xl shadow-inner">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles size={14} className="text-cyan-400" />
                    <span>Button & CTA Settings</span>
                  </span>
                  <span className="text-[9px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 px-1.5 py-0.5 rounded">
                    {obj.properties.buttonStyle || '3D Push'}
                  </span>
                </div>

                {/* Button Style & Representation */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#888] font-medium">Button Style / Preset</label>
                  <select
                    value={obj.properties.buttonStyle || '3d_push'}
                    onChange={(e) => {
                      const newStyle = e.target.value;
                      const updates: Record<string, any> = { buttonStyle: newStyle };
                      if (newStyle === 'pill') updates.borderRadius = 9999;
                      if (newStyle === 'circle') { updates.shape = 'circle'; updates.borderRadius = 9999; }
                      if (newStyle === 'chamfer') updates.shape = 'chamfer';
                      if (newStyle === 'outline') updates.borderWidth = 2;
                      handleMultiplePropertiesChange(updates);
                    }}
                    className="bg-[#0A0A0A] text-[10px] p-2 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                  >
                    <option value="pill">💊 Modern Gradient Pill CTA</option>
                    <option value="rounded">🔲 Rounded Rectangle Button</option>
                    <option value="3d_push">🔘 Physical 3D Push Plunger</option>
                    <option value="glass_panel">✨ Spatial Vision Glass Panel</option>
                    <option value="circle">⭕ Floating Action (FAB) Circle</option>
                    <option value="outline">⚡ Neon Laser Wire Outline</option>
                    <option value="chamfer">📐 Cyberpunk Chamfer Cut</option>
                    <option value="gradient">🌈 Multi-Stop Gradient Button</option>
                  </select>
                </div>

                {/* Button Label Text */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-[#888] font-medium">Button Label Text</label>
                  <BufferedTextInput 
                    type="text" 
                    value={obj.properties.text || ''}
                    onChange={(val) => handlePropertyChange('text', val)}
                    placeholder="e.g. Explore AR Experience"
                    className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none font-medium"
                  />
                </div>

                {/* Typography: Font Family & Font Weight */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Font Family</label>
                    <select
                      value={obj.properties.fontFamily || 'Inter'}
                      onChange={(e) => handlePropertyChange('fontFamily', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                    >
                      <option value="Inter">Inter (Clean UI)</option>
                      <option value="JetBrains Mono">JetBrains Mono (Code)</option>
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                      <option value="Outfit">Outfit (Display)</option>
                      <option value="Playfair Display">Playfair (Serif)</option>
                      <option value="Space Grotesk">Space Grotesk</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Font Weight</label>
                    <select
                      value={obj.properties.fontWeight || '700'}
                      onChange={(e) => handlePropertyChange('fontWeight', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                    >
                      <option value="400">Regular (400)</option>
                      <option value="500">Medium (500)</option>
                      <option value="600">Semibold (600)</option>
                      <option value="700">Bold (700)</option>
                      <option value="900">Black (900)</option>
                    </select>
                  </div>
                </div>

                {/* Font Size Slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#888]">Font Size</span>
                    <span className="text-cyan-400 font-mono font-semibold">{Math.round((obj.properties.fontSize ?? 0.18) * 100)}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.1" 
                    max="0.4" 
                    step="0.01" 
                    value={obj.properties.fontSize ?? 0.18} 
                    onChange={(e) => handlePropertyChange('fontSize', parseFloat(e.target.value))}
                    className="accent-cyan-500 w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Colors Grid: Primary, Secondary Gradient, Text, Border */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Primary Color</label>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="color" 
                        value={obj.properties.color || '#3b82f6'}
                        onChange={(e) => handlePropertyChange('color', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
                      />
                      <input 
                        type="text" 
                        value={obj.properties.color || '#3b82f6'}
                        onChange={(e) => handlePropertyChange('color', e.target.value)}
                        className="bg-[#0A0A0A] text-[9px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Secondary / Gradient</label>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="color" 
                        value={obj.properties.secondaryColor || obj.properties.color || '#8b5cf6'}
                        onChange={(e) => handlePropertyChange('secondaryColor', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
                      />
                      <input 
                        type="text" 
                        value={obj.properties.secondaryColor || obj.properties.color || '#8b5cf6'}
                        onChange={(e) => handlePropertyChange('secondaryColor', e.target.value)}
                        className="bg-[#0A0A0A] text-[9px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-cyan-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Text Color</label>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="color" 
                        value={obj.properties.textColor || '#ffffff'}
                        onChange={(e) => handlePropertyChange('textColor', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
                      />
                      <input 
                        type="text" 
                        value={obj.properties.textColor || '#ffffff'}
                        onChange={(e) => handlePropertyChange('textColor', e.target.value)}
                        className="bg-[#0A0A0A] text-[9px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Border Color</label>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="color" 
                        value={obj.properties.borderColor || '#38bdf8'}
                        onChange={(e) => handlePropertyChange('borderColor', e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-[#0A0A0A] border border-[#222]"
                      />
                      <input 
                        type="text" 
                        value={obj.properties.borderColor || '#38bdf8'}
                        onChange={(e) => handlePropertyChange('borderColor', e.target.value)}
                        className="bg-[#0A0A0A] text-[9px] p-1.5 rounded flex-1 border border-[#222] outline-none font-mono text-white focus:border-cyan-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Border Radius & Border Width */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#888]">Corner Radius</span>
                      <span className="text-gray-300 font-mono">{obj.properties.borderRadius ?? 12}px</span>
                    </div>
                    <input 
                      type="range" 
                      min="0" 
                      max="40" 
                      step="1" 
                      value={Math.min(40, obj.properties.borderRadius ?? 12)} 
                      onChange={(e) => handlePropertyChange('borderRadius', parseInt(e.target.value, 10))}
                      className="accent-cyan-500 w-full h-1 cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#888]">Border Width</span>
                      <span className="text-gray-300 font-mono">{obj.properties.borderWidth ?? 0}px</span>
                    </div>
                    <input 
                      type="range" 
                      min="0" 
                      max="6" 
                      step="1" 
                      value={obj.properties.borderWidth ?? 0} 
                      onChange={(e) => handlePropertyChange('borderWidth', parseInt(e.target.value, 10))}
                      className="accent-cyan-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Icon Selector & Position */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Button Icon</label>
                    <select
                      value={obj.properties.icon || ''}
                      onChange={(e) => handlePropertyChange('icon', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                    >
                      <option value="">(None / Text Only)</option>
                      <option value="Sparkles">✨ Sparkles</option>
                      <option value="ArrowRight">➡️ Arrow Right</option>
                      <option value="Play">▶️ Play Video/Audio</option>
                      <option value="ShoppingCart">🛒 Shopping Cart</option>
                      <option value="Heart">❤️ Heart / Like</option>
                      <option value="Plus">➕ Plus / Add</option>
                      <option value="Download">📥 Download</option>
                      <option value="Rocket">🚀 Rocket Launch</option>
                      <option value="Check">✔️ Checkmark</option>
                      <option value="Zap">⚡ Zap / Energy</option>
                      <option value="Shield">🛡️ Shield</option>
                      <option value="Compass">🧭 Compass</option>
                      <option value="Settings">⚙️ Settings</option>
                      <option value="Star">⭐ Star</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Icon Position</label>
                    <select
                      value={obj.properties.iconPosition || 'left'}
                      onChange={(e) => handlePropertyChange('iconPosition', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                    >
                      <option value="left">Left of Text</option>
                      <option value="right">Right of Text</option>
                      <option value="only">Icon Only (No Text)</option>
                    </select>
                  </div>
                </div>

                {/* Glow Effect Toggle */}
                <div className="flex items-center justify-between pt-1 border-t border-white/5">
                  <span className="text-[10px] text-[#888] font-medium">Luminous Neon Glow</span>
                  <input 
                    type="checkbox"
                    checked={!!obj.properties.glowEffect}
                    onChange={(e) => handlePropertyChange('glowEffect', e.target.checked)}
                    className="accent-cyan-500 cursor-pointer w-3.5 h-3.5"
                  />
                </div>

                {/* Tap Link URL redirect */}
                <div className="flex flex-col gap-1 pt-1 border-t border-white/5">
                  <label className="text-[10px] text-[#888] font-medium">Tap Link URL redirect</label>
                  <div className="flex items-center gap-1.5">
                    <input 
                      type="text" 
                      value={obj.properties.url || ''}
                      onChange={(e) => handlePropertyChange('url', e.target.value)}
                      placeholder="https://example.com"
                      className="bg-[#0A0A0A] text-[10px] font-mono p-2 rounded flex-1 border border-[#222] focus:border-cyan-500 text-white outline-none"
                    />
                    {obj.properties.url && (
                      <a
                        href={obj.properties.url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 bg-white/10 hover:bg-white/20 rounded text-cyan-300 text-[10px]"
                        title="Test Link"
                      >
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* --- 8. YOUTUBE VIDEO LOADER & CONTROLS --- */}
            {obj.type === 'youtube' && (() => {
              const ytProps = (activeStateObj && activeStateObj.properties)
                ? { ...obj.properties, ...activeStateObj.properties }
                : obj.properties;
              
              return (
                <div className="flex flex-col gap-3.5 bg-[#0F0F0F] border border-[#222] p-3 rounded-xl shadow-inner">
                  <div className="flex items-center justify-between border-b border-[#222] pb-2">
                    <span className="text-[11px] font-bold text-red-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Tv size={14} /> YouTube Player Settings
                    </span>
                    {activeStateId && activeStateId !== 'base' && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30">
                        Editing State Properties
                      </span>
                    )}
                  </div>

                  {/* Video ID Input */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">YouTube Video ID</label>
                    <input 
                      type="text" 
                      value={ytProps.videoId || ''}
                      onChange={(e) => handlePropertyChange('videoId', e.target.value)}
                      placeholder="e.g. dQw4w9WgXcQ"
                      className="bg-[#0A0A0A] text-[10px] font-mono p-2 rounded w-full border border-[#222] focus:border-blue-500 text-white outline-none"
                    />
                    <span className="text-[8px] text-[#555]">Unique ID from the end of a YouTube video link.</span>
                  </div>

                  {/* Play / Pause Quick Toggle Control */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const isCurrentlyPlaying = !!ytProps.isPlaying || !!ytProps.autoplay;
                        const nextState = !isCurrentlyPlaying;
                        handleMultiplePropertiesChange({
                          isPlaying: nextState,
                          autoplay: nextState
                        });
                      }}
                      className={`w-full py-2 px-3 rounded-lg flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer shadow ${
                        (ytProps.isPlaying || ytProps.autoplay)
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                          : 'bg-red-600 text-white hover:bg-red-500 shadow-red-900/40'
                      }`}
                    >
                      {(ytProps.isPlaying || ytProps.autoplay) ? <Pause size={14} /> : <Play size={14} />}
                      <span>{(ytProps.isPlaying || ytProps.autoplay) ? 'Pause YouTube Video' : 'Play YouTube Video'}</span>
                    </button>
                  </div>

                  {/* Volume Slider & Numeric Input */}
                  <div className="flex flex-col gap-1.5 pt-2 border-t border-[#1C1C1C]">
                    <div className="flex justify-between items-center">
                      <label className="text-[10px] text-[#888] font-medium flex items-center gap-1">
                        {ytProps.mute ? <VolumeX size={12} className="text-red-400" /> : <Volume2 size={12} className="text-blue-400" />}
                        <span>Volume</span>
                      </label>
                      <span className="text-[10px] text-blue-400 font-mono font-semibold">
                        {ytProps.mute ? 'Muted' : `${ytProps.volume ?? 100}%`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={ytProps.volume ?? 100}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          handleMultiplePropertiesChange({
                            volume: val,
                            mute: val === 0 ? true : false
                          });
                        }}
                        className="flex-1 accent-blue-500 h-1 bg-neutral-800 rounded-lg cursor-pointer"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={ytProps.volume ?? 100}
                        onChange={(e) => {
                          const val = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                          handleMultiplePropertiesChange({
                            volume: val,
                            mute: val === 0 ? true : false
                          });
                        }}
                        className="w-12 bg-[#0A0A0A] text-[10px] font-mono p-1 rounded border border-[#222] text-center text-white outline-none"
                      />
                    </div>
                  </div>

                  {/* Aspect Ratio Selector */}
                  <div className="flex flex-col gap-1 pt-2 border-t border-[#1C1C1C]">
                    <label className="text-[10px] text-[#888] font-medium flex items-center gap-1">
                      <Maximize size={12} className="text-cyan-400" />
                      <span>Aspect Ratio</span>
                    </label>
                    <select
                      value={ytProps.aspectRatio || '16:9'}
                      onChange={(e) => handlePropertyChange('aspectRatio', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] font-mono p-2 rounded w-full border border-[#222] focus:border-blue-500 text-white outline-none"
                    >
                      <option value="16:9">16:9 (Widescreen HD)</option>
                      <option value="4:3">4:3 (Classic TV / Tablet)</option>
                      <option value="1:1">1:1 (Square)</option>
                      <option value="21:9">21:9 (Ultrawide Cinema)</option>
                      <option value="9:16">9:16 (Vertical Shorts / Mobile)</option>
                      <option value="custom">Custom Ratio</option>
                    </select>
                    {ytProps.aspectRatio === 'custom' && (
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        <div className="flex flex-col gap-1">
                          <label className="text-[8px] text-[#666]">Width Ratio</label>
                          <input 
                            type="number"
                            step="0.1"
                            min="0.1"
                            value={ytProps.customAspectRatioWidth ?? 16}
                            onChange={(e) => handlePropertyChange('customAspectRatioWidth', parseFloat(e.target.value) || 1)}
                            className="bg-[#0A0A0A] text-[10px] font-mono p-1.5 rounded border border-[#222] text-white outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[8px] text-[#666]">Height Ratio</label>
                          <input 
                            type="number"
                            step="0.1"
                            min="0.1"
                            value={ytProps.customAspectRatioHeight ?? 9}
                            onChange={(e) => handlePropertyChange('customAspectRatioHeight', parseFloat(e.target.value) || 1)}
                            className="bg-[#0A0A0A] text-[10px] font-mono p-1.5 rounded border border-[#222] text-white outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Video Resolution / Quality Selector */}
                  <div className="flex flex-col gap-1 pt-2 border-t border-[#1C1C1C]">
                    <label className="text-[10px] text-[#888] font-medium flex items-center gap-1">
                      <Sliders size={12} className="text-purple-400" />
                      <span>Video Quality / Resolution</span>
                    </label>
                    <select
                      value={ytProps.resolution || '240p'}
                      onChange={(e) => handlePropertyChange('resolution', e.target.value)}
                      className="bg-[#0A0A0A] text-[10px] font-mono p-2 rounded w-full border border-[#222] focus:border-blue-500 text-white outline-none"
                    >
                      <option value="auto">Auto (Adaptive)</option>
                      <option value="1080p">1080p Full HD (1920x1080)</option>
                      <option value="720p">720p HD (1280x720)</option>
                      <option value="480p">480p SD (854x480)</option>
                      <option value="360p">360p Compact (640x360)</option>
                      <option value="240p">240p Low (426x240)</option>
                    </select>
                  </div>

                  {/* Checkboxes: Autoplay, Loop, Mute, Controls */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#1C1C1C]">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-[#888] font-medium">Autoplay</label>
                      <input 
                        type="checkbox" 
                        checked={ytProps.autoplay || false}
                        onChange={(e) => handlePropertyChange('autoplay', e.target.checked)}
                        className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-[#888] font-medium">Loop Video</label>
                      <input 
                        type="checkbox" 
                        checked={ytProps.loop || false}
                        onChange={(e) => handlePropertyChange('loop', e.target.checked)}
                        className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-[#888] font-medium">Mute Audio</label>
                      <input 
                        type="checkbox" 
                        checked={ytProps.mute || false}
                        onChange={(e) => handlePropertyChange('mute', e.target.checked)}
                        className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-[#888] font-medium">Show Player Controls</label>
                      <input 
                        type="checkbox" 
                        checked={ytProps.controls !== false}
                        onChange={(e) => handlePropertyChange('controls', e.target.checked)}
                        className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                      />
                    </div>
                  </div>

                  {/* Display Mode (3D World vs 2D Overlay) */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#1C1C1C]">
                    <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Layers size={12} className="text-red-400" />
                        <span>Display Mode</span>
                      </span>
                      <span className="text-[9px] font-mono text-red-400 uppercase font-bold">
                        {(ytProps.displayMode || '3d') === '2d' ? '2D Screen Overlay' : '3D World Panel'}
                      </span>
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleMultiplePropertiesChange({ displayMode: '3d', overlayOpen: false })}
                        className={`py-1.5 px-2 rounded text-[10px] font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          (ytProps.displayMode || '3d') === '3d'
                            ? 'bg-red-600/20 border-red-500/50 text-red-300 shadow'
                            : 'bg-[#141414] border-[#222] text-gray-400 hover:text-white'
                        }`}
                      >
                        <Box size={12} />
                        <span>3D World</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const scl = obj.scale || [1, 1, 1];
                          const pos = obj.position || [0, 0, 0];
                          const sx = Math.abs(scl[0] ?? 1);

                          // Preserve existing shared aspect ratio setting instead of overwriting with scale ratio
                          const currentAspect = ytProps.aspectRatio || '16:9';

                          const posX = pos[0] ?? 0;
                          const posY = pos[1] ?? 0;
                          let mappedPos = 'center';
                          if (posY > 1.2) {
                            if (posX > 1.2) mappedPos = 'top-right';
                            else if (posX < -1.2) mappedPos = 'top-left';
                            else mappedPos = 'top-center';
                          } else if (posY < -1.2) {
                            if (posX > 1.2) mappedPos = 'bottom-right';
                            else if (posX < -1.2) mappedPos = 'bottom-left';
                            else mappedPos = 'bottom-center';
                          } else {
                            if (posX > 1.5) mappedPos = 'top-right';
                            else if (posX < -1.5) mappedPos = 'top-left';
                          }

                          const baseWidth = Math.max(280, Math.round(550 * sx));

                          handleMultiplePropertiesChange({
                            displayMode: '2d',
                            overlayOpen: true,
                            lockAspectRatio: true,
                            aspectRatioLocked: true,
                            aspectRatio: currentAspect,
                            width: baseWidth,
                            widthType: 'px',
                            heightType: 'auto',
                            overlayPosition: mappedPos,
                            alignment: mappedPos,
                          });
                        }}
                        className={`py-1.5 px-2 rounded text-[10px] font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          (ytProps.displayMode || '3d') === '2d'
                            ? 'bg-red-600/20 border-red-500/50 text-red-300 shadow'
                            : 'bg-[#141414] border-[#222] text-gray-400 hover:text-white'
                        }`}
                        title="Map 3D Scale & Position directly to 2D HUD flex properties"
                      >
                        <Tv size={12} />
                        <span>2D Overlay</span>
                      </button>
                    </div>

                    {(ytProps.displayMode || '3d') === '2d' && (
                      <div className="flex flex-col gap-2.5 mt-2 p-2.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30">
                        <div className="flex items-center justify-between border-b border-cyan-500/20 pb-1.5">
                          <span className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider flex items-center gap-1">
                            <Layers size={12} /> 2D HUD Overlay Config
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const scl = obj.scale || [1, 1, 1];
                              const pos = obj.position || [0, 0, 0];
                              const sx = Math.abs(scl[0] ?? 1);

                              const currentAspect = ytProps.aspectRatio || '16:9';

                              const posX = pos[0] ?? 0;
                              const posY = pos[1] ?? 0;
                              let mappedPos = 'center';
                              if (posY > 1.2) {
                                if (posX > 1.2) mappedPos = 'top-right';
                                else if (posX < -1.2) mappedPos = 'top-left';
                                else mappedPos = 'top-center';
                              } else if (posY < -1.2) {
                                if (posX > 1.2) mappedPos = 'bottom-right';
                                else if (posX < -1.2) mappedPos = 'bottom-left';
                                else mappedPos = 'bottom-center';
                              } else {
                                if (posX > 1.5) mappedPos = 'top-right';
                                else if (posX < -1.5) mappedPos = 'top-left';
                              }

                              const baseWidth = Math.max(280, Math.round(550 * sx));

                              handleMultiplePropertiesChange({
                                displayMode: '2d',
                                overlayOpen: true,
                                lockAspectRatio: true,
                                aspectRatioLocked: true,
                                aspectRatio: currentAspect,
                                width: baseWidth,
                                widthType: 'px',
                                heightType: 'auto',
                                overlayPosition: mappedPos,
                                alignment: mappedPos,
                              });
                            }}
                            className="text-[8.5px] bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 px-1.5 py-0.5 rounded font-mono transition-colors cursor-pointer border border-cyan-500/40 flex items-center gap-1"
                            title="Re-synchronize 3D scale and position to 2D HUD layout"
                          >
                            <span>🔄 Sync 3D Transform</span>
                          </button>
                        </div>

                        {/* Overlay Position */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] text-[#aaa] font-medium">HUD Position & Layout</label>
                          <select
                            value={ytProps.overlayPosition || ytProps.alignment || 'center'}
                            onChange={(e) => {
                              const pos = e.target.value;
                              handleMultiplePropertiesChange({ overlayPosition: pos, alignment: pos });
                            }}
                            className="bg-[#0A0A0A] text-[9.5px] font-mono p-1.5 rounded border border-[#222] text-white outline-none focus:border-cyan-500"
                          >
                            <option value="center">Center Modal Dialog</option>
                            <option value="top-right">Top-Right PIP (Picture-in-Picture)</option>
                            <option value="bottom-right">Bottom-Right PIP (Picture-in-Picture)</option>
                            <option value="top-left">Top-Left PIP (Picture-in-Picture)</option>
                            <option value="bottom-left">Bottom-Left PIP (Picture-in-Picture)</option>
                            <option value="top-center">Top Banner Header</option>
                            <option value="bottom-center">Bottom Bar</option>
                            <option value="full">Full Screen Theater</option>
                          </select>
                        </div>

                        {/* Overlay Size Preset */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] text-[#aaa] font-medium">HUD Size Preset (Flex & Fluid)</label>
                          <select
                            value={ytProps.overlaySize || 'medium'}
                            onChange={(e) => {
                              const size = e.target.value;
                              const currentAspect = ytProps.aspectRatio || '16:9';
                              if (size === 'compact') {
                                handleMultiplePropertiesChange({ overlaySize: size, widthType: '%', width: 30, heightType: 'auto', aspectRatio: currentAspect, lockAspectRatio: true, fullScreenWithMargins: false, marginTop: 2, marginBottom: 2, marginLeft: 2, marginRight: 2 });
                              } else if (size === 'medium') {
                                handleMultiplePropertiesChange({ overlaySize: size, widthType: '%', width: 50, heightType: 'auto', aspectRatio: currentAspect, lockAspectRatio: true, fullScreenWithMargins: false, marginTop: 2, marginBottom: 2, marginLeft: 2, marginRight: 2 });
                              } else if (size === 'large') {
                                handleMultiplePropertiesChange({ overlaySize: size, widthType: '%', width: 80, heightType: 'auto', aspectRatio: currentAspect, lockAspectRatio: true, fullScreenWithMargins: false, marginTop: 2, marginBottom: 2, marginLeft: 2, marginRight: 2 });
                              } else if (size === 'fill') {
                                handleMultiplePropertiesChange({ overlaySize: size, widthType: '%', width: 95, heightType: 'auto', aspectRatio: currentAspect, lockAspectRatio: true, fullScreenWithMargins: false, marginTop: 2, marginBottom: 2, marginLeft: 2, marginRight: 2 });
                              } else if (size === 'full') {
                                handleMultiplePropertiesChange({ overlaySize: size, widthType: '%', width: 100, heightType: '%', height: 100, fullScreenWithMargins: true, aspectRatio: currentAspect, lockAspectRatio: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
                              }
                            }}
                            className="bg-[#0A0A0A] text-[9.5px] font-mono p-1.5 rounded border border-[#222] text-white outline-none focus:border-cyan-500"
                          >
                            <option value="compact">Compact PIP (30% fluid viewport width)</option>
                            <option value="medium">Medium HUD (50% fluid viewport width)</option>
                            <option value="large">Large Modal (80% fluid viewport width)</option>
                            <option value="fill">Fill Parent Flex Width (95% width)</option>
                            <option value="full">Full Screen Theater (100% width & height)</option>
                          </select>
                        </div>

                        {/* Lock Aspect Ratio Toggle */}
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[9px] text-[#aaa] font-medium flex items-center gap-1">
                            <Lock size={11} className="text-cyan-400" /> Lock Aspect Ratio
                          </span>
                          <input
                            type="checkbox"
                            checked={ytProps.lockAspectRatio ?? true}
                            onChange={(e) => handleMultiplePropertiesChange({
                              lockAspectRatio: e.target.checked,
                              aspectRatioLocked: e.target.checked
                            })}
                            className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5 cursor-pointer"
                          />
                        </div>

                        {/* Aspect Ratio Config */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] text-[#aaa] font-medium flex items-center justify-between">
                            <span>Aspect Ratio (Flex Enforced)</span>
                            <span className="text-[8px] font-mono text-cyan-400">
                              {(ytProps.lockAspectRatio ?? true) ? 'Locked' : 'Unlocked'}
                            </span>
                          </label>
                          <select
                            value={ytProps.aspectRatio || '16:9'}
                            disabled={ytProps.lockAspectRatio === false}
                            onChange={(e) => handlePropertyChange('aspectRatio', e.target.value)}
                            className="bg-[#0A0A0A] text-[9.5px] font-mono p-1.5 rounded border border-[#222] text-white outline-none focus:border-cyan-500 disabled:opacity-40 cursor-pointer"
                          >
                            <option value="16:9">16:9 Widescreen (Standard HD)</option>
                            <option value="4:3">4:3 SD Standard</option>
                            <option value="21:9">21:9 Ultrawide Cinema</option>
                            <option value="1:1">1:1 Square</option>
                            <option value="9:16">9:16 Vertical Short</option>
                            <option value="free">Free Unlocked</option>
                          </select>
                        </div>

                        {/* HUD Entry Animation */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] text-[#aaa] font-medium">HUD Entry Animation</label>
                          <select
                            value={ytProps.hudAnimation || 'slide-up'}
                            onChange={(e) => handlePropertyChange('hudAnimation', e.target.value)}
                            className="bg-[#0A0A0A] text-[9.5px] font-mono p-1.5 rounded border border-[#222] text-white outline-none focus:border-cyan-500"
                          >
                            <option value="slide-up">Slide Up</option>
                            <option value="fade-in">Fade In</option>
                            <option value="zoom-in">Zoom In</option>
                            <option value="slide-down">Slide Down</option>
                            <option value="bounce">Bounce</option>
                            <option value="none">Instant (No Animation)</option>
                          </select>
                        </div>

                        {/* Style Options: Corner Radius, Background Color, Backdrop Blur, Border, Header Bar */}
                        <div className="flex flex-col gap-2 pt-2 border-t border-cyan-500/10">
                          <span className="text-[9px] text-cyan-400 font-bold tracking-wider uppercase">HUD Visual Styles</span>

                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-[#aaa] font-medium flex items-center gap-1">
                              Show Top Header Bar
                            </span>
                            <input
                              type="checkbox"
                              checked={ytProps.showOverlayHeader ?? true}
                              onChange={(e) => handlePropertyChange('showOverlayHeader', e.target.checked)}
                              className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5 cursor-pointer"
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-[#aaa] font-medium">Show Custom Border</span>
                            <input
                              type="checkbox"
                              checked={ytProps.borderEnabled ?? true}
                              onChange={(e) => handlePropertyChange('borderEnabled', e.target.checked)}
                              className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5 cursor-pointer"
                            />
                          </div>

                          {ytProps.borderEnabled !== false && (
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] text-[#888] font-medium pl-2">Border Color</span>
                              <input
                                type="color"
                                value={ytProps.borderColor || '#2563eb'}
                                onChange={(e) => handlePropertyChange('borderColor', e.target.value)}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                              />
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex flex-col gap-1">
                              <label className="text-[8.5px] text-[#aaa]">Corner Radius (px)</label>
                              <input
                                type="number"
                                min="0"
                                max="40"
                                value={ytProps.borderRadius ?? 16}
                                onChange={(e) => handlePropertyChange('borderRadius', parseInt(e.target.value, 10) || 0)}
                                className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded border border-[#222] text-white outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[8.5px] text-[#aaa]">Backdrop Blur (px)</label>
                              <input
                                type="number"
                                min="0"
                                max="40"
                                value={ytProps.blur ?? 12}
                                onChange={(e) => handlePropertyChange('blur', parseInt(e.target.value, 10) || 0)}
                                className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded border border-[#222] text-white outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <label className="text-[9px] text-[#aaa]">HUD Background Color</label>
                            <input
                              type="color"
                              value={ytProps.backgroundColor || '#0F0F12'}
                              onChange={(e) => handlePropertyChange('backgroundColor', e.target.value)}
                              className="w-6 h-6 rounded border border-[#333] bg-transparent cursor-pointer"
                            />
                          </div>
                        </div>

                        {/* Full Screen margins when 'full' size is used */}
                        {ytProps.overlaySize === 'full' && (
                          <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                            <label className="text-[9px] text-cyan-400 font-bold tracking-wider uppercase">Theater Screen Margins (%)</label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="flex flex-col gap-1">
                                <label className="text-[8.5px] text-[#888] font-medium">Top (%)</label>
                                <input 
                                  type="number"
                                  value={ytProps.marginTop ?? 0}
                                  onChange={(e) => handlePropertyChange('marginTop', parseInt(e.target.value) || 0)}
                                  className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded w-full border border-[#222] text-white outline-none"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[8.5px] text-[#888] font-medium">Bottom (%)</label>
                                <input 
                                  type="number"
                                  value={ytProps.marginBottom ?? 0}
                                  onChange={(e) => handlePropertyChange('marginBottom', parseInt(e.target.value) || 0)}
                                  className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded w-full border border-[#222] text-white outline-none"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[8.5px] text-[#888] font-medium">Left (%)</label>
                                <input 
                                  type="number"
                                  value={ytProps.marginLeft ?? 0}
                                  onChange={(e) => handlePropertyChange('marginLeft', parseInt(e.target.value) || 0)}
                                  className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded w-full border border-[#222] text-white outline-none"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[8.5px] text-[#888] font-medium">Right (%)</label>
                                <input 
                                  type="number"
                                  value={ytProps.marginRight ?? 0}
                                  onChange={(e) => handlePropertyChange('marginRight', parseInt(e.target.value) || 0)}
                                  className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded w-full border border-[#222] text-white outline-none"
                                />
                              </div>
                            </div>
                            <div className="flex flex-col gap-1 mt-1">
                              <label className="text-[8.5px] text-[#888] font-medium">Padding inside container (%)</label>
                              <input 
                                type="number"
                                value={ytProps.padding ?? 0}
                                onChange={(e) => handlePropertyChange('padding', parseInt(e.target.value) || 0)}
                                className="bg-[#0A0A0A] text-[9.5px] font-mono p-1 rounded w-full border border-[#222] text-white outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* --- 8.5. GLTF / GLB MODEL ANIMATION ENGINE --- */}
            {obj.type === 'model' && (
              <div className="flex flex-col gap-3.5 bg-[#0F0F0F] border border-[#222] p-3 rounded-xl shadow-inner">
                <div className="flex items-center justify-between border-b border-[#222] pb-2">
                  <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest font-mono flex items-center gap-1.5">
                    🎬 3D Model Embedded Animations
                  </span>
                  {obj.properties.discoveredAnimations && obj.properties.discoveredAnimations.length > 0 && (
                    <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-blue-900/40 text-blue-300 border border-blue-800/40">
                      {obj.properties.discoveredAnimations.length} Clips
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <MediaAssetPicker 
                    value={obj.properties.url || ''}
                    onChange={(url) => handlePropertyChange('url', url)}
                    type="model"
                    accept=".gltf,.glb"
                    placeholder="Paste Model Link (.gltf / .glb)..."
                    label="Model Asset URL (.gltf / .glb)"
                  />
                </div>

                {obj.properties.discoveredAnimations && obj.properties.discoveredAnimations.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-gray-400 font-medium flex items-center justify-between">
                        <span>Active Animation Track</span>
                        <span className="text-[9px] text-blue-400 font-mono">
                          {obj.properties.activeAnimation || obj.properties.discoveredAnimations[0]}
                        </span>
                      </label>
                      <select
                        value={obj.properties.activeAnimation || obj.properties.discoveredAnimations[0]}
                        onChange={(e) => handlePropertyChange('activeAnimation', e.target.value)}
                        className="bg-[#0A0A0A] text-[10px] p-2 rounded-lg border border-[#262626] text-white focus:border-blue-500 outline-none cursor-pointer font-mono"
                      >
                        {obj.properties.discoveredAnimations.map((name: string, index: number) => (
                          <option key={name} value={name}>
                            Track #{index + 1}: {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Timeline Scrubber & Timestamp Readout */}
                    {(() => {
                      const activeTrack = obj.properties.activeAnimation || obj.properties.discoveredAnimations[0] || 'default';
                      const durations = obj.properties.animationClipDurations || {};
                      const maxDuration = durations[activeTrack] || 1.0;
                      const curTime = typeof obj.properties.animationTime === 'number' ? obj.properties.animationTime : 0;
                      const pct = maxDuration > 0 ? Math.min(100, Math.max(0, (curTime / maxDuration) * 100)) : 0;

                      return (
                        <div className="flex flex-col gap-1.5 p-2 bg-[#0A0A0A] rounded-xl border border-[#222]">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-gray-400 font-semibold">Timeline Scrubber</span>
                            <span className="text-blue-400 font-bold">
                              {curTime.toFixed(2)}s / {maxDuration.toFixed(2)}s
                            </span>
                          </div>

                          <div className="relative flex items-center group py-1">
                            <div className="w-full h-1.5 rounded-full bg-[#1A1A1A] border border-[#2D2D2D] relative overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={maxDuration}
                              step={0.01}
                              value={curTime}
                              onChange={(e) => {
                                const newT = parseFloat(e.target.value);
                                handlePropertyChange('animationTime', newT);
                                handlePropertyChange('animationPlaying', false);
                                handlePropertyChange('isScrubbing', true);
                              }}
                              onMouseUp={() => handlePropertyChange('isScrubbing', false)}
                              onTouchEnd={() => handlePropertyChange('isScrubbing', false)}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <div 
                              className="absolute w-3 h-3 rounded-full bg-cyan-400 border border-white shadow-md pointer-events-none transform -translate-x-1/2"
                              style={{ left: `${pct}%` }}
                            />
                          </div>

                          {/* Step Back & Step Forward Controls */}
                          <div className="flex items-center justify-between gap-1 pt-1 text-[9px] font-mono">
                            <button
                              type="button"
                              onClick={() => {
                                const nxt = Math.max(0, curTime - 0.1);
                                handlePropertyChange('animationTime', Number(nxt.toFixed(2)));
                                handlePropertyChange('animationPlaying', false);
                              }}
                              className="flex-1 py-1 rounded bg-[#161616] hover:bg-[#222] text-gray-300 border border-[#2A2A2A] transition-all cursor-pointer"
                            >
                              ⏮ -0.1s
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handlePropertyChange('animationTime', 0);
                                handlePropertyChange('animationPlaying', false);
                              }}
                              className="flex-1 py-1 rounded bg-[#161616] hover:bg-[#222] text-gray-300 border border-[#2A2A2A] transition-all cursor-pointer"
                            >
                              0.0s Start
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nxt = Math.min(maxDuration, curTime + 0.1);
                                handlePropertyChange('animationTime', Number(nxt.toFixed(2)));
                                handlePropertyChange('animationPlaying', false);
                              }}
                              className="flex-1 py-1 rounded bg-[#161616] hover:bg-[#222] text-gray-300 border border-[#2A2A2A] transition-all cursor-pointer"
                            >
                              +0.1s ⏭
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Play / Pause / Stop Transport Control Bar */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          handlePropertyChange('animationPlaying', true);
                          handlePropertyChange('isScrubbing', false);
                          useEditorStore.getState().addToast('Playing 3D Animation');
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-bold uppercase transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          obj.properties.animationPlaying !== false
                            ? 'bg-emerald-600 text-white shadow-md'
                            : 'bg-[#1D1D1D] text-gray-400 hover:text-white border border-[#2A2A2A]'
                        }`}
                      >
                        ▶ Play
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handlePropertyChange('animationPlaying', false);
                          handlePropertyChange('isScrubbing', false);
                          useEditorStore.getState().addToast('Paused 3D Animation');
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-bold uppercase transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          obj.properties.animationPlaying === false
                            ? 'bg-amber-600 text-white shadow-md'
                            : 'bg-[#1D1D1D] text-gray-400 hover:text-white border border-[#2A2A2A]'
                        }`}
                      >
                        ⏸ Pause
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handlePropertyChange('animationPlaying', false);
                          handlePropertyChange('animationTime', 0);
                          handlePropertyChange('animationSpeed', 1.0);
                          handlePropertyChange('isScrubbing', false);
                          useEditorStore.getState().addToast('Stopped 3D Animation');
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase bg-[#1D1D1D] text-gray-400 hover:text-white border border-[#2A2A2A] transition-all cursor-pointer"
                        title="Reset / Stop Animation"
                      >
                        ⏹ Reset
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#0A0A0A] p-2.5 rounded-lg border border-[#222] text-center text-[9px] text-gray-500 font-mono leading-relaxed">
                    ℹ️ Load a 3D model (.glb / .gltf) with keyframe animation clips to enable playback
                  </div>
                )}

                {/* Looping Mode Toggle */}
                {obj.properties.discoveredAnimations && obj.properties.discoveredAnimations.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#1C1C1C]">
                    <span className="text-gray-400 font-semibold text-[10px]">Looping Behavior</span>
                    <button
                      type="button"
                      onClick={() => handlePropertyChange('loopAnimation', obj.properties.loopAnimation === false ? true : false)}
                      className={`px-3 py-1 rounded-lg text-[9px] font-bold uppercase transition-all cursor-pointer ${
                        obj.properties.loopAnimation !== false
                          ? 'bg-green-950 text-green-400 border border-green-800/50'
                          : 'bg-[#1D1D1D] text-gray-400 border border-[#2A2A2A]'
                      }`}
                    >
                      {obj.properties.loopAnimation !== false ? '🔁 Loop Repeat' : '1️⃣ Play Once'}
                    </button>
                  </div>
                )}

                {/* Autoplay Animation Toggle */}
                {obj.properties.discoveredAnimations && obj.properties.discoveredAnimations.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#1C1C1C]">
                    <span className="text-gray-400 font-semibold text-[10px]">Autoplay on Load</span>
                    <button
                      type="button"
                      onClick={() => handlePropertyChange('autoplayAnimation', obj.properties.autoplayAnimation === false ? true : false)}
                      className={`px-3 py-1 rounded-lg text-[9px] font-bold uppercase transition-all cursor-pointer ${
                        obj.properties.autoplayAnimation !== false
                          ? 'bg-blue-950 text-blue-400 border border-blue-800/50'
                          : 'bg-[#1D1D1D] text-gray-400 border border-[#2A2A2A]'
                      }`}
                    >
                      {obj.properties.autoplayAnimation !== false ? '▶ Autoplay On' : '⏸ Autoplay Off'}
                    </button>
                  </div>
                )}

                {/* Playback Speed Slider & Quick Presets */}
                <div className="flex flex-col gap-2 pt-2 border-t border-[#1C1C1C]">
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-gray-400">Playback Speed</span>
                    <span className="text-blue-400 font-mono font-bold">{(obj.properties.animationSpeed ?? 1.0).toFixed(2)}x</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.1" 
                    max="4.0" 
                    step="0.1" 
                    value={obj.properties.animationSpeed ?? 1.0} 
                    onChange={(e) => handlePropertyChange('animationSpeed', parseFloat(e.target.value))}
                    className="accent-blue-500 w-full h-1 cursor-pointer bg-[#222] rounded-lg"
                  />
                  <div className="flex gap-1">
                    {[0.5, 1.0, 1.5, 2.0, 3.0].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handlePropertyChange('animationSpeed', spd)}
                        className={`flex-1 py-0.5 rounded text-[8px] font-mono font-bold transition-all cursor-pointer ${
                          (obj.properties.animationSpeed ?? 1.0) === spd
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#181818] text-gray-400 hover:text-white border border-[#252525]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fade Duration (Crossfade Blend) Slider */}
                {obj.properties.discoveredAnimations && obj.properties.discoveredAnimations.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-2 border-t border-[#1C1C1C]">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-gray-400 flex items-center gap-1 font-semibold">
                        <Sparkles size={10} className="text-cyan-400" />
                        Fade Duration (Crossfade Blend)
                      </span>
                      <span className="text-cyan-400 font-mono font-bold bg-cyan-950/40 px-1.5 py-0.5 rounded border border-cyan-800/40">
                        {((typeof obj.properties.fadeDuration === 'number' ? obj.properties.fadeDuration : (typeof obj.properties.animationFadeDuration === 'number' ? obj.properties.animationFadeDuration : 0.3)) > 0)
                          ? `${(typeof obj.properties.fadeDuration === 'number' ? obj.properties.fadeDuration : (typeof obj.properties.animationFadeDuration === 'number' ? obj.properties.animationFadeDuration : 0.3)).toFixed(2)}s`
                          : 'Instant (0s)'}
                      </span>
                    </div>
                    <input 
                      type="range" 
                      min="0" 
                      max="3.0" 
                      step="0.05" 
                      value={typeof obj.properties.fadeDuration === 'number' ? obj.properties.fadeDuration : (typeof obj.properties.animationFadeDuration === 'number' ? obj.properties.animationFadeDuration : 0.3)} 
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        handlePropertyChange('fadeDuration', val);
                        handlePropertyChange('animationFadeDuration', val);
                      }}
                      className="accent-cyan-400 w-full h-1 cursor-pointer bg-[#222] rounded-lg"
                      title="Define smooth transition time when blending between different keyframe animation clips"
                    />
                    <div className="flex gap-1">
                      {[
                        { label: 'Instant', val: 0 },
                        { label: '0.2s', val: 0.2 },
                        { label: '0.3s', val: 0.3 },
                        { label: '0.5s', val: 0.5 },
                        { label: '1.0s', val: 1.0 },
                        { label: '2.0s', val: 2.0 },
                      ].map((preset) => {
                        const curFade = typeof obj.properties.fadeDuration === 'number' ? obj.properties.fadeDuration : (typeof obj.properties.animationFadeDuration === 'number' ? obj.properties.animationFadeDuration : 0.3);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              handlePropertyChange('fadeDuration', preset.val);
                              handlePropertyChange('animationFadeDuration', preset.val);
                            }}
                            className={`flex-1 py-0.5 rounded text-[8px] font-mono font-bold transition-all cursor-pointer ${
                              Math.abs(curFade - preset.val) < 0.04
                                ? 'bg-cyan-600 text-white'
                                : 'bg-[#181818] text-gray-400 hover:text-white border border-[#252525]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[8px] text-gray-500 font-mono">
                      Smoothly blends bones & transforms across clip changes
                    </span>
                  </div>
                )}

                {/* Preview Animation in Design View Toggle */}
                <div className="flex items-center justify-between text-[10px] pt-2 border-t border-[#1C1C1C]">
                  <span className="text-gray-400 font-semibold">Play in 3D Editor Canvas</span>
                  <VisualCheckbox 
                    checked={obj.properties.playInEditor ?? false}
                    onChange={(v) => handlePropertyChange('playInEditor', v)}
                  />
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#1C1C1C]">
                  <span className="text-gray-400 text-[10px]">Wireframe Mesh</span>
                  <VisualCheckbox 
                    checked={obj.properties.wireframe ?? false}
                    onChange={(v) => handlePropertyChange('wireframe', v)}
                  />
                </div>

                <div className="border-t border-[#222] pt-3.5 mt-1">
                  <ModelMaterialEditor 
                    obj={obj} 
                    handlePropertyChange={handlePropertyChange} 
                    handleMultiplePropertiesChange={handleMultiplePropertiesChange} 
                  />
                </div>

                {/* --- MODEL SUB-OBJECT TRANSFORM & VISIBILITY OVERRIDES --- */}
                {obj.properties?.selectedSubObjectPath && (
                  <div className="border-t border-[#222] pt-3.5 mt-3.5 flex flex-col gap-3 bg-black/10 p-2.5 rounded border border-[#222]/50">
                    {(() => {
                      const path = obj.properties.selectedSubObjectPath;
                      const rootNode = obj.properties.discoveredSubObjects;
                      
                      const findSubObjectByPath = (node: any, targetPath: string): any => {
                        if (!node) return null;
                        if (node.id === targetPath) return node;
                        if (node.children) {
                          for (const child of node.children) {
                            const found = findSubObjectByPath(child, targetPath);
                            if (found) return found;
                          }
                        }
                        return null;
                      };
                      
                      const subNode = findSubObjectByPath(rootNode, path);
                      if (!subNode) return null;
                      
                      const overrides = obj.properties.subObjectOverrides || {};
                      const nodeOverride = overrides[path] || {};
                      
                      const visible = nodeOverride.visible !== undefined ? nodeOverride.visible : subNode.visible;
                      const pos = nodeOverride.position || [0, 0, 0];
                      const rot = nodeOverride.rotation || [0, 0, 0];
                      const scl = nodeOverride.scale || [1, 1, 1];
                      
                      const subMaterial = nodeOverride.material || {};
                      const subColor = subMaterial.color || '#ffffff';
                      const subRoughness = subMaterial.roughness ?? 0.5;
                      const subMetalness = subMaterial.metalness ?? 0.1;
                      const subOpacity = subMaterial.opacity ?? 1.0;
                      const subEmissiveColor = subMaterial.emissiveColor || '#000000';
                      const subEmissiveIntensity = subMaterial.emissiveIntensity ?? 0.0;
                      const subWireframe = subMaterial.wireframe ?? false;

                      const handleSubMaterialChange = (field: string, value: any) => {
                        handlePropertyChange('subObjectOverrides', {
                          ...overrides,
                          [path]: {
                            ...nodeOverride,
                            material: {
                              ...subMaterial,
                              [field]: value
                            }
                          }
                        });
                      };
                      
                      const handleOverrideChange = (field: string, idx: number, val: number) => {
                        let arr = nodeOverride[field] ? [...nodeOverride[field]] : (field === 'scale' ? [1, 1, 1] : [0, 0, 0]);
                        arr[idx] = val;
                        handlePropertyChange('subObjectOverrides', {
                          ...overrides,
                          [path]: {
                            ...nodeOverride,
                            [field]: arr
                          }
                        });
                      };
                      
                      const handleVisibilityChange = (v: boolean) => {
                        handlePropertyChange('subObjectOverrides', {
                          ...overrides,
                          [path]: {
                            ...nodeOverride,
                            visible: v
                          }
                        });
                      };
                      
                      return (
                        <>
                          <div className="flex items-center justify-between border-b border-[#222]/50 pb-2">
                            <div className="flex flex-col">
                              <span className="text-[8px] font-bold text-blue-400 uppercase tracking-wider">Sub-Object Node</span>
                              <span className="text-[10px] font-semibold text-gray-200 truncate max-w-[130px] italic">
                                {subNode.name}
                              </span>
                            </div>
                            <button
                              onClick={() => handlePropertyChange('selectedSubObjectPath', null)}
                              className="text-[8px] font-bold bg-[#222] text-gray-400 hover:text-white px-1.5 py-0.5 rounded transition-colors uppercase border border-[#2A2A2A] cursor-pointer"
                            >
                              Deselect
                            </button>
                          </div>
                          
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#666] text-[10px]">Node Visibility</span>
                            <VisualCheckbox 
                              checked={visible !== false}
                              onChange={(v) => handleVisibilityChange(v)}
                            />
                          </div>
                          
                          {/* Position Override */}
                          <div className="flex flex-col gap-1 border-t border-[#222]/40 pt-2 mt-0.5">
                            <span className="text-[8px] font-bold text-gray-500 uppercase tracking-wider">Local Position Offset</span>
                            <div className="grid grid-cols-3 gap-1">
                              {['X', 'Y', 'Z'].map((axis, i) => (
                                <div key={axis} className="flex items-center bg-black/40 rounded border border-[#222] px-1 py-0.5">
                                  <span className="text-[8px] font-bold text-gray-500 mr-1">{axis}</span>
                                  <input 
                                    type="number" 
                                    step="0.05"
                                    value={pos[i] ?? 0}
                                    onChange={(e) => handleOverrideChange('position', i, parseFloat(e.target.value) || 0)}
                                    className="bg-transparent text-white text-[9px] font-mono outline-none w-full border-none p-0"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          {/* Rotation Override */}
                          <div className="flex flex-col gap-1 border-t border-[#222]/40 pt-2 mt-0.5">
                            <span className="text-[8px] font-bold text-gray-500 uppercase tracking-wider">Local Rotation (Deg)</span>
                            <div className="grid grid-cols-3 gap-1">
                              {['X', 'Y', 'Z'].map((axis, i) => (
                                <div key={axis} className="flex items-center bg-black/40 rounded border border-[#222] px-1 py-0.5">
                                  <span className="text-[8px] font-bold text-amber-500 mr-1">{axis}</span>
                                  <input 
                                    type="number" 
                                    step="1"
                                    value={rot[i] ?? 0}
                                    onChange={(e) => handleOverrideChange('rotation', i, parseFloat(e.target.value) || 0)}
                                    className="bg-transparent text-white text-[9px] font-mono outline-none w-full border-none p-0"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          {/* Scale Override */}
                          <div className="flex flex-col gap-1 border-t border-[#222]/40 pt-2 mt-0.5">
                            <span className="text-[8px] font-bold text-gray-500 uppercase tracking-wider">Local Scale Modifier</span>
                            <div className="grid grid-cols-3 gap-1">
                              {['X', 'Y', 'Z'].map((axis, i) => (
                                <div key={axis} className="flex items-center bg-black/40 rounded border border-[#222] px-1 py-0.5">
                                  <span className="text-[8px] font-bold text-emerald-500 mr-1">{axis}</span>
                                  <input 
                                    type="number" 
                                    step="0.05"
                                    value={scl[i] ?? 1}
                                    onChange={(e) => handleOverrideChange('scale', i, parseFloat(e.target.value) || 1)}
                                    className="bg-transparent text-white text-[9px] font-mono outline-none w-full border-none p-0"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Submesh Material Overrides */}
                          {subNode.type === 'Mesh' && (
                            <div className="flex flex-col gap-2 border-t border-[#222]/40 pt-2.5 mt-2">
                              <span className="text-[8px] font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                                <Palette size={9} className="text-blue-400" />
                                Sub-Mesh Material Overrides
                              </span>
                              
                              {/* Submesh color picker */}
                              <div className="pt-1">
                                <MaterialColorPicker 
                                  value={subColor}
                                  onChange={(newHex) => handleSubMaterialChange('color', newHex)}
                                  label="Override Color"
                                  defaultExpanded={false}
                                />
                              </div>

                              {/* Roughness Slider */}
                              <div className="flex flex-col gap-0.5">
                                <div className="flex justify-between text-[10px]">
                                  <span className="text-[#666]">Roughness</span>
                                  <span className="text-gray-400 font-mono">{subRoughness.toFixed(2)}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="1" 
                                  step="0.01"
                                  value={subRoughness}
                                  onChange={(e) => handleSubMaterialChange('roughness', parseFloat(e.target.value))}
                                  className="accent-blue-500 w-full h-1 cursor-pointer"
                                />
                              </div>

                              {/* Metalness Slider */}
                              <div className="flex flex-col gap-0.5">
                                <div className="flex justify-between text-[10px]">
                                  <span className="text-[#666]">Metalness</span>
                                  <span className="text-gray-400 font-mono">{subMetalness.toFixed(2)}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="1" 
                                  step="0.01"
                                  value={subMetalness}
                                  onChange={(e) => handleSubMaterialChange('metalness', parseFloat(e.target.value))}
                                  className="accent-blue-500 w-full h-1 cursor-pointer"
                                />
                              </div>

                              {/* Opacity Slider */}
                              <div className="flex flex-col gap-0.5">
                                <div className="flex justify-between text-[10px]">
                                  <span className="text-[#666]">Opacity</span>
                                  <span className="text-gray-400 font-mono">{subOpacity.toFixed(2)}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="1" 
                                  step="0.01"
                                  value={subOpacity}
                                  onChange={(e) => handleSubMaterialChange('opacity', parseFloat(e.target.value))}
                                  className="accent-blue-500 w-full h-1 cursor-pointer"
                                />
                              </div>

                              {/* Emissive section */}
                              <div className="flex items-center justify-between mt-1">
                                <span className="text-[#666] text-[10px]">Emissive Glow</span>
                                <div className="flex items-center gap-1.5">
                                  <input 
                                    type="color" 
                                    value={subEmissiveColor}
                                    onChange={(e) => handleSubMaterialChange('emissiveColor', e.target.value)}
                                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                                  />
                                  <span className="text-[9px] text-gray-400 font-mono uppercase">{subEmissiveColor}</span>
                                </div>
                              </div>

                              <div className="flex flex-col gap-0.5">
                                <div className="flex justify-between text-[10px]">
                                  <span className="text-[#666]">Emissive Intensity</span>
                                  <span className="text-gray-400 font-mono">{subEmissiveIntensity.toFixed(1)}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="10" 
                                  step="0.1"
                                  value={subEmissiveIntensity}
                                  onChange={(e) => handleSubMaterialChange('emissiveIntensity', parseFloat(e.target.value))}
                                  className="accent-blue-500 w-full h-1 cursor-pointer"
                                />
                              </div>

                              {/* Wireframe checkbox */}
                              <div className="flex items-center justify-between text-[10px] mt-1">
                                <span className="text-[#666]">Wireframe Mode</span>
                                <VisualCheckbox 
                                  checked={subWireframe}
                                  onChange={(v) => handleSubMaterialChange('wireframe', v)}
                                />
                              </div>

                              {/* Presets library for submesh */}
                              <div className="flex flex-col gap-1.5 mt-1.5">
                                <span className="text-[7.5px] font-bold text-gray-500 uppercase tracking-wider">Quick Presets</span>
                                <div className="grid grid-cols-4 gap-1">
                                  {[
                                    { name: 'Gold', props: { color: '#ffd700', roughness: 0.1, metalness: 1.0, emissiveColor: '#000000', emissiveIntensity: 0.0 } },
                                    { name: 'Chrome', props: { color: '#e5e9f0', roughness: 0.05, metalness: 1.0, emissiveColor: '#000000', emissiveIntensity: 0.0 } },
                                    { name: 'Clay', props: { color: '#3ecf8e', roughness: 0.9, metalness: 0.0, emissiveColor: '#000000', emissiveIntensity: 0.0 } },
                                    { name: 'Neon', props: { color: '#0d020d', roughness: 0.2, metalness: 0.1, emissiveColor: '#3b82f6', emissiveIntensity: 3.5 } }
                                  ].map(pr => (
                                    <button
                                      key={pr.name}
                                      onClick={() => {
                                        handlePropertyChange('subObjectOverrides', {
                                          ...overrides,
                                          [path]: {
                                            ...nodeOverride,
                                            material: {
                                              ...(nodeOverride.material || {}),
                                              ...pr.props
                                            }
                                          }
                                        });
                                      }}
                                      className="text-[8px] font-bold bg-[#1E1E1E] border border-[#2D2D2D] text-gray-300 hover:text-white px-1 py-1 rounded hover:bg-[#2D2D2D] active:scale-95 transition-all text-center cursor-pointer"
                                    >
                                      {pr.name}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Clear / Reset button */}
                              {nodeOverride.material && (
                                <button
                                  onClick={() => {
                                    const updatedOverrides = { ...overrides };
                                    if (updatedOverrides[path]) {
                                      const { material, ...rest } = updatedOverrides[path];
                                      updatedOverrides[path] = rest;
                                    }
                                    handlePropertyChange('subObjectOverrides', updatedOverrides);
                                  }}
                                  className="mt-1.5 text-center text-[8px] font-bold text-red-400 bg-red-950/20 border border-red-900/30 hover:bg-red-950/40 hover:text-red-300 py-1 rounded transition-colors cursor-pointer"
                                >
                                  Clear Material Overrides
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* --- 9. AR TARGET (IMAGE / FACE) CONFIG --- */}
            {obj.type === 'imageTarget' && (
              <div className="flex flex-col gap-3">
                
                {/* Texture Asset Preview & Editing Panel at the top of Target Properties */}
                <div className="p-3 rounded-xl bg-gradient-to-b from-[#181818] to-[#111111] border border-[#2B2B2B] flex flex-col gap-2.5 shadow-md">
                  <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                      <ImageIcon size={12} />
                      Target Texture Preview
                    </span>
                    <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                      {(obj.properties.targetType || settings.trackingMode) === 'face' ? 'Face Mesh Landmark' : (obj.properties.targetType || settings.trackingMode) === 'surface' ? 'Surface Hit-Test Anchor' : '2D Print Marker'}
                    </span>
                  </div>

                  {/* Visual Texture Preview Box */}
                  <div className="relative w-full h-32 rounded-lg bg-[#080808] border border-[#222] overflow-hidden flex items-center justify-center group shadow-inner">
                    <div className="absolute inset-0 bg-[radial-gradient(#222_1px,transparent_1px)] [background-size:12px_12px] opacity-40" />
                    
                    {(obj.properties.targetType || settings.trackingMode) === 'face' ? (
                      /* Face Landmark Target Visual */
                      <div className="relative flex flex-col items-center justify-center text-center p-2 z-10">
                        <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400 animate-pulse mb-1">
                          <Smile size={32} />
                        </div>
                        <span className="text-[9px] font-bold text-purple-300">Face Landmark Anchor</span>
                        <span className="text-[8px] text-gray-500 font-mono">Anchor: {settings.faceAnchor || 'head'}</span>
                      </div>
                    ) : (obj.properties.targetType || settings.trackingMode) === 'surface' ? (
                      /* Surface Floor/Table/Wall Visual */
                      <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-2 z-10 select-none">
                        <div className="relative w-20 h-16 flex items-center justify-center">
                          <div className="w-20 h-12 rounded border border-emerald-500/50 bg-emerald-500/10 flex items-center justify-center shadow-lg shadow-emerald-500/10">
                            <div className="w-8 h-8 rounded-full border border-dashed border-emerald-400 animate-spin" style={{ animationDuration: '8s' }} />
                            <div className="absolute w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-300 mt-1">Surface Environment Anchor</span>
                        <span className="text-[8px] text-gray-400 font-mono">
                          {obj.properties.surfaceOrientation === 'vertical' ? 'Vertical Wall Plane' : 'Horizontal Ground Plane'} • {(obj.properties.surfaceGridSize || settings.surfaceGridSize || 2).toFixed(1)}m
                        </span>
                      </div>
                    ) : (
                      /* Image Target Texture Image Preview */
                      <div className="relative w-full h-full flex items-center justify-center z-10 p-2">
                        <img 
                          src={obj.properties.textureUrl || DEFAULT_ART_POSTER_TEXTURE} 
                          alt="AR Target Texture" 
                          className="max-h-full max-w-full object-contain rounded shadow-lg border border-white/10 group-hover:scale-105 transition-transform duration-200"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = DEFAULT_ART_POSTER_TEXTURE;
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Editing Texture Options (Image targets only) */}
                  {(obj.properties.targetType || settings.trackingMode || 'image') === 'image' && (
                    <div className="flex flex-col gap-2 pt-1">
                      <label className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                        Texture Options & Studio
                      </label>

                      <div className="flex flex-col gap-2.5">
                        {/* Open AR Marker Studio */}
                        <button
                          type="button"
                          onClick={() => setShowMarkerStudio(true)}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-gradient-to-r from-blue-600/30 to-indigo-600/30 hover:from-blue-600/50 hover:to-indigo-600/50 border border-blue-500/40 hover:border-blue-400 text-blue-300 hover:text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer shadow-sm"
                          title="Open Printable AR Marker Studio & Quality Analyzer"
                        >
                          <Printer size={12} className="text-blue-400" />
                          <span>Open Printable AR Marker Studio & Analyzer</span>
                        </button>

                        {/* Texture Thumbnail Grid */}
                        <TextureThumbnailGrid
                          value={obj.properties.textureUrl || DEFAULT_ART_POSTER_TEXTURE}
                          onChange={(url) => handlePropertyChange('textureUrl', url)}
                          presets={SAMPLE_TARGET_TEXTURES}
                          label="Select Target Texture (Custom & Presets)"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Locked Target Type Indicator */}
                <div className="p-2.5 rounded-xl bg-[#141416] border border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock size={12} className="text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-white truncate">
                        {(obj.properties.targetType || settings.trackingMode) === 'face'
                          ? 'Face Target (Locked)'
                          : (obj.properties.targetType || settings.trackingMode) === 'surface'
                            ? 'Surface Target (Locked)'
                            : (obj.properties.targetType || settings.trackingMode) === 'world'
                              ? 'World Target (Locked)'
                              : 'Image Target (Locked)'}
                      </div>
                      <div className="text-[9px] font-mono text-zinc-500 truncate">
                        {(obj.properties.targetType || settings.trackingMode) === 'face'
                          ? 'MindAR Face v1.2'
                          : (obj.properties.targetType || settings.trackingMode) === 'surface'
                            ? 'WebXR Surface Hit-Test'
                            : (obj.properties.targetType || settings.trackingMode) === 'world'
                              ? 'WebXR World 6DOF'
                              : 'MindAR Image v1.2'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => useEditorStore.getState().setIsTrackingModeModalOpen(true)}
                    className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[9px] font-medium text-zinc-200 transition-colors cursor-pointer shrink-0"
                  >
                    New Scene
                  </button>
                </div>

                {/* IMAGE TARGET SPECIFIC CONTROLS */}
                {(obj.properties.targetType || settings.trackingMode || 'image') === 'image' ? (
                  <div className="flex flex-col gap-3 pt-1">
                    <div className="flex flex-col gap-1">
                      <MediaAssetPicker 
                        value={obj.properties.textureUrl || ''}
                        onChange={(url) => handlePropertyChange('textureUrl', url)}
                        type="image"
                        accept="image/*"
                        placeholder="Paste Marker Image URL..."
                        label="AR Target Marker Image"
                      />
                      <span className="text-[8px] text-[#555]">Physical 2D image blueprint scanned by camera.</span>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                        <span>Physical Marker Scale & Print Media Preset</span>
                        <span className="font-mono text-blue-400 font-bold">{obj.properties.physicalWidth || 0.1}m</span>
                      </label>
                      <PrintMediaPresetPicker 
                        value={obj.properties.physicalWidth || 0.1}
                        onChange={(val) => handlePropertyChange('physicalWidth', val)}
                      />
                    </div>

                    {/* Published App Tracker Display Options */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#222]">
                      <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                        <ImageIcon size={12} />
                        Published AR App Display Options
                      </span>

                      <label className="p-2 rounded-lg border border-[#222] bg-[#121212] hover:bg-[#181818] transition-colors cursor-pointer flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-white flex items-center justify-between">
                          <span>Display AR Tracker Texture in App</span>
                          <input
                            type="checkbox"
                            checked={settings.showTrackerTextureInApp ?? true}
                            onChange={(e) => updateSettings({ showTrackerTextureInApp: e.target.checked })}
                            className="w-3.5 h-3.5 rounded border-[#333] text-blue-600 focus:ring-blue-500 bg-[#222] cursor-pointer"
                          />
                        </span>
                        <span className="text-[8px] text-[#777]">Shows marker image preview thumbnail on WebAR camera scanner guide.</span>
                      </label>

                      <label className="p-2 rounded-lg border border-[#222] bg-[#121212] hover:bg-[#181818] transition-colors cursor-pointer flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-white flex items-center justify-between">
                          <span>Render 3D Target Overlay Plane</span>
                          <input
                            type="checkbox"
                            checked={!!settings.showTargetTextureOverlay3D}
                            onChange={(e) => updateSettings({ showTargetTextureOverlay3D: e.target.checked })}
                            className="w-3.5 h-3.5 rounded border-[#333] text-indigo-600 focus:ring-indigo-500 bg-[#222] cursor-pointer"
                          />
                        </span>
                        <span className="text-[8px] text-[#777]">Overlays semi-transparent tracker image onto detected surface in 3D AR space.</span>
                      </label>
                    </div>
                  </div>
                ) : (obj.properties.targetType || settings.trackingMode) === 'surface' ? (
                  /* SURFACE TARGET SPECIFIC CONTROLS */
                  <div className="flex flex-col gap-3 pt-1">
                    {/* Surface Plane Orientation */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-emerald-400 font-bold flex items-center gap-1.5">
                        <Scan size={12} />
                        Surface Plane Orientation
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'horizontal', name: 'Horizontal', desc: 'Floor, desk, table' },
                          { id: 'vertical', name: 'Vertical', desc: 'Wall, door, easel' },
                          { id: 'any', name: 'Any Surface', desc: 'Any detected plane' }
                        ].map(sOption => {
                          const activeOrientation = obj.properties.surfaceOrientation || settings.surfaceOrientation || 'horizontal';
                          const isSelected = activeOrientation === sOption.id;
                          return (
                            <button
                              key={sOption.id}
                              type="button"
                              onClick={() => {
                                handlePropertyChange('surfaceOrientation', sOption.id);
                                updateSettings({ surfaceOrientation: sOption.id as any });
                                useEditorStore.getState().addToast(`Surface orientation set to ${sOption.name}`);
                              }}
                              className={`p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-950/40 border-emerald-500 text-white font-bold'
                                  : 'bg-[#121212] border-[#222] text-[#888] hover:text-white hover:border-[#333]'
                              }`}
                            >
                              <span className="text-[10px]">{sOption.name}</span>
                              <span className="text-[8px] text-gray-400 leading-tight">{sOption.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Placement Trigger Method */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222]">
                      <label className="text-[10px] text-emerald-400 font-bold flex items-center gap-1.5">
                        <MousePointerClick size={12} />
                        Placement Method
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'tap', name: 'Tap to Place', desc: 'User taps surface' },
                          { id: 'reticle', name: 'Reticle Crosshair', desc: 'Aim & click place' },
                          { id: 'instant', name: 'Auto Instant', desc: 'Anchors on start' }
                        ].map(mOption => {
                          const activeMethod = obj.properties.placementMethod || settings.surfacePlacementMethod || 'tap';
                          const isSelected = activeMethod === mOption.id;
                          return (
                            <button
                              key={mOption.id}
                              type="button"
                              onClick={() => {
                                handlePropertyChange('placementMethod', mOption.id);
                                updateSettings({ surfacePlacementMethod: mOption.id as any });
                                useEditorStore.getState().addToast(`Placement method set to ${mOption.name}`);
                              }}
                              className={`p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-950/40 border-emerald-500 text-white font-bold'
                                  : 'bg-[#121212] border-[#222] text-[#888] hover:text-white hover:border-[#333]'
                              }`}
                            >
                              <span className="text-[10px]">{mOption.name}</span>
                              <span className="text-[8px] text-gray-400 leading-tight">{mOption.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Reticle Design Style */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222]">
                      <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                        <span>Placement Reticle Style</span>
                        <span className="font-mono text-emerald-400 text-[9px]">
                          {obj.properties.reticleStyle || settings.surfaceReticleStyle || 'modern_ring'}
                        </span>
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'modern_ring', name: 'Laser Ring' },
                          { id: 'cyber_bracket', name: 'Cyber Box' },
                          { id: 'minimal_dot', name: 'Minimal Dot' }
                        ].map(rStyle => {
                          const activeStyle = obj.properties.reticleStyle || settings.surfaceReticleStyle || 'modern_ring';
                          const isSelected = activeStyle === rStyle.id;
                          return (
                            <button
                              key={rStyle.id}
                              type="button"
                              onClick={() => {
                                handlePropertyChange('reticleStyle', rStyle.id);
                                updateSettings({ surfaceReticleStyle: rStyle.id as any });
                              }}
                              className={`py-1.5 px-2 rounded-lg border text-center text-[10px] font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-900/30 border-emerald-500 text-white'
                                  : 'bg-[#141418] border-[#2A2A30] text-gray-400 hover:text-white'
                              }`}
                            >
                              {rStyle.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Metric Ground Grid Size */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222]">
                      <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                        <span>Environment Grid Size</span>
                        <span className="font-mono text-emerald-400 font-bold">
                          {(obj.properties.surfaceGridSize || settings.surfaceGridSize || 2).toFixed(1)}m
                        </span>
                      </label>
                      <input
                        type="range"
                        min="0.5"
                        max="8"
                        step="0.5"
                        value={obj.properties.surfaceGridSize || settings.surfaceGridSize || 2}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          handlePropertyChange('surfaceGridSize', val);
                          updateSettings({ surfaceGridSize: val });
                        }}
                        className="accent-emerald-500 w-full h-1 cursor-pointer"
                      />
                      <div className="flex justify-between text-[8px] text-gray-500">
                        <span>0.5m (Tabletop)</span>
                        <span>2.0m (Room Floor)</span>
                        <span>8.0m (Outdoor Ground)</span>
                      </div>
                    </div>

                    {/* Show Grid & Shadow Toggles */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#222]">
                      <label className="p-2 rounded-lg border border-[#222] bg-[#121212] hover:bg-[#181818] transition-colors cursor-pointer flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-white flex items-center justify-between">
                          <span>Display Visual Grid on Surface</span>
                          <input
                            type="checkbox"
                            checked={obj.properties.showGrid ?? settings.surfaceShowGrid ?? true}
                            onChange={(e) => {
                              handlePropertyChange('showGrid', e.target.checked);
                              updateSettings({ surfaceShowGrid: e.target.checked });
                            }}
                            className="w-3.5 h-3.5 rounded border-[#333] text-emerald-600 focus:ring-emerald-500 bg-[#222] cursor-pointer"
                          />
                        </span>
                        <span className="text-[8px] text-[#777]">Projects a calibrated metric grid onto the tracked physical surface.</span>
                      </label>

                      <label className="p-2 rounded-lg border border-[#222] bg-[#121212] hover:bg-[#181818] transition-colors cursor-pointer flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-white flex items-center justify-between">
                          <span>Surface Shadow Receiver</span>
                          <input
                            type="checkbox"
                            checked={obj.properties.receiveShadows ?? true}
                            onChange={(e) => handlePropertyChange('receiveShadows', e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-[#333] text-emerald-600 focus:ring-emerald-500 bg-[#222] cursor-pointer"
                          />
                        </span>
                        <span className="text-[8px] text-[#777]">Virtual 3D objects cast realistic contact shadows onto physical floors and tables.</span>
                      </label>
                    </div>
                  </div>
                ) : (obj.properties.targetType || settings.trackingMode) === 'world' ? (
                  /* WORLD TARGET SPECIFIC CONTROLS */
                  <div className="flex flex-col gap-3 pt-1">
                    {/* Elevation / Ground Height Offset */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-amber-400 font-bold flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Compass size={12} />
                          Ground Elevation Offset
                        </span>
                        <span className="font-mono font-bold text-amber-300 text-[10px]">
                          {(obj.properties.groundOffset || 0).toFixed(2)}m
                        </span>
                      </label>
                      <input
                        type="range"
                        min="-3"
                        max="5"
                        step="0.05"
                        value={obj.properties.groundOffset || 0}
                        onChange={(e) => handlePropertyChange('groundOffset', parseFloat(e.target.value))}
                        className="accent-amber-500 w-full h-1 cursor-pointer"
                      />
                      <div className="flex justify-between text-[8px] text-gray-500 font-mono">
                        <span>-3m (Underground)</span>
                        <span>0m (Eye Level)</span>
                        <span>+5m (Aerial)</span>
                      </div>
                    </div>

                    {/* WebXR Session Mode */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222]">
                      <label className="text-[10px] text-amber-400 font-bold flex items-center gap-1.5">
                        <Layers size={12} />
                        WebXR Session Mode
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'hit-test', name: 'Hit-Test Raycast', desc: 'Real-world plane raycasting' },
                          { id: 'spatial-anchor', name: 'Spatial Anchor', desc: '6DOF persistent spatial mesh' }
                        ].map(mode => {
                          const activeMode = obj.properties.webxrMode || 'hit-test';
                          const isSelected = activeMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => {
                                handlePropertyChange('webxrMode', mode.id);
                                useEditorStore.getState().addToast(`WebXR mode set to ${mode.name}`);
                              }}
                              className={`p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-amber-950/40 border-amber-500 text-white font-bold'
                                  : 'bg-[#121212] border-[#222] text-[#888] hover:text-white hover:border-[#333]'
                              }`}
                            >
                              <span className="text-[10px]">{mode.name}</span>
                              <span className="text-[8px] text-gray-400 leading-tight">{mode.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Light Estimation Match */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#222]">
                      <label className="p-2 rounded-lg border border-[#222] bg-[#121212] hover:bg-[#181818] transition-colors cursor-pointer flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-white flex items-center justify-between">
                          <span>Realtime Light Estimation</span>
                          <input
                            type="checkbox"
                            checked={obj.properties.lightEstimation ?? true}
                            onChange={(e) => handlePropertyChange('lightEstimation', e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-[#333] text-amber-600 focus:ring-amber-500 bg-[#222] cursor-pointer"
                          />
                        </span>
                        <span className="text-[8px] text-[#777]">Matches physical room lighting into 3D scene shaders in real-time.</span>
                      </label>
                    </div>
                  </div>
                ) : (
                  /* FACE TARGET SPECIFIC CONTROLS */
                  <div className="flex flex-col gap-3 pt-1">
                    {/* Face Anchor Selector (10 Canonical Landmarks) */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-[#888] font-bold flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <User size={12} className="text-purple-400" />
                          Face Anchor Point
                        </span>
                        <span className="text-[9px] font-mono text-purple-300 tabular-nums">17 cm Head</span>
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FACE_LANDMARK_LIST.map((lm) => {
                          const activeAnchor = settings.faceAnchor || 'head';
                          const isSelected = activeAnchor === lm.id;
                          return (
                            <button
                              key={lm.id}
                              type="button"
                              onClick={() => {
                                updateSettings({ faceAnchor: lm.id });
                                useEditorStore.getState().addToast(`Face Anchor set to ${lm.label}`);
                              }}
                              className={`p-1.5 rounded-lg border text-left flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-purple-950/40 border-purple-500 text-white font-bold'
                                  : 'bg-[#121212] border-[#222] text-[#888] hover:text-white hover:border-[#333]'
                              }`}
                            >
                              <span className="text-[10px] truncate">{lm.shortLabel}</span>
                              <span className="text-[8px] font-mono text-gray-500 tabular-nums">#{lm.mindArIndex}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Real 3D Face Mesh Studio */}
                    <div className="pt-2 border-t border-[#222]">
                      <FaceStudioInspectorSection />
                    </div>

                    {/* Studio Head Occluder Options */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#222]">
                      <label className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles size={12} />
                        Head Depth Occluder
                      </label>

                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'sparkarRealistic', name: 'Full-Head Shell', desc: 'Matched editor & phone depth mask' },
                          { id: 'none', name: 'Disabled', desc: 'No depth masking' },
                        ].map(oOption => {
                          const activeOccluder = settings.showFaceOccluder === false || settings.faceOccluderType === 'none'
                            ? 'none'
                            : 'sparkarRealistic';
                          const isSelected = activeOccluder === oOption.id;
                          return (
                            <button
                              key={oOption.id}
                              type="button"
                              onClick={() => {
                                updateSettings({
                                  faceOccluderType: oOption.id as any,
                                  showFaceOccluder: oOption.id !== 'none'
                                });
                                useEditorStore.getState().addToast(`Head Occluder updated to ${oOption.name}`);
                              }}
                              className={`p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-900/30 border-blue-500 text-white font-bold'
                                  : 'bg-[#121212] border-[#222] text-[#888] hover:text-white hover:border-[#333]'
                              }`}
                            >
                              <span className="text-[9px] text-white font-bold">{oOption.name}</span>
                              <span className="text-[7px] text-[#666] leading-tight">{oOption.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Advanced MindAR Image Tracking Filters */}
                {(obj.properties.targetType || settings.trackingMode || 'image') === 'image' && (
                  <div className="pt-1">
                    <MindARFilterControls targetId={obj.id} />
                  </div>
                )}
              </div>
            )}

            {/* --- HOTSPOT INTERACTIVE TOUCH-TRIGGER CONFIG --- */}
            {obj.type === 'hotspot' && (
              <div className="flex flex-col gap-3 p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-xl">
                <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded bg-cyan-500/20 text-cyan-400">✨</span>
                    <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">3D AR Hotspot Settings</span>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-mono">Interactive</span>
                </div>

                {/* Title */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold text-gray-300">Hotspot Title / Badge Label</label>
                  <input
                    type="text"
                    value={obj.properties.title || ''}
                    onChange={(e) => handlePropertyChange('title', e.target.value)}
                    placeholder="e.g., Engine Specifications"
                    className="bg-[#0A0A0A] text-xs font-sans p-2 rounded-lg border border-[#333] focus:border-cyan-500 text-white outline-none"
                  />
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold text-gray-300">Card Description / Message</label>
                  <textarea
                    rows={3}
                    value={obj.properties.description || ''}
                    onChange={(e) => handlePropertyChange('description', e.target.value)}
                    placeholder="Provide details that appear when users tap this hotspot in AR..."
                    className="bg-[#0A0A0A] text-xs font-sans p-2 rounded-lg border border-[#333] focus:border-cyan-500 text-white outline-none resize-none"
                  />
                </div>

                {/* Beacon Color */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold text-gray-300">Beacon Glow Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={obj.properties.beaconColor || '#06b6d4'}
                      onChange={(e) => handlePropertyChange('beaconColor', e.target.value)}
                      className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
                    />
                    <div className="grid grid-cols-6 gap-1 flex-1">
                      {['#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6'].map(c => (
                        <button
                          key={c}
                          onClick={() => handlePropertyChange('beaconColor', c)}
                          style={{ backgroundColor: c }}
                          className="w-5 h-5 rounded-full border border-white/20 hover:scale-110 transition-transform cursor-pointer"
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Icon Selector */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold text-gray-300">Hotspot Icon</label>
                  <select
                    value={obj.properties.icon || 'Sparkles'}
                    onChange={(e) => handlePropertyChange('icon', e.target.value)}
                    className="bg-[#0A0A0A] text-xs p-2 rounded-lg border border-[#333] focus:border-cyan-500 text-white outline-none cursor-pointer"
                  >
                    <option value="Sparkles">✨ Sparkles / Feature</option>
                    <option value="Info">ℹ️ Info / Details</option>
                    <option value="HelpCircle">❓ Help / FAQ</option>
                    <option value="Tag">🏷️ Tag / Specs</option>
                    <option value="Volume2">🔊 Audio Prompt</option>
                    <option value="Play">▶️ Video / Animation</option>
                    <option value="Link2">🔗 External Link</option>
                    <option value="Star">⭐ Favorite / Highlight</option>
                  </select>
                </div>

                {/* Trigger Action */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold text-gray-300">Touch Trigger Action</label>
                  <select
                    value={obj.properties.action || 'show_card'}
                    onChange={(e) => handlePropertyChange('action', e.target.value)}
                    className="bg-[#0A0A0A] text-xs p-2 rounded-lg border border-[#333] focus:border-cyan-500 text-white outline-none cursor-pointer"
                  >
                    <option value="show_card">Pop-up AR Info Card</option>
                    <option value="play_audio">Play Sound Effect / Voiceover</option>
                    <option value="open_url">Open Web Link</option>
                    <option value="play_video">Play Video Stream</option>
                  </select>
                </div>

                {/* CTA Button Text & Link */}
                {obj.properties.action === 'show_card' && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-cyan-500/20">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-semibold text-gray-300">Card Button Label (Optional)</label>
                      <input
                        type="text"
                        value={obj.properties.cardButtonText || ''}
                        onChange={(e) => handlePropertyChange('cardButtonText', e.target.value)}
                        placeholder="e.g., Learn More"
                        className="bg-[#0A0A0A] text-xs p-2 rounded-lg border border-[#333] text-white outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-semibold text-gray-300">Card Button Target URL</label>
                      <input
                        type="text"
                        value={obj.properties.cardButtonUrl || ''}
                        onChange={(e) => handlePropertyChange('cardButtonUrl', e.target.value)}
                        placeholder="https://example.com"
                        className="bg-[#0A0A0A] text-xs font-mono p-2 rounded-lg border border-[#333] text-white outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* --- 9. 2D OVERLAY PROPERTIES --- */}
            {(obj.type === 'hudCanvas' || obj.type === 'hudText' || obj.type === 'hudButton' || obj.type === 'hudImage' || obj.type === 'hudEmbed' || (obj.type === 'youtube' && obj.properties?.displayMode === '2d')) && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-2 p-3 bg-cyan-900/10 border border-cyan-500/20 rounded-lg">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full"></span>
                    <span className="text-[10px] font-bold text-cyan-400 tracking-wider">2D Overlay Properties</span>
                  </div>
                  
                  {/* Transition Animation */}
                  <div className="flex flex-col gap-1 border-b border-cyan-500/10 pb-3 mb-1">
                    <label className="text-[10px] text-[#888] font-medium flex items-center justify-between">
                      <span>Entrance Animation</span>
                    </label>
                    <select
                      value={obj.properties.hudAnimation || 'none'}
                      onChange={(e) => handlePropertyChange('hudAnimation', e.target.value)}
                      className="bg-black/50 text-[10px] text-white border border-[#2B2B2B] rounded p-1.5 focus:border-cyan-500 outline-none w-full"
                    >
                      <option value="none">No Animation</option>
                      <option value="fade-in">Fade In</option>
                      <option value="slide-up">Slide Up</option>
                      <option value="slide-down">Slide Down</option>
                      <option value="slide-left">Slide Left</option>
                      <option value="slide-right">Slide Right</option>
                      <option value="zoom-in">Zoom In</option>
                      <option value="bounce">Bounce</option>
                    </select>
                  </div>
                  
                  {obj.type === 'hudCanvas' && (
                    <>
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-[#666] font-medium">Background Color</label>
                        <input 
                          type="color" 
                          value={obj.properties.backgroundColor || '#000000'}
                          onChange={(e) => handlePropertyChange('backgroundColor', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#666]">Opacity</span>
                          <span className="text-cyan-400 font-mono">{(obj.properties.opacity ?? 0.5).toFixed(2)}</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="1" 
                          step="0.01" 
                          value={obj.properties.opacity ?? 0.5} 
                          onChange={(e) => handlePropertyChange('opacity', parseFloat(e.target.value))}
                          className="accent-cyan-500 w-full h-1 cursor-pointer"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#666]">Backdrop Blur (px)</span>
                          <span className="text-cyan-400 font-mono">{obj.properties.blur ?? 0}</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="20" 
                          step="1" 
                          value={obj.properties.blur ?? 0} 
                          onChange={(e) => handlePropertyChange('blur', parseInt(e.target.value, 10))}
                          className="accent-cyan-500 w-full h-1 cursor-pointer"
                        />
                      </div>

                      {/* Auto Layout section */}
                      <div className="border-t border-cyan-500/10 mt-3 pt-3 flex flex-col gap-2">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-bold text-[#888] uppercase tracking-wider">HUD Layout Flow</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] text-[#666] font-medium">Alignment Flow</label>
                          <div className="flex bg-[#0A0A0A] p-0.5 rounded border border-[#222]">
                            {(['row', 'column'] as const).map((mode) => (
                              <button
                                key={mode}
                                onClick={() => handlePropertyChange('layoutMode', mode)}
                                className={cn(
                                  "px-2 py-1 text-[9px] font-bold rounded uppercase transition-all cursor-pointer",
                                  (obj.properties.layoutMode || 'column') === mode
                                    ? "bg-cyan-600 text-white font-extrabold shadow-sm"
                                    : "text-[#666] hover:text-gray-300"
                                )}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-3.5 mt-2 bg-black/10 p-2 rounded border border-white/5">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] text-gray-400 font-semibold">Container Padding</label>
                              <span className="text-[10px] font-mono text-cyan-400 font-bold">{obj.properties.layoutPadding ?? 16}px</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                min="0"
                                max="100"
                                value={obj.properties.layoutPadding ?? 16}
                                onChange={(e) => handlePropertyChange('layoutPadding', parseInt(e.target.value, 10))}
                                className="flex-1 accent-cyan-500 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                              />
                              <input
                                type="number"
                                min="0"
                                max="200"
                                value={obj.properties.layoutPadding ?? 16}
                                onChange={(e) => handlePropertyChange('layoutPadding', Math.max(0, parseInt(e.target.value, 10) || 0))}
                                className={cn("text-[10px] px-1 py-0.5 rounded w-12 text-center outline-none border font-mono transition-colors", t.bgInput, t.isLight ? 'border-gray-200 text-gray-800' : 'border-[#222] text-white')}
                              />
                            </div>
                          </div>

                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] text-gray-400 font-semibold">Child Item Gap</label>
                              <span className="text-[10px] font-mono text-cyan-400 font-bold">{obj.properties.layoutGap ?? 8}px</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                min="0"
                                max="100"
                                value={obj.properties.layoutGap ?? 8}
                                onChange={(e) => handlePropertyChange('layoutGap', parseInt(e.target.value, 10))}
                                className="flex-1 accent-cyan-500 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                              />
                              <input
                                type="number"
                                min="0"
                                max="200"
                                value={obj.properties.layoutGap ?? 8}
                                onChange={(e) => handlePropertyChange('layoutGap', Math.max(0, parseInt(e.target.value, 10) || 0))}
                                className={cn("text-[10px] px-1 py-0.5 rounded w-12 text-center outline-none border font-mono transition-colors", t.bgInput, t.isLight ? 'border-gray-200 text-gray-800' : 'border-[#222] text-white')}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Cross Align (alignItems) with Intuitive Icon Buttons */}
                        <div className="flex items-center justify-between mt-1">
                          <label className="text-[10px] text-[#666] font-medium">Cross Align</label>
                          <div className="flex bg-[#0A0A0A] p-0.5 rounded border border-[#222] gap-1">
                            {[
                              { value: 'flex-start', label: 'Start', icon: (
                                <div className="flex flex-col items-start gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-1.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-2.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-1 h-[1.5px] bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'center', label: 'Center', icon: (
                                <div className="flex flex-col items-center gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-1.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-2.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-1 h-[1.5px] bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'flex-end', label: 'End', icon: (
                                <div className="flex flex-col items-end gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-1.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-2.5 h-[1.5px] bg-current rounded-full" />
                                  <div className="w-1 h-[1.5px] bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'stretch', label: 'Stretch', icon: (
                                <div className="flex flex-col items-stretch gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="h-[1.5px] bg-current rounded-full" />
                                  <div className="h-[1.5px] bg-current rounded-full" />
                                  <div className="h-[1.5px] bg-current rounded-full" />
                                </div>
                              )}
                            ].map((item) => {
                              const isActive = (obj.properties.layoutAlignItems || 'center') === item.value;
                              return (
                                <button
                                  key={item.value}
                                  onClick={() => handlePropertyChange('layoutAlignItems', item.value)}
                                  className={cn(
                                    "p-1.5 rounded transition-all cursor-pointer flex items-center justify-center",
                                    isActive
                                      ? "bg-cyan-600 text-white shadow-sm"
                                      : "text-[#666] hover:text-gray-300 hover:bg-white/5"
                                  )}
                                  title={`Cross Align: ${item.label}`}
                                >
                                  {item.icon}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Main Align (justifyContent) with Intuitive Icon Buttons */}
                        <div className="flex items-center justify-between mt-1">
                          <label className="text-[10px] text-[#666] font-medium">Main Align</label>
                          <div className="flex bg-[#0A0A0A] p-0.5 rounded border border-[#222] gap-1">
                            {[
                              { value: 'flex-start', label: 'Start', icon: (
                                <div className="flex items-center justify-start gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'center', label: 'Center', icon: (
                                <div className="flex items-center justify-center gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'flex-end', label: 'End', icon: (
                                <div className="flex items-center justify-end gap-[2px] w-3.5 h-3.5 bg-transparent">
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'space-between', label: 'Between', icon: (
                                <div className="flex items-center justify-between w-3.5 h-3.5 bg-transparent">
                                  <div className="w-[1.5px] h-2.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-2.5 bg-current rounded-full" />
                                </div>
                              )},
                              { value: 'space-around', label: 'Around', icon: (
                                <div className="flex items-center justify-around w-3.5 h-3.5 bg-transparent">
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-2 bg-current rounded-full" />
                                  <div className="w-[1.5px] h-1.5 bg-current rounded-full" />
                                </div>
                              )}
                            ].map((item) => {
                              const isActive = (obj.properties.layoutJustifyContent || 'flex-start') === item.value;
                              return (
                                <button
                                  key={item.value}
                                  onClick={() => handlePropertyChange('layoutJustifyContent', item.value)}
                                  className={cn(
                                    "p-1.5 rounded transition-all cursor-pointer flex items-center justify-center",
                                    isActive
                                      ? "bg-cyan-600 text-white shadow-sm"
                                      : "text-[#666] hover:text-gray-300 hover:bg-white/5"
                                  )}
                                  title={`Main Align: ${item.label}`}
                                >
                                  {item.icon}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <label className="text-[10px] text-[#666] font-medium">Wrap Content</label>
                          <select
                            value={obj.properties.layoutWrap || 'nowrap'}
                            onChange={(e) => handlePropertyChange('layoutWrap', e.target.value)}
                            className="bg-[#0A0A0A] text-[10px] p-1.5 rounded border border-[#222] text-white focus:border-cyan-500 outline-none cursor-pointer"
                          >
                            <option value="nowrap">No Wrap</option>
                            <option value="wrap">Wrap</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  {obj.type === 'hudText' && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Text</label>
                        <BufferedTextArea
                          value={obj.properties.text || ''}
                          onChange={(val) => handlePropertyChange('text', val)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none resize-none h-16"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-[#666] font-medium">Color</label>
                        <input 
                          type="color" 
                          value={obj.properties.color || '#ffffff'}
                          onChange={(e) => handlePropertyChange('color', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Font Size (px)</label>
                        <input 
                          type="number"
                          value={parseInt(String(obj.properties.fontSize || 24)) || 24}
                          onChange={(e) => handlePropertyChange('fontSize', parseInt(e.target.value) || 24)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Font Family</label>
                        <select
                          value={obj.properties.fontFamily || 'sans-serif'}
                          onChange={(e) => handlePropertyChange('fontFamily', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="sans-serif">sans-serif (Inter)</option>
                          <option value="serif">serif (Georgia)</option>
                          <option value="monospace">monospace (Courier)</option>
                          {FONT_LIBRARY.filter(f => f.url).map(f => (
                            <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Font Weight</label>
                        <select
                          value={obj.properties.fontWeight || 'normal'}
                          onChange={(e) => handlePropertyChange('fontWeight', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="normal">Normal (400)</option>
                          <option value="medium">Medium (500)</option>
                          <option value="semibold">Semibold (600)</option>
                          <option value="bold">Bold (700)</option>
                          <option value="100">Thin (100)</option>
                          <option value="300">Light (300)</option>
                          <option value="900">Heavy (900)</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Text Alignment</label>
                        <div className="flex bg-[#0A0A0A] p-0.5 rounded border border-[#222]">
                          {[
                            { value: 'left', icon: <AlignLeft size={11} /> },
                            { value: 'center', icon: <AlignCenter size={11} /> },
                            { value: 'right', icon: <AlignRight size={11} /> },
                            { value: 'justify', icon: <AlignJustify size={11} /> },
                          ].map((align) => (
                            <button
                              key={align.value}
                              onClick={() => handlePropertyChange('textAlign', align.value)}
                              className={cn(
                                "flex-1 py-1 flex items-center justify-center rounded transition-all cursor-pointer",
                                (obj.properties.textAlign || 'left') === align.value
                                  ? "bg-cyan-500/20 text-cyan-400 font-bold"
                                  : "text-gray-400 hover:text-white hover:bg-white/5"
                              )}
                            >
                              {align.icon}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Text Wrap</label>
                        <select
                          value={obj.properties.whiteSpace || 'pre-wrap'}
                          onChange={(e) => handlePropertyChange('whiteSpace', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="pre-wrap">Word Wrap (Default)</option>
                          <option value="nowrap">No Wrap (Truncate/Scroll)</option>
                          <option value="pre">Preserve Spacing (Raw)</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Line Height</label>
                        <input 
                          type="number"
                          step="0.1"
                          min="0.5"
                          max="3.0"
                          value={parseFloat(String(obj.properties.lineHeight !== undefined ? obj.properties.lineHeight : 1.2)) || 1.2}
                          onChange={(e) => handlePropertyChange('lineHeight', parseFloat(e.target.value) || 1.2)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Letter Spacing (px)</label>
                        <input 
                          type="number"
                          step="0.5"
                          value={parseFloat(String(obj.properties.letterSpacing !== undefined ? obj.properties.letterSpacing : 0)) || 0}
                          onChange={(e) => handlePropertyChange('letterSpacing', parseFloat(e.target.value) || 0)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Text Transform</label>
                        <select
                          value={obj.properties.textTransform || 'none'}
                          onChange={(e) => handlePropertyChange('textTransform', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="none">None (As Written)</option>
                          <option value="uppercase">UPPERCASE (ALL CAPS)</option>
                          <option value="lowercase">lowercase</option>
                          <option value="capitalize">Capitalize Words</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Text Decoration</label>
                        <select
                          value={obj.properties.textDecoration || 'none'}
                          onChange={(e) => handlePropertyChange('textDecoration', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="none">None</option>
                          <option value="underline">Underline</option>
                          <option value="line-through">Strikethrough</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Font Style</label>
                        <select
                          value={obj.properties.fontStyle || 'normal'}
                          onChange={(e) => handlePropertyChange('fontStyle', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="normal">Normal</option>
                          <option value="italic">Italic</option>
                        </select>
                      </div>

                      {/* Text Gradient & Texture Fill Controls */}
                      <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-[#222]">
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Text Gradient & Texture Fill</span>
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] text-[#888]">Enable Gradient Text</label>
                          <input
                            type="checkbox"
                            checked={obj.properties.useGradient ?? false}
                            onChange={(e) => handlePropertyChange('useGradient', e.target.checked)}
                            className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5"
                          />
                        </div>
                        {obj.properties.useGradient && (
                          <div className="flex flex-col gap-2 bg-[#121212] p-2 rounded border border-[#222]">
                            <div className="flex items-center justify-between">
                              <label className="text-[9px] text-[#666]">Gradient Start</label>
                              <input 
                                type="color" 
                                value={obj.properties.gradientColorStart || '#06b6d4'}
                                onChange={(e) => handlePropertyChange('gradientColorStart', e.target.value)}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <label className="text-[9px] text-[#666]">Gradient End</label>
                              <input 
                                type="color" 
                                value={obj.properties.gradientColorEnd || '#3b82f6'}
                                onChange={(e) => handlePropertyChange('gradientColorEnd', e.target.value)}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                              />
                            </div>
                          </div>
                        )}
                        <MediaAssetPicker 
                          value={obj.properties.textTextureUrl || ''}
                          onChange={(url) => handlePropertyChange('textTextureUrl', url)}
                          type="image"
                          accept="image/*"
                          placeholder="Paste pattern/texture image URL for text fill..."
                          label="Text Texture Background/Fill Pattern"
                        />
                      </div>

                      {/* Text Stroke / Outline & Glow */}
                      <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-[#222]">
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Text Stroke & Outline</span>
                        <div className="flex gap-2">
                          <div className="flex flex-col gap-1 flex-1">
                            <label className="text-[9px] text-[#666]">Stroke Width (px)</label>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              value={obj.properties.textStrokeWidth ?? 0}
                              onChange={(e) => handlePropertyChange('textStrokeWidth', parseInt(e.target.value) || 0)}
                              className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white"
                            />
                          </div>
                          <div className="flex flex-col gap-1 flex-1">
                            <label className="text-[9px] text-[#666]">Stroke Color</label>
                            <input
                              type="color"
                              value={obj.properties.textStrokeColor || '#000000'}
                              onChange={(e) => handlePropertyChange('textStrokeColor', e.target.value)}
                              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                            />
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {obj.type === 'hudButton' && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Label</label>
                        <BufferedTextInput
                          type="text"
                          value={obj.properties.text || ''}
                          onChange={(val) => handlePropertyChange('text', val)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Action URL</label>
                        <LocalUrlInput
                          value={obj.properties.url || ''}
                          onChange={(val) => handlePropertyChange('url', val)}
                          placeholder="https://"
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Button Color</label>
                        <input 
                          type="color" 
                          value={obj.properties.color || '#3b82f6'}
                          onChange={(e) => handlePropertyChange('color', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Text Color</label>
                        <input 
                          type="color" 
                          value={obj.properties.textColor || '#ffffff'}
                          onChange={(e) => handlePropertyChange('textColor', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    </>
                  )}

                  {obj.type === 'hudImage' && (
                    <div className="flex flex-col gap-1">
                      <MediaAssetPicker 
                        value={obj.properties.textureUrl || ''}
                        onChange={(url) => handlePropertyChange('textureUrl', url)}
                        type="image"
                        accept="image/*"
                        label="Image URL"
                      />
                    </div>
                  )}

                  {(obj.type === 'hudEmbed') && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Embed Web URL</label>
                        <LocalUrlInput
                          value={obj.properties.url || ''}
                          onChange={(val) => handlePropertyChange('url', val)}
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <label className="text-[10px] text-[#888] font-medium">Show Address Bar</label>
                        <input 
                          type="checkbox" 
                          checked={obj.properties.showAddressBar ?? true} 
                          onChange={(e) => handlePropertyChange('showAddressBar', e.target.checked)}
                          className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5"
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <label className="text-[10px] text-[#888] font-medium">Full Screen Container with Margins</label>
                        <input 
                          type="checkbox" 
                          checked={obj.properties.fullScreenWithMargins ?? false} 
                          onChange={(e) => handlePropertyChange('fullScreenWithMargins', e.target.checked)}
                          className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5"
                        />
                      </div>
                      {obj.properties.fullScreenWithMargins && (
                        <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                          <label className="text-[10px] text-cyan-400 font-bold tracking-wider">FULL SCREEN MARGINS (PX)</label>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] text-[#666] font-medium">Top Margin</label>
                              <input 
                                type="number"
                                value={obj.properties.marginTop ?? 20}
                                onChange={(e) => handlePropertyChange('marginTop', parseInt(e.target.value) || 0)}
                                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] text-[#666] font-medium">Bottom Margin</label>
                              <input 
                                type="number"
                                value={obj.properties.marginBottom ?? 20}
                                onChange={(e) => handlePropertyChange('marginBottom', parseInt(e.target.value) || 0)}
                                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] text-[#666] font-medium">Left Margin</label>
                              <input 
                                type="number"
                                value={obj.properties.marginLeft ?? 20}
                                onChange={(e) => handlePropertyChange('marginLeft', parseInt(e.target.value) || 0)}
                                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] text-[#666] font-medium">Right Margin</label>
                              <input 
                                type="number"
                                value={obj.properties.marginRight ?? 20}
                                onChange={(e) => handlePropertyChange('marginRight', parseInt(e.target.value) || 0)}
                                className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 mt-1">
                            <label className="text-[10px] text-[#666] font-medium">Container Padding (px)</label>
                            <input 
                              type="number"
                              value={obj.properties.padding ?? 0}
                              onChange={(e) => handlePropertyChange('padding', parseInt(e.target.value) || 0)}
                              className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                            />
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between mt-1">
                        <label className="text-[10px] text-[#888] font-medium">Show Custom Border</label>
                        <input 
                          type="checkbox" 
                          checked={obj.properties.borderEnabled ?? true} 
                          onChange={(e) => handlePropertyChange('borderEnabled', e.target.checked)}
                          className="rounded bg-[#0A0A0A] border-[#222] text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5"
                        />
                      </div>
                      {obj.properties.borderEnabled !== false && (
                        <div className="flex items-center justify-between mt-1">
                          <label className="text-[10px] text-[#666] font-medium">Border Color</label>
                          <input 
                            type="color" 
                            value={obj.properties.borderColor || '#2563eb'}
                            onChange={(e) => handlePropertyChange('borderColor', e.target.value)}
                            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                          />
                        </div>
                      )}
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Border Radius (px)</label>
                        <input 
                          type="number"
                          value={obj.properties.borderRadius ?? 12}
                          onChange={(e) => handlePropertyChange('borderRadius', parseInt(e.target.value) || 0)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        />
                      </div>
                    </>
                  )}

                  {/* HUD Style & Shape Customization */}
                  {['hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type) && (
                    <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                      <label className="text-[10px] text-cyan-400 font-bold tracking-wider">HUD STYLE & SHAPE</label>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Shape</label>
                        <select
                          value={obj.properties.hudShape || 'rectangle'}
                          onChange={(e) => handlePropertyChange('hudShape', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="rectangle">Rectangle</option>
                          <option value="circle">Circle / Ellipse</option>
                          <option value="pill">Pill</option>
                        </select>
                      </div>

                      {obj.properties.hudShape !== 'circle' && obj.properties.hudShape !== 'pill' && (
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-[#666] font-medium">Corner Roundness / Border Radius (px)</label>
                          <input 
                            type="number"
                            value={obj.properties.borderRadius !== undefined ? obj.properties.borderRadius : 8}
                            onChange={(e) => handlePropertyChange('borderRadius', parseInt(e.target.value) || 0)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                      )}

                      <div className="flex gap-2">
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Border Size (px)</label>
                          <input 
                            type="number"
                            value={obj.properties.borderSize ?? 0}
                            onChange={(e) => handlePropertyChange('borderSize', parseInt(e.target.value) || 0)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Border Color</label>
                          <div className="flex items-center gap-1.5 h-full">
                            <input 
                              type="color" 
                              value={obj.properties.borderColor || '#ffffff'}
                              onChange={(e) => handlePropertyChange('borderColor', e.target.value)}
                              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                            />
                            <span className="text-[9px] font-mono text-gray-400">{obj.properties.borderColor || '#ffffff'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Icon Name (Lucide Icon, e.g. Zap, Info, Play)</label>
                        <input 
                          type="text"
                          value={obj.properties.icon || ''}
                          onChange={(e) => handlePropertyChange('icon', e.target.value)}
                          placeholder="None (e.g. Zap, Star, Shield)"
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none font-mono"
                        />
                        {/* Quick suggestions */}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {['Zap', 'Info', 'Check', 'Play', 'Music', 'Star', 'Globe', 'Bell'].map(suggest => (
                            <button
                              key={suggest}
                              onClick={() => handlePropertyChange('icon', suggest)}
                              className={`text-[8px] px-1.5 py-0.5 rounded border transition-all ${obj.properties.icon === suggest ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'}`}
                            >
                              {suggest}
                            </button>
                          ))}
                          {obj.properties.icon && (
                            <button
                              onClick={() => handlePropertyChange('icon', '')}
                              className="text-[8px] px-1.5 py-0.5 rounded bg-red-950/20 border border-red-900/40 text-red-400 hover:text-red-200"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {obj.properties.icon && (
                        <div className="grid grid-cols-2 gap-2 mt-1">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-[#666] font-medium">Icon Position</label>
                            <select
                              value={obj.properties.iconPosition || 'left'}
                              onChange={(e) => handlePropertyChange('iconPosition', e.target.value)}
                              className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                            >
                              <option value="left">Left</option>
                              <option value="right">Right</option>
                              <option value="top">Top</option>
                              <option value="bottom">Bottom</option>
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-[#666] font-medium">Icon Size (px)</label>
                            <input 
                              type="number"
                              value={obj.properties.iconSize ?? 16}
                              onChange={(e) => handlePropertyChange('iconSize', parseInt(e.target.value) || 0)}
                              className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Alignment & Responsive Layout Anchor */}
                  {!(obj.type === 'hudEmbed' && obj.properties.fullScreenWithMargins) && obj.type !== 'hudCanvas' && !isParentAutoLayout && (
                    <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                      <label className="text-[10px] text-cyan-400 font-bold tracking-wider">RESPONSIVE ANCHORING</label>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-[#666] font-medium">Screen/Parent Alignment</label>
                        <select
                          value={obj.properties.alignment || 'center'}
                          onChange={(e) => handlePropertyChange('alignment', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="top-left">Top Left</option>
                          <option value="top-center">Top Center</option>
                          <option value="top-right">Top Right</option>
                          <option value="center-left">Center Left</option>
                          <option value="center">Center / Focal Anchor</option>
                          <option value="center-right">Center Right</option>
                          <option value="bottom-left">Bottom Left</option>
                          <option value="bottom-center">Bottom Center</option>
                          <option value="bottom-right">Bottom Right</option>
                        </select>
                      </div>

                      <div className="flex gap-2 mt-1">
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Offset X (px)</label>
                          <input 
                            type="number"
                            value={obj.properties.offsetX || 0}
                            onChange={(e) => handlePropertyChange('offsetX', parseInt(e.target.value) || 0)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Offset Y (px)</label>
                          <input 
                            type="number"
                            value={obj.properties.offsetY || 0}
                            onChange={(e) => handlePropertyChange('offsetY', parseInt(e.target.value) || 0)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Width & Height Dimensions with Custom Types */}
                  {obj.type !== 'hudCanvas' && !((obj.type === 'hudEmbed' || obj.type === 'youtube') && obj.properties.fullScreenWithMargins) && (
                    <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                      <label className="text-[10px] text-cyan-400 font-bold tracking-wider">SCALING & DIMENSIONS</label>
                      
                      <div className="flex gap-2">
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Width</label>
                          <input 
                            type="number"
                            value={obj.properties.width !== undefined ? obj.properties.width : (obj.type === 'hudImage' ? 200 : (obj.type === 'youtube' ? 640 : 150))}
                            onChange={(e) => handlePropertyChange('width', parseFloat(e.target.value))}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Width Unit</label>
                          <select
                            value={obj.properties.widthType || 'px'}
                            onChange={(e) => handlePropertyChange('widthType', e.target.value)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          >
                            <option value="px">px (Pixels)</option>
                            <option value="%">% (Percentage)</option>
                            <option value="fill">fill (100% Container)</option>
                            <option value="auto">auto (Fit Content)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex gap-2 mt-1">
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Height</label>
                          <input 
                            type="number"
                            value={obj.properties.height !== undefined ? obj.properties.height : (obj.type === 'hudImage' ? 200 : (obj.type === 'youtube' ? 360 : 40))}
                            onChange={(e) => handlePropertyChange('height', parseFloat(e.target.value))}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-[10px] text-[#666] font-medium">Height Unit</label>
                          <select
                            value={obj.properties.heightType || 'px'}
                            onChange={(e) => handlePropertyChange('heightType', e.target.value)}
                            className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                          >
                            <option value="px">px (Pixels)</option>
                            <option value="%">% (Percentage)</option>
                            <option value="fill">fill (100% Container)</option>
                            <option value="auto">auto (Fit Content)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] text-[#666] font-medium">Aspect Ratio Constraint</label>
                        <select
                          value={obj.properties.aspectRatio || (obj.type === 'youtube' ? '16:9' : 'free')}
                          onChange={(e) => handlePropertyChange('aspectRatio', e.target.value)}
                          className="bg-[#0A0A0A] text-[10px] p-2 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                        >
                          <option value="16:9">16:9 (Widescreen)</option>
                          <option value="4:3">4:3 (Standard)</option>
                          <option value="21:9">21:9 (Ultrawide)</option>
                          <option value="1:1">1:1 (Square)</option>
                          <option value="9:16">9:16 (Vertical)</option>
                          <option value="free">Free Unlocked</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between mt-2 pt-1 border-t border-neutral-800/50">
                        <span className="text-[10px] text-[#888] font-medium">Lock Aspect Ratio (Shift key scales proportionally)</span>
                        <input
                          type="checkbox"
                          checked={obj.properties.aspectRatioLocked ?? false}
                          onChange={(e) => handlePropertyChange('aspectRatioLocked', e.target.checked)}
                          className="rounded bg-[#111] border-[#333] text-cyan-500 focus:ring-cyan-500 cursor-pointer h-3.5 w-3.5"
                        />
                      </div>
                    </div>
                  )}

                  {/* 3D Parent Anchoring Status / Controls */}
                  <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10 text-[10px]">
                    <label className="text-[10px] text-cyan-400 font-bold tracking-wider">3D TARGET BINDING</label>
                    {obj.parentId ? (
                      <div className="flex flex-col gap-1 bg-[#1A1A1A] p-2 rounded border border-[#262626]">
                        <span className="text-gray-400">Anchored to 3D object:</span>
                        <span className="font-bold text-white truncate">{objects[obj.parentId]?.name || 'Unknown Object'}</span>
                        <button 
                          onClick={() => {
                            useEditorStore.getState().moveObject(obj.id, 'root');
                          }}
                          className="mt-1 px-2 py-1 bg-red-950/40 hover:bg-red-900/40 border border-red-500/30 text-red-400 rounded hover:text-red-200 transition-colors text-[9px] font-medium text-center"
                        >
                          Detach / Move to Viewport Root
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 text-gray-500 italic bg-[#141414] p-2 rounded border border-dashed border-[#222]">
                        Not bound to any 3D object (anchored relative to Camera Viewport).
                        <span className="text-[8px] text-gray-600 mt-0.5">Drag under a 3D target in the Hierarchy panel to bind.</span>
                      </div>
                    )}
                  </div>

                  {/* Z-Index & Layering Management Tool */}
                  <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-cyan-500/10">
                    <label className="text-[10px] text-cyan-400 font-bold tracking-wider">LAYERING & Z-INDEX</label>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-gray-400">Current Layer (Z-Index)</span>
                      <input 
                        type="number"
                        min="0"
                        max="1000000"
                        value={obj.properties.zIndex ?? 1}
                        onChange={(e) => handlePropertyChange('zIndex', parseInt(e.target.value, 10) || 0)}
                        className="bg-[#0A0A0A] text-[10px] p-1.5 rounded w-20 border border-[#222] text-white focus:border-cyan-500 outline-none font-mono text-center"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-1 mt-1">
                      <button
                        title="Send to Back"
                        onClick={() => {
                          const current2DObjects = Object.values(objects).filter((o: any) =>
                            ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(o.type)
                          );
                          const minZ = current2DObjects.reduce((min, o) => Math.min(min, o.properties.zIndex ?? 1), 1);
                          handlePropertyChange('zIndex', Math.max(0, minZ - 10));
                        }}
                        className="flex flex-col items-center justify-center py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] border border-[#222] rounded transition-all text-[#AAA] hover:text-white"
                      >
                        <ChevronsDown size={14} />
                        <span className="text-[7px] mt-0.5 font-semibold uppercase">Back</span>
                      </button>
                      <button
                        title="Send Backward"
                        onClick={() => {
                          const currentZ = obj.properties.zIndex ?? 1;
                          handlePropertyChange('zIndex', Math.max(0, currentZ - 1));
                        }}
                        className="flex flex-col items-center justify-center py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] border border-[#222] rounded transition-all text-[#AAA] hover:text-white"
                      >
                        <ChevronDown size={14} />
                        <span className="text-[7px] mt-0.5 font-semibold uppercase">Down</span>
                      </button>
                      <button
                        title="Bring Forward"
                        onClick={() => {
                          const currentZ = obj.properties.zIndex ?? 1;
                          handlePropertyChange('zIndex', currentZ + 1);
                        }}
                        className="flex flex-col items-center justify-center py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] border border-[#222] rounded transition-all text-[#AAA] hover:text-white"
                      >
                        <ChevronUp size={14} />
                        <span className="text-[7px] mt-0.5 font-semibold uppercase">Up</span>
                      </button>
                      <button
                        title="Bring to Front"
                        onClick={() => {
                          const current2DObjects = Object.values(objects).filter((o: any) =>
                            ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(o.type)
                          );
                          const maxZ = current2DObjects.reduce((max, o) => Math.max(max, o.properties.zIndex ?? 1), 1);
                          handlePropertyChange('zIndex', maxZ + 10);
                        }}
                        className="flex flex-col items-center justify-center py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] border border-[#222] rounded transition-all text-[#AAA] hover:text-white"
                      >
                        <ChevronsUp size={14} />
                        <span className="text-[7px] mt-0.5 font-semibold uppercase">Front</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-cyan-500/10">
                    <label className="text-[10px] text-[#666] font-medium">Opacity</label>
                    <input 
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={obj.properties.opacity ?? 1.0}
                      onChange={(e) => handlePropertyChange('opacity', parseFloat(e.target.value))}
                      className="accent-cyan-500 w-24 h-1 cursor-pointer"
                    />
                  </div>

                  {/* Drop Shadow Settings */}
                  <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-neutral-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-gray-400">Enable Drop Shadow</span>
                      <input
                        type="checkbox"
                        checked={obj.properties.dropShadowEnabled ?? false}
                        onChange={(e) => handlePropertyChange('dropShadowEnabled', e.target.checked)}
                        className="rounded bg-[#111] border-[#333] text-cyan-500 focus:ring-cyan-500 cursor-pointer h-3.5 w-3.5"
                      />
                    </div>

                    {obj.properties.dropShadowEnabled && (
                      <div className="flex flex-col gap-2 bg-black/25 p-2 rounded-lg border border-neutral-800 mt-1 animate-in fade-in slide-in-from-top-1 duration-150">
                        {/* Offset X & Y */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[9px] text-[#666] font-medium block mb-1">Offset X</label>
                            <input
                              type="number"
                              value={obj.properties.dropShadowOffsetX ?? 0}
                              onChange={(e) => handlePropertyChange('dropShadowOffsetX', parseInt(e.target.value) ?? 0)}
                              className="w-full bg-[#1A1A1A] border border-[#2A2A2A] rounded px-1.5 py-1 text-[10px] text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-[#666] font-medium block mb-1">Offset Y</label>
                            <input
                              type="number"
                              value={obj.properties.dropShadowOffsetY ?? 4}
                              onChange={(e) => handlePropertyChange('dropShadowOffsetY', parseInt(e.target.value) ?? 4)}
                              className="w-full bg-[#1A1A1A] border border-[#2A2A2A] rounded px-1.5 py-1 text-[10px] text-white"
                            />
                          </div>
                        </div>

                        {/* Blur Radius */}
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <label className="text-[9px] text-[#666] font-medium">Blur Radius</label>
                          <div className="flex items-center gap-2 flex-1 justify-end">
                            <input
                              type="range"
                              min="0"
                              max="40"
                              step="1"
                              value={obj.properties.dropShadowBlur ?? 8}
                              onChange={(e) => handlePropertyChange('dropShadowBlur', parseInt(e.target.value))}
                              className="accent-cyan-500 w-20 h-1 cursor-pointer"
                            />
                            <span className="text-[9px] text-gray-400 font-mono w-6 text-right">
                              {obj.properties.dropShadowBlur ?? 8}px
                            </span>
                          </div>
                        </div>

                        {/* Shadow Opacity */}
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[9px] text-[#666] font-medium">Shadow Opacity</label>
                          <div className="flex items-center gap-2 flex-1 justify-end">
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.05"
                              value={obj.properties.dropShadowOpacity ?? 0.3}
                              onChange={(e) => handlePropertyChange('dropShadowOpacity', parseFloat(e.target.value))}
                              className="accent-cyan-500 w-20 h-1 cursor-pointer"
                            />
                            <span className="text-[9px] text-gray-400 font-mono w-6 text-right">
                              {Math.round((obj.properties.dropShadowOpacity ?? 0.3) * 100)}%
                            </span>
                          </div>
                        </div>

                        {/* Shadow Color */}
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[9px] text-[#666] font-medium">Shadow Color</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={obj.properties.dropShadowColor ?? '#000000'}
                              onChange={(e) => handlePropertyChange('dropShadowColor', e.target.value)}
                              className="w-5 h-5 bg-transparent border-0 rounded cursor-pointer"
                            />
                            <span className="text-[9px] text-gray-400 font-mono uppercase">
                              {obj.properties.dropShadowColor ?? '#000000'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2D HUD Animation Manager */}
                  {['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type) && (
                    <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-cyan-500/20">
                      <label className="text-[10px] text-cyan-400 font-bold tracking-wider flex items-center justify-between">
                        <span>2D HUD ANIMATION MANAGER</span>
                        <span className="text-[8px] bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.5 rounded font-mono">Keyframes</span>
                      </label>

                      <div className="flex flex-col gap-1.5 bg-[#0F0F0F] p-2.5 rounded-lg border border-[#222]">
                        {/* Entrance Transition */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] text-gray-400 font-medium">Entrance Transition (CSS Keyframes)</label>
                          <select
                            value={obj.properties.animationEntrance || 'none'}
                            onChange={(e) => handlePropertyChange('animationEntrance', e.target.value)}
                            className="bg-[#181818] text-[10px] p-1.5 rounded border border-[#333] text-white focus:border-cyan-500 outline-none"
                          >
                            <option value="none">None (Static Display)</option>
                            <option value="fade-in">Fade In</option>
                            <option value="slide-up">Slide In (Up)</option>
                            <option value="slide-down">Slide In (Down)</option>
                            <option value="slide-left">Slide In (Left)</option>
                            <option value="slide-right">Slide In (Right)</option>
                            <option value="zoom-in">Zoom / Scale In</option>
                            <option value="bounce">Bounce In</option>
                            <option value="rotate-in">Rotate In</option>
                            <option value="flip-in">3D Flip In</option>
                            <option value="pop-in">Pop & Snap</option>
                          </select>
                        </div>

                        {/* Exit Transition */}
                        <div className="flex flex-col gap-1 mt-1">
                          <label className="text-[9px] text-gray-400 font-medium">Exit Transition (When Target Lost / Hidden)</label>
                          <select
                            value={obj.properties.animationExit || 'none'}
                            onChange={(e) => handlePropertyChange('animationExit', e.target.value)}
                            className="bg-[#181818] text-[10px] p-1.5 rounded border border-[#333] text-white focus:border-cyan-500 outline-none"
                          >
                            <option value="none">None (Instant Hide)</option>
                            <option value="fade-out">Fade Out</option>
                            <option value="slide-down-out">Slide Out (Down)</option>
                            <option value="slide-up-out">Slide Out (Up)</option>
                            <option value="slide-left-out">Slide Out (Left)</option>
                            <option value="slide-right-out">Slide Out (Right)</option>
                            <option value="zoom-out">Zoom / Scale Out</option>
                          </select>
                        </div>

                        {/* Looping Idle Behavior */}
                        <div className="flex flex-col gap-1 mt-1">
                          <label className="text-[9px] text-gray-400 font-medium">Continuous Idle Animation</label>
                          <select
                            value={obj.properties.animationIdle || 'none'}
                            onChange={(e) => handlePropertyChange('animationIdle', e.target.value)}
                            className="bg-[#181818] text-[10px] p-1.5 rounded border border-[#333] text-white focus:border-cyan-500 outline-none"
                          >
                            <option value="none">None (Static)</option>
                            <option value="pulse">Pulse Glow / Scale</option>
                            <option value="float">Gentle Float / Bob</option>
                            <option value="bounce">Looping Bounce</option>
                            <option value="spin">Continuous 2D Spin</option>
                            <option value="shake">Attention Shake</option>
                            <option value="shimmer">Shimmer Highlight</option>
                          </select>
                        </div>

                        {/* Timing Controls */}
                        <div className="grid grid-cols-2 gap-2 mt-1 pt-1 border-t border-[#222]">
                          <div className="flex flex-col gap-1">
                            <label className="text-[8px] text-[#888]">Duration (s)</label>
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              max="10"
                              value={obj.properties.animationDuration ?? 0.8}
                              onChange={(e) => handlePropertyChange('animationDuration', parseFloat(e.target.value) || 0.8)}
                              className="bg-[#141414] text-[10px] p-1 rounded border border-[#2A2A2A] text-white font-mono"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[8px] text-[#888]">Delay (s)</label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              value={obj.properties.animationDelay ?? 0}
                              onChange={(e) => handlePropertyChange('animationDelay', parseFloat(e.target.value) || 0)}
                              className="bg-[#141414] text-[10px] p-1 rounded border border-[#2A2A2A] text-white font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Multi-Target Association */}
                  {(obj.type as string) !== 'imageTarget' && (
                    <div className="flex flex-col gap-1.5 mt-3 pt-3 border-t border-indigo-500/20">
                      <label className="text-[10px] text-indigo-400 font-bold tracking-wider flex items-center justify-between">
                        <span>MULTI-TARGET TRACKING BINDING</span>
                        <span className="text-[8px] bg-indigo-950/60 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded font-mono">WebAR</span>
                      </label>
                      <div className="flex flex-col gap-1 bg-[#0F0F0F] p-2 rounded border border-[#222]">
                        <label className="text-[9px] text-gray-400 font-medium">Triggering Image Target</label>
                        <select
                          value={obj.properties.targetId || 'all'}
                          onChange={(e) => handlePropertyChange('targetId', e.target.value)}
                          className="bg-[#181818] text-[10px] p-1.5 rounded border border-[#333] text-white focus:border-indigo-500 outline-none"
                        >
                          <option value="all">All Image Targets (Triggers on any detected marker)</option>
                          {Object.values(objects).filter((o: any) => o.type === 'imageTarget').map((tgt: any, i: number) => (
                            <option key={tgt.id} value={tgt.id}>
                              Target #{i + 1}: {tgt.name || `Image Target ${i + 1}`}
                            </option>
                          ))}
                        </select>
                        <span className="text-[8px] text-gray-500 mt-0.5">
                          In WebAR multi-target tracking, this element will switch on automatically when this specific target is detected.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </InspectorSection>
        )}
          </div>,
          flyoutBodyEl
        )}
      </div>

        {/* Interactions & Script sections portaled into Floating Fly-Out */}
        {objectSubPanel && (objectSubPanel === 'interactions' || objectSubPanel === 'code') && activeFlyout === 'none' && flyoutBodyEl && createPortal(
          <div className="flex flex-col gap-4">

        {/* Quick Add Interactions section */}
        {objectSubPanel === 'interactions' && obj.type !== 'imageTarget' && (
          <div className="flex flex-col gap-2.5 border-t border-[#222] pt-4 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold text-[#888] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={11} className="text-orange-400" />
                Quick Interactions Palette
              </span>
              {obj.properties.behavior && (
                <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 font-bold uppercase">
                  {obj.properties.behavior} Active
                </span>
              )}
            </div>
            
            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_INTERACTIONS_PRESETS.map((preset) => {
                const isActive = obj.properties.behavior === preset.props.behavior;
                return (
                  <button
                    key={preset.id}
                    onClick={() => applyQuickInteraction(preset.id)}
                    className={cn(
                      "flex flex-col items-center justify-center p-2 rounded-lg border transition-all text-center gap-1 cursor-pointer",
                      isActive 
                        ? preset.activeBg
                        : cn("bg-[#1A1A1A] border-[#2A2A2A] text-gray-300", preset.color)
                    )}
                    title={preset.description}
                  >
                    <span className="text-lg leading-none">{preset.icon}</span>
                    <span className="text-[9px] font-bold truncate w-full">{preset.shortName}</span>
                    <span className="text-[7px] text-[#666] uppercase">{preset.badge}</span>
                  </button>
                );
              })}
            </div>

            {obj.properties.behavior === 'play-sound' && (
              <div className="mt-1 bg-pink-950/20 border border-pink-900/30 rounded-lg p-2.5 flex flex-col gap-1.5 text-[9px]">
                <div className="flex items-center justify-between text-pink-300 font-bold">
                  <span className="flex items-center gap-1">
                    <Volume2 size={11} /> Tap Sound Active
                  </span>
                  <button
                    onClick={() => playPreviewSound(obj.properties.interactionSoundUrl || '/sounds/ui/click_soft.wav')}
                    className="flex items-center gap-1 px-1.5 py-0.5 bg-pink-600/20 hover:bg-pink-600/40 text-pink-300 rounded border border-pink-500/30 font-bold"
                  >
                    <Play size={8} /> Test Sound
                  </button>
                </div>
                <span className="text-[8px] text-gray-400 truncate">
                  {obj.properties.interactionSoundUrl || '/sounds/ui/click_soft.wav'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Custom Code Script Editor Section (Moved to Bottom) */}
        {objectSubPanel === 'code' && obj.type !== 'imageTarget' && (
          <div className="flex flex-col gap-3 border-t border-[#222] pt-4 p-4 bg-black/10">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#888] uppercase tracking-wider flex items-center gap-1.5">
                <Code size={11} className="text-pink-400" />
                Custom Scripting
              </span>
              <input 
                type="checkbox" 
                checked={obj.properties.scriptEnabled ?? true}
                onChange={(e) => handlePropertyChange('scriptEnabled', e.target.checked)}
                className="accent-pink-500 w-3.5 h-3.5 rounded cursor-pointer"
                title="Toggle script logic running"
              />
            </div>
            
            <div className="flex flex-col gap-2">
              <p className="text-[9px] text-[#666] leading-relaxed">
                Attach Custom JS/TS logic to run dynamic interactive behaviors and event updates in Live Preview.
              </p>

              <button
                onClick={() => setEditingScriptObjectId(editingScriptObjectId === selectedObjectId ? null : selectedObjectId)}
                className={cn(
                  "w-full flex items-center justify-center gap-2 px-3 py-2 rounded text-[10px] font-bold transition-all border",
                  editingScriptObjectId === selectedObjectId 
                    ? "bg-pink-600/10 hover:bg-pink-600/20 text-pink-400 border-pink-500/30"
                    : "bg-pink-600 hover:bg-pink-500 text-white border-transparent active:scale-95 shadow-md"
                )}
              >
                <Code size={12} />
                {editingScriptObjectId === selectedObjectId ? "Close Script Editor" : "✏️ Write Custom Script"}
              </button>

              {obj.properties.scriptCode && (
                <div className="bg-black/50 border border-[#222] rounded p-2 text-[9px] font-mono text-[#555] max-h-20 overflow-hidden line-clamp-3 select-none leading-relaxed">
                  {obj.properties.scriptCode}
                </div>
              )}
            </div>
          </div>
        )}
          </div>,
          flyoutBodyEl
        )}
            </>
          )}
      </div>

      {showMarkerStudio && (
        <MarkerManagerModal onClose={() => setShowMarkerStudio(false)} />
      )}
    </aside>
  );
}
