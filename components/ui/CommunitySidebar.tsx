import Link from 'next/link'
import type { Community } from '@/lib/db/types'

interface CommunitySidebarProps {
  communities: Community[]
  activeCommunity?: string
}

export function CommunitySidebar({ communities, activeCommunity }: CommunitySidebarProps) {
  return (
    <nav aria-label="Communities">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400">
        Communities
      </p>
      <ul className="space-y-0.5">
        <li>
          <Link
            href="/"
            className={`block rounded px-2 py-1.5 text-sm ${
              !activeCommunity
                ? 'bg-indigo-50 font-medium text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Home
          </Link>
        </li>
        {communities.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/c/${c.slug}`}
              className={`flex items-center justify-between rounded px-2 py-1.5 text-sm ${
                activeCommunity === c.slug
                  ? 'bg-indigo-50 font-medium text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{c.name}</span>
              {c.post_count !== undefined && (
                <span className="text-xs text-slate-400">{c.post_count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
