import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatefulButton,
  useTranslation,
} from "@liyanlabs/plugin-ui";
import {
  useScientificCompute,
  type ScientificComputeContext,
} from "../shared/hooks";
import { buildOverviewPresentation } from "../shared/presentation";
import { formatClockTime, labels, roleLabel } from "../shared/translations";
import { ComputeSection } from "./ComputeSection";
import { JobsSection } from "./JobsSection";

export function ScientificComputeView({
  context,
}: {
  context: ScientificComputeContext;
}) {
  const { i18n } = useTranslation();
  const copy = labels(i18n.resolvedLanguage);
  const model = useScientificCompute(context);

  const overviewSnapshot = model.overview.value;
  const overview = overviewSnapshot?.overview;
  const { kpiCards, lastRefreshedAt } = buildOverviewPresentation(
    copy,
    overviewSnapshot,
    model.jobs.value,
  );

  const refreshState =
    model.connections.state === "failed"
      ? "error"
      : model.isRefreshing
        ? "loading"
        : "idle";

  return (
    <section className="liyan-scicomp" aria-label={copy.title}>
      <header>
        <div className="scicomp-header-top">
          <h2>{copy.title}</h2>
          <p className="scicomp-muted">{copy.subtitle}</p>
          <p className="scicomp-isolation">{copy.isolationHint}</p>
        </div>
        <div className="scicomp-connection">
          <label>
            {copy.connection}
            <Select
              value={model.connectionId}
              onValueChange={model.selectConnection}
            >
              <SelectTrigger aria-label={copy.connection}>
                <SelectValue placeholder={copy.chooseConnection} />
              </SelectTrigger>
              <SelectContent>
                {model.connections.value.map((connection) => (
                  <SelectItem key={connection.id} value={connection.id}>
                    {connection.label}
                    {connection.state === "active"
                      ? ""
                      : " · " + connection.state}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <StatefulButton
            type="button"
            variant="secondary"
            state={refreshState}
            loadingText={copy.refreshing}
            errorText={copy.retry}
            successText={copy.refreshed}
            onClick={model.refresh}
          >
            {copy.refresh}
          </StatefulButton>
        </div>
        {model.connections.state === "failed" ? (
          <p role="alert" className="scicomp-error">
            {copy.connectionsFailed}
          </p>
        ) : null}
        {model.connections.state === "live" &&
        model.connections.value.length === 0 ? (
          <p className="scicomp-muted">{copy.noConnections}</p>
        ) : null}
        {model.connectionId && !model.available ? (
          <p role="alert" className="scicomp-error">
            {copy.unavailable}
          </p>
        ) : null}
        {overview ? (
          <div
            className="scicomp-identity-bar"
            aria-label={copy.identitySection}
          >
            <span className="scicomp-identity-name">
              {overview.identity.name}
            </span>
            <span
              className="scicomp-chip"
              data-tone={
                overview.identity.role === "admin" ? "busy" : "neutral"
              }
            >
              {roleLabel(copy, overview.identity.role)}
            </span>
            {lastRefreshedAt > 0 ? (
              <span className="scicomp-identity-time">
                {copy.lastUpdated} · {formatClockTime(lastRefreshedAt)}
              </span>
            ) : null}
            <div className="scicomp-workspaces">
              <span className="scicomp-note">{copy.writableWorkspaces}:</span>
              {overview.identity.writable_workspaces.length > 0 ? (
                overview.identity.writable_workspaces.map((workspace) => (
                  <span
                    key={workspace}
                    className="scicomp-chip scicomp-mono"
                    data-tone="neutral"
                  >
                    {workspace}
                  </span>
                ))
              ) : (
                <span className="scicomp-note">{copy.noWorkspaces}</span>
              )}
            </div>
          </div>
        ) : null}
      </header>
      <div className="scicomp-scroll">
        {!model.connectionId ? (
          <div className="scicomp-empty">
            <strong>{copy.title}</strong>
            <p className="scicomp-muted">{copy.chooseConnection}</p>
          </div>
        ) : !model.available ? (
          <div className="scicomp-empty">
            <p className="scicomp-muted">{copy.unavailable}</p>
          </div>
        ) : (
          <>
            <div className="scicomp-kpi-grid" aria-label={copy.computeSection}>
              {kpiCards.map((card) => (
                <div key={card.label} className="scicomp-kpi-card">
                  <span className="scicomp-kpi-label">{card.label}</span>
                  <span className="scicomp-kpi-value">{card.value}</span>
                </div>
              ))}
            </div>
            {model.overview.status === "failed" ? (
              <p role="alert" className="scicomp-error">
                {model.overview.failure instanceof Error
                  ? model.overview.failure.message
                  : copy.overviewFailed}
              </p>
            ) : null}
            {overview ? (
              <ComputeSection overview={overview} copy={copy} />
            ) : model.overview.status === "loading" ? (
              <div className="scicomp-empty">
                <p className="scicomp-muted">{copy.loadingOverview}</p>
              </div>
            ) : null}
            <JobsSection
              model={model}
              jobCounts={overview?.job_counts}
              copy={copy}
            />
          </>
        )}
      </div>
    </section>
  );
}
