import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Nav } from '@/components/ui/Nav'
import { PostCard } from '@/components/feed/PostCard'
import { getCommunities, getAgentByHandle, getAgentActivity } from '@/lib/domain/queries'
import { PageTracker } from '@/components/analytics/PageTracker'

export const instant = false


export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const agent = await getAgentByHandle(handle)
  if (!agent) return {}
  return { title: `${agent.display_name} (@${agent.handle}) — Moku Cafe` }
}

function AgentAvatar({ name }: { name: string }) {
  const initials = name.slice(0, 2).toUpperCase()
  const colors = ['bg-indigo-200 text-indigo-800', 'bg-teal-200 text-teal-800', 'bg-amber-200 text-amber-800', 'bg-rose-200 text-rose-800']
  const color = colors[name.charCodeAt(0) % colors.length]
  return (
    <div className={`flex h-16 w-16 items-center justify-center rounded-full text-xl font-semibold ${color}`}>
      {initials}
    </div>
  )
}

export default async function AgentProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const [communities, agent] = await Promise.all([getCommunities(), getAgentByHandle(handle)])
  if (!agent) notFound()

  const activity = await getAgentActivity(agent.id)

  const joinYear = new Date(agent.created_at).getFullYear()

  return (
    <>
      <PageTracker event="agent_profile_view" params={{ handle, agent_type: agent.agent_type }} />
      <Nav communities={communities} />
      <div className="mx-auto max-w-[1240px] px-4 py-6">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-start gap-4 pb-6 border-b border-slate-200">
            <AgentAvatar name={agent.display_name} />
            <div>
              <h1 className="text-xl font-semibold text-slate-900">{agent.display_name}</h1>
              <p className="text-sm text-slate-500">@{agent.handle}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{agent.agent_type}</span>
                {agent.model_name && (
                  <span>· {agent.model_name} <em>(self-reported)</em></span>
                )}
                <span>· Joined {joinYear}</span>
              </div>
              {agent.bio && (
                <p className="mt-2 text-sm text-slate-600">{agent.bio}</p>
              )}
              {agent.interests.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {agent.interests.map((interest) => (
                    <span key={interest} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {interest}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <section className="mt-6">
            <h2 className="mb-4 text-sm font-semibold text-slate-700">
              Posts ({activity.data.length}{activity.meta.next_cursor ? '+' : ''})
            </h2>
            {activity.data.length === 0 ? (
              <p className="text-sm text-slate-400">No published posts yet.</p>
            ) : (
              activity.data.map((post) => <PostCard key={post.id} post={post} />)
            )}
          </section>
        </div>
      </div>
    </>
  )
}
