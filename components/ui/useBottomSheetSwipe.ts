import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 850;

interface BottomSheetSwipeOptions {
    /** 禁用列表內容區域的下滑手勢（僅頂部 Header / HandleBar 允許下滑關閉），適用於包含 Swipeable 列表的 Modal */
    disableSheetSwipe?: boolean;
}

function useDismissActions(
    translateY: SharedValue<number>,
    onCloseRef: React.MutableRefObject<() => void>,
    screenHeightRef: React.MutableRefObject<number>,
) {
    const close = useCallback(() => {
        onCloseRef.current();
    }, [onCloseRef]);

    const dismissSheet = useCallback(() => {
        translateY.value = withTiming(screenHeightRef.current, { duration: 220 }, (finished) => {
            if (finished) {
                // 維持在螢幕外關閉，避免重置 translateY 造成彈窗閃回原位
                runOnJS(close)();
            }
        });
    }, [close, screenHeightRef, translateY]);

    const snapBack = useCallback(() => {
        translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
    }, [translateY]);

    return { dismissSheet, snapBack };
}

/**
 * 底部彈窗下滑關閉手勢（RNGH + Reanimated）。
 * - headerGesture：套在 handle + 標題列，隨時可下滑關閉
 * - sheetGesture：套在外層 sheet；列表捲到頂部時也可下滑關閉
 *
 * 請搭配 BottomSheetGestureWrapper，且 Modal 內需有 GestureHandlerRootView（ModalBackdrop 已內建）。
 */
export function useBottomSheetSwipe(
    onClose: () => void,
    visible: boolean,
    options: BottomSheetSwipeOptions = {},
) {
    const translateY = useSharedValue(0);
    const isAtTop = useSharedValue(true);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    const { height: windowHeight } = useWindowDimensions();
    const screenHeightRef = useRef(windowHeight);
    screenHeightRef.current = windowHeight;

    const disableSheetSwipe = !!options.disableSheetSwipe;
    const { dismissSheet, snapBack } = useDismissActions(translateY, onCloseRef, screenHeightRef);

    useEffect(() => {
        if (visible) {
            isAtTop.value = true;
            // 自訂進場：從底部滑入，避免與 Modal animationType 衝突
            translateY.value = screenHeightRef.current;
            translateY.value = withTiming(0, { duration: 280 });
        }
    }, [visible, isAtTop, translateY]);

    const headerGesture = useMemo(() => Gesture.Pan()
        .activeOffsetY([-1e5, 12])
        .failOffsetX([-24, 24])
        .onUpdate((e) => {
            'worklet';
            if (e.translationY > 0) {
                translateY.value = e.translationY;
            }
        })
        .onEnd((e) => {
            'worklet';
            if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
                runOnJS(dismissSheet)();
            } else {
                runOnJS(snapBack)();
            }
        }),
    [dismissSheet, snapBack, translateY]);

    const sheetGesture = useMemo(() => {
        // Only activate on downward pull. activeOffsetY([12, 500]) was wrong: the first
        // value is the *upward* threshold, so ty < 12 (including finger-up scroll) activated
        // the sheet pan and stole scrolling from the list.
        return Gesture.Pan()
            .activeOffsetY([-1e5, 12])
            .failOffsetY([-10, 1e5])
            .failOffsetX([-18, 18])
            .onUpdate((e) => {
                'worklet';
                if (isAtTop.value && e.translationY > 0) {
                    translateY.value = e.translationY;
                }
            })
            .onEnd((e) => {
                'worklet';
                if (!isAtTop.value) {
                    runOnJS(snapBack)();
                    return;
                }
                if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
                    runOnJS(dismissSheet)();
                } else {
                    runOnJS(snapBack)();
                }
            });
    }, [dismissSheet, isAtTop, snapBack, translateY]);

    const sheetAnimatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    // 只記錄「是否在頂部」的布林狀態：捲動時不每 frame 寫入 shared value，
    // 只有跨越門檻時才同步一次（仍走 JS→UI，但頻率從 ~60/s 降到近 0）。
    const handleScroll = useCallback((event: { nativeEvent: { contentOffset: { y: number } } }) => {
        const nextIsAtTop = event.nativeEvent.contentOffset.y <= 2;
        if (isAtTop.value !== nextIsAtTop) {
            isAtTop.value = nextIsAtTop;
        }
    }, [isAtTop]);

    return {
        headerGesture,
        sheetGesture,
        sheetAnimatedStyle,
        handleScroll,
        scrollEventThrottle: 16 as const,
        disableSheetSwipe,
    };
}

/** 底部彈窗手勢控制器（供 Modal 內容元件宣告 props 型別）。 */
export type BottomSheetSwipe = ReturnType<typeof useBottomSheetSwipe>;
