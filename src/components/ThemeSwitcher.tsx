import React, { useRef, useState } from 'react';
import { Palette, ImagePlus, Trash2, RotateCcw, Check, X } from 'lucide-react';
import { APP_THEME_OPTIONS, useTheme } from '../context/ThemeContext.tsx';

interface ThemeSwitcherProps {
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  const {
    theme,
    customPhotoDataUrl,
    photoDim,
    setTheme,
    setPhotoDim,
    setCustomPhotoFromFile,
    removeCustomPhoto,
    resetTheme
  } = useTheme();
  const [open, setOpen] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setUploading(true);
    const result = await setCustomPhotoFromFile(file);
    setUploading(false);
    if (!result.ok) {
      setPhotoError(result.error || 'Could not apply this photo.');
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] hover:border-[#38BDF8] text-[#111827] transition-colors cursor-pointer ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs font-semibold' : 'min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold'
        }`}
        title="Change background theme or add gallery photo"
        aria-label="Theme settings"
      >
        <Palette className="w-4 h-4 text-[#2563EB]" />
        <span className="hidden sm:inline">Theme</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Background theme settings"
            className="fixed sm:absolute right-3 left-3 sm:left-auto sm:right-0 top-20 sm:top-full sm:mt-2 z-50 sm:w-80 bg-white text-[#111827] rounded-3xl border border-[#E5E7EB] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-extrabold text-[#111827]">Background Theme</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Close theme switcher"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Color Theme Swatches */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Choose Color Theme
              </div>
              <div className="grid grid-cols-3 gap-2">
                {APP_THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`group flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#2563EB]/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <span
                        className="w-full h-9 rounded-xl border border-black/10 flex items-center justify-center shadow-inner"
                        style={{ background: opt.swatch }}
                      >
                        {active && (
                          <Check className={`w-4 h-4 ${opt.isDark ? 'text-white' : 'text-[#2563EB]'}`} />
                        )}
                      </span>
                      <span className="text-[11px] font-bold text-[#111827] leading-none">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gallery Photo Upload */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Background Photo
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <ImagePlus className="w-4 h-4" />
                <span>{uploading ? 'Loading Photo...' : customPhotoDataUrl ? 'Change Gallery Photo' : 'Add Photo from Gallery'}</span>
              </button>

              {photoError && (
                <p className="text-[11px] font-semibold text-rose-600">{photoError}</p>
              )}

              {customPhotoDataUrl && (
                <div className="space-y-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-3">
                    <img
                      src={customPhotoDataUrl}
                      alt="Selected background preview"
                      className="w-14 h-10 rounded-lg object-cover border border-slate-300 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-[#111827]">Custom photo active</div>
                      <label className="block text-[10px] text-slate-500 mt-0.5">
                        Overlay softness: {photoDim}%
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={photoDim}
                        onChange={(e) => setPhotoDim(Number(e.target.value))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeCustomPhoto}
                    className="w-full py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Photo</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={resetTheme}
                className="text-[11px] font-semibold text-slate-500 hover:text-[#111827] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset to Default</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
