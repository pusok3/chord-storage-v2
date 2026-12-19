import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const { colors, radii } = useTheme();
  const { appMode } = useApp();
  const showMusicianTabs = appMode !== 'singer';
  const insets = useSafeAreaInsets();
  const barHeight = 58 + insets.bottom;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarShowLabel: false,
        tabBarStyle: {
          height: barHeight,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
          backgroundColor: colors.background,
          borderTopWidth: 0,
        },
        tabBarItemStyle: {
          paddingVertical: 0,
        },
        tabBarButton: (props) => {
          const selected = props['aria-selected'] === true;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={props['aria-label']}
              accessibilityState={{ selected }}
              onPress={props.onPress}
              onLongPress={props.onLongPress}
              testID={props.testID}
              android_ripple={{ color: 'transparent' }}
              style={({ pressed }) => [
                {
                  flex: 1,
                  marginHorizontal: 3,
                  marginVertical: 4,
                  borderRadius: radii.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    selected || pressed ? colors.accentSoft : 'transparent',
                },
              ]}>
              {props.children}
            </Pressable>
          );
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Lineups',
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'church' : 'church-outline'}
              size={size + 1}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'albums' : 'albums-outline'}
              size={size}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="singers"
        options={{
          title: 'Singers',
          href: showMusicianTabs ? undefined : null,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'people' : 'people-outline'}
              size={size}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tuner"
        options={{
          title: 'Tuner',
          href: showMusicianTabs ? undefined : null,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'mic' : 'mic-outline'}
              size={size}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'options' : 'options-outline'}
              size={size}
              color={color as string}
            />
          ),
        }}
      />
    </Tabs>
  );
}
