import { StyleSheet, Text, View, useThemeColors } from "@liyanlabs/plugin-ui";
import type {
  AcceleratorPool,
  ClusterCompute,
  ComputeStatus,
  Overview,
} from "../shared/contract";
import {
  acceleratorPresentation,
  formatClusterNodes,
} from "../shared/presentation";
import {
  clusterStatusLabel,
  computeStatusLabel,
  formatRatio,
  modelDisplayName,
  type ScientificComputeLabels,
} from "../shared/translations";

function computeStatusColor(
  status: ComputeStatus,
  colors: ReturnType<typeof useThemeColors>["colors"],
): string {
  switch (status) {
    case "ready":
      return colors.success;
    case "partial":
      return colors.warning;
    case "unavailable":
      return colors.error;
    case "no_workspace":
      return colors.textSecondary;
  }
}

function AcceleratorRow({
  pool,
  copy,
}: {
  pool: AcceleratorPool;
  copy: ScientificComputeLabels;
}) {
  const { colors } = useThemeColors();
  const { breakdown, barPercent } = acceleratorPresentation(pool, copy);
  const widthPercent: `${number}%` | null =
    barPercent !== null ? `${barPercent}%` : null;
  return (
    <View style={styles.accelItem}>
      <View style={styles.rowBetween}>
        <Text style={[styles.captionMedium, { color: colors.text }]}>
          {pool.type}
        </Text>
        <Text
          style={[
            styles.footnote,
            styles.tabular,
            { color: colors.textSecondary },
          ]}
        >
          {breakdown}
        </Text>
      </View>
      {widthPercent !== null ? (
        <View style={[styles.barTrack, { backgroundColor: colors.separator }]}>
          <View
            style={[
              styles.barFill,
              { width: widthPercent, backgroundColor: colors.success },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

function ClusterCard({
  cluster,
  copy,
  twoColumn,
}: {
  cluster: ClusterCompute;
  copy: ScientificComputeLabels;
  twoColumn: boolean;
}) {
  const { colors } = useThemeColors();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceRaised,
          borderColor: colors.separator,
        },
        twoColumn ? styles.cardHalf : null,
      ]}
    >
      <View style={styles.rowBetween}>
        <Text style={[styles.heading, styles.grow, { color: colors.text }]}>
          {cluster.context}
        </Text>
        <View style={[styles.badge, { backgroundColor: colors.surface }]}>
          <Text
            style={[
              styles.footnote,
              {
                color:
                  cluster.status === "ready" ? colors.success : colors.error,
              },
            ]}
          >
            {clusterStatusLabel(copy, cluster.status)}
          </Text>
        </View>
      </View>
      <View style={styles.metricsGrid}>
        <View style={styles.metricCell}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.nodesLabel}
          </Text>
          <Text
            style={[styles.caption, styles.tabular, { color: colors.text }]}
          >
            {formatClusterNodes(cluster, copy)}
          </Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.cpuLabel}
          </Text>
          <Text
            style={[styles.caption, styles.tabular, { color: colors.text }]}
          >
            {formatRatio(cluster.cpu_free, cluster.cpu_total, copy.unitCores)}
          </Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.memoryLabel}
          </Text>
          <Text
            style={[styles.caption, styles.tabular, { color: colors.text }]}
          >
            {formatRatio(
              cluster.memory_free_gb,
              cluster.memory_total_gb,
              copy.unitGb,
            )}
          </Text>
        </View>
      </View>
      <View style={[styles.divider, { borderTopColor: colors.separator }]}>
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          {copy.acceleratorsLabel}
        </Text>
        {cluster.accelerators.length > 0 ? (
          cluster.accelerators.map((pool) => (
            <AcceleratorRow key={pool.type} pool={pool} copy={copy} />
          ))
        ) : (
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.noAccelerators}
          </Text>
        )}
      </View>
    </View>
  );
}

export function ComputeSection({
  overview,
  copy,
  twoColumn,
}: {
  overview: Overview;
  copy: ScientificComputeLabels;
  twoColumn: boolean;
}) {
  const { colors } = useThemeColors();
  const { compute, models } = overview;
  return (
    <View style={styles.section}>
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {copy.computeSection}
        </Text>
        <View style={[styles.badge, { backgroundColor: colors.surfaceRaised }]}>
          <Text
            style={[
              styles.footnote,
              { color: computeStatusColor(compute.status, colors) },
            ]}
          >
            {computeStatusLabel(copy, compute.status)}
          </Text>
        </View>
      </View>
      {compute.status === "no_workspace" ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {copy.computeNoWorkspaceHint}
          </Text>
        </View>
      ) : compute.clusters.length === 0 ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {copy.computeUnavailableHint}
          </Text>
        </View>
      ) : (
        <>
          {compute.status === "unavailable" ? (
            <Text
              accessibilityRole="alert"
              style={[styles.caption, { color: colors.error }]}
            >
              {copy.computeUnavailableHint}
            </Text>
          ) : null}
          <View style={twoColumn ? styles.twoCol : styles.singleCol}>
            {compute.clusters.map((cluster) => (
              <ClusterCard
                key={cluster.context}
                cluster={cluster}
                copy={copy}
                twoColumn={twoColumn}
              />
            ))}
          </View>
        </>
      )}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.separator,
          },
        ]}
      >
        <Text style={[styles.heading, { color: colors.text }]}>
          {copy.modelsSection}
        </Text>
        {models.length > 0 ? (
          <View style={styles.wrapRow}>
            {models.map((model) => (
              <View
                key={model.id}
                style={[styles.badge, { backgroundColor: colors.surface }]}
              >
                <Text
                  style={[
                    styles.footnote,
                    { color: model.available ? colors.success : colors.error },
                  ]}
                >
                  {modelDisplayName(model.id)} ·{" "}
                  {model.available
                    ? copy.modelAvailable
                    : copy.modelUnavailable}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.noModels}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "600" },
  heading: { fontSize: 14, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18 },
  captionMedium: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  footnote: { fontSize: 11, lineHeight: 16 },
  tabular: { fontVariant: ["tabular-nums"] },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  singleCol: { gap: 10 },
  twoCol: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  cardHalf: { flexGrow: 1, flexBasis: "46%", minWidth: 240 },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metricCell: { minWidth: 110, flexGrow: 1, gap: 2 },
  divider: { borderTopWidth: 1, paddingTop: 8, gap: 6 },
  accelItem: { gap: 4 },
  barTrack: { height: 6, borderRadius: 999, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 999 },
});
