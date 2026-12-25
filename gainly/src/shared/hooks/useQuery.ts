import { useCallback, useEffect, useRef, useState } from 'react';
import { useDbVersion } from '../db/store';

/**
 * Читает данные из БД и перечитывает их после любой записи.
 * `fn` может быть новой функцией на каждый рендер: перечитываем только по изменению `deps` или БД.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: readonly unknown[] = []): { data: T | undefined; loading: boolean; error: string | undefined; reload: () => void } {
  const version = useDbVersion((s) => s.version);
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  // свежая функция запоминается после рендера; эффект загрузки ниже объявлен позже и читает уже её
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let alive = true;
    fnRef
      .current()
      .then((r) => {
        if (alive) {
          setData(r);
          setError(undefined);
          setLoading(false);
        }
      })
      .catch((e) => {
        console.warn('useQuery', e);
        if (alive) {
          setError(e instanceof Error ? e.message : 'Не получилось загрузить данные');
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}
