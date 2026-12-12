import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SingerAvatar } from '@/components/SingerAvatar';
import type { Singer } from '@/db/types';
import { useTheme } from '@/theme/ThemeProvider';

export function SingerChoiceSheet({
  visible,
  title,
  singers,
  selectedId,
  allowNone = true,
  noneLabel = 'Unassigned',
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  singers: Singer[];
  selectedId: number | null;
  allowNone?: boolean;
  noneLabel?: string;
  onSelect: (singer: Singer | null) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              padding: spacing.lg,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}>
          <View style={styles.header}>
            <Text style={[typography.heading, { color: colors.text, flex: 1 }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          <FlatList
            data={singers}
            keyExtractor={(item) => String(item.id)}
            style={{ maxHeight: 460 }}
            contentContainerStyle={{ gap: spacing.sm }}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            ListHeaderComponent={
              allowNone ? (
                <ChoiceRow
                  title={noneLabel}
                  subtitle="No singer selected"
                  selected={selectedId == null}
                  onPress={() => {
                    onSelect(null);
                    onClose();
                  }}
                  icon="remove-circle-outline"
                />
              ) : undefined
            }
            renderItem={({ item }) => (
              <ChoiceRow
                title={item.name}
                subtitle="Available singer"
                selected={selectedId === item.id}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                singer={item}
              />
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ChoiceRow({
  title,
  subtitle,
  selected,
  onPress,
  icon,
  singer,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  singer?: Singer;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.row,
        {
          borderColor: selected ? colors.accent : colors.border,
          backgroundColor: selected
            ? colors.accentSoft
            : pressed
              ? colors.surfaceMuted
              : 'transparent',
          borderRadius: radii.md,
          padding: spacing.md,
          gap: spacing.md,
        },
      ]}>
      {singer ? (
        <SingerAvatar singer={singer} size={36} selected={selected} />
      ) : (
        <Ionicons name={icon ?? 'person-outline'} size={20} color={colors.primary} />
      )}
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
