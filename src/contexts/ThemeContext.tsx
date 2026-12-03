import React, { createContext, useContext, useEffect, useState } from 'react'

export type ThemeMode = 'carbon-grid' | 'editorial-ice'

interface ThemeContextType {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
}

const THEME_STORAGE_KEY = 'meubichu_erp_theme'

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY)
      if (stored === 'carbon-grid' || stored === 'editorial-ice') {
        return stored
      }
    } catch {
      /* ignore */
    }
    // Carbon Grid como padrão aprovado
    return 'carbon-grid'
  })

  useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove('theme-carbon-grid', 'theme-editorial-ice', 'dark', 'light')

    if (theme === 'carbon-grid') {
      root.classList.add('theme-carbon-grid', 'dark')
      root.style.colorScheme = 'dark'
    } else {
      root.classList.add('theme-editorial-ice', 'light')
      root.style.colorScheme = 'light'
    }
  }, [theme])

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, newTheme)
    } catch {
      /* ignore */
    }
  }

  const toggleTheme = () => {
    setTheme(theme === 'carbon-grid' ? 'editorial-ice' : 'carbon-grid')
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useAppTheme = () => {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useAppTheme deve ser usado dentro de um ThemeProvider')
  }
  return context
}
