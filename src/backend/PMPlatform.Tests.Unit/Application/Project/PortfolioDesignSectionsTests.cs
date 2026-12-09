using PMPlatform.Application.Features.Dashboards;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Application.Features.Project.Insights;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Tests.Unit.Application.Project;

/// <summary>
/// The 9 Dec 2026 normal visuals (dashboard-designer-normal-visuals.md): a design's fixed sections and governed widgets are read as the normal visuals drawing the
/// same figures, at their place, size and page, every one a visual the design rules accept.
/// </summary>
public sealed class PortfolioDesignSectionsTests
{
    private static readonly IReadOnlyList<PortfolioFieldDescriptor> ProjectFields =
        [.. PortfolioFieldReader.Catalogue(DashboardProjections.Reportable.Select(p => p.ToDescriptor()))];

    /// <summary>The risk fields the open-risks chart names, as the risk reader offers them.</summary>
    private static readonly IReadOnlyList<PortfolioFieldDescriptor> RiskFields =
    [
        new("RISK.RISK", "RISK", "WF-06", "RISK", PortfolioFieldType.Count, false, [], [PortfolioFieldAggregation.Count]),
        new("RISK.RATING", "RISK", "WF-06", "RATING", PortfolioFieldType.Code, false, ["LOW", "MEDIUM", "HIGH"], [PortfolioFieldAggregation.Count]),
        new("RISK.STATUS", "RISK", "WF-06", "STATUS", PortfolioFieldType.Code, false, ["IDENTIFIED", "ASSESSED", "TREATMENT", "MONITORING", "CLOSED"],
            [PortfolioFieldAggregation.Count]),
    ];

    private static readonly string[] WidgetCodes =
    [
        "PROJECTS_BY_LIFECYCLE", "PUBLISHED_HEALTH", "CURRENT_HEALTH", "SCHEDULE_HEALTH", "REPORTING_COMPLETENESS", "RISK_EXPOSURE", "KPI_CONDITION",
        "PUBLISHED_FINANCIALS", "CURRENT_FINANCIALS",
    ];

    /// <summary>The sections the catalogue cannot draw yet: kept as they are.</summary>
    private static readonly PortfolioSection[] Kept = [PortfolioSection.TopFollowUp, PortfolioSection.EntityCompletion, PortfolioSection.EntityCompletionTable];

    private static FieldIssue? Issue(IReadOnlyList<PortfolioVisualInput> visuals, int pages = 1) =>
        PortfolioDesignService.Issue(new PortfolioDesignInput(visuals, [.. Enumerable.Repeat(new PortfolioDesignPage(null), pages)]), ProjectFields, RiskFields);

    private static PortfolioVisualInput Section(PortfolioSection section, decimal row, decimal width, decimal height, string? widgetCode = null, int page = 1) =>
        new(new BilingualLabel("قسم", "Section"), PortfolioVisualType.Section, [], PortfolioGroupBy.None, 0, row, width, height, section, WidgetCode: widgetCode,
            Page: page);

    private static PortfolioVisualInput Card(decimal row, int page = 1) =>
        new(new BilingualLabel("بطاقة", "Card"), PortfolioVisualType.Card, [PortfolioMeasure.Projects], PortfolioGroupBy.None, 0, row, 4, 2, Page: page);

    [Fact]
    public void TheStandardDesignIsReadAsNormalVisualsTheRulesAccept()
    {
        IReadOnlyList<PortfolioVisualInput> normal = PortfolioDesignService.WithoutSections(PortfolioDesignService.StandardDesign);

        Assert.Null(Issue(normal));
        Assert.Equal(Kept.Order(), normal.Select(v => v.Section).OfType<PortfolioSection>().Order());
        Assert.DoesNotContain(normal.SelectMany(v => v.Children ?? []), c => c.Section is not null);
    }

    [Theory]
    [InlineData(12, 3.2)]
    [InlineData(6, 3)]
    [InlineData(6, 5)]
    [InlineData(4, 7)]
    public void EveryWidgetIsReadAsANormalVisualAtItsPlaceAndSize(decimal width, decimal height)
    {
        PortfolioVisualInput[] widgets = [.. WidgetCodes.Select((code, index) => Section(PortfolioSection.DashboardWidget, index * 10, width, height, code))];

        IReadOnlyList<PortfolioVisualInput> normal = PortfolioDesignService.WithoutSections(widgets);

        Assert.Null(Issue(normal));
        Assert.All(normal, v => Assert.Null(v.Section));
        // Each keeps its place and width; one whose cards need more rows (three financial cards under a short title bar) moves those below it down.
        Assert.Equal(widgets.Select(w => (w.LayoutColumn, w.LayoutWidth)), normal.Select(v => (v.LayoutColumn, v.LayoutWidth)));
        Assert.All(normal.Zip(widgets), pair => Assert.True(pair.First.LayoutRow >= pair.Second.LayoutRow && pair.First.LayoutHeight >= pair.Second.LayoutHeight));
    }

    [Fact]
    public void TheWidgetsSectionIsOneVisualPerWidget()
    {
        IReadOnlyList<PortfolioVisualInput> normal = PortfolioDesignService.WithoutSections([Section(PortfolioSection.DashboardWidgets, 0, 12, 17), Card(17)]);

        Assert.Null(Issue(normal));
        Assert.Equal(WidgetCodes.Length + 1, normal.Count);
        Assert.Equal(
            [PortfolioVisualType.Donut, PortfolioVisualType.Donut, PortfolioVisualType.Donut, PortfolioVisualType.Donut, PortfolioVisualType.Donut,
                PortfolioVisualType.Column, PortfolioVisualType.Donut, PortfolioVisualType.Container, PortfolioVisualType.Container, PortfolioVisualType.Card],
            normal.Select(v => v.VisualType));
    }

    [Fact]
    public void AContainerOfCardsThatGrowsMovesTheVisualsBelowItOnItsPageDown()
    {
        // The on-plan indicator 2.2 rows tall: its cards need 1.5 rows under the title bar, so it grows to 2.5 and the card under it moves down 0.3.
        IReadOnlyList<PortfolioVisualInput> normal = PortfolioDesignService.WithoutSections(
            [Section(PortfolioSection.OnPlanCounts, 3, 12, 2.2m, page: 2), Card(5.2m, page: 2), Card(5.2m, page: 1)]);

        Assert.Null(Issue(normal, pages: 2));
        Assert.Equal(PortfolioVisualType.Container, normal[0].VisualType);
        Assert.Equal(2.5m, normal[0].LayoutHeight);
        Assert.Equal([PortfolioMeasure.OnTrack, PortfolioMeasure.Late, PortfolioMeasure.Stalled, PortfolioMeasure.NotMeasured], normal[0].Children!.Select(c => c.Measures[0]));
        Assert.Equal(5.5m, normal[1].LayoutRow);
        Assert.Equal(5.2m, normal[2].LayoutRow);
    }

    [Fact]
    public void ATableSectionIsAColumnTableWithoutItsHiddenColumns()
    {
        PortfolioVisualInput sector = Section(PortfolioSection.SectorTable, 0, 12, 8) with { HiddenColumns = ["VALUE", "GAP"] };

        PortfolioVisualInput table = Assert.Single(PortfolioDesignService.WithoutSections([sector]));

        Assert.Equal(PortfolioVisualType.Table, table.VisualType);
        Assert.Equal(
            ["SECTOR", "PROJECTS", "MEASURED", "AVERAGE_PLANNED", "AVERAGE_ACTUAL", "ON_PLAN", "NEEDING_FOLLOW_UP"],
            table.Columns!.Select(c => c.Key));
        Assert.Null(Issue([table]));
    }

    [Fact]
    public void KpiConditionIsADonutOfItsConditionsEachASlice()
    {
        PortfolioVisualInput kpi = Assert.Single(PortfolioDesignService.WithoutSections([Section(PortfolioSection.DashboardWidget, 0, 12, 3.2m, "KPI_CONDITION")]));

        Assert.Equal(PortfolioVisualType.Donut, kpi.VisualType);
        Assert.Equal(PortfolioGroupBy.None, kpi.GroupBy);
        Assert.Null(kpi.GroupField);
        Assert.Equal(
            ["RAG_GREEN", "RAG_AMBER", "RAG_RED", "RAG_UNKNOWN", "RAG_NOT_APPLICABLE", "NOT_PUBLISHED"],
            kpi.Values!.Select(v => v.Field["FINANCIAL_KPI.KPI_CONDITION.".Length..]));
        Assert.Null(Issue([kpi]));
    }

    private static readonly string[] KpiCodes = ["RAG_GREEN", "RAG_AMBER", "RAG_RED", "RAG_UNKNOWN", "RAG_NOT_APPLICABLE", "NOT_PUBLISHED", "ACTIVE_ASSIGNMENTS"];

    [Fact]
    public void AnUngroupedPieOrDonutDrawsUpToSixValuesThatAddUpEachASlice()
    {
        PortfolioVisualInput Slices(PortfolioVisualType type, int count, PortfolioFieldAggregation aggregation = PortfolioFieldAggregation.Sum) =>
            new(null, type, [], PortfolioGroupBy.None, 0, 0, 6, 5, Values: [.. KpiCodes.Take(count).Select(code => new PortfolioFieldValue($"FINANCIAL_KPI.KPI_CONDITION.{code}", aggregation))]);

        Assert.Null(Issue([Slices(PortfolioVisualType.Donut, 6)]));
        Assert.Null(Issue([Slices(PortfolioVisualType.Pie, 2)]));
        Assert.Equal(new FieldIssue("visuals[0].values", FieldIssue.OutsideRange), Issue([Slices(PortfolioVisualType.Donut, 7)]));
        Assert.Equal(new FieldIssue("visuals[0].values", FieldIssue.NotAllowed), Issue([Slices(PortfolioVisualType.Donut, 2, PortfolioFieldAggregation.Average)]));
        // Grouped, a pie or donut still draws one value.
        Assert.Equal(new FieldIssue("visuals[0].values", FieldIssue.OutsideRange), Issue([Slices(PortfolioVisualType.Donut, 2) with { GroupBy = PortfolioGroupBy.Sector }]));
        // Measures as slices: totals that add up, never an average.
        PortfolioVisualInput onPlan = new(null, PortfolioVisualType.Donut, [PortfolioMeasure.OnTrack, PortfolioMeasure.Late, PortfolioMeasure.Stalled], PortfolioGroupBy.None, 0, 0, 6, 5);
        Assert.Null(Issue([onPlan]));
        Assert.Equal(new FieldIssue("visuals[0].measures", FieldIssue.NotAllowed), Issue([onPlan with { Measures = [PortfolioMeasure.Projects, PortfolioMeasure.AveragePlanned] }]));
    }
}
