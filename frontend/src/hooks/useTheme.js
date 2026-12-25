// SPDX-License-Identifier: MIT
/**
 * useTheme Hook
 * Custom hook for accessing the theme context
 */
import { useContext } from 'react';
import { ThemeContext, THEME_MODES } from '../context/ThemeContext';

/**
 * Hook to access theme context
 * @returns {Object} Theme context with mode, isDark, toggleTheme, setMode
 * @throws {Error} If used outside ThemeProvider
 */
export const useTheme = () => {
  const context = useContext(ThemeContext);

  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return context;
};

export { THEME_MODES };
