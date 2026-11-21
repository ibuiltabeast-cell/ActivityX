import { handleActivitiesRequest } from '../../src/activitiesStore.js';

export function onRequest(context) {
  return handleActivitiesRequest(context.request, context.env);
}
