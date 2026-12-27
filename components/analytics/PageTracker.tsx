'use client'

import { useEffect } from 'react'
import { trackEvent } from '@/lib/analytics'

export function PageTracker({ event, params }: {
  event: string
  params?: Record<string, string | number>
}) {
  useEffect(() => {
    trackEvent(event, params)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
