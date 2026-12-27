import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { generateAFrameScene } from '../../lib/aframeGenerator';
import { 
  X, Copy, Check, Download, Smartphone, QrCode, Sparkles, 
  ExternalLink, Play, Zap, Info, Loader2, RefreshCw
} from 'lucide-react';
import QRCode from 'qrcode';
import { GlassModal } from '../ui/HudComponents';

export function TestInARModal({ onClose }: { onClose: () => void }) {
  const { currentProjectId, settings } = useEditorStore();
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const activeMode = settings.trackingMode || 'image';

  const generatePreview = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const storeState = useEditorStore.getState();
      const tempId = `preview-${currentProjectId || Math.random().toString(36).substring(2, 8)}`;
      
      // 1. Compile the active scene to standalone WebAR HTML
      const htmlContent = generateAFrameScene({
        ...storeState,
        settings: {
          ...storeState.settings,
          publishedProjectId: tempId
        }
      });

      // 2. Publish to local papar server
      const response = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: tempId, html: htmlContent })
      });

      if (!response.ok) {
        throw new Error('Server returned error status');
      }

      const resJson = await response.json();
      const finalPath = resJson.url || `/s/${tempId}`;
      const url = `${window.location.origin}${finalPath}`;

      const { SupabaseService } = await import('../../services/supabaseService');
      const verify = await SupabaseService.verifyPublishedUrl(url);
      if (!verify.ok) {
        throw new Error(verify.reason || `Live preview check failed (HTTP ${verify.status})`);
      }
      
      setPreviewUrl(url);

      // 3. Generate QR Code
      const qrDataUrl = await QRCode.toDataURL(url, {
        width: 360,
        margin: 1,
        errorCorrectionLevel: 'H'
      });
      setQrCodeUrl(qrDataUrl);

    } catch (err: any) {
      console.error('Failed to generate instant AR preview:', err);
      setError(err.message || 'Failed to generate preview. Please verify backend server state.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generatePreview();
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(previewUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadQR = async () => {
    if (!qrCodeUrl) return;
    const a = document.createElement('a');
    a.href = qrCodeUrl;
    a.download = `ar-instant-preview-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <GlassModal 
      isOpen={true} 
      onClose={onClose} 
      hideHeader={true} 
      maxWidth="max-w-md" 
      className="animate-in fade-in zoom-in-95 duration-150 p-0 overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#222222] flex items-center justify-between bg-[#161616]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
            <Smartphone size={16} />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm uppercase font-extrabold tracking-widest text-white font-mono">Instant AR Test</h2>
            <p className="text-[10px] text-gray-400 font-medium">Test current scene on your phone without deploying</p>
          </div>
        </div>
        <button 
          onClick={onClose}
          className="p-1 hover:bg-[#2A2A2A] rounded-md text-gray-400 hover:text-white transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Content */}
      <div className="p-6 flex flex-col items-center justify-center space-y-5 bg-[#121212]">
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center space-y-3">
            <Loader2 size={36} className="text-emerald-500 animate-spin" />
            <p className="text-xs font-mono text-gray-400">Compiling scene & baking assets...</p>
          </div>
        ) : error ? (
          <div className="py-8 flex flex-col items-center justify-center space-y-3 text-center">
            <div className="w-12 h-12 rounded-full bg-red-950/40 border border-red-900/40 flex items-center justify-center text-red-400 font-bold text-lg">✕</div>
            <p className="text-xs font-bold text-white">Preview Generation Failed</p>
            <p className="text-[10px] text-red-400 max-w-xs">{error}</p>
            <button 
              onClick={generatePreview}
              className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 border border-white/10 hover:bg-neutral-800 rounded-lg text-[10px] font-bold text-white transition-all cursor-pointer"
            >
              <RefreshCw size={11} />
              Retry
            </button>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center space-y-5">
            {/* Informational banner */}
            <div className="w-full p-3 bg-emerald-950/20 border border-emerald-800/30 rounded-xl flex items-start gap-2 text-[10px] text-emerald-200/90 leading-relaxed">
              <Zap size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Your <strong>{activeMode.toUpperCase()} tracking</strong> project is optimized for camera-based performance. Your phone will immediately trigger physical tracking upon launch.
              </span>
            </div>

            {/* QR Code Container */}
            <div className="bg-white p-2.5 rounded-2xl w-44 h-44 shadow-lg flex items-center justify-center border border-[#E0E0E0] relative group">
              <img 
                src={qrCodeUrl} 
                alt="AR Preview QR Code" 
                className="w-full h-full object-contain"
              />
            </div>

            {/* Helper action */}
            <button
              onClick={handleDownloadQR}
              className="text-[10px] text-gray-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Download size={11} />
              Download Preview QR (.PNG)
            </button>

            {/* Copyable Link */}
            <div className="w-full bg-[#0E0E0E] border border-[#222] rounded-lg p-2.5 flex items-center justify-between text-[10px] font-mono min-w-0">
              <span className="text-emerald-400 truncate pr-2" title={previewUrl}>{previewUrl}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button 
                  onClick={handleCopy}
                  className="p-1.5 hover:bg-[#1A1A1A] rounded text-gray-400 hover:text-white transition-colors cursor-pointer"
                  title="Copy Link"
                >
                  {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                </button>
                <a 
                  href={previewUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="p-1.5 hover:bg-[#1A1A1A] rounded text-gray-400 hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                  title="Open Preview"
                >
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {/* Footer details */}
            <div className="w-full pt-4 border-t border-[#222222] flex items-center justify-end gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-[#1A1A1A] hover:bg-[#252525] text-[11px] font-bold rounded-lg text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </GlassModal>
  );
}
