import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import { makeStyles } from '@/theme/theme';

/** The user's photo, or their initial on a dark circle. */
export function Avatar({ name, photo, size = 46 }: { name: string; photo: string | null; size?: number }) {
  const styles = useStyles();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: photo }} style={[styles.base, round]} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.base, styles.initial, round]}>
      <Text style={[styles.letter, { fontSize: size * 0.4 }]}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  base: { backgroundColor: c.ink },
  initial: { alignItems: 'center', justifyContent: 'center' },
  letter: { color: c.onInk, fontWeight: '700' },
}));
