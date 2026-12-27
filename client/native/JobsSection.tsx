import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import {
  countJobsByFilter,
  hasConfidenceArtifact,
  isCancelableJob,
  jobFilters,
  summarizeConfidence,
  type JobCounts,
  type JobStatus,
  type JobSummary,
} from "../shared/contract";
import type {
  ConfidenceLoadState,
  ScientificComputeModel,
} from "../shared/hooks";
import { confidenceBands } from "../shared/presentation";
import {
  cleanupStatusLabel,
  formatTimestamp,
  jobFilterLabel,
  jobStatusLabel,
  modelDisplayName,
  type ScientificComputeLabels,
} from "../shared/translations";

function jobStatusColor(
  status: JobStatus,
  colors: ReturnType<typeof useThemeColors>["colors"],
): string {
  switch (status) {
    case "succeeded":
      return colors.success;
    case "running":
      return colors.accent;
    case "queued":
      return colors.warning;
    case "failed":
      return colors.error;
    case "cancelled":
      return colors.textSecondary;
  }
}

function ConfidencePanel({
  entry,
  copy,
  onRetry,
}: {
  entry: ConfidenceLoadState | undefined;
  copy: ScientificComputeLabels;
  onRetry: () => void;
}) {
  const { colors } = useThemeColors();
  if (!entry || entry.status === "loading") {
    return (
      <View
        style={[styles.confidenceBox, { borderTopColor: colors.separator }]}
      >
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          {copy.loadingConfidence}
        </Text>
      </View>
    );
  }
  if (entry.status === "error" || !entry.data) {
    return (
      <View
        style={[styles.confidenceBox, { borderTopColor: colors.separator }]}
      >
        <Text
          accessibilityRole="alert"
          style={[styles.footnote, { color: colors.error }]}
        >
          {entry.error ?? copy.confidenceFailed}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.retry}
          onPress={onRetry}
          style={[
            styles.actionButton,
            { backgroundColor: colors.surface, borderColor: colors.separator },
          ]}
        >
          <Text style={[styles.footnote, { color: colors.accent }]}>
            {copy.retry}
          </Text>
        </Pressable>
      </View>
    );
  }
  const { mean_plddt: meanPlddt, per_residue_plddt: perResidue } =
    entry.data.confidence;
  const summary = summarizeConfidence(perResidue);
  const bands = confidenceBands(summary, copy);
  return (
    <View style={[styles.confidenceBox, { borderTopColor: colors.separator }]}>
      <View style={styles.wrapRow}>
        <Text style={[styles.footnote, styles.tabular, { color: colors.text }]}>
          {copy.meanPlddtLabel}: {meanPlddt.toFixed(1)}
        </Text>
        <Text style={[styles.footnote, styles.tabular, { color: colors.text }]}>
          {copy.confidenceRange}: {summary.min.toFixed(1)}–
          {summary.max.toFixed(1)}
        </Text>
        <Text style={[styles.footnote, styles.tabular, { color: colors.text }]}>
          {copy.confidenceResidues}: {summary.count}
        </Text>
      </View>
      <View style={[styles.bandBar, { backgroundColor: colors.separator }]}>
        {bands.map((band) => {
          if (band.count === 0) return null;
          const width: `${number}%` = `${band.percent}%`;
          return (
            <View
              key={band.key}
              style={[styles.bandSeg, { width, backgroundColor: band.color }]}
            />
          );
        })}
      </View>
      <View style={styles.wrapRow}>
        {bands.map((band) => (
          <Text
            key={band.key}
            style={[styles.footnote, { color: colors.textSecondary }]}
          >
            {band.label}: {band.count}
          </Text>
        ))}
      </View>
    </View>
  );
}

function JobCard({
  job,
  model,
  copy,
}: {
  job: JobSummary;
  model: ScientificComputeModel;
  copy: ScientificComputeLabels;
}) {
  const { colors } = useThemeColors();
  const confidenceAvailable = hasConfidenceArtifact(job);
  const confidenceExpanded = Boolean(model.expandedConfidenceJobs[job.id]);
  const confidenceEntry = model.confidenceByJob[job.id];
  const cancelable = isCancelableJob(job) && model.canCancel;
  const cancellingThis = model.cancellingJobId === job.id;

  return (
    <View
      testID={`scicomp-job-${job.id}`}
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceRaised,
          borderColor: colors.separator,
        },
      ]}
    >
      <View style={styles.wrapRow}>
        <View style={[styles.badge, { backgroundColor: colors.surface }]}>
          <Text
            style={[
              styles.footnote,
              { color: jobStatusColor(job.status, colors) },
            ]}
          >
            {jobStatusLabel(copy, job.status)}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: colors.surface }]}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {modelDisplayName(job.model_id)}
          </Text>
        </View>
        {job.confidence ? (
          <View style={[styles.badge, { backgroundColor: colors.surface }]}>
            <Text
              style={[
                styles.footnote,
                styles.tabular,
                { color: colors.success },
              ]}
            >
              {copy.meanPlddtLabel} · {job.confidence.mean_plddt.toFixed(1)}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.footnote, { color: colors.textSecondary }]}>
        {job.id}
      </Text>
      <View style={styles.wrapRow}>
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          {copy.createdAtLabel}: {formatTimestamp(job.created_at_ms)}
        </Text>
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          {copy.cleanupLabel}: {cleanupStatusLabel(copy, job.cleanup)}
        </Text>
        {job.artifacts.length > 0 ? (
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {copy.artifactsLabel}:{" "}
            {job.artifacts.map((artifact) => artifact.id).join(", ")}
          </Text>
        ) : null}
      </View>
      {confidenceAvailable || cancelable ? (
        <View style={styles.wrapRow}>
          {confidenceAvailable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                confidenceExpanded
                  ? copy.hideConfidence
                  : copy.inspectConfidence
              }
              accessibilityState={{ expanded: confidenceExpanded }}
              onPress={() => void model.toggleConfidence(job.id)}
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.separator,
                },
              ]}
            >
              <Text style={[styles.footnote, { color: colors.accent }]}>
                {confidenceExpanded
                  ? copy.hideConfidence
                  : copy.inspectConfidence}
              </Text>
            </Pressable>
          ) : null}
          {cancelable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.cancelJob}
              accessibilityState={{
                busy: cancellingThis,
                disabled: model.cancellingJobId !== null,
              }}
              disabled={model.cancellingJobId !== null}
              onPress={() => void model.cancelJob(job.id)}
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.error,
                  opacity: model.cancellingJobId !== null ? 0.5 : 1,
                },
              ]}
            >
              <Text style={[styles.footnote, { color: colors.error }]}>
                {cancellingThis ? copy.cancellingJob : copy.cancelJob}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {confidenceExpanded ? (
        <ConfidencePanel
          entry={confidenceEntry}
          copy={copy}
          onRetry={() => void model.retryConfidence(job.id)}
        />
      ) : null}
    </View>
  );
}

export function JobsSection({
  model,
  jobCounts,
  copy,
}: {
  model: ScientificComputeModel;
  jobCounts: JobCounts | undefined;
  copy: ScientificComputeLabels;
}) {
  const { colors } = useThemeColors();
  const allJobs = model.jobs.value?.list.jobs ?? [];
  const hasMore = model.jobs.value?.list.has_more ?? false;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        {copy.jobsSection}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        keyboardShouldPersistTaps="handled"
      >
        {jobFilters.map((item) => {
          const selected = model.filter === item;
          const count = countJobsByFilter(item, jobCounts, allJobs);
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => model.setFilter(item)}
              style={[
                styles.chip,
                {
                  backgroundColor: selected
                    ? colors.accent
                    : colors.surfaceRaised,
                },
              ]}
            >
              <Text
                style={[
                  styles.footnote,
                  styles.tabular,
                  {
                    color: selected ? colors.accentForeground : colors.text,
                  },
                ]}
              >
                {jobFilterLabel(copy, item)} ({count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {model.cancelError ? (
        <Text
          accessibilityRole="alert"
          style={[styles.caption, { color: colors.error }]}
        >
          {copy.cancelFailed} {model.cancelError}
        </Text>
      ) : null}
      {model.jobs.status === "failed" ? (
        <Text
          accessibilityRole="alert"
          style={[styles.caption, { color: colors.error }]}
        >
          {model.jobs.failure instanceof Error
            ? model.jobs.failure.message
            : copy.jobsFailed}
        </Text>
      ) : null}
      {model.jobs.status === "loading" && !model.jobs.value ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {copy.loadingJobs}
        </Text>
      ) : allJobs.length === 0 ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {copy.noJobs}
        </Text>
      ) : model.filteredJobs.length === 0 ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {copy.noFilteredJobs}
        </Text>
      ) : (
        <View style={styles.list}>
          {model.filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} model={model} copy={copy} />
          ))}
        </View>
      )}
      {hasMore ? (
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          {copy.hasMoreJobs}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18 },
  footnote: { fontSize: 11, lineHeight: 16 },
  tabular: { fontVariant: ["tabular-nums"] },
  filterRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  list: { gap: 10 },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  actionButton: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: "flex-start",
  },
  confidenceBox: { borderTopWidth: 1, paddingTop: 8, gap: 6 },
  bandBar: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    flexDirection: "row",
  },
  bandSeg: { height: "100%" },
});
