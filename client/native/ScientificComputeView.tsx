import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useThemeColors,
  useTranslation,
  useWindowDimensions,
} from "@liyanlabs/plugin-ui";
import {
  useScientificCompute,
  type ScientificComputeContext,
} from "../shared/hooks";
import { buildOverviewPresentation } from "../shared/presentation";
import { formatClockTime, labels, roleLabel } from "../shared/translations";
import { ComputeSection } from "./ComputeSection";
import { JobsSection } from "./JobsSection";
import { nativeLayout } from "./layout";

export function ScientificComputeView({
  context,
}: {
  context: ScientificComputeContext;
}) {
  const { colors } = useThemeColors();
  const { i18n } = useTranslation();
  const copy = labels(i18n.resolvedLanguage);
  const model = useScientificCompute(context);
  const windowDimensions = useWindowDimensions();
  const [width, setWidth] = useState(windowDimensions.width);
  const layout = nativeLayout(width);

  const overviewSnapshot = model.overview.value;
  const overview = overviewSnapshot?.overview;
  const { kpiCards, lastRefreshedAt } = buildOverviewPresentation(
    copy,
    overviewSnapshot,
    model.jobs.value,
  );

  return (
    <View
      style={[styles.root, { backgroundColor: colors.surface }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      testID="scientific-compute-native"
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.gap}>
          <Text style={[styles.title, { color: colors.text }]}>
            {copy.title}
          </Text>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {copy.subtitle}
          </Text>
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: colors.surfaceRaised,
                borderColor: colors.separator,
              },
            ]}
          >
            <Text style={[styles.footnote, { color: colors.textSecondary }]}>
              {copy.isolationHint}
            </Text>
          </View>
        </View>

        <View style={styles.gap}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.connection}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            keyboardShouldPersistTaps="handled"
          >
            {model.connections.value.map((connection) => (
              <Pressable
                key={connection.id}
                accessibilityRole="button"
                accessibilityState={{
                  selected: model.connectionId === connection.id,
                }}
                onPress={() => model.selectConnection(connection.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      model.connectionId === connection.id
                        ? colors.accent
                        : colors.surfaceRaised,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.caption,
                    {
                      color:
                        model.connectionId === connection.id
                          ? colors.accentForeground
                          : colors.text,
                    },
                  ]}
                >
                  {connection.label}
                  {connection.state === "active"
                    ? ""
                    : " · " + connection.state}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable
            onPress={model.refresh}
            disabled={model.isRefreshing}
            accessibilityRole="button"
            accessibilityLabel={copy.refresh}
            accessibilityState={{ busy: model.isRefreshing }}
            style={styles.refreshAction}
          >
            <Text style={[styles.captionMedium, { color: colors.accent }]}>
              {model.isRefreshing ? copy.refreshing : copy.refresh}
            </Text>
          </Pressable>
        </View>

        {model.connections.state === "failed" ? (
          <Text
            accessibilityRole="alert"
            style={[styles.caption, { color: colors.error }]}
          >
            {copy.connectionsFailed}
          </Text>
        ) : null}
        {model.connections.state === "live" &&
        model.connections.value.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {copy.noConnections}
          </Text>
        ) : null}
        {model.connectionId && !model.available ? (
          <Text
            accessibilityRole="alert"
            style={[styles.caption, { color: colors.error }]}
          >
            {copy.unavailable}
          </Text>
        ) : null}

        {overview ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surfaceRaised,
                borderColor: colors.separator,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.heading, { color: colors.text }]}>
                {overview.identity.name}
              </Text>
              <View style={[styles.badge, { backgroundColor: colors.surface }]}>
                <Text style={[styles.footnote, { color: colors.accent }]}>
                  {roleLabel(copy, overview.identity.role)}
                </Text>
              </View>
            </View>
            {lastRefreshedAt > 0 ? (
              <Text style={[styles.footnote, { color: colors.textSecondary }]}>
                {copy.lastUpdated} · {formatClockTime(lastRefreshedAt)}
              </Text>
            ) : null}
            <View style={styles.wrapRow}>
              <Text style={[styles.footnote, { color: colors.textSecondary }]}>
                {copy.writableWorkspaces}:
              </Text>
              {overview.identity.writable_workspaces.length > 0 ? (
                overview.identity.writable_workspaces.map((workspace) => (
                  <View
                    key={workspace}
                    style={[styles.badge, { backgroundColor: colors.surface }]}
                  >
                    <Text style={[styles.footnote, { color: colors.text }]}>
                      {workspace}
                    </Text>
                  </View>
                ))
              ) : (
                <Text
                  style={[styles.footnote, { color: colors.textSecondary }]}
                >
                  {copy.noWorkspaces}
                </Text>
              )}
            </View>
          </View>
        ) : null}

        {!model.connectionId ? (
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {copy.chooseConnection}
          </Text>
        ) : !model.available ? null : (
          <>
            <View style={styles.kpiGrid}>
              {kpiCards.map(({ label, value }) => (
                <View
                  key={label}
                  style={[
                    styles.kpiCard,
                    {
                      backgroundColor: colors.surfaceRaised,
                      borderColor: colors.separator,
                    },
                  ]}
                >
                  <Text
                    style={[styles.footnote, { color: colors.textSecondary }]}
                  >
                    {label}
                  </Text>
                  <Text
                    style={[
                      styles.kpiValue,
                      styles.tabular,
                      { color: colors.text },
                    ]}
                  >
                    {value}
                  </Text>
                </View>
              ))}
            </View>

            {model.overview.status === "failed" ? (
              <Text
                accessibilityRole="alert"
                style={[styles.caption, { color: colors.error }]}
              >
                {model.overview.failure instanceof Error
                  ? model.overview.failure.message
                  : copy.overviewFailed}
              </Text>
            ) : null}

            {overview ? (
              <ComputeSection
                overview={overview}
                copy={copy}
                twoColumn={layout.twoColumn}
              />
            ) : model.overview.status === "loading" ? (
              <Text style={[styles.caption, { color: colors.textSecondary }]}>
                {copy.loadingOverview}
              </Text>
            ) : null}

            <JobsSection
              model={model}
              jobCounts={overview?.job_counts}
              copy={copy}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  gap: { gap: 8 },
  title: { fontSize: 17, fontWeight: "600" },
  heading: { fontSize: 14, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18 },
  captionMedium: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  footnote: { fontSize: 11, lineHeight: 16 },
  tabular: { fontVariant: ["tabular-nums"] },
  noticeBox: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chips: { flexDirection: "row", gap: 8, alignItems: "center" },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  refreshAction: { alignSelf: "flex-start", paddingVertical: 4 },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpiCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    gap: 4,
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 130,
  },
  kpiValue: { fontSize: 15, fontWeight: "600" },
});
