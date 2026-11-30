import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import authPlugin from '@backstage/plugin-auth';
import techdocsPlugin from '@backstage/plugin-techdocs/alpha';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';
import { keycloakModule } from './modules/keycloak/keycloakModule';
import chaskiPlugin from '@internal/backstage-plugin-chaski';
import { brandModule } from './modules/brand/brandModule';

export default createApp({
  features: [
    chaskiPlugin,
    brandModule,
    catalogPlugin,
    authPlugin,
    techdocsPlugin,
    keycloakModule,
    navModule,
    homeModule,
  ],
});
