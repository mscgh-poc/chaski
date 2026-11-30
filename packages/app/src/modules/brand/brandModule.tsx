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
      primary: { main: dark ? '#ff9a76' : '#b94325' },
      secondary: { main: dark ? '#65dac0' : '#087a66' },
      background: {
        default: dark ? '#111e29' : '#faf7f2',
        paper: dark ? '#1a2b38' : '#ffffff',
      },
      text: {
        primary: dark ? '#f5f0e8' : '#1b3040',
        secondary: dark ? '#b6c7cf' : '#586774',
      },
      navigation: {
        ...palettes[mode].navigation,
        background: '#132b37',
        indicator: '#ff916a',
        color: '#bed0d6',
        selectedColor: '#ffffff',
      },
    },
    fontFamily: "'Manrope', 'Segoe UI', sans-serif",
    defaultPageTheme: 'home',
    pageTheme: Object.fromEntries(
      Object.keys(pageTheme).map(key => [
        key,
        genPageTheme({ colors: ['#173b46', '#176a64'], shape: '' }),
      ]),
    ),
    components: {
      MuiButton: {
        styleOverrides: {
          root: { borderRadius: 10, textTransform: 'none', fontWeight: 700 },
        },
      },
      MuiPaper: { styleOverrides: { rounded: { borderRadius: 14 } } },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${dark ? '#314553' : '#e8e1d7'}`,
            boxShadow: '0 4px 20px rgba(19,43,55,0.04)',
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
        title: dark ? 'Chaski · Noche' : 'Chaski · Día',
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
