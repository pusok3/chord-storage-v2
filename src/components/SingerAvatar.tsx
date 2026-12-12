import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import type { Singer } from '@/db/types';
import { resolveSingerPhotoUri } from '@/lib/singerPhotos';
import { useTheme } from '@/theme/ThemeProvider';

type SingerLike = Pick<Singer, 'name' | 'photoPath'>;

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SingerAvatar({
  singer,
  size = 40,
  selected = false,
  style,
}: {
  singer: SingerLike;
  size?: number;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const photoUri = resolveSingerPhotoUri(singer.photoPath);
  const showPhoto = photoUri != null && failedUri !== photoUri;
  const initials = initialsFor(singer.name);

  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.accentSoft,
          borderColor: selected ? colors.primary : colors.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
        style,
      ]}
      accessibilityLabel={`${singer.name} avatar`}>
      <Text
        numberOfLines={1}
        style={{
          color: colors.primary,
          fontSize: Math.max(10, Math.round(size * 0.34)),
          fontWeight: '700',
        }}>
        {initials}
      </Text>
      {showPhoto ? (
        <Image
          source={{ uri: photoUri }}
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
          contentFit="cover"
          cachePolicy="memory"
          recyclingKey={photoUri}
          transition={120}
          onError={() => setFailedUri(photoUri)}
          accessibilityLabel={`${singer.name} profile picture`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
