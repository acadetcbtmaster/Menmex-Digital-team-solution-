import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.tsx';

interface ThemeSwitcherProps {
  compact?: boolean;
  onHeader?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  compact = false,
  onHeader = false
}) => {
  const { isDarkTheme, toggleTheme } = useTheme();

  const label = isDarkTheme ? 'Switch to light mode' : 'Switch to dark mode';

  if (onHeader) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white ${
          compact ? 'min-w-[38px] min-h-[38px] px-2.5 text-sm font-medium' : 'min-w-[40px] min-h-[40px] px-3 text-sm font-medium'
        }`}
        title={label}
        aria-label={label}
      >
        {isDarkTheme ? (
          <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
        ) : (
          <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
        )}
        <span className="hidden xl:inline">{isDarkTheme ? 'Light' : 'Dark'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDE2E9] dark:border-[#1E2E46] bg-white dark:bg-[#192943] hover:bg-[#F4F6FA] dark:hover:bg-[#223557] text-[#172033] dark:text-[#D9E3F1] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        compact ? 'min-w-[38px] min-h-[38px] px-2.5 text-sm font-medium' : 'min-w-[40px] min-h-[40px] px-3 text-sm font-medium'
      }`}
      title={label}
      aria-label={label}
    >
      {isDarkTheme ? (
        <Sun className="w-[18px] h-[18px] text-amber-400" strokeWidth={1.75} />
      ) : (
        <Moon className="w-[18px] h-[18px] text-[#4161ED]" strokeWidth={1.75} />
      )}
      <span className="hidden sm:inline">{isDarkTheme ? 'Light' : 'Dark'}</span>
    </button>
  );
};
