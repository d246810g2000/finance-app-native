import { StyleSheet, View, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<string, { focused: IoniconsName; default: IoniconsName }> = {
  index: { focused: 'card', default: 'card-outline' },
  budget: { focused: 'cash', default: 'cash-outline' },
  health: { focused: 'heart', default: 'heart-outline' },
  project: { focused: 'folder', default: 'folder-outline' },
  travel: { focused: 'airplane', default: 'airplane-outline' },
  investment: { focused: 'trending-up', default: 'trending-up-outline' },
};

export default function TabBarIcon({
  routeName,
  focused,
  color,
}: {
  routeName: string;
  focused: boolean;
  color: ColorValue;
}) {
  const { colors } = useAppTheme();
  const iconSet = TAB_ICONS[routeName];
  if (!iconSet) return null;
  const iconName = focused ? iconSet.focused : iconSet.default;

  return (
    <View
      style={[
        styles.wrap,
        focused && {
          backgroundColor: colors.primaryContainer,
          ...withContinuousRadius(RADIUS.full),
        },
      ]}
    >
      <Ionicons name={iconName} size={22} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    minWidth: 56,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
