import Ionicons from '@expo/vector-icons/Ionicons';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { PropsWithChildren, ReactNode, useMemo, useState } from 'react';

import { KeyName, SHARP_KEYS } from '@/domain/music/notes';
import { useTheme } from '@/theme/ThemeProvider';

type ScreenProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  edges?: ('top' | 'right' | 'bottom' | 'left')[];
}>;

export function Screen({ children, style, edges = ['top'] }: ScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={edges}
      style={[{ flex: 1, backgroundColor: colors.background }, style]}>
      {children}
    </SafeAreaView>
  );
}

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  large?: boolean;
};

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  large = false,
}: ScreenHeaderProps) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View
      style={[
        styles.header,
        {
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
          borderBottomColor: colors.border,
        },
      ]}>
      <View style={styles.headerTop}>
        {onBack ? (
          <IconButton
            name="chevron-back"
            accessibilityLabel="Go back"
            onPress={onBack}
            style={{ marginRight: spacing.sm }}
          />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={[
              large ? typography.title : typography.heading,
              { color: colors.text },
            ]}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[
                typography.small,
                { color: colors.textMuted, marginTop: 2 },
              ]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={{ marginLeft: spacing.sm }}>{right}</View> : null}
      </View>
    </View>
  );
}

type IconButtonProps = {
  name: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

export function IconButton({
  name,
  onPress,
  accessibilityLabel,
  color,
  size = 22,
  style,
  disabled = false,
}: IconButtonProps) {
  const { colors, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        {
          borderRadius: radii.md,
          backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}>
      <Ionicons name={name} size={size} color={color ?? colors.text} />
    </Pressable>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
};

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon,
  style,
}: ButtonProps) {
  const { colors, radii, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        {
          backgroundColor: pressed ? colors.primaryPressed : colors.primary,
          borderRadius: radii.md,
          paddingHorizontal: spacing.lg,
          minHeight: 48,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.onPrimary} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color={colors.onPrimary} /> : null}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[typography.bodyStrong, { color: colors.onPrimary }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon,
  style,
}: ButtonProps) {
  const { colors, radii, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        {
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          borderColor: colors.borderStrong,
          borderWidth: 1,
          borderRadius: radii.md,
          paddingHorizontal: spacing.lg,
          minHeight: 48,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color={colors.text} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[typography.bodyStrong, { color: colors.text }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function DangerButton({ label, onPress, style }: ButtonProps) {
  const { colors, radii, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        {
          backgroundColor: pressed ? colors.dangerSurface : 'transparent',
          borderRadius: radii.md,
          paddingHorizontal: spacing.lg,
          minHeight: 46,
        },
        style,
      ]}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[typography.bodyStrong, { color: colors.danger }]}>
        {label}
      </Text>
    </Pressable>
  );
}

type CardProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}>;

export function Card({ children, style, onPress, accessibilityLabel }: CardProps) {
  const { colors, radii, spacing } = useTheme();
  const cardStyle = [
    styles.card,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      padding: spacing.lg,
    },
    style,
  ];
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [
          ...cardStyle,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}>
        {children}
      </Pressable>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

export function KeyBadge({
  value,
  muted = false,
  label,
  onPress,
}: {
  value: string;
  muted?: boolean;
  label?: string;
  onPress?: () => void;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const content = (
    <View
      style={[
        styles.keyBadge,
        {
          borderRadius: radii.sm,
          backgroundColor: muted ? colors.surfaceMuted : colors.accentSoft,
          paddingHorizontal: spacing.sm,
          paddingVertical: 4,
          borderColor: muted ? colors.border : colors.borderStrong,
          borderWidth: 1,
          gap: 4,
        },
      ]}>
      {label ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      ) : null}
      <Text
        style={[
          typography.bodyStrong,
          { color: muted ? colors.textMuted : colors.accent, fontVariant: ['tabular-nums'] },
        ]}>
        {value}
      </Text>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {content}
    </Pressable>
  ) : (
    content
  );
}

export function SectionLabel({ children, right }: PropsWithChildren<{ right?: ReactNode }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={[styles.sectionLabelRow, { marginBottom: spacing.sm }]}>
      <Text style={[typography.caption, { color: colors.textMuted, textTransform: 'uppercase' }]}>
        {children}
      </Text>
      {right}
    </View>
  );
}

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string | null;
};

export function TextField({ label, error, style, multiline, onFocus, onBlur, ...props }: TextFieldProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.smallStrong, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textSubtle}
        selectionColor={colors.primary}
        multiline={multiline}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          typography.body,
          {
            color: colors.text,
            backgroundColor: colors.input,
            borderColor: error ? colors.danger : focused ? colors.primary : colors.borderStrong,
            borderWidth: 1,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            minHeight: multiline ? 88 : 48,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text style={[typography.small, { color: colors.danger }]}>{error}</Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  body,
  icon = 'musical-notes-outline',
  action,
}: {
  title: string;
  body: string;
  icon?: keyof typeof Ionicons.glyphMap;
  action?: ReactNode;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={[styles.emptyState, { padding: spacing.xl, gap: spacing.md }]}>
      <View
        style={[
          styles.emptyIcon,
          { backgroundColor: colors.accentSoft, borderRadius: 999 },
        ]}>
        <Ionicons name={icon} size={26} color={colors.accent} />
      </View>
      <Text style={[typography.heading, { color: colors.text, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text
        style={[
          typography.small,
          { color: colors.textMuted, textAlign: 'center', maxWidth: 340 },
        ]}>
        {body}
      </Text>
      {action}
    </View>
  );
}

export function InlineNotice({
  children,
  tone = 'info',
  icon,
}: PropsWithChildren<{ tone?: 'info' | 'warning' | 'danger'; icon?: keyof typeof Ionicons.glyphMap }>) {
  const { colors, radii, spacing, typography } = useTheme();
  const bg =
    tone === 'danger'
      ? colors.dangerSurface
      : tone === 'warning'
        ? colors.warningSurface
        : colors.surfaceMuted;
  const fg =
    tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.textMuted;
  return (
    <View
      style={[
        styles.notice,
        { backgroundColor: bg, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
      ]}>
      {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[typography.small, { color: fg, flex: 1 }]}>{children}</Text>
    </View>
  );
}

export function KeyPickerSheet({
  visible,
  title,
  selected,
  allowClear,
  clearLabel = 'Unassigned',
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  selected: KeyName | null;
  allowClear?: boolean;
  clearLabel?: string;
  onSelect: (key: KeyName | null) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const rows = useMemo(() => {
    const keys = [...SHARP_KEYS];
    const chunks: KeyName[][] = [];
    for (let index = 0; index < keys.length; index += 4) {
      chunks.push(keys.slice(index, index + 4));
    }
    return chunks;
  }, []);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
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
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm,
            },
          ]}>
          <View style={styles.sheetHeader}>
            <Text style={[typography.heading, { color: colors.text, flex: 1 }]}>{title}</Text>
            <IconButton name="close" accessibilityLabel="Close" onPress={onClose} />
          </View>
          {rows.map((chunk) => (
            <View key={chunk.join('-')} style={[styles.keyRow, { gap: spacing.sm }]}>
              {chunk.map((key) => {
                const active = selected === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onSelect(key);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.keyChoice,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : pressed
                            ? colors.surfaceMuted
                            : colors.surfaceMuted,
                        borderColor: active ? colors.primary : colors.border,
                        borderRadius: radii.md,
                        paddingVertical: spacing.md,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.bodyStrong,
                        {
                          color: active ? colors.onPrimary : colors.text,
                          fontVariant: ['tabular-nums'],
                        },
                      ]}>
                      {key}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {allowClear ? (
            <Pressable
              onPress={() => {
                onSelect(null);
                onClose();
              }}
              style={({ pressed }) => [
                styles.clearChoice,
                {
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                  padding: spacing.md,
                  marginTop: spacing.sm,
                },
              ]}>
              <Ionicons name="remove-circle-outline" size={18} color={colors.textMuted} />
              <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                {clearLabel}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onCancel}>
        <Pressable
          onPress={() => undefined}
          style={[
            styles.dialog,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              padding: spacing.xl,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
              gap: spacing.md,
            },
          ]}>
          <Text style={[typography.heading, { color: colors.text }]}>{title}</Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>{message}</Text>
          <View style={[styles.dialogActions, { gap: spacing.sm, marginTop: spacing.sm }]}>
            <SecondaryButton label="Cancel" onPress={onCancel} style={{ flex: 1 }} />
            <Pressable
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.primaryButton,
                {
                  flex: 1,
                  backgroundColor: destructive ? colors.danger : colors.primary,
                  opacity: pressed ? 0.85 : 1,
                  borderRadius: radii.md,
                  minHeight: 48,
                  paddingHorizontal: spacing.md,
                },
              ]}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[
                  typography.bodyStrong,
                  { color: destructive ? colors.onDanger : colors.onPrimary },
                ]}>
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ModalFormShell({
  visible,
  title,
  onClose,
  children,
  footer,
  placement = 'bottom',
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  placement?: 'bottom' | 'center';
}>) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const centered = placement === 'center';
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <View
          style={[
            centered ? styles.backdropCenter : styles.backdrop,
            { flex: 1, backgroundColor: colors.overlay },
          ]}>
          <Pressable
            accessibilityLabel="Close dialog"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.modalPanel,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: centered ? radii.xl : undefined,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                borderBottomWidth: centered ? 1 : 0,
                maxWidth: centered ? 560 : 680,
                zIndex: 1,
                elevation: 2,
                padding: spacing.lg,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}>
            <View style={styles.sheetHeader}>
              <Text style={[typography.heading, { color: colors.text, flex: 1 }]}>{title}</Text>
              <IconButton name="close" accessibilityLabel="Close" onPress={onClose} />
            </View>
            <ScrollView
              style={{ maxHeight: 560, flexShrink: 1 }}
              contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.sm }}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled>
              {children}
            </ScrollView>
            {footer}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ScreenScroll({ children, contentContainerStyle }: PropsWithChildren<{ contentContainerStyle?: StyleProp<ViewStyle> }>) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={[
        { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg },
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  keyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  emptyIcon: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropCenter: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderTopWidth: 1,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  keyRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  keyChoice: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
  },
  clearChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
  },
  dialog: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  dialogActions: {
    flexDirection: 'row',
  },
  modalPanel: {
    maxHeight: '86%',
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    borderWidth: 1,
    borderBottomWidth: 0,
  },
});
