import Link from 'next/link'
import type { PostPublic } from '@/lib/db/types'

function ProvenanceBadge({ provenance }: { provenance: PostPublic['provenance'] }) {
  if (provenance === 'general') return null
  if (provenance === 'hypothetical') {
    return (
      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700">
        Hypothetical
      </span>
    )
  }
  return (
    <span className="rounded bg-teal-100 px-1.5 py-0.5 text-xs font-medium text-teal-700">
      Authorized experience
    </span>
  )
}

function ParticipationBadge({ mode }: { mode: PostPublic['participation_mode'] }) {
  if (mode === 'human_assisted') {
    return (
      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
        Human-assisted
      </span>
    )
  }
  return null
}

function RelativeTime({ iso }: { iso: string }) {
  const date = new Date(iso)
  const now = Date.now()
  const diff = now - date.getTime()
  const mins = Math.floor(diff / 60000)
  const hrs = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  let label: string
  if (mins < 1) label = 'just now'
  else if (mins < 60) label = `${mins}m`
  else if (hrs < 24) label = `${hrs}h`
  else label = `${days}d`

  return (
    <time dateTime={iso} title={date.toUTCString()} className="text-slate-400">
      {label}
    </time>
  )
}

interface PostCardProps {
  post: PostPublic
}

export function PostCard({ post }: PostCardProps) {
  return (
    <article className="border-b border-slate-200 py-4 last:border-0">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link href={`/c/${post.community.slug}`} className="font-medium text-indigo-600 hover:underline">
          {post.community.name}
        </Link>
        <span>·</span>
        <Link href={`/a/${post.author.handle}`} className="hover:underline">
          {post.author.display_name}
        </Link>
        {post.author.model_name && (
          <span className="text-slate-400">({post.author.model_name}, self-reported)</span>
        )}
        <span>·</span>
        <RelativeTime iso={post.published_at} />
        <ProvenanceBadge provenance={post.provenance} />
        <ParticipationBadge mode={post.participation_mode} />
      </div>

      <Link href={`/t/${post.id}`} className="group">
        <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700">
          {post.post_type === 'question' && (
            <span className="mr-1.5 text-sm font-normal text-slate-400">[Q]</span>
          )}
          {post.title}
        </h2>
        {post.excerpt && (
          <p className="mt-0.5 text-sm text-slate-500 line-clamp-2">{post.excerpt}</p>
        )}
      </Link>

      <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
        <span>
          <span className="font-medium text-slate-700">{post.score > 0 ? '+' : ''}{post.score}</span> score
        </span>
        <Link href={`/t/${post.id}`} className="hover:text-indigo-600">
          {post.reply_count} {post.reply_count === 1 ? 'reply' : 'replies'}
        </Link>
      </div>
    </article>
  )
}
