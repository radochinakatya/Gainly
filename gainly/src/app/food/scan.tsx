import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { lookupBarcode } from '../../features/nutrition/api/openFoodFacts';
import { usePicker } from '../../features/nutrition/picker';
import { findByBarcode, productItem, saveProduct } from '../../features/nutrition/repo';
import type { Product } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

/** Сканер штрихкода: ищет продукт у себя, потом в Open Food Facts. С `attach` только возвращает код. */
export default function Scan() {
  const { attach, meal, date, pick } = useLocalSearchParams<{ attach?: string; meal?: string; date?: string; pick?: string }>();
  const [perm, requestPerm] = useCameraPermissions();
  const [status, setStatus] = useState<'scan' | 'search' | 'missing' | 'offline'>('scan');
  const [code, setCode] = useState('');
  const busy = useRef(false);

  const onCode = async (data: string) => {
    if (busy.current) return;
    busy.current = true;
    setCode(data);
    try {
      if (attach === '1') {
        usePicker.getState().onBarcode?.(data);
        router.back();
        return;
      }
      setStatus('search');
      let product: Product | undefined | null = await findByBarcode(data);
      if (!product) {
        product = await lookupBarcode(data);
        if (product) await saveProduct(product);
      }
      if (!product) {
        setStatus('missing');
        return;
      }
      if (pick === '1') {
        usePicker.getState().onPick?.(productItem(product));
        router.dismiss(2);
        return;
      }
      router.replace({ pathname: '/food/product/[id]', params: { id: product.id, meal, date } });
    } catch {
      setStatus('offline');
    } finally {
      busy.current = false;
    }
  };

  return (
    <Page scroll={false} header={<Header title="Штрихкод" />}>
      {!perm ? null : !perm.granted ? (
        <View style={styles.box}>
          <Text variant="h3" style={{ textAlign: 'center' }}>
            Нужен доступ к камере
          </Text>
          <Text variant="bodyS" color="muted" style={{ textAlign: 'center' }}>
            Камера нужна только чтобы считать штрихкод. Фото не сохраняются. После разрешения здесь сразу появится изображение с камеры.
          </Text>
          <Button label={perm.canAskAgain === false ? 'Открыть настройки' : 'Разрешить'} size="lg" fullWidth onPress={perm.canAskAgain === false ? () => void Linking.openSettings() : requestPerm} />
        </View>
      ) : (
        <View style={styles.camera}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }}
            onBarcodeScanned={status === 'scan' ? ({ data }) => onCode(data) : undefined}
          />
          <View style={styles.frame} pointerEvents="none" />
        </View>
      )}
      <View accessibilityLiveRegion="polite" style={styles.status}>
        <Text variant="bodySStrong" style={{ textAlign: 'center' }}>
          {status === 'scan' ? 'Наведи камеру на штрихкод' : status === 'search' ? `Ищу ${code}…` : status === 'missing' ? `Продукта ${code} нет в базе` : 'Нет связи. Проверь интернет и попробуй ещё раз'}
        </Text>
        {status === 'missing' || status === 'offline' ? (
          <View style={{ flexDirection: 'row', gap: space.xs, justifyContent: 'center' }}>
            <Button label="Сканировать ещё" variant="secondary" onPress={() => setStatus('scan')} style={{ flex: 1 }} />
            <Button label="Добавить свой" onPress={() => router.replace('/food/product/new')} style={{ flex: 1 }} />
          </View>
        ) : null}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  camera: { backgroundColor: colors.ink, borderRadius: radius.xl, flex: 1, marginTop: space.sm, overflow: 'hidden' },
  frame: { borderRadius: radius.md, borderWidth: 3, borderColor: colors.accent, position: 'absolute', left: '12%', right: '12%', top: '35%', height: 120 },
  box: { flex: 1, alignItems: 'stretch', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.md },
  status: { gap: space.sm, paddingVertical: space.md },
});
