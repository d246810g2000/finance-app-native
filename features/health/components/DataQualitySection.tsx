import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatInteger } from '../../../utils/format';
import { AppColors } from '../../../theme';
import type { DataQualityReport } from '../../../services/health/dataQualityService';
import { pct } from './healthFormat';
import { QualityTile } from './HealthMetricTiles';

type Props = {
    dataQuality: DataQualityReport;
    onDuplicatePress: () => void;
    onUntaggedPress: () => void;
};

export default function DataQualitySection({
    dataQuality,
    onDuplicatePress,
    onUntaggedPress,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const duplicateHint = dataQuality.duplicateGroups.length > 0
        ? `${dataQuality.duplicateRecordCount} 筆 · 點開逐組比對`
        : '沒有發現重複';
    const untaggedHint = dataQuality.untagged.count > 0
        ? `$${formatInteger(dataQuality.untagged.amountTwd)} · 佔支出 ${pct(dataQuality.untagged.share * 100, 0)} · 點開看是哪幾類`
        : '支出都已標專案';

    return (
        <View style={styles.qualitySection}>
            <View style={styles.sparkHeader}>
                <Text style={styles.sparkTitle}>資料品質</Text>
                <Text style={styles.sparkHint}>全部期間 · 不影響上方 KPI</Text>
            </View>
            <View style={styles.qualityGrid}>
                <QualityTile
                    icon="copy-outline"
                    label="重複候選"
                    value={`${dataQuality.duplicateGroups.length} 組`}
                    valueColor={dataQuality.duplicateGroups.length > 0 ? colors.yellow : colors.green}
                    hint={duplicateHint}
                    onPress={dataQuality.duplicateGroups.length > 0 ? onDuplicatePress : undefined}
                    colors={colors}
                />
                <QualityTile
                    icon="pricetags-outline"
                    label="未標專案"
                    value={`${dataQuality.untagged.count} 筆`}
                    valueColor={dataQuality.untagged.count > 0 ? colors.yellow : colors.green}
                    hint={untaggedHint}
                    onPress={dataQuality.untagged.count > 0 ? onUntaggedPress : undefined}
                    colors={colors}
                />
            </View>
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    qualitySection: { marginTop: 12, gap: 6 },
    sparkHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
    sparkTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    sparkHint: { fontSize: 11, color: colors.textMuted },
    qualityGrid: { flexDirection: 'row', gap: 8 },
});