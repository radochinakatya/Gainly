import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getKeys, saveKeys, testFatSecret, getFatSecretSettings, FatSecretError } from '../../features/nutrition/api/fatsecret';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/fields/TextField';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

/** Ключи FatSecret: только на телефоне, в APK не попадают. */
export default function FatSecretSettings() {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast((s) => s.show);

  useEffect(() => {
    void getKeys().then((k) => {
      setId(k.clientId);
      setSecret(k.clientSecret);
    });
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      await saveKeys({ clientId: id, clientSecret: secret });
      if (id.trim() && secret.trim()) {
        await testFatSecret({ clientId: id, clientSecret: secret }, await getFatSecretSettings());
        toast({ message: 'FatSecret подключён', tone: 'success' });
      } else toast({ message: 'Ключи очищены', sub: 'Поиск снова идёт по своей базе и Open Food Facts' });
    } catch (e) {
      toast({ message: e instanceof FatSecretError ? e.message : 'Не получилось проверить ключи' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page header={<Header title="FatSecret" />}>
      <View style={styles.card}>
        <Text variant="bodyS" color="inkSoft">
          Без ключей поиск работает по встроенному каталогу и Open Food Facts. Client Secret не хранится в сборке приложения.
        </Text>
        <TextField label="Client ID" value={id} onChangeText={setId} autoCapitalize="none" />
        <TextField label="Client Secret" value={secret} onChangeText={setSecret} autoCapitalize="none" />
        <Button label="Сохранить" loading={busy} onPress={save} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
});
