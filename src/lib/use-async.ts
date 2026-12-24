"use client";

import { useCallback, useEffect, useState } from "react";

export interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  setData: (update: (current: T | null) => T | null) => void;
}

/** Loads data for a page and keeps loading, error and success apart. */
export function useAsync<T>(load: () => Promise<T>, ready = true): AsyncState<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    load().then(
      (data) => current && setState({ data, error: null, loading: false }),
      (error: unknown) =>
        current &&
        setState({
          data: null,
          error: error instanceof Error ? error.message : "This didn't load.",
          loading: false,
        }),
    );
    return () => {
      current = false;
    };
  }, [load, ready, attempt]);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setAttempt((value) => value + 1);
  }, []);
  const setData = useCallback(
    (update: (current: T | null) => T | null) =>
      setState((previous) => ({ ...previous, data: update(previous.data) })),
    [],
  );
  return { ...state, reload, setData };
}
