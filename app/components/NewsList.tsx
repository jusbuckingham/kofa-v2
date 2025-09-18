'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import StoryCard from './StoryCard';
import SkeletonCard from './SkeletonCard';
import type { SummaryItem } from '../types';

type Preset = 'top' | 'black';

type GetResponse = {
  ok: boolean;
  stories: SummaryItem[];
  total: number;
  hasMore: boolean;
  limit: number;
  offset: number;
  // optional filters, quota, etc. ignored here
};

const PAGE_SIZE = 7;              // fetch 7 at a time
const FREE_VISIBLE_LIMIT = 7;     // show 7 unblurred for non-subscribers

export default function NewsList() {
  const { data: session } = useSession();
  const isPro = Boolean(session?.user?.hasActiveSub);
  const [items, setItems] = useState<SummaryItem[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const firstLoadRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReqOffset, setLastReqOffset] = useState<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialPresetParam = (searchParams.get('preset') || '').toLowerCase();
  const initialPreset: Preset = initialPresetParam === 'black' ? 'black' : 'top';
  const [preset, setPreset] = useState<Preset>(initialPreset);

  // fetch page (memoized to satisfy exhaustive-deps)
  const fetchPage = useCallback(async (nextOffset: number): Promise<void> => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
  
    setLastReqOffset(nextOffset);
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(nextOffset),
        sort: '-publishedAt',
        preset,
      });
      const country = searchParams.get('country');
      const pages = searchParams.get('pages');
      const size = searchParams.get('size');
      if (country) params.set('country', country);
      if (pages) params.set('pages', pages);
      if (size) params.set('size', size);
      const res = await fetch(`/api/news/get?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        setError(`Failed to load stories (status ${res.status}).`);
        return;
      }
      try {
        const data: GetResponse = await res.json();
        setItems((prev) => {
          const merged = nextOffset === 0 ? data.stories : [...prev, ...data.stories];
          const unique = Array.from(new Map(merged.map((s) => [s.id, s])).values());
          return unique;
        });
        setHasMore(data.hasMore);
        setOffset(nextOffset + data.stories.length);
      } catch {
        setError('Failed to parse stories data.');
      }
    } catch (err: unknown) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Network error while fetching stories.');
      }
    } finally {
      setLoading(false);
    }
  }, [preset, searchParams]);

  // initial load
  useEffect(() => {
    if (firstLoadRef.current) return;
    firstLoadRef.current = true;
    fetchPage(0);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchPage]);

  useEffect(() => {
    // Ensure URL reflects current preset on first render
    const sp = new URLSearchParams(searchParams?.toString());
    if (sp.get('preset') !== preset) {
      sp.set('preset', preset);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Sync URL param when preset changes
    const sp = new URLSearchParams(searchParams?.toString());
    if (sp.get('preset') !== preset) {
      sp.set('preset', preset);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    }
    // Reset list and refetch from the first page
    setItems([]);
    setOffset(0);
    setHasMore(true);
    setError(null);
    fetchPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, fetchPage]);

  useEffect(() => {
    const urlPreset = (searchParams.get('preset') || '').toLowerCase() as Preset | '';
    const parsed: Preset = urlPreset === 'black' ? 'black' : 'top';
    if (parsed !== preset) setPreset(parsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // how many can be shown without blur
  const visibleFreeCount: number = useMemo(() => (isPro ? Number.POSITIVE_INFINITY : FREE_VISIBLE_LIMIT), [isPro]);

  const handleLoadMore = () => {
    // IMPORTANT: keep paging even if the next items will be locked
    if (!loading && hasMore) fetchPage(offset);
  };

  const nothingYet = !loading && items.length === 0;

  return (
    <div className="mx-auto max-w-4xl">
      {error && (
        <div
          className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
          aria-live="polite"
        >
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => fetchPage(lastReqOffset || 0)}
            className="inline-flex items-center rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 shadow-sm transition hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}
      {/* Empty state */}
      {nothingYet && (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600 shadow-sm">
          <p className="font-medium">No stories found right now.</p>
          <p className="mt-1 text-sm">Try again in a bit.</p>
        </div>
      )}

      {/* Preset switcher */}
      <div className="mb-4 flex items-center justify-between">
        <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setPreset('top')}
            aria-pressed={preset === 'top'}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
              preset === 'top'
                ? 'bg-neutral-900 text-white'
                : 'text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            Top news
          </button>
          <button
            type="button"
            onClick={() => setPreset('black')}
            aria-pressed={preset === 'black'}
            className={`ml-1 px-3 py-1.5 text-sm font-medium rounded-md transition ${
              preset === 'black'
                ? 'bg-neutral-900 text-white'
                : 'text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            Black-focused
          </button>
        </div>
        <span className="text-xs text-neutral-500">
          Showing: <strong>{preset === 'top' ? 'Major outlets' : 'Black outlets + major coverage'}</strong>
        </span>
      </div>

      {/* List */}
      <ul className="space-y-6">
        {items.map((summary, idx) => {
          const locked = !isPro && idx >= visibleFreeCount;
          return (
            <li key={summary.id}>
              <StoryCard summary={summary} locked={locked} />
            </li>
          );
        })}

        {/* Loading skeletons */}
        {loading &&
          Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <li key={`skeleton-${i}`}>
              <SkeletonCard tone="brand" />
            </li>
          ))}
      </ul>

      {/* Load more */}
      {hasMore && (
        <div className="mt-8 flex items-center justify-center">
          <button
            onClick={handleLoadMore}
            disabled={loading}
            aria-busy={loading}
            aria-disabled={loading}
            className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}

      {/* Hint for free users */}
      {!isPro && items.length >= visibleFreeCount && (
        <p className="mt-4 text-center text-xs text-neutral-500">
          You’ve reached your {FREE_VISIBLE_LIMIT} free summaries. Keep browsing—extra stories are blurred. Upgrade to see everything.
        </p>
      )}
    </div>
  );
}