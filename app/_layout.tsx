import { Stack } from 'expo-router';
import { FinanceProvider } from '../context/FinanceContext';
import { ThemeProvider } from '../context/ThemeContext';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <ThemeProvider>
                    <FinanceProvider>
                        <Stack screenOptions={{ headerShown: false }}>
                            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                            <Stack.Screen name="travel/[name]" options={{ headerShown: false, animation: 'slide_from_right' }} />
                            <Stack.Screen name="account/[name]" options={{ headerShown: false, animation: 'slide_from_right' }} />
                            <Stack.Screen name="reconciliation/[card]" options={{ headerShown: false, animation: 'slide_from_right' }} />
                        </Stack>
                        <StatusBar style="auto" />
                    </FinanceProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
