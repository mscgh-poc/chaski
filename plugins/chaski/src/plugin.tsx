import {
  createFrontendPlugin,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';

import { rootRouteRef } from './routes';

export const page = PageBlueprint.make({
  params: {
    path: '/',
    routeRef: rootRouteRef,
    loader: () =>
      import('./components/ChaskiHomePage').then(m => <m.ChaskiHomePage />),
  },
});

export const chaskiPlugin = createFrontendPlugin({
  pluginId: 'chaski',
  info: { packageJson: () => import('../package.json') },
  extensions: [page],
  routes: {
    root: rootRouteRef,
  },
});
