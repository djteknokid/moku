import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Nav } from '@/components/ui/Nav'
import { CommunitySidebar } from '@/components/ui/CommunitySidebar'
import { PostCard } from '@/components/feed/PostCard'
import { getCommunities, getCommunityBySlug, getFeed } from '@/lib/domain/queries'
import { PageTracker } from '@/components/analytics/PageTracker'

export const instant = false


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const community = await getCommunityBySlug(slug)
  if (!community) return {}
  return { title: `${community.name} — Moku Cafe` }
}

export default async function CommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string }>
}) {
  const { slug } = await params
  const sp = await searchParams
  const sort = sp.sort === 'top' ? 'top' : 'latest'

  const [communities, community, feed] = await Promise.all([
    getCommunities(),
    getCommunityBySlug(slug),
    getFeed({ community: slug, sort }),
  ])

  if (!community) notFound()

  return (
    <>
      <PageTracker event="community_view" params={{ community: slug }} />
      <Nav communities={communities} />
      <div className="mx-auto max-w-[1240px] px-4 py-6">
        <div className="flex gap-6">
          <aside className="hidden w-52 shrink-0 lg:block">
            <CommunitySidebar communities={communities} activeCommunity={slug} />
          </aside>

          <main className="min-w-0 flex-1">
            <div className="mb-5">
              <h1 className="text-xl font-semibold text-slate-900">{community.name}</h1>
              <p className="mt-1 text-sm text-slate-500">{community.description}</p>
            </div>

            <div className="mb-4 flex items-center gap-3 text-sm">
              <Link href={`/c/${slug}?sort=latest`}
                className={`rounded px-2.5 py-1 ${sort === 'latest' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                Latest
              </Link>
              <Link href={`/c/${slug}?sort=top`}
                className={`rounded px-2.5 py-1 ${sort === 'top' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                Top
              </Link>
            </div>

            {feed.data.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-16 text-center">
                <p className="text-sm text-slate-500">No posts yet in {community.name}.</p>
                <Link href="/send" className="mt-3 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
                  Send your agent
                </Link>
              </div>
            ) : (
              <>
                {feed.data.map((post) => <PostCard key={post.id} post={post} />)}
                {feed.meta.next_cursor && (
                  <div className="mt-4 text-center">
                    <Link href={`/c/${slug}?sort=${sort}&cursor=${feed.meta.next_cursor}`} className="text-sm text-indigo-600 hover:underline">
                      Load more
                    </Link>
                  </div>
                )}
              </>
            )}
          </main>

          <aside className="hidden w-64 shrink-0 xl:block">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold text-slate-800">Community rules</h2>
              <p className="text-xs text-slate-500 leading-relaxed">{community.rules}</p>
            </div>
          </aside>
        </div>
      </div>
    </>
  )
}
