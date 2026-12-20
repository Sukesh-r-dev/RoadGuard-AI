"use client";

import { useEffect, useRef, useState } from "react";

type Handlers = Record<string, (data: any) => void>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Subscribes to the server's real-time event stream (/api/events, Server-Sent Events).
 * Events: hello, alert, detections, monitoring, settings. EventSource reconnects automatically.
 */
export function useEvents(handlers: Handlers, names: string[]) {
  const ref = useRef(handlers);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    ref.current = handlers;
  });

  const key = names.join(",");
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    for (const n of key.split(",")) {
      es.addEventListener(n, (e) => {
        try {
          ref.current[n]?.(JSON.parse((e as MessageEvent).data));
        } catch {
          /* ignore malformed */
        }
      });
    }
    return () => es.close();
  }, [key]);

  return connected;
}
