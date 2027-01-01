import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type AppThemeId = 'default' | 'navy' | 'black' | 'green' | 'pink' | 'peach';

export interface AppThemeOption {
  id: AppThemeId;
  label: string;
  swatch: string;
  isDark: boolean;
}

export const APP_THEME_OPTIONS: AppThemeOption[] = [
  { id: 'default', label: 'Default', swatch: 'linear-gradient(135deg, #FFFFFF 0%, #EFF6FF 100%)', isDark: false },
  { id: 'navy', label: 'Navy Blue', swatch: 'linear-gradient(135deg, #07152B 0%, #102A54 100%)', isDark: true },
  { id: 'black', label: 'Black', swatch: 'linear-gradient(135deg, #09090B 0%, #18181B 100%)', isDark: true },
  { id: 'green', label: 'Green', swatch: 'linear-gradient(135deg, #07271C 0%, #0F4C36 100%)', isDark: true },
  { id: 'pink', label: 'Pink', swatch: 'linear-gradient(135deg, #FDF2F8 0%, #FBCFE8 100%)', isDark: false },
  { id: 'peach', label: 'Peach', swatch: 'linear-gradient(135deg, #FFF3E8 0%, #FFC9A3 100%)', isDark: false }
];

const STORAGE_KEY = 'menmex_app_theme_v1';

interface StoredThemeState {
  theme: AppThemeId;
  customPhotoDataUrl: string | null;
  photoDim: number;
}

interface ThemeContextValue {
  theme: AppThemeId;
  isDarkTheme: boolean;
  customPhotoDataUrl: string | null;
  photoDim: number;
  setTheme: (theme: AppThemeId) => void;
  setPhotoDim: (dim: number) => void;
  setCustomPhotoFromFile: (file: File) => Promise<{ ok: boolean; error?: string }>;
  removeCustomPhoto: () => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isValidThemeId(val: unknown): val is AppThemeId {
  return APP_THEME_OPTIONS.some((t) => t.id === val);
}

function isSafeImageDataUrl(val: unknown): val is string {
  return typeof val === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

function loadStoredTheme(): StoredThemeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { theme: 'default', customPhotoDataUrl: null, photoDim: 35 };
    const parsed = JSON.parse(raw);
    return {
      theme: isValidThemeId(parsed?.theme) ? parsed.theme : 'default',
      customPhotoDataUrl: isSafeImageDataUrl(parsed?.customPhotoDataUrl) ? parsed.customPhotoDataUrl : null,
      photoDim: typeof parsed?.photoDim === 'number' ? Math.max(0, Math.min(80, parsed.photoDim)) : 35
    };
  } catch {
    return { theme: 'default', customPhotoDataUrl: null, photoDim: 35 };
  }
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxDim = 1440;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (!width || !height) {
          reject(new Error('Invalid image dimensions.'));
          return;
        }
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process the selected image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (!isSafeImageDataUrl(compressed)) {
          reject(new Error('Processed image could not be validated.'));
          return;
        }
        resolve(compressed);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StoredThemeState>(() => loadStoredTheme());

  const persist = useCallback((next: StoredThemeState) => {
    setState(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // If custom photo exceeds localStorage quota, keep state in memory without crashing
    }
  }, []);

  const currentMeta = APP_THEME_OPTIONS.find((t) => t.id === state.theme) || APP_THEME_OPTIONS[0];
  const isDarkTheme = Boolean(currentMeta.isDark);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-app-theme', state.theme);
    root.setAttribute('data-has-bg-photo', state.customPhotoDataUrl ? 'true' : 'false');
  }, [state.theme, state.customPhotoDataUrl]);

  const setTheme = useCallback(
    (theme: AppThemeId) => {
      persist({ ...state, theme });
    },
    [state, persist]
  );

  const setPhotoDim = useCallback(
    (dim: number) => {
      persist({ ...state, photoDim: Math.max(0, Math.min(80, dim)) });
    },
    [state, persist]
  );

  const setCustomPhotoFromFile = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string }> => {
      if (!file || !file.type.startsWith('image/')) {
        return { ok: false, error: 'Please select a valid image file from your gallery.' };
      }
      if (file.size > 15 * 1024 * 1024) {
        return { ok: false, error: 'Please choose an image smaller than 15 MB.' };
      }
      try {
        const dataUrl = await compressImageToDataUrl(file);
        persist({ ...state, customPhotoDataUrl: dataUrl });
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Unable to load this photo.' };
      }
    },
    [state, persist]
  );

  const removeCustomPhoto = useCallback(() => {
    persist({ ...state, customPhotoDataUrl: null });
  }, [state, persist]);

  const resetTheme = useCallback(() => {
    persist({ theme: 'default', customPhotoDataUrl: null, photoDim: 35 });
  }, [persist]);

  return (
    <ThemeContext.Provider
      value={{
        theme: state.theme,
        isDarkTheme,
        customPhotoDataUrl: state.customPhotoDataUrl,
        photoDim: state.photoDim,
        setTheme,
        setPhotoDim,
        setCustomPhotoFromFile,
        removeCustomPhoto,
        resetTheme
      }}
    >
      {/* Persistent full-viewport themed background layer */}
      <div
        aria-hidden="true"
        className="app-theme-backdrop fixed inset-0 pointer-events-none"
        style={{ zIndex: -1 }}
      />
      {state.customPhotoDataUrl && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none bg-cover bg-center bg-no-repeat"
          style={{
            zIndex: -1,
            backgroundImage: `url("${state.customPhotoDataUrl}")`
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: isDarkTheme
                ? `rgba(6, 12, 24, ${state.photoDim / 100})`
                : `rgba(255, 255, 255, ${state.photoDim / 100})`
            }}
          />
        </div>
      )}
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
