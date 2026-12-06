import React, { Suspense, lazy, useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, useWindowDimensions, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Reanimated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';
import { RADIUS, SCREEN_EDGE_MIN, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { useFinanceUI, type PageAction } from '../../../context/FinanceUIContext';
import { useFinanceRecords, useFinanceSettings } from '../../../context/FinanceContext';
import { SettingsModal } from '../../settings';
import { AccountMappingModal } from '../../account';
import { MOTION_DURATION } from '../../../components/ui/motion';

const CreditCardManagementModal = lazy(() =>
  import('../../reconciliation').then((m) => ({ default: m.CreditCardManagementModal })),
);

const MENU_MAX_WIDTH = 320;

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

interface MenuRowProps {
    icon: IoniconsName;
    label: string;
    subtitle?: string;
    iconColor: ColorValue;
    iconBg: ColorValue;
    onPress: () => void;
    colors: ReturnType<typeof useAppTheme>['colors'];
    styles: ReturnType<typeof createStyles>;
    showDivider?: boolean;
}

function MenuRow({ icon, label, subtitle, iconColor, iconBg, onPress, colors, styles, showDivider }: MenuRowProps) {
    return (
        <>
            <Pressable
                onPress={onPress}
                android_ripple={{ color: colors.statePressed }}
                style={({ pressed }) => [styles.menuItemPressable, pressed && styles.menuItemPressed]}
                accessibilityRole="button"
                accessibilityLabel={label}
            >
                <View style={styles.menuItemRow}>
                    <View style={[styles.menuIconCircle, { backgroundColor: iconBg }]}>
                        <Ionicons name={icon} size={20} color={iconColor} />
                    </View>
                    <View style={styles.menuLabelWrap}>
                        <Text style={styles.menuText} numberOfLines={1}>{label}</Text>
                        {subtitle ? (
                            <Text style={styles.menuSubtext} numberOfLines={1}>{subtitle}</Text>
                        ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} style={styles.menuChevron} />
                </View>
            </Pressable>
            {showDivider ? <View style={styles.itemDivider} /> : null}
        </>
    );
}

interface HamburgerMenuProps {
    visible: boolean;
    onClose: () => void;
}

export default function HamburgerMenu({ visible, onClose }: HamburgerMenuProps) {
    const router = useRouter();
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { setSearchModalVisible, menuVisible: propVisible, setMenuVisible, requestPageAction } = useFinanceUI();
    const { records } = useFinanceRecords();
    const { customMappings, saveCustomMappings } = useFinanceSettings();

    const actualVisible = visible !== undefined ? visible : propVisible;
    const actualOnClose = onClose || (() => setMenuVisible(false));

    const { width: windowWidth } = useWindowDimensions();
    const menuWidth = Math.min(windowWidth * 0.8, MENU_MAX_WIDTH);
    const styles = useMemo(() => createStyles(colors, menuWidth), [colors, menuWidth]);
    const edgeH = Math.max(insets.left, SCREEN_EDGE_MIN);

    const slideX = useSharedValue(-menuWidth);
    const backdropOpacity = useSharedValue(0);
    const shouldOpenSettingsAfterClose = useRef(false);
    const shouldOpenCreditCardsAfterClose = useRef(false);
    const shouldOpenMappingAfterClose = useRef(false);
    const pendingPageAction = useRef<{ path: string; action: PageAction } | null>(null);
    const requestPageActionRef = useRef(requestPageAction);
    const routerRef = useRef(router);
    requestPageActionRef.current = requestPageAction;
    routerRef.current = router;
    const [hasOpenedOnce, setHasOpenedOnce] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isSettingsVisible, setIsSettingsVisible] = useState(false);
    const [isCreditCardSettingsVisible, setIsCreditCardSettingsVisible] = useState(false);
    const [isMappingVisible, setIsMappingVisible] = useState(false);

    const mappingAccounts = useMemo(() => {
        if (!isMappingVisible) return [];
        const names = new Set<string>();
        Object.keys(customMappings).forEach((account) => names.add(account));
        records.forEach((record) => {
            if (record['收款(轉入)']) names.add(record['收款(轉入)'].trim());
            if (record['付款(轉出)']) names.add(record['付款(轉出)'].trim());
        });
        names.delete('代付');
        names.delete('轉帳');
        names.delete('');
        return Array.from(names).sort();
    }, [isMappingVisible, customMappings, records]);

    const handleAnimationEnd = useCallback(() => {
        setIsAnimating(false);
        if (shouldOpenSettingsAfterClose.current) {
            shouldOpenSettingsAfterClose.current = false;
            setIsSettingsVisible(true);
        } else if (shouldOpenCreditCardsAfterClose.current) {
            shouldOpenCreditCardsAfterClose.current = false;
            setIsCreditCardSettingsVisible(true);
        } else if (shouldOpenMappingAfterClose.current) {
            shouldOpenMappingAfterClose.current = false;
            setIsMappingVisible(true);
        } else if (pendingPageAction.current) {
            const next = pendingPageAction.current;
            pendingPageAction.current = null;
            requestPageActionRef.current(next.action);
            routerRef.current.push(next.path as never);
        }
    }, []);

    const drawerStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: slideX.value }],
    }));

    const backdropStyle = useAnimatedStyle(() => ({
        opacity: backdropOpacity.value,
    }));

    useEffect(() => {
        if (actualVisible) {
            setIsAnimating(true);
            setHasOpenedOnce(true);
            // Let React commit the drawer and Android create the modal window
            // before the first animation frame, so mount work never competes
            // with the entrance animation.
            const raf = requestAnimationFrame(() => {
                slideX.value = withTiming(0, { duration: MOTION_DURATION.normal });
                backdropOpacity.value = withTiming(1, { duration: MOTION_DURATION.normal });
                setTimeout(() => setIsAnimating(false), MOTION_DURATION.normal + 50);
            });
            return () => cancelAnimationFrame(raf);
        } else {
            if (!hasOpenedOnce) return;
            setIsAnimating(true);
            slideX.value = withTiming(-menuWidth, { duration: MOTION_DURATION.fast }, (finished) => {
                if (finished) runOnJS(handleAnimationEnd)();
            });
            backdropOpacity.value = withTiming(0, { duration: MOTION_DURATION.fast });
        }
    }, [actualVisible, hasOpenedOnce, handleAnimationEnd, slideX, backdropOpacity]);

    // Keep the tree mounted after the first open so subsequent opens skip the
    // cold-mount cost that used to collide with the slide-in animation.
    if (!hasOpenedOnce && !isAnimating) return null;

    const navigateTo = (path: string) => {
        actualOnClose();
        requestAnimationFrame(() => {
            router.push(path as any);
        });
    };

    const openSettings = () => {
        // A native Modal cannot reliably present another Modal while its close
        // animation is still running. Wait for the drawer animation callback.
        shouldOpenSettingsAfterClose.current = true;
        actualOnClose();
    };

    const openCreditCardSettings = () => {
        shouldOpenCreditCardsAfterClose.current = true;
        actualOnClose();
    };

    const openAccountMapping = () => {
        shouldOpenMappingAfterClose.current = true;
        actualOnClose();
    };

    const openPageAction = (path: string, action: PageAction) => {
        pendingPageAction.current = { path, action };
        actualOnClose();
    };

    const openSearch = () => {
        actualOnClose();
        requestAnimationFrame(() => {
            setSearchModalVisible(true);
        });
    };

    return (
        <>
            <Modal
                transparent
                visible={actualVisible || isAnimating}
                onRequestClose={actualOnClose}
                animationType="none"
                statusBarTranslucent
            >
                <View style={styles.overlay}>
                    <Reanimated.View style={[styles.backdrop, backdropStyle]}>
                        <Pressable
                            style={StyleSheet.absoluteFill}
                            onPress={actualOnClose}
                            accessibilityRole="button"
                            accessibilityLabel="關閉選單"
                        />
                    </Reanimated.View>

                    <Reanimated.View style={[styles.drawerShell, drawerStyle]}>
                        <View
                            style={[
                                styles.drawerBody,
                                {
                                    paddingTop: insets.top + 8,
                                    paddingBottom: insets.bottom + 12,
                                    paddingHorizontal: edgeH,
                                },
                            ]}
                        >
                            <View style={styles.header}>
                                <View>
                                    <Text style={styles.headerTitle}>更多</Text>
                                    <Text style={styles.headerSubtitle}>工具與設定</Text>
                                </View>
                                <Pressable
                                    onPress={actualOnClose}
                                    hitSlop={12}
                                    style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
                                    accessibilityRole="button"
                                    accessibilityLabel="關閉選單"
                                >
                                    <Ionicons name="close" size={20} color={colors.textSecondary} />
                                </Pressable>
                            </View>

                            <ScrollView
                                style={styles.menuScroll}
                                contentContainerStyle={styles.menuScrollContent}
                                showsVerticalScrollIndicator={false}
                                bounces
                                keyboardShouldPersistTaps="handled"
                            >
                            <Text style={styles.sectionLabel}>工具</Text>
                            <View style={styles.menuCard}>
                                <MenuRow
                                    icon="sparkles-outline"
                                    label="AI 財務助手"
                                    subtitle="用白話解讀收支、預算與投資"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => navigateTo('/assistant')}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="search"
                                    label="搜尋交易"
                                    subtitle="關鍵字、類別、帳戶"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={openSearch}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="storefront-outline"
                                    label="商家消費"
                                    subtitle="排行榜與發票品項"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => navigateTo('/merchant')}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="list-outline"
                                    label="交易記錄"
                                    subtitle="較少使用；日常請看 AndroMoney"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => navigateTo('/records')}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="swap-vertical-outline"
                                    label="資料管理"
                                    subtitle="匯入／匯出 AndroMoney CSV"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => navigateTo('/upload')}
                                    colors={colors}
                                    styles={styles}
                                />
                            </View>

                            <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>設定</Text>
                            <View style={styles.menuCard}>
                                <MenuRow
                                    icon="eye-off-outline"
                                    label="帳戶顯示"
                                    subtitle="隱藏不列入資產的帳戶"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => openPageAction('/', 'account-settings')}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="git-branch-outline"
                                    label="帳戶分類對照"
                                    subtitle="個人／共享與帳戶類別"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={openAccountMapping}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="folder-open-outline"
                                    label="專案與分帳"
                                    subtitle="時間軸、納入預算與分帳專案"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={() => openPageAction('/project', 'project-settings')}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="card-outline"
                                    label="信用卡對帳"
                                    subtitle="結帳日、帳單群組與對帳"
                                    iconColor={colors.primary}
                                    iconBg={colors.primaryContainer}
                                    onPress={openCreditCardSettings}
                                    colors={colors}
                                    styles={styles}
                                    showDivider
                                />
                                <MenuRow
                                    icon="contrast-outline"
                                    label="外觀與通知"
                                    subtitle="主題與預算常駐通知"
                                    iconColor={colors.green}
                                    iconBg={colors.greenLight}
                                    onPress={openSettings}
                                    colors={colors}
                                    styles={styles}
                                />
                            </View>

                            <View style={styles.footer}>
                                <Text style={styles.footerText}>個人財務管理</Text>
                            </View>
                            </ScrollView>
                        </View>
                    </Reanimated.View>
                </View>
            </Modal>

            {isSettingsVisible ? (
                <SettingsModal
                    visible={isSettingsVisible}
                    onClose={() => setIsSettingsVisible(false)}
                />
            ) : null}
            {isCreditCardSettingsVisible ? (
                <Suspense fallback={null}>
                    <CreditCardManagementModal
                        visible
                        onClose={() => setIsCreditCardSettingsVisible(false)}
                    />
                </Suspense>
            ) : null}
            {isMappingVisible ? (
                <AccountMappingModal
                    visible
                    onClose={() => setIsMappingVisible(false)}
                    unmappedAccounts={mappingAccounts}
                    onSave={saveCustomMappings}
                    existingMappings={customMappings}
                />
            ) : null}
        </>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors'], menuWidth: number) =>
    StyleSheet.create({
        overlay: {
            flex: 1,
        },
        backdrop: {
            ...StyleSheet.absoluteFill,
            backgroundColor: colors.scrim,
        },
        drawerShell: {
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: menuWidth,
            elevation: 8,
        },
        drawerBody: {
            flex: 1,
            width: menuWidth,
            backgroundColor: colors.surface,
        },
        menuScroll: {
            flex: 1,
        },
        menuScrollContent: {
            paddingBottom: 8,
        },
        header: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: 20,
            gap: 12,
        },
        headerTitle: {
            fontSize: 24,
            fontWeight: '800',
            color: colors.onSurface,
            letterSpacing: -0.4,
            includeFontPadding: false,
        },
        headerSubtitle: {
            fontSize: 13,
            color: colors.onSurfaceVariant,
            marginTop: 4,
            includeFontPadding: false,
        },
        closeBtn: {
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
            ...withContinuousRadius(RADIUS.full),
            backgroundColor: colors.surfaceVariant,
        },
        closeBtnPressed: {
            opacity: 0.85,
        },
        sectionLabel: {
            fontSize: 12,
            fontWeight: '800',
            color: colors.onSurfaceVariant,
            letterSpacing: 0.4,
            marginBottom: 10,
            marginLeft: 2,
            includeFontPadding: false,
        },
        sectionLabelSpaced: {
            marginTop: 20,
        },
        menuCard: {
            backgroundColor: colors.surfaceContainer,
            borderRadius: RADIUS.md,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            overflow: 'hidden',
        },
        menuItemPressable: {
            width: '100%',
            minHeight: 56,
        },
        menuItemPressed: {
            backgroundColor: colors.surfaceVariant,
        },
        menuItemRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 12,
            paddingHorizontal: 14,
            width: '100%',
            minHeight: 56,
        },
        menuIconCircle: {
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
        },
        menuLabelWrap: {
            flex: 1,
            minWidth: 0,
            marginLeft: 12,
            marginRight: 8,
            justifyContent: 'center',
            gap: 2,
        },
        menuText: {
            fontSize: 15,
            fontWeight: '700',
            color: colors.onSurface,
            includeFontPadding: false,
        },
        menuSubtext: {
            fontSize: 12,
            color: colors.onSurfaceVariant,
            lineHeight: 16,
            includeFontPadding: false,
        },
        menuChevron: {
            flexShrink: 0,
        },
        itemDivider: {
            height: StyleSheet.hairlineWidth,
            backgroundColor: colors.outlineVariant,
            marginLeft: 66,
        },
        footer: {
            marginTop: 28,
            paddingHorizontal: 2,
        },
        footerText: {
            fontSize: 12,
            color: colors.onSurfaceVariant,
            includeFontPadding: false,
        },
    });
