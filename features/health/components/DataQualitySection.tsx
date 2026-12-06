import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatInteger } from '../../../utils/format';
import { AppColors } from '../../../theme';
import type { DataQualityCenterReport } from '../../../services/health/dataQualityCenter';
import { pct } from './healthFormat';
import { QualityTile } from './HealthMetricTiles';

type Props = {
    report: DataQualityCenterReport;
    onDuplicatePress: () => void;
    onUntaggedPress: () => void;
    onOpenCenter: () => void;
};

export default function DataQualitySection({
    report,
    onDuplicatePress,
    onUntaggedPress,
    onOpenCenter,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { base, openReviewCount } = report;

    const auditOpen = report.items.filter(
        (item) => item.kind === 'audit_finding' && item.status === 'open',
    ).length;

    const duplicateHint = base.duplicateGroups.length > 0
        ? `${base.duplicateRecordCount} 筆 · 點開逐組比對`
        : '沒有發現重複';
    const untaggedHint = base.untagged.count > 0
        ? `$${formatInteger(base.untagged.amountTwd)} · 佔支出 ${pct(base.untagged.share * 100, 0)}`
        : '支出都已標專案';

    return (
        <View style={styles.qualitySection}>
            <View style={styles.sparkHeader}>
                <Text style={styles.sparkTitle}>資料品質</Text>
                <Pressable onPress={onOpenCenter} accessibilityRole="button" accessibilityLabel="打開資料品質中心">
                    <Text style={styles.sparkLink}>
                        待處理 {openReviewCount} · 管理
                    </Text>
                </Pressable>
            </View>
            <View style={styles.qualityGrid}>
                <QualityTile
                    icon="copy-outline"
                    label="重複候選"
                    value={`${base.duplicateGroups.length} 組`}
                    valueColor={base.duplicateGroups.length > 0 ? colors.yellow : colors.green}
                    hint={duplicateHint}
                    onPress={base.duplicateGroups.length > 0 ? onDuplicatePress : undefined}
                    colors={colors}
                />
                <QualityTile
                    icon="pricetags-outline"
                    label="未標專案"
                    value={`${base.untagged.count} 筆`}
                    valueColor={base.untagged.count > 0 ? colors.yellow : colors.green}
                    hint={untaggedHint}
                    onPress={base.untagged.count > 0 ? onUntaggedPress : undefined}
                    colors={colors}
                />
            </View>
            <View style={styles.qualityGrid}>
                <QualityTile
                    icon="alert-circle-outline"
                    label="稽核建議"
                    value={`${auditOpen} 則`}
                    valueColor={auditOpen > 0 ? colors.yellow : colors.green}
                    hint={auditOpen > 0 ? '分類／專案／大額備註等' : '沒有高優先建議'}
                    onPress={onOpenCenter}
                    colors={colors}
                />
                <QualityTile
                    icon="information-circle-outline"
                    label="資訊提示"
                    value={`${report.infoCount} 項`}
                    valueColor={colors.textMuted}
                    hint="缺時間／非 TWD／商家空白等"
                    onPress={onOpenCenter}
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
    sparkLink: { fontSize: 12, fontWeight: '600', color: colors.primary },
    qualityGrid: { flexDirection: 'row', gap: 8 },
});
