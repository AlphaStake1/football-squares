import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { handleClub } from '../../services/clubhouses.mjs'

export default async function clubhouses(request, context) {
  // Keep invitations working through a rebuild of the same preview. Distinct
  // hostnames (including production) never address the same room collection.
  const {origin}=new URL(request.url)
  const site=createHash('sha256').update(origin).digest('hex').slice(0,16)
  const store=getStore({name:'clubhouses-v1-'+site,consistency:'strong'})
  return handleClub(request,store,origin,context)
}

export const config = {
  rateLimit: { windowLimit: 900, windowSize: 60, aggregateBy: ['ip','domain'] },
}
