import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarcodeIcon } from 'phosphor-react-native';
import { pickBarcode } from '../../../features/nutrition/picker';
import { getProduct, saveProduct } from '../../../features/nutrition/repo';
import { uid } from '../../../shared/lib/id';
import { checkKcal } from '../../../shared/lib/macros';
import type { Unit } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { Segmented } from '../../../shared/ui/controls/controls';
import { NumberField, TextField } from '../../../shared/ui/fields/TextField';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

/** 3.4 Свой продукт (создание и правка). */
export default function ProductNew() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [p, setP] = useState<number | null>(null);
  const [f, setF] = useState<number | null>(null);
  const [c, setC] = useState<number | null>(null);
  const [fiber, setFiber] = useState<number | null>(null);
  const [unit, setUnit] = useState<Unit>('g');
  const [barcode, setBarcode] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);
  const toast = useToast((s) => s.show);

  useEffect(() => {
    if (!edit) return;
    getProduct(edit).then((x) => {
      if (!x) return;
      setName(x.name);
      setBrand(x.brand ?? '');
      setKcal(x.per100.kcal);
      setP(x.per100.protein);
      setF(x.per100.fat);
      setC(x.per100.carbs);
      setFiber(x.per100.fiber || null);
      setUnit(x.unit);
      setBarcode(x.barcode);
    });
  }, [edit]);

  const check = kcal != null && p != null && f != null && c != null ? checkKcal(kcal, p, f, c) : null;
  const nameError = touched && !name.trim() ? 'Напиши название' : undefined;
  const kcalError = touched && (kcal == null || kcal < 0) ? 'Укажи калории' : undefined;

  const save = async () => {
    setTouched(true);
    if (!name.trim() || kcal == null || kcal < 0) return;
    await saveProduct({
      id: edit ?? uid(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      unit,
      source: 'custom',
      barcode,
      per100: { kcal, protein: p ?? 0, fat: f ?? 0, carbs: c ?? 0, fiber: fiber ?? 0 },
    });
    toast({ message: edit ? 'Продукт обновлён' : 'Продукт сохранён в «Моё»' });
    router.back();
  };

  return (
    <Page gap={space.sm} header={<Header title={edit ? 'Свой продукт' : 'Свой продукт'} />} bottom={<Button label="Сохранить в мои продукты" size="lg" fullWidth onPress={save} />}>
      <TextField label="Название" value={name} onChangeText={setName} placeholder="Например, хлебцы ржаные" autoCapitalize="sentences" error={nameError} />
      <TextField label="Производитель, если важно" value={brand} onChangeText={setBrand} placeholder="Например, «Хлебный дом»" />

      <View style={{ gap: space.xs }}>
        <View style={styles.titleRow}>
          <Text variant="bodySStrong">На 100 {unit === 'ml' ? 'мл' : 'г'}, как на упаковке</Text>
          <View style={{ width: 112 }}>
            <Segmented
              label="Единица"
              value={unit}
              onChange={setUnit}
              height={32}
              options={[
                { value: 'g', label: 'г' },
                { value: 'ml', label: 'мл' },
              ]}
            />
          </View>
        </View>
        <View style={styles.grid}>
          <NumberField big tone="foodSoft" label="Ккал" value={kcal} onValue={setKcal} style={styles.cell} />
          <NumberField big label="Белки" value={p} onValue={setP} style={styles.cell} />
          <NumberField big label="Жиры" value={f} onValue={setF} style={styles.cell} />
          <NumberField big label="Углев." value={c} onValue={setC} style={styles.cell} />
        </View>
        {kcalError ? (
          <Text variant="caption" color="danger">
            {kcalError}
          </Text>
        ) : null}
        {check ? (
          <View accessibilityLiveRegion="polite" style={[styles.check, { backgroundColor: check.ok ? colors.successSoft : colors.warningSoft }]}>
            <Text variant="caption">
              {check.ok ? `Проверка: по БЖУ получается ${check.calc} ккал, сходится с упаковкой.` : `По БЖУ получается ${check.calc} ккал, а указано ${Math.round(kcal ?? 0)}. Проверь цифры на упаковке.`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.fiber}>
        <View style={{ flex: 1 }}>
          <Text variant="bodySStrong">Клетчатка на 100 г</Text>
          <Text variant="caption" color="muted">
            Необязательно. На упаковке: «пищевые волокна»
          </Text>
        </View>
        <NumberField label="г" value={fiber} onValue={setFiber} tone="bg" big style={{ width: 84 }} />
      </View>

      <Pressable accessibilityRole="button" onPress={() => pickBarcode(setBarcode)} style={styles.barcode}>
        <BarcodeIcon size={20} color={colors.ink} />
        <Text variant="bodySStrong">{barcode ? `Штрихкод: ${barcode}` : 'Привязать штрихкод'}</Text>
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', gap: space.xs },
  cell: { flex: 1, paddingHorizontal: space.sm },
  check: { borderRadius: radius.sm, paddingVertical: space.xs, paddingHorizontal: space.sm },
  fiber: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs, paddingHorizontal: space.md },
  barcode: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#D9D0C2', borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, height: 56 },
});
