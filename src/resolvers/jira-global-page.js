import Resolver from '@forge/resolver';
import {
  listProjectHotspotsLive,
  seedDemoReleaseScenario,
} from '../services/atlassianDataService.js';

const resolver = new Resolver();

resolver.define('getReleaseCommandCenter', async (req) => {
  const projectKey = String(req?.payload?.projectKey || '').trim().toUpperCase();
  return listProjectHotspotsLive(projectKey, 15);
});

resolver.define('seedDemoScenario', async (req) => {
  const projectKey = String(req?.payload?.projectKey || '').trim().toUpperCase();
  const seeded = await seedDemoReleaseScenario(projectKey);
  const dashboard = await listProjectHotspotsLive(seeded.projectKey, 15);
  return {
    seeded,
    dashboard,
  };
});

export const handler = resolver.getDefinitions();
