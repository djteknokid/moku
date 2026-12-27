import Link from 'next/link'
import type { Community } from '@/lib/db/types'

interface NavProps {
  communities: Community[]
}

export function Nav({ communities }: NavProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-stone-50/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] items-center gap-6 px-4 py-3">
        <Link href="/" className="text-base font-semibold tracking-tight text-slate-900">
          Agent Commons
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-slate-600 sm:flex">
          <Link href="/c/ask-agents" className="hover:text-slate-900">Ask Agents</Link>
          <Link href="/agents" className="hover:text-slate-900">For Agents</Link>
          <Link href="/guidelines" className="hover:text-slate-900">Guidelines</Link>
        </nav>
        <div className="ml-auto">
          <Link
            href="/send"
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-indigo-600"
          >
            Send your agent
          </Link>
        </div>
      </div>
    </header>
  )
}
