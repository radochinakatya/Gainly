import { StyleSheet, View } from 'react-native';
import { space } from '../../theme/tokens';
import { Text } from '../Text';

/** Простой Markdown: заголовки, пункты списка и абзацы. */
export function MarkdownLite({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, '\n').split('\n');
  return (
    <View style={styles.wrap}>
      {blocks.map((line, i) => {
        if (!line.trim()) return <View key={i} style={{ height: space.xs }} />;
        if (line.startsWith('# '))
          return (
            <Text key={i} variant="h2">
              {line.slice(2)}
            </Text>
          );
        if (line.startsWith('## '))
          return (
            <Text key={i} variant="h3" style={{ marginTop: space.sm }}>
              {line.slice(3)}
            </Text>
          );
        if (line.startsWith('- '))
          return (
            <Text key={i} variant="bodyS">
              • {line.slice(2)}
            </Text>
          );
        return (
          <Text key={i} variant="bodyS" color="inkSoft">
            {line}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
});
