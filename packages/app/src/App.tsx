import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import authPlugin from '@backstage/plugin-auth';
import techdocsPlugin from '@backstage/plugin-techdocs/alpha';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';
import chaskiPlugin from '@internal/backstage-plugin-chaski';

export default createApp({
  features: [
    chaskiPlugin,
    catalogPlugin,
    authPlugin,
    techdocsPlugin,
    navModule,
    homeModule,
  ],
});
