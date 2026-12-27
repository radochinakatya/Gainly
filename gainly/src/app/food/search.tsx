import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { BarcodeIcon, CaretDownIcon, FunnelIcon, MagnifyingGlassIcon, PlusIcon } from 'phosphor-react-native';
import { FatSecretError, getFatSecretProduct, getFatSecretSettings, getKeys, hasKeys, searchFatSecret, type FatSecretHit } from '../../features/nutrition/api/fatsecret';
import { searchOff } from '../../features/nutrition/api/openFoodFacts';
import { COLLECTION_LABEL, loadCollection, type FoodCollection } from '../../features/nutrition/collections';
import { loadDiary } from '../../features/nutrition/diary';
import { EMPTY_FILTERS, filtersActive, loadLastSearch, matchesFood, saveLastSearch, type FoodFilters } from '../../features/nutrition/lib/filters';
import { indexOfLetter, lettersOf } from '../../features/nutrition/lib/letters';
import { usePicker } from '../../features/nutrition/picker';
import { isPinned, pinIds, sortPinned } from '../../features/nutrition/pins';
import {
  addDish,
  addEntry,
  customProducts,
  entriesForDay,
  favoriteIds,
  listDishes,
  listRecipes,
  productItem,
  previewProducts,
  recentItems,
  recipeItem,
  saveProduct,
  searchProducts,
} from '../../features/nutrition/repo';
import { MEAL_LABEL, MEAL_LOWER, MEAL_TIME, MEALS, mealByHour, type FoodItem } from '../../features/nutrition/types';
import { searchRank } from '../../features/nutrition/lib/searchText';
import { getProfile } from '../../features/profile/repo';
import { getAppSettings } from '../../shared/db/meta';
import { useLetterJump } from '../../shared/hooks/useLetterJump';
import { useQuery } from '../../shared/hooks/useQuery';
import { relativeDay, today } from '../../shared/lib/dates';
import { formatNum, formatNumber } from '../../shared/lib/format';
import { scale, sum } from '../../shared/lib/macros';
import type { Dish, Meal, Product, Recipe } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { ListCard } from '../../shared/ui/Blocks/blocks';
import { Chip, SegmentedLight } from '../../shared/ui/controls/controls';
import { LetterIndex } from '../../shared/ui/LetterIndex/LetterIndex';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

type Tab = 'recent' | 'search' | 'mine' | 'recipes';
type Row = { key: string; name: string; meta: string; right: string; onPress: () => void; onAdd?: () => void; addLabel: string };

const macroMeta = (p: Product) => `на 100 ${p.unit === 'ml' ? 'мл' : 'г'}: Б ${formatNum(p.per100.protein)}, Ж ${formatNum(p.per100.fat)}, У ${formatNum(p.per100.carbs)}`;
const firstMatch = (rows: { name: string }[], letter: string) => indexOfLetter(rows, letter, (r) => r.name);

/** 3.2 Поиск и добавление. */
export default function FoodSearch() {
  const params = useLocalSearchParams<{ meal?: Meal; date?: string; tab?: Tab; pick?: string; replace?: string }>();
  const replace = params.replace;
  const pick = params.pick === '1';
  const date = params.date ?? today();
  const [meal, setMeal] = useState<Meal>(params.meal && MEALS.includes(params.meal) ? params.meal : mealByHour(new Date().getHours()));
  const [tab, setTab] = useState<Tab>(params.tab ?? (pick ? 'search' : 'recent'));
  const [query, setQuery] = useState('');
  const [mealSheet, setMealSheet] = useState(false);
  const [filters, setFilters] = useState<FoodFilters>(EMPTY_FILTERS);
  const [collection, setCollection] = useState<FoodCollection | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [hydrated, setHydrated] = useState(!!params.tab || pick);
  const [letterAt, setLetterAt] = useState<string | null>(null);
  const toast = useToast((s) => s.show);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const letters = useLetterJump(scrollRef);
  const dirty = useRef(false);

  useEffect(() => {
    if (params.tab || pick) return;
    void loadLastSearch().then((s) => {
      if (dirty.current) {
        setHydrated(true);
        return;
      }
      setQuery(s.query);
      setTab(s.tab);
      setFilters(s.filters);
      setCollection(s.collection ?? null);
      setHydrated(true);
    });
  }, [params.tab, pick]);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => void saveLastSearch({ query, tab, filters, collection }), 350);
    return () => clearTimeout(t);
  }, [hydrated, query, tab, filters, collection]);

  const { data: profile } = useQuery(getProfile);
  const { data: diary } = useQuery(() => loadDiary(date), [date]);
  const { data: recent } = useQuery(() => recentItems(meal), [meal]);
  // локальный поиск запускается, когда человек на мгновение остановился: набор не подвисает
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTyped(query), query.trim() ? 90 : 0);
    return () => clearTimeout(t);
  }, [query]);
  const { data: local } = useQuery(() => (typed.trim() ? searchProducts(typed) : previewProducts()), [typed]);
  const { data: dishes } = useQuery(listDishes);
  const { data: recipes } = useQuery(listRecipes);
  const { data: mine } = useQuery(customProducts);
  const { data: favs } = useQuery(favoriteIds);
  const { data: pins } = useQuery(pinIds);
  const { data: eaten } = useQuery(() => entriesForDay(date), [date]);
  const { data: app } = useQuery(getAppSettings);
  const { data: collected } = useQuery(() => (collection ? loadCollection(collection) : Promise.resolve([])), [collection]);
  const compact = !!app?.compactLists;
  const favSet = useMemo(() => new Set(favs ?? []), [favs]);
  const eatenSet = useMemo(() => new Set((eaten ?? []).map((e) => e.refId)), [eaten]);
  const ctx = { favorites: favSet, eatenToday: eatenSet };

  // Open Food Facts: только когда есть что искать, с задержкой, чтобы не стрелять на каждую букву.
  const [offRes, setOffRes] = useState<{ q: string; items: Product[]; failed: boolean }>({ q: '', items: [], failed: false });
  const q = query.trim();
  const searchable = q.length >= 3 && tab === 'search';
  const offReady = searchable && offRes.q === q;
  const off = { items: offReady && !offRes.failed ? offRes.items : [], state: !searchable ? ('idle' as const) : !offReady ? ('loading' as const) : offRes.failed ? ('error' as const) : ('idle' as const) };
  useEffect(() => {
    if (!searchable) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchOff(q, { signal: ctrl.signal })
        .then((items) => setOffRes({ q, items, failed: false }))
        .catch(() => !ctrl.signal.aborted && setOffRes({ q, items: [], failed: true }));
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, searchable]);

  // FatSecret встроен в поиск: работает, когда в сборку заданы ключи (см. api/fatsecret.ts).
  const { data: fsCfg } = useQuery(async () => ({ keys: await getKeys(), settings: await getFatSecretSettings() }));
  const fsOn = !!fsCfg && hasKeys(fsCfg.keys);
  // useQuery отдаёт новый объект после каждой записи в БД: ключуем по значениям, чтобы не гонять запрос в FatSecret заново
  const fsCfgKey = fsCfg ? [fsCfg.keys.clientId, fsCfg.keys.clientSecret, fsCfg.settings.premierRu].join('|') : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fsStable = useMemo(() => fsCfg, [fsCfgKey]);
  const [fsRes, setFsRes] = useState<{ q: string; items: FatSecretHit[]; error?: string }>({ q: '', items: [] });
  const fsSearchable = fsOn && searchable;
  const fsReady = fsSearchable && fsRes.q === q;
  const fs = { items: fsReady ? fsRes.items : [], loading: fsSearchable && !fsReady, error: fsReady ? fsRes.error : undefined };
  useEffect(() => {
    if (!fsSearchable || !fsStable) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchFatSecret(q, fsStable.keys, fsStable.settings, { signal: ctrl.signal })
        .then((items) => setFsRes({ q, items }))
        .catch((e) => !ctrl.signal.aborted && setFsRes({ q, items: [], error: e instanceof FatSecretError ? e.message : 'FatSecret не ответил' }));
    }, 700);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, fsSearchable, fsStable]);

  const onQuery = (t: string) => {
    dirty.current = true;
    setQuery(t);
    if (t.trim() && tab !== 'search') setTab('search');
  };

  const add = async (item: FoodItem, grams = item.defaultGrams) => {
    await addEntry(item, grams, date, meal);
    toast({ message: `Добавлено в ${MEAL_LOWER[meal]}: ${item.name}, ${Math.round(grams)} ${item.unit === 'ml' ? 'мл' : 'г'}`, tone: 'ink' });
  };
  const choose = (item: FoodItem) => {
    usePicker.getState().onPick?.(item);
    router.back();
  };
  const openProduct = (p: Product) => router.push({ pathname: '/food/product/[id]', params: { id: p.id, meal, date, ...(replace ? { replace } : {}) } });

  const productRow = (p: Product, imported = false): Row => {
    const item = productItem(p);
    const ensure = async () => imported && (await saveProduct(p));
    return {
      key: p.id,
      name: p.brand ? `${p.name}, ${p.brand}` : p.name,
      meta: p.source === 'off' ? `Open Food Facts, ${macroMeta(p)}` : macroMeta(p),
      right: `${Math.round(p.per100.kcal)} / 100 ${p.unit === 'ml' ? 'мл' : 'г'}`,
      addLabel: pick ? `Выбрать ${p.name}` : `Добавить ${p.name}, 100 г`,
      onPress: async () => {
        await ensure();
        if (pick) choose(item);
        else openProduct(p);
      },
      onAdd: async () => {
        await ensure();
        if (pick) choose(item);
        else if (replace) openProduct(p);
        else await add(item, 100);
      },
    };
  };

  /** Строка FatSecret: при выборе подтягиваем карточку (порции в граммах), сохраняем продукт в «Моё» и работаем как с обычным. */
  const fatSecretRow = (h: FatSecretHit): Row => {
    const resolve = async () => {
      if (!fsCfg) return null;
      try {
        const p = await getFatSecretProduct(h.id, fsCfg.keys, fsCfg.settings);
        if (!p) toast({ message: 'У этого продукта нет данных на 100 г', sub: 'Выбери другой или добавь свой' });
        else await saveProduct(p);
        return p;
      } catch (e) {
        toast({ message: e instanceof FatSecretError ? e.message : 'Не получилось загрузить продукт из FatSecret' });
        return null;
      }
    };
    return {
      key: `fs-${h.id}`,
      name: h.brand ? `${h.name}, ${h.brand}` : h.name,
      meta: h.per100 ? `FatSecret, на 100 г: Б ${formatNum(h.per100.protein)}, Ж ${formatNum(h.per100.fat)}, У ${formatNum(h.per100.carbs)}` : `FatSecret, ${h.description.replace(/^Per\s+/i, 'на ')}`,
      right: h.kcalPer100 != null ? `${Math.round(h.kcalPer100)} / 100 г` : 'порция',
      addLabel: `Добавить ${h.name}, 100 г`,
      onPress: async () => {
        const p = await resolve();
        if (!p) return;
        if (pick) choose(productItem(p));
        else openProduct(p);
      },
      onAdd: async () => {
        const p = await resolve();
        if (!p) return;
        if (pick) choose(productItem(p));
        else if (replace) openProduct(p);
        else await add(productItem(p), 100);
      },
    };
  };

  const recentRow = (item: FoodItem): Row => ({
    key: `${item.kind}-${item.refId}`,
    name: item.name,
    meta: item.kind === 'recipe' ? `мой рецепт, на 100 г` : `на 100 ${item.unit === 'ml' ? 'мл' : 'г'}: Б ${formatNum(item.per100.protein)}, Ж ${formatNum(item.per100.fat)}, У ${formatNum(item.per100.carbs)}`,
    right: `${Math.round(item.per100.kcal)} / 100 ${item.unit === 'ml' ? 'мл' : 'г'}`,
    addLabel: `Добавить ${item.name}, ${Math.round(item.defaultGrams)} г`,
    onPress: () => (pick ? choose(item) : router.push(item.kind === 'recipe' ? { pathname: '/food/recipe/[id]', params: { id: item.refId, meal, date } } : { pathname: '/food/product/[id]', params: { id: item.refId, meal, date, grams: String(item.defaultGrams), ...(replace ? { replace } : {}) } })),
    onAdd: () => (pick ? choose(item) : replace && item.kind === 'product' ? router.push({ pathname: '/food/product/[id]', params: { id: item.refId, meal, date, replace } }) : add(item)),
  });

  const dishRow = (d: Dish): Row => {
    const total = sum(d.items.map((i) => scale(i.per100, i.grams)));
    return {
      key: `dish-${d.id}`,
      name: d.name,
      meta: `блюдо: ${d.items.map((i) => `${i.name.toLowerCase()} ${Math.round(i.grams)} г`).join(', ')}`,
      right: `${Math.round(total.kcal)} ккал`,
      addLabel: `Добавить блюдо ${d.name}`,
      onPress: () => router.push({ pathname: '/food/dish/[id]', params: { id: d.id, meal, date } }),
      onAdd: async () => {
        if (d.askGrams) router.push({ pathname: '/food/dish/[id]', params: { id: d.id, meal, date, add: '1' } });
        else {
          await addDish(d, date, meal);
          toast({ message: `Блюдо «${d.name}» добавлено в ${MEAL_LOWER[meal]}` });
        }
      },
    };
  };

  /** Мои рецепты и блюда тоже находятся в поиске, по тем же правилам. */
  const recipeRow = (r: Recipe): Row => {
    const item = recipeItem(r);
    const portion = scale(item.per100, r.portionGrams);
    return {
      key: `recipe-${r.id}`,
      name: r.name,
      meta: `мой рецепт, порция ${Math.round(r.portionGrams)} г`,
      right: `${Math.round(portion.kcal)} ккал`,
      addLabel: `Добавить порцию: ${r.name}`,
      onPress: () => (pick ? choose(item) : router.push({ pathname: '/food/recipe/[id]', params: { id: r.id, meal, date } })),
      onAdd: () => (pick ? choose(item) : add(item)),
    };
  };

  const view = useMemo(() => {
    if (tab === 'recent') {
      const list = recent?.items ?? [];
      return { caption: list.length ? (recent?.forMeal ? `Часто ешь на ${MEAL_LOWER[meal]}` : 'Недавние продукты') : 'Пока пусто: добавь первый продукт через поиск', rows: list.map(recentRow) };
    }
    if (tab === 'search') {
      if (collection) {
        const rows = (collected ?? []).filter((p) => matchesFood({ id: p.id, per100: p.per100, source: p.source }, filters, ctx)).map((p) => productRow(p));
        return { caption: COLLECTION_LABEL[collection], rows };
      }
      const used = new Set((recent?.items ?? []).map((i) => i.refId));
      const l = (query.trim() ? [...(local ?? [])] : (local ?? []).slice(0, 60))
        .filter((p) => matchesFood({ id: p.id, per100: p.per100, source: p.source }, filters, ctx))
        .sort((a, b) => Number(favSet.has(b.id)) - Number(favSet.has(a.id)) || Number(used.has(b.id)) - Number(used.has(a.id)));
      const rows = l.slice(0, 60).map((p) => productRow(p));
      const localIds = new Set((local ?? []).map((p) => p.id));
      const offRows = off.items.filter((o) => !localIds.has(o.id) && !l.some((p) => p.barcode && p.barcode === o.barcode) && matchesFood({ id: o.id, per100: o.per100, source: o.source }, filters, ctx)).map((p) => productRow(p, true));
      const fsRows = fs.items
        .filter((h) => !localIds.has(`fs-${h.id}`))
        .filter((h) => !h.per100 || matchesFood({ id: `fs-${h.id}`, per100: { ...h.per100, fiber: 0 }, source: 'fatsecret' }, filters, ctx))
        .map(fatSecretRow);
      return {
        caption: '',
        rows: [...(q ? [...searchRank(dishes ?? [], q, (d) => d.name).map(dishRow), ...searchRank(recipes ?? [], q, (r) => r.name).map(recipeRow)] : []), ...rows, ...fsRows, ...offRows],
      };
    }
    if (tab === 'mine') {
      const dishRows = sortPinned(dishes ?? [], pins ?? [], 'dish', (d) => d.id).map(dishRow);
      const prodRows = [...(mine ?? [])]
        .filter((p) => matchesFood({ id: p.id, per100: p.per100, source: p.source }, filters, ctx))
        .sort((a, b) => Number(favSet.has(b.id)) - Number(favSet.has(a.id)))
        .map((p) => productRow(p));
      return { caption: '', rows: [...dishRows, ...prodRows] };
    }
    const rows = sortPinned(recipes ?? [], pins ?? [], 'recipe', (r) => r.id).map((r): Row => {
      const item = recipeItem(r);
      const portion = scale(item.per100, r.portionGrams);
      return {
        key: r.id,
        name: r.name,
        meta: `порция ${Math.round(r.portionGrams)} г, белок ${Math.round(portion.protein)} г`,
        right: `${Math.round(portion.kcal)} ккал`,
        addLabel: `Добавить порцию: ${r.name}`,
        onPress: () => (pick ? choose(item) : router.push({ pathname: '/food/recipe/[id]', params: { id: r.id, meal, date } })),
        onAdd: () => (pick ? choose(item) : add(item)),
      };
    });
    return { caption: '', rows };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, recent, local, off, fs, fsCfg, dishes, recipes, mine, query, meal, profile, pick, filters, collection, collected, favSet, eatenSet, pins]);

  const left = diary ? Math.round(diary.norm.kcal - diary.eaten.kcal) : 0;
  const missing = diary ? Math.round(diary.norm.protein - diary.eaten.protein) : 0;

  return (
    <Page
      gap={space.sm}
      scrollRef={scrollRef}
      header={
        <Header
          title={undefined}
          center={
            <Pressable accessibilityRole="button" accessibilityLabel="Выбрать приём пищи" onPress={() => !pick && setMealSheet(true)} style={{ alignItems: 'center' }}>
              <Text variant="caption" color="muted">
                {pick ? 'Выбрать продукт' : 'Добавить в'}
              </Text>
              {pick ? null : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xxs }}>
                  <Text variant="h3">
                    {MEAL_LABEL[meal]}, {MEAL_TIME[meal]}
                    {date !== today() ? ` · ${relativeDay(date).split(',')[0]}` : ''}
                  </Text>
                  <CaretDownIcon size={16} color={colors.ink} />
                </View>
              )}
            </Pressable>
          }
        />
      }
    >
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <MagnifyingGlassIcon size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel="Поиск продукта"
            value={query}
            onChangeText={onQuery}
            placeholder="Продукт, например творог"
            placeholderTextColor={colors.disabled}
            returnKeyType="search"
            style={styles.input}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={filtersActive(filters) ? 'Фильтры включены' : 'Фильтры'} onPress={() => setFilterOpen(true)} style={[styles.scan, { backgroundColor: filtersActive(filters) ? colors.food : colors.surface }]}>
          <FunnelIcon size={22} color={colors.ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Сканировать штрихкод" onPress={() => router.push({ pathname: '/food/scan', params: { meal, date, pick: pick ? '1' : '' } })} style={styles.scan}>
          <BarcodeIcon size={22} color={colors.surface} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {(['protein', 'favorites'] as const).map((c) => (
          <Chip
            key={c}
            label={COLLECTION_LABEL[c]}
            selected={collection === c}
            height={36}
            onPress={() => {
              dirty.current = true;
              const next = collection === c ? null : c;
              setCollection(next);
              if (next) setTab('search');
            }}
          />
        ))}
      </View>

      {diary && !pick ? (
        <View style={styles.rest}>
          <Text variant="bodyS" color="foodInk">
            Остаток на день
          </Text>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {formatNumber(left)} ккал, {missing > 0 ? `белок −${missing} г` : 'белок в норме'}
          </Text>
        </View>
      ) : null}

      <SegmentedLight
        label="Источник"
        value={tab}
        onChange={(v) => {
          dirty.current = true;
          setTab(v);
        }}
        options={[
          { value: 'recent', label: 'Недавние' },
          { value: 'search', label: 'Поиск' },
          { value: 'mine', label: 'Моё' },
          { value: 'recipes', label: 'Рецепты' },
        ]}
      />
      {view.caption ? (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }} accessibilityLiveRegion="polite">
          {view.caption}
        </Text>
      ) : null}

      <View onLayout={letters.onListLayout}>
      <ListCard style={{ paddingHorizontal: space.sm, paddingRight: view.rows.length > 24 && !query.trim() ? 22 : space.sm }}>
        {view.rows.length === 0 ? (
          <Text variant="bodyS" color="muted" style={{ textAlign: 'center', padding: space.md }}>
            {tab === 'search' && query.trim() ? 'Ничего не нашлось. Добавь свой продукт ниже.' : 'Здесь пока ничего нет'}
          </Text>
        ) : (
          view.rows.map((r, i) => (
            <Pressable key={r.key} accessibilityRole="button" accessibilityLabel={`${r.name}. ${r.meta}`} onLayout={(e) => letters.onRowLayout(i, e)} onPress={r.onPress} style={[styles.row, compact && { minHeight: 44, paddingVertical: 6 }, i < view.rows.length - 1 && styles.rowLine, letterAt && firstMatch(view.rows, letterAt) === i && { backgroundColor: colors.foodSoft }]}>
              <View style={{ flex: 1 }}>
                <Text variant="bodySStrong" numberOfLines={compact ? 1 : 2}>
                  {favSet.has(r.key) || (r.key.startsWith('dish-') && isPinned(pins ?? [], 'dish', r.key.slice(5))) || (r.key.startsWith('recipe-') && isPinned(pins ?? [], 'recipe', r.key.slice(7))) || ((tab === 'recipes') && isPinned(pins ?? [], 'recipe', r.key)) ? '★ ' : ''}
                  {r.name}
                </Text>
                {compact ? null : (
                <Text variant="caption" color="muted" numberOfLines={2}>
                  {r.meta}
                </Text>
                )}
              </View>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {r.right}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={r.addLabel} onPress={r.onAdd} hitSlop={6} style={styles.plus}>
                <PlusIcon size={14} color={colors.ink} weight="bold" />
              </Pressable>
            </Pressable>
          ))
        )}
      </ListCard>
      {view.rows.length > 24 && !query.trim() ? (
        <LetterIndex
          letters={lettersOf(view.rows.map((r) => r.name))}
          onPick={(l) => {
            setLetterAt(l);
            letters.jump(firstMatch(view.rows, l));
          }}
        />
      ) : null}
      </View>

      {tab === 'search' ? (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
          База продуктов: Open Food Facts (ODbL), calorizator.ru, FatSecret.
        </Text>
      ) : null}

      {pick ? null : (
        <View style={styles.cards}>
          {[
            { t: 'Свой продукт', s: 'нет в базе', go: () => router.push('/food/product/new') },
            { t: 'Новое блюдо', s: 'мои порции', go: () => router.push('/food/dish/new') },
            { t: 'Новый рецепт', s: 'готовлю сама', go: () => router.push('/food/recipe/new') },
          ].map((c) => (
            <Pressable key={c.t} accessibilityRole="button" onPress={c.go} style={styles.card}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {c.t}
              </Text>
              <Text variant="caption" color="muted">
                {c.s}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <BottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="Фильтры">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
          <Chip label="Белок от 15 г" selected={filters.minProtein === 15} onPress={() => { dirty.current = true; setFilters((f) => ({ ...f, minProtein: f.minProtein === 15 ? undefined : 15 })); }} />
          <Chip label="До 150 ккал" selected={filters.maxKcal === 150} onPress={() => { dirty.current = true; setFilters((f) => ({ ...f, maxKcal: f.maxKcal === 150 ? undefined : 150 })); }} />
          <Chip label="Избранное" selected={!!filters.favoritesOnly} onPress={() => { dirty.current = true; setFilters((f) => ({ ...f, favoritesOnly: !f.favoritesOnly })); }} />
          <Chip label="Только моё" selected={!!filters.mineOnly} onPress={() => { dirty.current = true; setFilters((f) => ({ ...f, mineOnly: !f.mineOnly })); }} />
          <Chip label="Скрыть съеденное сегодня" selected={!!filters.hideEatenToday} onPress={() => { dirty.current = true; setFilters((f) => ({ ...f, hideEatenToday: !f.hideEatenToday })); }} />
        </View>
        <Chip label="Сбросить" selected={!filtersActive(filters)} onPress={() => { dirty.current = true; setFilters(EMPTY_FILTERS); }} />
      </BottomSheet>

      <BottomSheet visible={mealSheet} onClose={() => setMealSheet(false)} title="Приём пищи">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
          {MEALS.map((m) => (
            <Chip
              key={m}
              label={`${MEAL_LABEL[m]}, ${MEAL_TIME[m]}`}
              selected={m === meal}
              onPress={() => {
                setMeal(m);
                setMealSheet(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: space.xs },
  search: { backgroundColor: colors.surface, borderRadius: radius.md, flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 48, paddingHorizontal: space.md },
  input: { fontFamily: 'Manrope_400Regular', fontSize: 16, color: colors.ink, flex: 1, minWidth: 0, padding: 0 },
  scan: { backgroundColor: colors.ink, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', width: 48, height: 48 },
  rest: { backgroundColor: colors.foodSoft, borderRadius: radius.sm, flexDirection: 'row', justifyContent: 'space-between', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingVertical: 10 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  plus: { backgroundColor: colors.accentSoft, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
  cards: { flexDirection: 'row', gap: space.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, flex: 1, gap: 2, minHeight: 64, padding: space.sm },
});
