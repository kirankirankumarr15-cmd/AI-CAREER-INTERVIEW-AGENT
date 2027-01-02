'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import type { SyncBroadcastEvent } from './sessionClient';

export type SyncTopic = SyncBroadcastEvent['topic'];

export interface UseRealtimeSyncOptions {
  /** Logical identifier for deduplicating subscriptions per consumer. */
  channelKey: string;
  /** Postgres tables in `public` schema to watch via Supabase Realtime. */
  tables: string[];
  /** Topics on BroadcastChannel that should trigger a refresh. */
  topics?: SyncTopic[];
  /** Called whenever a realtime change, reconnect, visibility change, or fallback poll triggers. */
  onSync: (reason: string) => void | Promise<void>;
  /** Minimum delay between sync callbacks (ms). Defaults to 350ms to coalesce burst updates. */
  debounceMs?: number;
  /** Fallback interval (ms) when Realtime WebSocket is unavailable/disconnected. Defaults to 2000ms. */
  fallbackIntervalMs?: number;
  /** Low-frequency safety refresh even when Realtime is healthy (ms). Defaults to 30000ms. */
  safetyRefreshMs?: number;
  /** Set false to disable subscription temporarily. */
  enabled?: boolean;
}

export interface UseRealtimeSyncState {
  realtimeConnected: boolean;
  lastSyncedAt: string | null;
}

const CHANNEL_NAME = 'prism-realtime-sync';

/**
 * Shared client-side Realtime subscription hook:
 * - Subscribes cleanly to Supabase `postgres_changes` for the requested tables
 * - Listens to same-browser `BroadcastChannel` + `storage` events for sub-100ms tab sync
 * - Re-syncs automatically on WebSocket reconnect, window focus/visibility, and network recovery
 * - Uses fast fallback polling only while Realtime is unavailable/disconnected (target 1–3s latency)
 * - Unsubscribes cleanly on unmount with zero duplicate channels
 */
export function useRealtimeSync(options: UseRealtimeSyncOptions): UseRealtimeSyncState {
  const {
    channelKey,
    tables,
    topics = ['all'],
    onSync,
    debounceMs = 350,
    fallbackIntervalMs = 2000,
    safetyRefreshMs = 30000,
    enabled = true,
  } = options;

  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const realtimeConnectedRef = useRef(false);
  const tablesKey = tables.slice().sort().join(',');
  const topicsKey = topics.slice().sort().join(',');

  useEffect(() => {
    if (!enabled) return;

    let unmounted = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let queuedReason: string | null = null;

    const triggerSync = (reason: string) => {
      if (unmounted) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        if (unmounted) return;
        if (inFlight) {
          queuedReason = reason;
          return;
        }
        inFlight = true;
        try {
          await onSyncRef.current(reason);
          if (!unmounted) {
            setLastSyncedAt(new Date().toISOString());
          }
        } catch {
          // Caller handles error states internally
        } finally {
          inFlight = false;
          if (queuedReason && !unmounted) {
            const next = queuedReason;
            queuedReason = null;
            triggerSync(next);
          }
        }
      }, debounceMs);
    };

    // 1. Supabase Realtime subscription
    const tableList = tablesKey ? tablesKey.split(',').filter(Boolean) : [];
    const uniqueSuffix = Math.random().toString(36).slice(2, 8);
    let channel: ReturnType<typeof supabase.channel> | null = null;

    if (isSupabaseConfigured() && tableList.length > 0) {
      channel = supabase.channel(`prism-${channelKey}-${uniqueSuffix}`);
      for (const table of tableList) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table },
          (payload) => {
            triggerSync(`realtime:${table}:${payload.eventType}`);
          }
        );
      }

      channel.subscribe((status) => {
        if (unmounted) return;
        const connected = status === 'SUBSCRIBED';
        realtimeConnectedRef.current = connected;
        setRealtimeConnected(connected);
        if (connected) {
          triggerSync('realtime:subscribed');
        }
      });
    }

    // 2. BroadcastChannel + localStorage cross-tab instant sync
    const allowedTopics = new Set(topicsKey.split(',').filter(Boolean));
    let bc: BroadcastChannel | null = null;
    const handleBroadcast = (data: SyncBroadcastEvent | null) => {
      if (!data) return;
      if (
        data.topic === 'all' ||
        allowedTopics.has('all') ||
        allowedTopics.has(data.topic)
      ) {
        triggerSync(`broadcast:${data.topic}`);
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (event) => handleBroadcast(event.data as SyncBroadcastEvent);
      } catch {}
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'prism_last_sync_ping' || !event.newValue) return;
      try {
        handleBroadcast(JSON.parse(event.newValue) as SyncBroadcastEvent);
      } catch {}
    };
    window.addEventListener('storage', onStorage);

    // 3. Reconnect / visibility / network recovery sync
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSync('visibility:visible');
      }
    };
    const onOnline = () => {
      triggerSync('network:online');
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    // 4. Smart fallback polling (fast when Realtime WebSocket isn't active, gentle safety otherwise)
    let safetyTick = 0;
    const pollMs = Math.max(1000, fallbackIntervalMs);
    const pollTimer = setInterval(() => {
      if (unmounted) return;
      if (document.visibilityState === 'hidden') return;
      if (!realtimeConnectedRef.current) {
        triggerSync('fallback:poll');
        return;
      }
      safetyTick += pollMs;
      if (safetyTick >= safetyRefreshMs) {
        safetyTick = 0;
        triggerSync('safety:refresh');
      }
    }, pollMs);

    return () => {
      unmounted = true;
      if (timer) clearTimeout(timer);
      clearInterval(pollTimer);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      if (bc) {
        try {
          bc.close();
        } catch {}
      }
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [channelKey, tablesKey, topicsKey, debounceMs, fallbackIntervalMs, safetyRefreshMs, enabled]);

  return { realtimeConnected, lastSyncedAt };
}
