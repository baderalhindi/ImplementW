using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.MasterDataConfig.Contracts.Resolution;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Application.Features.Project.FollowUp;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;
using ProjectEntity = PMPlatform.Domain.Project.Project;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// Narrows the projects as the one filter bar does. Filters narrow a scope; they never widen it. The Follow-up list narrows by the same rule, so a count on the dashboard
/// opens a list of the same projects (review round 8, point 01).
/// </summary>
public sealed record PortfolioInsightFilters(
    Guid? DepartmentId = null, Guid? ExternalEntityId = null, Guid? ClassificationItemId = null, Guid? RegionItemId = null, Guid? CityItemId = null, ProjectLifecycleState? Status = null,
    Guid? PriorityItemId = null, Guid? StrategicPortfolioItemId = null, Guid? StrategicInitiativeItemId = null, int? Period = null)
{
    public bool Matches(ProjectEntity project)
    {
        ArgumentNullException.ThrowIfNull(project);
        return (DepartmentId is not { } department || project.DepartmentId == department)
               && (ExternalEntityId is not { } entity || project.ExternalEntityId == entity)
               && (ClassificationItemId is not { } sector || project.ClassificationItemId == sector)
               && (RegionItemId is not { } region || project.RegionItemId == region)
               && (CityItemId is not { } city || project.CityItemId == city)
               && (Status is not { } status || project.LifecycleState == status)
               && (PriorityItemId is not { } priority || project.PriorityItemId == priority)
               && (StrategicPortfolioItemId is not { } portfolio || project.StrategicPortfolioItemId == portfolio)
               && (StrategicInitiativeItemId is not { } initiative || project.StrategicInitiativeItemId == initiative)
               && (Period is not { } year || TouchesYear(project, year));
    }

    private static bool TouchesYear(ProjectEntity p, int year)
    {
        (DateOnly? start, DateOnly? end) = (p.PlannedStartDate ?? p.PlannedEndDate, p.PlannedEndDate ?? p.PlannedStartDate);
        return start is { } s && end is { } e && s.Year <= year && e.Year >= year;
    }
}

/// <summary>RPMO's six headline cards (the 5 Nov 2026 review §3 row 1). A value is null when the caller may not see amounts; an average is null when nothing is measured.</summary>
public sealed record PortfolioHeadline(
    int RegisteredProjects, int InProgressProjects, string? TotalValueSar, int ValueEntered, decimal? AveragePlannedPercent, decimal? AverageActualPercent, int Measured, decimal? GapPoints,
    OnPlanStatus? OnPlan, int NeedingFollowUp, int OverdueActions);

/// <summary>A row of a breakdown: by portfolio, initiative or sector. A total row is calculated from the projects, never from the rows' averages.</summary>
public sealed record PortfolioBreakdownRow(
    Guid? ItemId, Guid? ParentItemId, int Projects, string? ValueSar, int ValueEntered, int Measured, decimal? AveragePlannedPercent, decimal? AverageActualPercent, decimal? GapPoints, OnPlanStatus? OnPlan,
    int NeedingFollowUp, decimal? AveragePlannedSpendPercent = null, decimal? AverageActualSpendPercent = null, int SpendMeasured = 0, IReadOnlyList<PortfolioSplit>? PortfolioSplit = null);

public sealed record PortfolioSplit(Guid? PortfolioItemId, int Projects);

public sealed record PortfolioBreakdown(IReadOnlyList<PortfolioBreakdownRow> Rows, PortfolioBreakdownRow Total);

public sealed record PortfolioStageCount(ProjectLifecycleState Status, int Projects, decimal Percent);

/// <summary>
/// Projects by their current stage (review round 7, item 1): the first applicable stage below 100% in the latest published stage-based update, or as
/// imported. <see cref="StageCode"/> null counts the projects with none yet. Stages run in stage order; a value is null when the caller may not see amounts.
/// </summary>
public sealed record PortfolioCurrentStage(string? StageCode, BilingualLabel? Name, int Projects, string? ValueSar, int ValueEntered);

public sealed record PortfolioOnPlan(int OnTrack, int Late, int Stalled, int NotMeasured);

/// <summary>Each project counted once, under its first reason in the Follow-up list's order.</summary>
public sealed record PortfolioFollowUpReasons(int Stalled, int Suspended, int Late, int OverdueAction, int OpenObstacle, int Total);

public sealed record PortfolioTopProject(
    Guid ProjectId, string? FormalProjectId, string? LegacyReference, NarrativeText Title, Guid? PortfolioItemId, FollowUpReason Reason, NarrativeText? CurrentObstacle, NarrativeText? NextAction,
    string? NextActionOwner, DateOnly? NextActionDueDate, string? TitleEn = null, string? CurrentObstacleEn = null, string? NextActionEn = null);

/// <summary>
/// What the Excel's dashboard answers (the 5 Nov 2026 review §3). A section is null when the caller holds no permission for it: permissions decide, never a role code. Averages are simple
/// averages of project percentages. A project without both percentages is unmeasured, never zero.
/// </summary>
public sealed record PortfolioInsights(
    PortfolioHeadline? Headline, PortfolioBreakdown? ByPortfolio, PortfolioBreakdown? ByInitiative, PortfolioBreakdown? BySector, IReadOnlyList<PortfolioStageCount>? Stages, PortfolioOnPlan? OnPlan,
    PortfolioFollowUpReasons? FollowUpReasons, IReadOnlyList<PortfolioTopProject>? TopFollowUp, IReadOnlyList<PortfolioCurrentStage>? ByCurrentStage = null);

public enum PortfolioCardDimension
{
    Portfolio = 1,
    Initiative = 2,
    Sector = 3,
}

/// <summary>A project of a printable group card.</summary>
public sealed record PortfolioCardProject(
    Guid ProjectId, string? FormalProjectId, string? LegacyReference, NarrativeText Title, ProjectLifecycleState Status, Guid DepartmentId, Guid? ExternalEntityId, string? ValueSar,
    DateOnly? PlannedStartDate, DateOnly? PlannedEndDate, decimal? PlannedPercent, decimal? ActualPercent, decimal? GapPoints, OnPlanStatus? OnPlan, NarrativeText? CurrentObstacle, NarrativeText? NextAction,
    string? NextActionOwner, DateOnly? NextActionDueDate, string? TitleEn = null, string? CurrentObstacleEn = null, string? NextActionEn = null);

/// <summary>A printable portfolio, initiative or sector card (§3 row 11): a summary, then every project.</summary>
public sealed record PortfolioCard(PortfolioCardDimension Dimension, Guid ItemId, PortfolioBreakdownRow Summary, IReadOnlyList<PortfolioCardProject> Projects);

public interface IPortfolioInsightsService
{
    public Task<PortfolioInsights> GetAsync(Guid callerId, PortfolioInsightFilters filters, CancellationToken cancellationToken);

    public Task<AdministrationResult<PortfolioCard>> GetCardAsync(Guid callerId, PortfolioCardDimension dimension, Guid itemId, CancellationToken cancellationToken);
}

/// <inheritdoc cref="IPortfolioInsightsService"/>
internal sealed class PortfolioInsightsService(
    PortfolioProjectRows projectRows, IAuthorizationEngine engine, OnPlanPolicy onPlanPolicy, IConfigurationResolver resolver, TimeProvider timeProvider)
    : IPortfolioInsightsService
{
    private const int TopCount = 10;

    public async Task<PortfolioInsights> GetAsync(Guid callerId, PortfolioInsightFilters filters, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(filters);
        bool amounts = !(await engine.GetRecordScopeAsync(callerId, PermissionCatalogue.FinancialViewSensitive, cancellationToken).ConfigureAwait(false)).IsEmpty;
        OnPlanThresholds thresholds = await onPlanPolicy.ThresholdsAsync(timeProvider.GetUtcNow(), cancellationToken).ConfigureAwait(false);

        async Task<IReadOnlyList<PortfolioProjectRow>?> Reach(string permission)
        {
            RecordScope scope = await engine.GetRecordScopeAsync(callerId, permission, cancellationToken).ConfigureAwait(false);
            return scope.IsEmpty ? null : await RowsAsync(scope, filters, cancellationToken).ConfigureAwait(false);
        }

        IReadOnlyList<PortfolioProjectRow>? summary = await Reach(PermissionCatalogue.PortfolioSummaryView).ConfigureAwait(false);
        IReadOnlyList<PortfolioProjectRow>? breakdown = await Reach(PermissionCatalogue.PortfolioBreakdownView).ConfigureAwait(false);
        IReadOnlyList<PortfolioProjectRow>? status = await Reach(PermissionCatalogue.PortfolioStatusView).ConfigureAwait(false);
        IReadOnlyList<PortfolioProjectRow>? followUp = await Reach(PermissionCatalogue.PortfolioFollowUpView).ConfigureAwait(false);
        ProjectStageSet? stages = status is null ? null : await resolver.ResolveStagesAsync(timeProvider.GetUtcNow(), cancellationToken).ConfigureAwait(false);

        return new PortfolioInsights(
            summary is null ? null : Headline(summary, amounts, thresholds),
            summary is null ? null : Breakdown(summary, r => r.Project.StrategicPortfolioItemId, _ => null, amounts, thresholds, sector: false),
            breakdown is null ? null : Breakdown([.. breakdown.Where(r => r.Project.StrategicInitiativeItemId is not null)], r => r.Project.StrategicInitiativeItemId, r => r.Project.StrategicPortfolioItemId, amounts, thresholds, sector: false),
            breakdown is null ? null : Breakdown(breakdown, r => r.Project.ClassificationItemId, _ => null, amounts, thresholds, sector: true),
            status is null ? null : Stages(status),
            status is null ? null : OnPlanOf(status),
            followUp is null ? null : Reasons(followUp),
            followUp is null ? null : [.. followUp.Where(r => r.Indicators.FollowUpReasons.Count > 0)
                .OrderBy(r => r.Indicators.FollowUpReasons[0])
                .ThenBy(r => r.Project.NextActionDueDate ?? DateOnly.MaxValue)
                .ThenBy(r => r.Project.FormalProjectId ?? r.Project.LegacyReference, StringComparer.Ordinal)
                .Take(TopCount)
                .Select(r => new PortfolioTopProject(
                    r.Project.Id, r.Project.FormalProjectId, r.Project.LegacyReference, r.Project.Title, r.Project.StrategicPortfolioItemId, r.Indicators.FollowUpReasons[0], r.Project.CurrentObstacle,
                    r.Project.NextAction, r.Project.NextActionOwner, r.Project.NextActionDueDate, r.Project.TitleEn, r.Project.CurrentObstacleEn, r.Project.NextActionEn))],
            status is null || stages is null ? null : ByCurrentStage(status, stages, amounts));
    }

    public async Task<AdministrationResult<PortfolioCard>> GetCardAsync(Guid callerId, PortfolioCardDimension dimension, Guid itemId, CancellationToken cancellationToken)
    {
        RecordScope scope = await engine.GetRecordScopeAsync(callerId, PermissionCatalogue.PortfolioBreakdownView, cancellationToken).ConfigureAwait(false);
        if (scope.IsEmpty)
        {
            return AdministrationError.Forbidden;
        }

        bool amounts = !(await engine.GetRecordScopeAsync(callerId, PermissionCatalogue.FinancialViewSensitive, cancellationToken).ConfigureAwait(false)).IsEmpty;
        OnPlanThresholds thresholds = await onPlanPolicy.ThresholdsAsync(timeProvider.GetUtcNow(), cancellationToken).ConfigureAwait(false);
        Func<ProjectEntity, Guid?> key = dimension switch
        {
            PortfolioCardDimension.Portfolio => p => p.StrategicPortfolioItemId,
            PortfolioCardDimension.Initiative => p => p.StrategicInitiativeItemId,
            PortfolioCardDimension.Sector => p => p.ClassificationItemId,
            _ => throw new ArgumentOutOfRangeException(nameof(dimension), dimension, "Unknown card dimension."),
        };
        List<PortfolioProjectRow> rows = [.. (await RowsAsync(scope, new PortfolioInsightFilters(), cancellationToken).ConfigureAwait(false)).Where(r => key(r.Project) == itemId)];
        return new PortfolioCard(dimension, itemId, RowOf(itemId, null, rows, amounts, thresholds, sector: dimension == PortfolioCardDimension.Sector), [.. rows
            .OrderBy(r => r.Project.LegacyReference ?? r.Project.FormalProjectId, StringComparer.Ordinal)
            .Select(r => new PortfolioCardProject(
                r.Project.Id, r.Project.FormalProjectId, r.Project.LegacyReference, r.Project.Title, r.Project.LifecycleState, r.Project.DepartmentId, r.Project.ExternalEntityId,
                amounts ? Sar(r.Project.RegistrationBudgetSar) : null, r.Project.PlannedStartDate, r.Project.PlannedEndDate, r.Indicators.Progress?.PlannedPercent, r.Indicators.Progress?.ActualPercent,
                r.Indicators.GapPoints, r.Indicators.OnPlan, r.Project.CurrentObstacle, r.Project.NextAction, r.Project.NextActionOwner, r.Project.NextActionDueDate,
                r.Project.TitleEn, r.Project.CurrentObstacleEn, r.Project.NextActionEn))]);
    }

    private Task<IReadOnlyList<PortfolioProjectRow>> RowsAsync(RecordScope scope, PortfolioInsightFilters filters, CancellationToken cancellationToken) =>
        projectRows.ListAsync(scope, filters, cancellationToken);

    private static PortfolioHeadline Headline(IReadOnlyList<PortfolioProjectRow> rows, bool amounts, OnPlanThresholds thresholds)
    {
        PortfolioBreakdownRow all = RowOf(null, null, rows, amounts, thresholds, sector: false);
        return new PortfolioHeadline(
            rows.Count, rows.Count(r => r.Project.LifecycleState == ProjectLifecycleState.Active), all.ValueSar, all.ValueEntered, all.AveragePlannedPercent, all.AverageActualPercent, all.Measured, all.GapPoints,
            all.OnPlan, all.NeedingFollowUp, rows.Count(r => r.Indicators.ActionDue == ActionDueStatus.Overdue));
    }

    private static PortfolioBreakdown Breakdown(
        IReadOnlyList<PortfolioProjectRow> rows, Func<PortfolioProjectRow, Guid?> key, Func<PortfolioProjectRow, Guid?> parent, bool amounts, OnPlanThresholds thresholds, bool sector) =>
        new(
            [.. rows.GroupBy(key).Select(g => RowOf(g.Key, parent(g.First()), [.. g], amounts, thresholds, sector)).OrderByDescending(r => r.Projects).ThenBy(r => r.ItemId)],
            RowOf(null, null, rows, amounts, thresholds, sector));

    /// <summary>The figures of a group of projects: also each group of a designed visual (PortfolioDesignService).</summary>
    internal static PortfolioBreakdownRow RowOf(Guid? item, Guid? parentItem, IReadOnlyList<PortfolioProjectRow> rows, bool amounts, OnPlanThresholds thresholds, bool sector)
    {
        List<PortfolioProjectRow> measured = [.. rows.Where(r => r.Indicators.GapPoints is not null)];
        // Each project's one overall figure, by its method (review round 8, point 02): the figure its gap was calculated from.
        decimal? planned = Average(measured.Select(r => r.Indicators.Progress?.PlannedPercent));
        decimal? actual = Average(measured.Select(r => r.Indicators.Progress?.ActualPercent));
        decimal? gap = planned is { } p && actual is { } a ? decimal.Round(a - p, 2) : null;
        List<PortfolioProjectRow> withSpend = [.. rows.Where(r => r.Project.DeclaredPlannedSpendPercent is not null && r.Project.DeclaredActualSpendPercent is not null)];
        return new PortfolioBreakdownRow(
            item, parentItem, rows.Count, amounts ? Sar(rows.Sum(r => r.Project.RegistrationBudgetSar?.Amount ?? 0m)) : null, rows.Count(r => r.Project.RegistrationBudgetSar is not null), measured.Count,
            Round(planned), Round(actual), gap, LabelOf(gap, thresholds), rows.Count(r => r.Indicators.FollowUpReasons.Count > 0),
            sector ? Round(Average(withSpend.Select(r => r.Project.DeclaredPlannedSpendPercent))) : null,
            sector ? Round(Average(withSpend.Select(r => r.Project.DeclaredActualSpendPercent))) : null,
            sector ? withSpend.Count : 0,
            sector ? [.. rows.GroupBy(r => r.Project.StrategicPortfolioItemId).Select(g => new PortfolioSplit(g.Key, g.Count())).OrderByDescending(s => s.Projects)] : null);
    }

    internal static OnPlanStatus? LabelOf(decimal? gap, OnPlanThresholds thresholds) =>
        gap is not { } points ? null
        : points <= -thresholds.StalledPoints ? OnPlanStatus.Stalled
        : points <= -thresholds.LatePoints ? OnPlanStatus.Late
        : OnPlanStatus.OnTrack;

    private static IReadOnlyList<PortfolioStageCount> Stages(IReadOnlyList<PortfolioProjectRow> rows) =>
        [.. rows.GroupBy(r => r.Project.LifecycleState).OrderByDescending(g => g.Count()).Select(g => new PortfolioStageCount(g.Key, g.Count(), decimal.Round(g.Count() * 100m / rows.Count, 1)))];

    /// <summary>Every stage of the version in force, in stage order, with none left out, then the projects with no current stage.</summary>
    private static IReadOnlyList<PortfolioCurrentStage> ByCurrentStage(IReadOnlyList<PortfolioProjectRow> rows, ProjectStageSet stages, bool amounts)
    {
        PortfolioCurrentStage Of(string? code, BilingualLabel? name, List<PortfolioProjectRow> group) =>
            new(code, name, group.Count, amounts ? Sar(group.Sum(r => r.Project.RegistrationBudgetSar?.Amount ?? 0m)) : null, group.Count(r => r.Project.RegistrationBudgetSar is not null));
        HashSet<string> known = [.. stages.Stages.Select(s => s.Code)];
        return
        [
            .. stages.Stages.Select(s => Of(s.Code, s.Name, [.. rows.Where(r => r.Project.CurrentStageCode == s.Code)])),
            Of(null, null, [.. rows.Where(r => r.Project.CurrentStageCode is not { } code || !known.Contains(code))]),
        ];
    }

    /// <summary>The on-plan indicator's boxes over <paramref name="rows"/>: also the designer's ON_TRACK, LATE, STALLED and NOT_MEASURED figures.</summary>
    internal static PortfolioOnPlan OnPlanOf(IReadOnlyList<PortfolioProjectRow> rows) =>
        new(
            rows.Count(r => r.Indicators.OnPlan == OnPlanStatus.OnTrack), rows.Count(r => r.Indicators.OnPlan == OnPlanStatus.Late),
            rows.Count(r => r.Indicators.OnPlan == OnPlanStatus.Stalled), rows.Count(r => r.Indicators.OnPlan is null));

    /// <summary>The follow-up reasons' boxes over <paramref name="rows"/>: also the designer's FOLLOW_UP_* figures, whose total is NEEDING_FOLLOW_UP.</summary>
    internal static PortfolioFollowUpReasons Reasons(IReadOnlyList<PortfolioProjectRow> rows)
    {
        List<FollowUpReason> first = [.. rows.Where(r => r.Indicators.FollowUpReasons.Count > 0).Select(r => r.Indicators.FollowUpReasons[0])];
        int Count(FollowUpReason reason) => first.Count(r => r == reason);
        return new PortfolioFollowUpReasons(Count(FollowUpReason.Stalled), Count(FollowUpReason.Suspended), Count(FollowUpReason.Late), Count(FollowUpReason.ActionOverdue), Count(FollowUpReason.OpenObstacle), first.Count);
    }

    private static decimal? Average(IEnumerable<decimal?> values)
    {
        List<decimal> present = [.. values.OfType<decimal>()];
        return present.Count == 0 ? null : present.Sum() / present.Count;
    }

    private static decimal? Round(decimal? value) => value is { } v ? decimal.Round(v, 2) : null;

    private static string Sar(Money? amount) => amount is { } money ? Sar(money.Amount) : Sar(0m);

    private static string Sar(decimal amount) => amount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
}

/// <summary>A project of the dashboard's population with its calculated indicators.</summary>
internal sealed record PortfolioProjectRow(ProjectEntity Project, ProjectIndicators Indicators);

/// <summary>
/// The dashboard's population: the projects a scope reaches, past registration, narrowed by the filter bar, each with its indicators. The insights and the
/// designed visuals count the same projects.
/// </summary>
internal sealed class PortfolioProjectRows(IProjectRepository repository, ProjectIndicatorReader indicators)
{
    public async Task<IReadOnlyList<PortfolioProjectRow>> ListAsync(RecordScope scope, PortfolioInsightFilters filters, CancellationToken cancellationToken)
    {
        List<ProjectEntity> reached = [.. (await repository.ListReachedAsync(scope, cancellationToken).ConfigureAwait(false)).Where(p => !ProjectLifecycleStates.Registering.Contains(p.LifecycleState) && filters.Matches(p))];
        Func<ProjectEntity, ProjectIndicators> indicatorsOf = await indicators.ForAsync(reached, cancellationToken).ConfigureAwait(false);
        return [.. reached.Select(p => new PortfolioProjectRow(p, indicatorsOf(p)))];
    }
}
