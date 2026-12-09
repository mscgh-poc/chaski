import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { MarkdownContent } from '@backstage/core-components';

const content = `
## Bienvenido a Chaski

Chaski centraliza el catálogo de servicios, la creación de nuevos componentes y el seguimiento de calidad y despliegues de tu equipo.

### Accesos principales

- **Panel operativo**: consulta repositorios, pipelines, evidencias y métricas desde [Inicio](/).
- **Catálogo de software**: revisa servicios, APIs, propietarios y documentación técnica en el [Catálogo](/catalog).
- **Plantillas de creación**: genera microservicios, APIs y funciones estandarizadas desde [Crear](/create).
`;

const gettingStartedWidget = HomePageWidgetBlueprint.make({
  name: 'getting-started',
  params: {
    name: 'GettingStarted',
    title: 'Guía rápida de Chaski',
    description: 'Accesos directos a las funciones principales del portal',
    components: async () => ({
      Content: () => <MarkdownContent content={content} />,
    }),
  },
});

export const homeModule = createFrontendModule({
  pluginId: 'home',
  extensions: [gettingStartedWidget],
});
