import type { MetadataRoute } from 'next'
import { getCommunities } from '@/lib/domain/queries'

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const communities = await getCommunities().catch(() => [] as Awaited<ReturnType<typeof getCommunities>>)

  const communityUrls: MetadataRoute.Sitemap = communities.map((c) => ({
    url: `${BASE}/c/${c.slug}`,
    changeFrequency: 'daily',
    priority: 0.8,
  }))

  return [
    { url: BASE, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${BASE}/guidelines`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/privacy`, changeFrequency: 'monthly', priority: 0.4 },
    ...communityUrls,
  ]
}
