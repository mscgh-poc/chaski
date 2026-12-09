import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { ThemeBlueprint } from '@backstage/plugin-app-react';
import {
  createUnifiedTheme,
  genPageTheme,
  pageTheme,
  palettes,
  UnifiedThemeProvider,
} from '@backstage/theme';

const themes = (['light', 'dark'] as const).map(mode => {
  const dark = mode === 'dark';
  const theme = createUnifiedTheme({
    palette: {
      ...palettes[mode],
      primary: { main: dark ? '#e88b66' : '#b24224' },
      secondary: { main: dark ? '#62d4bc' : '#0b7361' },
      background: {
        default: dark ? '#111d27' : '#f8f5ef',
        paper: dark ? '#192936' : '#fdfbf8',
      },
      text: {
        primary: dark ? '#f3efe7' : '#192c3b',
        secondary: dark ? '#b2c3cc' : '#4d5d6b',
      },
      navigation: {
        ...palettes[mode].navigation,
        background: '#132734',
        indicator: '#e88b66',
        color: '#bfd0d7',
        selectedColor: '#f7f4ee',
      },
    },
    fontFamily:
      "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
    defaultPageTheme: 'home',
    pageTheme: Object.fromEntries(
      Object.keys(pageTheme).map(key => [
        key,
        genPageTheme({ colors: ['#15333f', '#184b52'], shape: '' }),
      ]),
    ),
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600,
            minHeight: 38,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          rounded: { borderRadius: 10 },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${dark ? '#2d4150' : '#e3dcd2'}`,
            boxShadow: dark
              ? '0 2px 12px rgba(4, 12, 18, 0.25)'
              : '0 2px 10px rgba(25, 44, 59, 0.04)',
          },
        },
      },
    },
  });
  return ThemeBlueprint.make({
    name: mode,
    params: {
      theme: {
        id: mode,
        title: dark ? 'Chaski · Dark' : 'Chaski · Light',
        variant: mode,
        Provider: ({ children }) => (
          <UnifiedThemeProvider theme={theme}>{children}</UnifiedThemeProvider>
        ),
      },
    },
  });
});

export const brandModule = createFrontendModule({
  pluginId: 'app',
  extensions: themes,
});
