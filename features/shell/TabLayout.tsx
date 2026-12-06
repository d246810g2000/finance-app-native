import { Tabs } from 'expo-router';
import { StyleSheet, Platform } from 'react-native';
import { Suspense, lazy, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SCREEN_EDGE_MIN } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import HamburgerMenu from '../../components/layout/HamburgerMenu';
import HeaderMenuButton from '../../components/layout/HeaderMenuButton';
import TabBarIcon from '../../components/layout/TabBarIcon';
import { SearchFilters } from '../../context/FinanceContext';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { useRouter } from 'expo-router';
import { hapticSelection } from '../../utils/haptics';

const SearchModal = lazy(() =>
  import('../search').then((m) => ({ default: m.SearchModal })),
);
const ReconciliationModal = lazy(() =>
  import('../reconciliation').then((m) => ({ default: m.ReconciliationModal })),
);

/** Tab 殼：chrome、漢堡選單、跨 feature 模態；路由檔只 re-export。 */
export default function TabLayout() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors } = useAppTheme();
    const { menuVisible, setMenuVisible, searchModalVisible, setSearchModalVisible, setSearchFilters, reconcilingCard, closeReconciliation } = useFinanceUI();
    const edgeH = Math.max(insets.left, insets.right, SCREEN_EDGE_MIN);
    const styles = useMemo(() => createStyles(colors, insets.bottom, edgeH), [colors, insets.bottom, edgeH]);

    const handleApplySearch = (filters: SearchFilters) => {
        setSearchFilters(filters);
        router.push('/records');
        setSearchModalVisible(false);
    };

    return (
        <>
            <Tabs
                initialRouteName="index"
                screenListeners={{
                    tabPress: () => {
                        hapticSelection();
                    },
                }}
                screenOptions={({ route }) => ({
                    freezeOnBlur: true,
                    lazy: route.name !== 'index',
                    tabBarIcon: ({ focused, color }) => (
                        <TabBarIcon routeName={route.name} focused={focused} color={color} />
                    ),
                    tabBarActiveTintColor: colors.primary as string,
                    tabBarInactiveTintColor: colors.tabInactive as string,
                    tabBarLabelStyle: styles.tabLabel,
                    tabBarStyle: styles.tabBar,
                    sceneContainerStyle: styles.sceneContainer,
                    headerStyle: styles.header,
                    headerTitleStyle: styles.headerTitle,
                    headerTintColor: colors.onSurface as string,
                    headerLeftContainerStyle: styles.headerLeftContainer,
                    headerRightContainerStyle: styles.headerRightContainer,
                    headerShadowVisible: false,
                    headerLeft: () => (
                        <HeaderMenuButton onPress={() => setMenuVisible(true)} />
                    ),
                })}
            >
                <Tabs.Screen
                    name="assistant"
                    options={{
                        title: 'AI 財務助手',
                        href: null,
                    }}
                />
                <Tabs.Screen
                    name="upload"
                    options={{
                        title: '資料管理',
                        href: null,
                    }}
                />
                <Tabs.Screen
                    name="merchant"
                    options={{
                        title: '商家消費',
                        href: null,
                    }}
                />
                <Tabs.Screen
                    name="records"
                    options={{
                        title: '記錄',
                        href: null,
                    }}
                />
                <Tabs.Screen
                    name="index"
                    options={{ title: '資產' }}
                />
                <Tabs.Screen
                    name="budget"
                    options={{ title: '預算' }}
                />
                <Tabs.Screen
                    name="health"
                    options={{ title: '健檢' }}
                />
                <Tabs.Screen
                    name="project"
                    options={{ title: '專案' }}
                />
                <Tabs.Screen
                    name="travel"
                    options={{ title: '旅遊' }}
                />
                <Tabs.Screen
                    name="investment"
                    options={{ title: '投資' }}
                />
            </Tabs>
            <HamburgerMenu visible={menuVisible} onClose={() => setMenuVisible(false)} />
            {searchModalVisible ? (
                <Suspense fallback={null}>
                    <SearchModal
                        visible
                        onClose={() => setSearchModalVisible(false)}
                        onApply={handleApplySearch}
                    />
                </Suspense>
            ) : null}
            {reconcilingCard ? (
                <Suspense fallback={null}>
                    <ReconciliationModal
                        visible
                        cardName={reconcilingCard}
                        onClose={closeReconciliation}
                    />
                </Suspense>
            ) : null}
        </>
    );
}

const createStyles = (
    colors: ReturnType<typeof useAppTheme>['colors'],
    bottomInset: number,
    edgeH: number,
) => StyleSheet.create({
    sceneContainer: {
        flex: 1,
        backgroundColor: colors.surface,
        paddingHorizontal: edgeH,
    },
    tabBar: {
        backgroundColor: colors.surfaceContainer,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.outlineVariant,
        height: 68 + bottomInset,
        paddingTop: 4,
        paddingBottom: Math.max(bottomInset, 12),
        paddingHorizontal: edgeH,
        elevation: 0,
    },
    tabLabel: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
        ...Platform.select({
            android: { includeFontPadding: false },
            default: {},
        }),
    },
    header: {
        backgroundColor: colors.surfaceContainer,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.outlineVariant,
        elevation: 0,
        shadowOpacity: 0,
    },
    headerTitle: {
        color: colors.onSurface,
        fontWeight: '700',
        fontSize: 18,
        letterSpacing: 0,
        ...Platform.select({
            android: { includeFontPadding: false },
            default: { letterSpacing: -0.3 },
        }),
    },
    headerLeftContainer: {
        paddingLeft: edgeH,
    },
    headerRightContainer: {
        paddingRight: edgeH,
    },
});
