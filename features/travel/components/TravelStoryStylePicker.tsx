import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    Alert,
    ActivityIndicator,
    Modal,
    useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { LinearGradient } from 'expo-linear-gradient';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TravelProject } from '../../../services/travel/travelAggregate';
import TravelStoryCard from './TravelStoryCard';
import {
    STORY_CAPTURE_WIDTH,
    STORY_CAPTURE_HEIGHT,
    STORY_STYLE_OPTIONS,
    type StoryStyleId,
} from './travelStoryTheme';

export function useTravelStoryShare() {
    const storyRef = useRef<View>(null);
    const [savingStory, setSavingStory] = useState(false);
    const [stylePickerVisible, setStylePickerVisible] = useState(false);
    const [storyModalVisible, setStoryModalVisible] = useState(false);
    const [storyStyleId, setStoryStyleId] = useState<StoryStyleId>('soft');

    const openStylePicker = useCallback(() => {
        if (savingStory) return;
        setStylePickerVisible(true);
    }, [savingStory]);

    const handleSaveStory = useCallback(async (styleId: StoryStyleId) => {
        if (savingStory) return;
        setStylePickerVisible(false);
        setStoryStyleId(styleId);
        setSavingStory(true);
        setStoryModalVisible(true);
        try {
            await new Promise((r) => setTimeout(r, 360));
            if (!(await Sharing.isAvailableAsync())) {
                Alert.alert('無法分享', '此裝置不支援分享功能');
                return;
            }
            const uri = await captureRef(storyRef, {
                format: 'png',
                quality: 1,
                result: 'tmpfile',
                width: STORY_CAPTURE_WIDTH,
                height: STORY_CAPTURE_HEIGHT,
            });
            setStoryModalVisible(false);
            await new Promise((r) => setTimeout(r, 120));
            await Sharing.shareAsync(uri, {
                mimeType: 'image/png',
                dialogTitle: '分享旅行總結',
            });
        } catch (e) {
            console.error('Save travel story failed', e);
            Alert.alert('儲存失敗', '無法產生分享圖片，請稍後再試');
        } finally {
            setStoryModalVisible(false);
            setSavingStory(false);
        }
    }, [savingStory]);

    const selectedStyleName =
        STORY_STYLE_OPTIONS.find((o) => o.id === storyStyleId)?.name ?? '柔光回顧';

    return {
        storyRef,
        savingStory,
        stylePickerVisible,
        setStylePickerVisible,
        storyModalVisible,
        storyStyleId,
        setStoryStyleId,
        openStylePicker,
        handleSaveStory,
        selectedStyleName,
    };
}

export type TravelStoryShareState = ReturnType<typeof useTravelStoryShare>;

interface TravelStoryStylePickerModalsProps {
    project: TravelProject;
    tripName: string;
    bottomInset: number;
    share: TravelStoryShareState;
}

export default function TravelStoryStylePicker({ project, tripName, bottomInset, share }: TravelStoryStylePickerModalsProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { width: windowWidth } = useWindowDimensions();
    const styleCardWidth = useMemo(() => {
        const sheetPad = 20;
        const gap = 12;
        return Math.floor((windowWidth - sheetPad * 2 - gap) / 2);
    }, [windowWidth]);

    const {
        storyRef,
        savingStory,
        stylePickerVisible,
        setStylePickerVisible,
        storyModalVisible,
        storyStyleId,
        setStoryStyleId,
        handleSaveStory,
        selectedStyleName,
    } = share;

    return (
        <>
            <Modal
                visible={stylePickerVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setStylePickerVisible(false)}
            >
                <View style={styles.stylePickerBackdrop}>
                    <Pressable style={styles.stylePickerDismiss} onPress={() => setStylePickerVisible(false)} />
                    <View style={[styles.stylePickerSheet, { paddingBottom: Math.max(bottomInset, 12) + 12 }]}>
                        <View style={styles.stylePickerHandle} />
                        <Text style={styles.stylePickerTitle}>選擇分享風格</Text>
                        <Text style={styles.stylePickerSub}>共 4 種 · 選好後點下方按鈕產生</Text>

                        <View style={styles.styleGrid}>
                            {STORY_STYLE_OPTIONS.map((opt) => {
                                const selected = storyStyleId === opt.id;
                                const isDark = opt.id === 'midnight';
                                return (
                                    <Pressable
                                        key={opt.id}
                                        onPress={() => setStoryStyleId(opt.id)}
                                        style={[
                                            styles.styleCard,
                                            { width: styleCardWidth },
                                            selected ? styles.styleCardSelected : null,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        accessibilityLabel={opt.name}
                                    >
                                        {selected ? (
                                            <View style={styles.styleCheck}>
                                                <Ionicons name="checkmark" size={12} color={colors.textWhite} />
                                            </View>
                                        ) : null}
                                        <LinearGradient
                                            colors={[...opt.preview]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={styles.styleThumb}
                                        >
                                            <Text style={[styles.thumbEyebrow, isDark && styles.thumbTextLight]}>
                                                旅行總結
                                            </Text>
                                            <View style={[styles.thumbBar, isDark ? styles.thumbBarDark : null]} />
                                            <View style={styles.thumbChipRow}>
                                                <View style={[styles.thumbChip, isDark ? styles.thumbChipDark : null]} />
                                                <View style={[styles.thumbChip, isDark ? styles.thumbChipDark : null]} />
                                                <View style={[styles.thumbChip, isDark ? styles.thumbChipDark : null]} />
                                            </View>
                                        </LinearGradient>
                                        <Text style={[styles.styleCardName, selected && styles.styleCardNameSelected]}>
                                            {opt.name}
                                        </Text>
                                        <Text style={styles.styleCardDesc} numberOfLines={1}>{opt.desc}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.styleActions}>
                            <Pressable
                                onPress={() => handleSaveStory(storyStyleId)}
                                disabled={savingStory}
                                style={[
                                    styles.styleConfirmBtn,
                                    savingStory ? { opacity: 0.88 } : null,
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`使用${selectedStyleName}產生`}
                            >
                                {savingStory ? (
                                    <ActivityIndicator color={colors.onPrimary} />
                                ) : (
                                    <>
                                        <Ionicons name="share-outline" size={20} color={colors.onPrimary} />
                                        <Text style={styles.styleConfirmText} numberOfLines={1}>
                                            使用「{selectedStyleName}」產生
                                        </Text>
                                    </>
                                )}
                            </Pressable>

                            <Pressable
                                onPress={() => setStylePickerVisible(false)}
                                style={styles.stylePickerCancel}
                                accessibilityRole="button"
                                accessibilityLabel="取消"
                            >
                                <Text style={styles.stylePickerCancelText}>取消</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={storyModalVisible}
                transparent
                animationType="none"
                statusBarTranslucent
                onRequestClose={() => {}}
            >
                <View style={styles.storyModalRoot}>
                    <TravelStoryCard
                        ref={storyRef}
                        project={project}
                        tripName={tripName}
                        styleId={storyStyleId}
                    />
                </View>
            </Modal>
        </>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        storyModalRoot: {
            flex: 1,
            backgroundColor: colors.blackOverlay,
            alignItems: 'center',
            justifyContent: 'center',
        },
        stylePickerBackdrop: {
            flex: 1,
            backgroundColor: colors.blackOverlay,
            justifyContent: 'flex-end',
        },
        stylePickerDismiss: {
            flex: 1,
        },
        stylePickerSheet: {
            backgroundColor: colors.surfaceContainer,
            borderTopLeftRadius: RADIUS.xl,
            borderTopRightRadius: RADIUS.xl,
            paddingHorizontal: 20,
            paddingTop: 10,
            borderCurve: 'continuous',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            borderBottomWidth: 0,
        },
        stylePickerHandle: {
            alignSelf: 'center',
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.border,
            marginBottom: 14,
        },
        stylePickerTitle: {
            fontSize: 18,
            fontWeight: '800',
            color: colors.textPrimary,
            textAlign: 'center',
        },
        stylePickerSub: {
            fontSize: 13,
            fontWeight: '500',
            color: colors.textMuted,
            textAlign: 'center',
            marginTop: 4,
            marginBottom: 16,
        },
        styleGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            marginBottom: 8,
        },
        styleCard: {
            marginBottom: 12,
            backgroundColor: colors.surface,
            borderWidth: 2,
            borderColor: colors.outlineVariant,
            padding: 10,
            ...withContinuousRadius(RADIUS.lg),
            position: 'relative',
            overflow: 'hidden',
        },
        styleCardSelected: {
            borderColor: colors.primary,
            backgroundColor: colors.primaryContainer,
        },
        styleCheck: {
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 2,
            width: 22,
            height: 22,
            borderRadius: RADIUS.full,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
        },
        styleThumb: {
            width: '100%',
            height: 64,
            borderRadius: RADIUS.sm,
            overflow: 'hidden',
            marginBottom: 8,
            paddingHorizontal: 10,
            paddingTop: 10,
            justifyContent: 'flex-start',
        },
        thumbEyebrow: {
            fontSize: 9,
            fontWeight: '700',
            color: colors.primary,
            marginBottom: 6,
        },
        thumbBar: {
            height: 10,
            width: '70%',
            borderRadius: 3,
            backgroundColor: 'rgba(15,23,42,0.85)',
            marginBottom: 8,
        },
        thumbBarDark: {
            backgroundColor: 'rgba(248,250,252,0.9)',
        },
        thumbChipRow: {
            flexDirection: 'row',
        },
        thumbChip: {
            flex: 1,
            height: 12,
            borderRadius: 4,
            backgroundColor: 'rgba(255,255,255,0.75)',
            marginHorizontal: 2,
        },
        thumbChipDark: {
            backgroundColor: 'rgba(30,41,59,0.85)',
        },
        thumbTextLight: {
            color: '#F8FAFC',
        },
        styleCardName: {
            fontSize: 15,
            fontWeight: '800',
            color: colors.textPrimary,
        },
        styleCardNameSelected: {
            color: colors.primary,
        },
        styleCardDesc: {
            fontSize: 11,
            color: colors.textMuted,
            marginTop: 2,
        },
        styleActions: {
            marginTop: 4,
        },
        styleConfirmBtn: {
            width: '100%',
            minHeight: 52,
            paddingHorizontal: 16,
            backgroundColor: colors.primary,
            borderRadius: RADIUS.md,
            borderCurve: 'continuous',
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
        },
        styleConfirmText: {
            marginLeft: 8,
            flexShrink: 1,
            fontSize: 15,
            fontWeight: '800',
            color: colors.onPrimary,
        },
        stylePickerCancel: {
            alignItems: 'center',
            paddingVertical: 14,
            marginTop: 4,
        },
        stylePickerCancelText: {
            fontSize: 15,
            fontWeight: '700',
            color: colors.textSecondary,
        },
    });