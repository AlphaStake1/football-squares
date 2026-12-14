import { getDeployStore } from '@netlify/blobs';
import { handle } from '../../services/rooms.mjs';

export default async function rooms(request) {
  const store = getDeployStore({ name: 'practice-rooms-v2', consistency: 'strong' });
  return handle(request, store);
}

export const config = {
  rateLimit: { windowLimit: 360, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
