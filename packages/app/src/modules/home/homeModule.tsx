import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { MarkdownContent } from '@backstage/core-components';

const content = `
## Welcome to Chaski

Chaski unifies your service catalog, standardized scaffolding templates, quality gates, and deployment governance in one engineering workspace.

### Quick Navigation

- **Operations Workspace**: review repositories, pipelines, quality evidence, and delivery metrics on [Home](/).
- **Software Catalog**: explore services, APIs, owners, and documentation in [Catalog](/catalog).
- **Service Templates**: scaffold standardized microservices, APIs, and functions in [Create](/create).
`;

const gettingStartedWidget = HomePageWidgetBlueprint.make({
  name: 'getting-started',
  params: {
    name: 'GettingStarted',
    title: 'Chaski Quick Guide',
    description: 'Direct links to core developer portal capabilities',
    components: async () => ({
      Content: () => <MarkdownContent content={content} />,
    }),
  },
});

export const homeModule = createFrontendModule({
  pluginId: 'home',
  extensions: [gettingStartedWidget],
});
