using PMPlatform.Application.Features.Dashboards;
using PMPlatform.Application.Features.ExternalParticipation;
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

    /// <summary>The update request fields and the projects-to-follow-up fields, as their readers offer them (the readers' fields read nothing).</summary>
    private static readonly IReadOnlyList<PortfolioFieldDescriptor> UpdateRequestFields =
        new PortfolioUpdateRequestReader(null!, null!, null!, null!, null!).FieldsAsync(DateTimeOffset.UnixEpoch, CancellationToken.None).Result;

    private static readonly IReadOnlyList<PortfolioFieldDescriptor> FollowUpFields =
        new PortfolioFollowUpReader(null!, null!, null!).FieldsAsync(DateTimeOffset.UnixEpoch, CancellationToken.None).Result;

    private static FieldIssue? Issue(IReadOnlyList<PortfolioVisualInput> visuals, int pages = 1) =>
        PortfolioDesignService.Issue(
            new PortfolioDesignInput(visuals, [.. Enumerable.Repeat(new PortfolioDesignPage(null), pages)]), ProjectFields,
            new PortfolioDesignService.RecordCatalogues(RiskFields, UpdateRequestFields, FollowUpFields));

    private static PortfolioVisualInput Section(PortfolioSection section, decimal row, decimal width, decimal height, string? widgetCode = null, int page = 1) =>
        new(new BilingualLabel("قسم", "Section"), PortfolioVisualType.Section, [], PortfolioGroupBy.None, 0, row, width, height, section, WidgetCode: widgetCode,
            Page: page);

    private static PortfolioVisualInput Card(decimal row, int page = 1) =>
        new(new BilingualLabel("بطاقة", "Card"), PortfolioVisualType.Card, [PortfolioMeasure.Projects], PortfolioGroupBy.None, 0, row, 4, 2, Page: page);

    [Fact]
    public void TheStandardDesignIsReadAsNormalVisualsTheRulesAccept()
    {
        IReadOnlyList<PortfolioVisualInput> normal = PortfolioDesignService.WithoutSections(PortfolioDesignService.StandardDesign);

        // Since 12 Dec 2026 no section is kept: every one is a normal visual.
        Assert.Null(Issue(normal));
        Assert.DoesNotContain(normal, v => v.Section is not null || v.VisualType == PortfolioVisualType.Section);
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
        // Each keeps its place and width; one whose cards need more rows (six KPI cards in two rows of three) moves those below it down.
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
                PortfolioVisualType.Column, PortfolioVisualType.Container, PortfolioVisualType.Container, PortfolioVisualType.Container, PortfolioVisualType.Card],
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
    public void UpdateCompletionByEntityIsAGaugeOfThisMonthsAcceptedRequests()
    {
        PortfolioVisualInput gauge = Assert.Single(PortfolioDesignService.WithoutSections([Section(PortfolioSection.EntityCompletion, 0, 6, 5)]));

        Assert.Equal((PortfolioVisualType.Gauge, PortfolioRecordSource.UpdateRequests), (gauge.VisualType, gauge.Source));
        Assert.Equal(new PortfolioFieldValue(PortfolioUpdateRequestFields.Accepted, PortfolioFieldAggregation.ShareTrue), Assert.Single(gauge.Values!));
        PortfolioFieldFilter filter = Assert.Single(gauge.Filters!);
        Assert.Equal((PortfolioUpdateRequestFields.IssuedDate, "THIS_MONTH"), (filter.Field, Assert.Single(filter.Values)));
        Assert.Equal((0m, 0m, 6m, 5m), (gauge.LayoutColumn, gauge.LayoutRow, gauge.LayoutWidth, gauge.LayoutHeight));
        Assert.Null(Issue([gauge]));
    }

    [Fact]
    public void TheEntityCompletionTableIsAColumnTableOfRequestsByEntityWithoutItsHiddenColumns()
    {
        PortfolioVisualInput section = Section(PortfolioSection.EntityCompletionTable, 0, 12, 8) with { HiddenColumns = ["SUBMITTED"] };

        PortfolioVisualInput table = Assert.Single(PortfolioDesignService.WithoutSections([section]));

        Assert.Equal((PortfolioVisualType.Table, PortfolioRecordSource.UpdateRequests), (table.VisualType, table.Source));
        Assert.Equal(
            [
                (PortfolioUpdateRequestFields.Entity, PortfolioTableAggregation.None), (PortfolioUpdateRequestFields.Request, PortfolioTableAggregation.Count),
                (PortfolioUpdateRequestFields.Accepted, PortfolioTableAggregation.CountTrue), (PortfolioUpdateRequestFields.Overdue, PortfolioTableAggregation.CountTrue),
                (PortfolioUpdateRequestFields.Accepted, PortfolioTableAggregation.ShareTrue),
            ],
            table.Columns!.Select(c => (c.Key, c.Aggregation!.Value)));
        Assert.Null(Issue([table]));
    }

    [Fact]
    public void TheTopTenToFollowUpIsATableOfTenRowsReasonAndDueDateFirst()
    {
        PortfolioVisualInput section = Section(PortfolioSection.TopFollowUp, 0, 12, 7) with { HiddenColumns = ["PORTFOLIO", "TITLE"] };

        PortfolioVisualInput table = Assert.Single(PortfolioDesignService.WithoutSections([section]));

        Assert.Equal((PortfolioVisualType.Table, PortfolioRecordSource.FollowUp, 10, false), (table.VisualType, table.Source, table.RowLimit, table.ShowTotals));
        // The project stays though it was hidden: a row is one project.
        Assert.Equal(
            [
                PortfolioFollowUpFields.Reason, PortfolioFollowUpFields.NextActionDueDate, PortfolioFollowUpFields.Project, PortfolioFollowUpFields.CurrentObstacle,
                PortfolioFollowUpFields.NextAction,
            ],
            table.Columns!.Select(c => c.Key));
        Assert.All(table.Columns!, c => Assert.Equal(PortfolioTableAggregation.None, c.Aggregation));
        Assert.Null(Issue([table]));
    }
}
