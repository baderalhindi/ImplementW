using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// Every visual is a normal visual (9 Dec 2026, docs/architecture/dashboard-designer-normal-visuals.md): a design's fixed sections and governed widgets are
/// read as the normal visuals that draw the same figures from the designer's own catalogue — a donut, a column chart, a column table, a map, a container of
/// cards — at the same place, size, page and titles, so the designer edits them as any other. Since 12 Dec 2026 every section has one: the top projects to
/// follow up read the projects-to-follow-up source, update completion by entity the update requests source (dashboard-designer-update-requests.md).
/// </summary>
internal sealed partial class PortfolioDesignService
{
    private const string RegistrationBudgetField = "PROJECT.PROJECT_PROFILE.REGISTRATION_BUDGET";
    private const decimal BoxCardRows = 1.5m;
    private const decimal BoxCardMinColumns = 2;
    private const decimal WidgetChartRows = 7;
    private const decimal WidgetCardRows = 5;

    private static readonly string[] HealthCodes = ["GREEN", "AMBER", "RED", "UNKNOWN"];
    private static readonly string[] OpenRiskStatuses = ["IDENTIFIED", "ASSESSED", "TREATMENT", "MONITORING"];

    /// <summary>One card of a container: its titles and the figure it shows (a fixed measure, or a field's value).</summary>
    private sealed record BoxCard(BilingualLabel Title, PortfolioMeasure? Measure = null, PortfolioFieldValue? Value = null);

    private static BoxCard MeasureCard(string ar, string en, PortfolioMeasure measure) => new(new BilingualLabel(ar, en), Measure: measure);

    private static BoxCard SumCard(string ar, string en, string field) =>
        new(new BilingualLabel(ar, en), Value: new PortfolioFieldValue(field, PortfolioFieldAggregation.Sum));

    /// <summary>The on-plan indicator's and the follow-up reasons' boxes, in their order (boxSections.ts before 9 Dec 2026).</summary>
    private static readonly Dictionary<PortfolioSection, BoxCard[]> BoxSections = new()
    {
        [PortfolioSection.OnPlanCounts] =
        [
            MeasureCard("على المسار", "On track", PortfolioMeasure.OnTrack),
            MeasureCard("متأخر", "Late", PortfolioMeasure.Late),
            MeasureCard("متعثر", "Stalled", PortfolioMeasure.Stalled),
            MeasureCard("لم يتم القياس", "Not measured", PortfolioMeasure.NotMeasured),
        ],
        [PortfolioSection.FollowUpReasons] =
        [
            MeasureCard("متعثر", "Stalled", PortfolioMeasure.FollowUpStalled),
            MeasureCard("موقوف", "Suspended", PortfolioMeasure.FollowUpSuspended),
            MeasureCard("متأخر", "Late", PortfolioMeasure.FollowUpLate),
            MeasureCard("إجراء متأخر عن موعده", "Action overdue", PortfolioMeasure.FollowUpActionOverdue),
            MeasureCard("معوق قائم", "Open obstacle", PortfolioMeasure.FollowUpOpenObstacle),
            MeasureCard("الإجمالي", "Total", PortfolioMeasure.NeedingFollowUp),
        ],
    };

    private static readonly string[] BreakdownFigures = ["PROJECTS", "VALUE", "MEASURED", "AVERAGE_PLANNED", "AVERAGE_ACTUAL", "GAP", "ON_PLAN", "NEEDING_FOLLOW_UP"];

    /// <summary>The table sections, with the attribute their rows are and the figures they show, by their hidden-column codes (sectionColumns.ts).</summary>
    private static readonly Dictionary<PortfolioSection, (string Rows, string[] Figures)> TableSectionColumns = new()
    {
        [PortfolioSection.PortfolioTable] = ("PORTFOLIO", BreakdownFigures),
        [PortfolioSection.InitiativeTable] = ("INITIATIVE", BreakdownFigures),
        [PortfolioSection.SectorTable] = ("SECTOR", BreakdownFigures),
        [PortfolioSection.StatusTable] = ("STATUS", ["PROJECTS", "PERCENT"]),
        [PortfolioSection.CurrentStageTable] = ("STAGE", ["PROJECTS", "VALUE"]),
    };

    /// <summary>Each table section's figure code and the column that draws it: the value is the registration budget summed, a field; the rest table figures.</summary>
    private static PortfolioTableColumn? SectionFigureColumn(string code) => code switch
    {
        "VALUE" => new PortfolioTableColumn(PortfolioTableColumnKind.Field, RegistrationBudgetField, PortfolioTableAggregation.Sum),
        "GAP" => new PortfolioTableColumn(PortfolioTableColumnKind.Measure, "GAP_POINTS", null),
        "PERCENT" => new PortfolioTableColumn(PortfolioTableColumnKind.Measure, "PROJECT_SHARE", null),
        "PROJECTS" or "MEASURED" or "AVERAGE_PLANNED" or "AVERAGE_ACTUAL" or "ON_PLAN" or "NEEDING_FOLLOW_UP" => new PortfolioTableColumn(PortfolioTableColumnKind.Measure, code, null),
        _ => null,
    };

    /// <summary>A governed widget as normal visuals: its titles, its span on the widget grid, and the visual drawing it at a place and size.</summary>
    private sealed record WidgetVisual(BilingualLabel Title, int Span, decimal Rows, Func<PortfolioVisualInput, PortfolioVisualInput> Draw);

    /// <summary>A donut of the projects by a CODE field's value, counting only the projects that have one of <paramref name="codes"/>.</summary>
    private static Func<PortfolioVisualInput, PortfolioVisualInput> CodeDonut(string field, string[] codes) => at => at with
    {
        VisualType = PortfolioVisualType.Donut,
        Values = [new PortfolioFieldValue(field, PortfolioFieldAggregation.Count)],
        GroupField = field,
        Filters = [new PortfolioFieldFilter(field, codes)],
    };

    /// <summary>A container of cards, one per figure, in its order.</summary>
    private static Func<PortfolioVisualInput, PortfolioVisualInput> CardsOf(params BoxCard[] cards) => at => Cards(at, cards);

    /// <summary>The governed widgets of the Portfolio dashboard in their published order (FG-01), each as the normal visual drawing the same figures.</summary>
    private static readonly (string Code, WidgetVisual Visual)[] Widgets =
    [
        ("PROJECTS_BY_LIFECYCLE", new(new("المشاريع حسب حالة دورة الحياة", "Projects by lifecycle state"), 6, WidgetChartRows, at => at with
        {
            VisualType = PortfolioVisualType.Donut, Measures = [PortfolioMeasure.Projects], GroupBy = PortfolioGroupBy.Status,
        })),
        ("PUBLISHED_HEALTH", new(new("الصحة العامة المنشورة", "Published Overall Project Health"), 6, WidgetChartRows,
            CodeDonut("PROGRESS.PUBLISHED_PROGRESS_SNAPSHOT.OVERALL_HEALTH", HealthCodes))),
        ("CURRENT_HEALTH", new(new("الصحة العامة الحالية", "Current Overall Project Health"), 4, WidgetChartRows,
            CodeDonut("PROGRESS.PROJECT_HEALTH_STATUS.OVERALL_HEALTH", HealthCodes))),
        ("SCHEDULE_HEALTH", new(new("صحة الجدول الزمني الحالية", "Current schedule health"), 4, WidgetChartRows,
            CodeDonut("SCHEDULE.SCHEDULE_HEALTH_STATUS.SCHEDULE_HEALTH", HealthCodes))),
        ("REPORTING_COMPLETENESS", new(new("اكتمال التقارير", "Reporting completeness"), 4, WidgetChartRows,
            CodeDonut("PROGRESS.REPORTING_COMPLETENESS.REPORTING_STATUS", ["UP_TO_DATE", "OVERDUE"]))),
        ("RISK_EXPOSURE", new(new("المخاطر المفتوحة حسب التصنيف", "Open risks by rating"), 6, WidgetChartRows, at => at with
        {
            VisualType = PortfolioVisualType.Column,
            Source = PortfolioRecordSource.Risks,
            Values = [new PortfolioFieldValue("RISK.RISK", PortfolioFieldAggregation.Count)],
            GroupField = "RISK.RATING",
            Filters = [new PortfolioFieldFilter("RISK.STATUS", OpenRiskStatuses)],
        })),
        ("KPI_CONDITION", new(new("حالة مؤشرات الأداء", "KPI condition"), 6, WidgetChartRows, CardsOf(
            SumCard("المؤشرات النشطة", "Active KPIs", "FINANCIAL_KPI.KPI_CONDITION.ACTIVE_ASSIGNMENTS"),
            SumCard("محقق للمستهدف", "On target", "FINANCIAL_KPI.KPI_CONDITION.RAG_GREEN"),
            SumCard("قريب من المستهدف", "Near target", "FINANCIAL_KPI.KPI_CONDITION.RAG_AMBER"),
            SumCard("بعيد عن المستهدف", "Off target", "FINANCIAL_KPI.KPI_CONDITION.RAG_RED"),
            SumCard("غير مُقيَّم", "Not rated", "FINANCIAL_KPI.KPI_CONDITION.RAG_UNKNOWN"),
            SumCard("لم يُرفع بعد", "Not yet reported", "FINANCIAL_KPI.KPI_CONDITION.NOT_PUBLISHED")))),
        ("PUBLISHED_FINANCIALS", new(new("الوضع المالي المنشور", "Published financial position"), 6, WidgetCardRows,
            FinancialCards("FINANCIAL_KPI.PUBLISHED_FINANCIAL_SNAPSHOT"))),
        ("CURRENT_FINANCIALS", new(new("الوضع المالي الحالي", "Current financial position"), 6, WidgetCardRows,
            FinancialCards("FINANCIAL_KPI.FINANCIAL_POSITION"))),
    ];

    private static Func<PortfolioVisualInput, PortfolioVisualInput> FinancialCards(string projection) => CardsOf(
        SumCard("الميزانية المعتمدة", "Approved budget", $"{projection}.APPROVED_BUDGET"),
        SumCard("المصروف الفعلي حتى تاريخه", "Actual expenditure to date", $"{projection}.ACTUAL_EXPENDITURE_TO_DATE"),
        SumCard("التقدير عند الإنجاز", "Forecast at completion", $"{projection}.FORECAST_AT_COMPLETION"));

    /// <summary>
    /// The design with every section that has a normal equivalent replaced by it, in its place in the reading order. A converted visual keeps its place, size,
    /// page and titles; where it needs more rows (a container of cards under its title bar, the widgets of a DASHBOARD_WIDGETS section laid out on their grid),
    /// the visuals below it on its page move down by as much. A container's child section becomes its equivalent where that is not itself a container.
    /// </summary>
    internal static IReadOnlyList<PortfolioVisualInput> WithoutSections(IReadOnlyList<PortfolioVisualInput> visuals)
    {
        ArgumentNullException.ThrowIfNull(visuals);
        if (!visuals.Any(v => v.Section is not null || (v.Children ?? []).Any(c => c.Section is not null)))
        {
            return visuals;
        }

        List<PortfolioVisualInput> result = [.. visuals];
        for (int index = 0; index < result.Count; index++)
        {
            PortfolioVisualInput visual = result[index];
            if (visual.Children is { } children && children.Any(c => c.Section is not null))
            {
                result[index] = visual = visual with
                {
                    Children = [.. children.Select(c => NormalOf(c) is [{ VisualType: not PortfolioVisualType.Container } single] ? single : c)],
                };
            }

            if (NormalOf(visual) is not { } normal)
            {
                continue;
            }

            decimal oldBottom = visual.LayoutRow + visual.LayoutHeight;
            decimal growth = normal.Max(n => n.LayoutRow + n.LayoutHeight) - oldBottom;
            result.RemoveAt(index);
            result.InsertRange(index, normal);
            if (growth > 0)
            {
                int page = visual.Page ?? 1;
                for (int other = 0; other < result.Count; other++)
                {
                    PortfolioVisualInput below = result[other];
                    if ((other < index || other >= index + normal.Count) && (below.Page ?? 1) == page && below.LayoutRow >= oldBottom)
                    {
                        result[other] = below with { LayoutRow = Math.Min(MaxRow, below.LayoutRow + growth) };
                    }
                }
            }

            index += normal.Count - 1;
        }

        return result;
    }

    /// <summary>The normal visuals drawing a section, or null when it has none (or is not a section).</summary>
    private static List<PortfolioVisualInput>? NormalOf(PortfolioVisualInput visual)
    {
        PortfolioVisualInput at = visual with
        {
            VisualType = PortfolioVisualType.Card,
            Section = null,
            WidgetCode = null,
            HiddenColumns = null,
            ShowLegend = null,
            LegendPosition = null,
            Measures = [],
            GroupBy = PortfolioGroupBy.None,
        };
        if (visual.Section is not { } section)
        {
            return null;
        }

        if (BoxSections.TryGetValue(section, out BoxCard[]? cards))
        {
            return [Cards(at, cards)];
        }

        if (TableSectionColumns.TryGetValue(section, out (string Rows, string[] Figures) shape))
        {
            HashSet<string> hidden = new(visual.HiddenColumns ?? [], StringComparer.Ordinal);
            List<PortfolioTableColumn> figures = [.. shape.Figures.Where(code => !hidden.Contains(code)).Select(SectionFigureColumn).OfType<PortfolioTableColumn>()];
            return
            [
                at with
                {
                    VisualType = PortfolioVisualType.Table,
                    Columns =
                    [
                        new PortfolioTableColumn(PortfolioTableColumnKind.Dimension, shape.Rows, PortfolioTableAggregation.None),
                        .. figures.Count == 0 ? [new PortfolioTableColumn(PortfolioTableColumnKind.Measure, "PROJECTS", null)] : figures,
                    ],
                    ShowTotals = true,
                },
            ];
        }

        return section switch
        {
            PortfolioSection.ProjectLocations => [at with { VisualType = PortfolioVisualType.Map, Measures = [PortfolioMeasure.Projects], GroupBy = PortfolioGroupBy.City }],
            PortfolioSection.DashboardWidget => Widgets.FirstOrDefault(w => w.Code == visual.WidgetCode).Visual is { } widget ? [Legend(widget.Draw(at), visual)] : null,
            PortfolioSection.DashboardWidgets => WidgetGrid(at),
            PortfolioSection.TopFollowUp => [TopFollowUp(at, visual.HiddenColumns)],
            PortfolioSection.EntityCompletion => [EntityCompletionGauge(at)],
            PortfolioSection.EntityCompletionTable => [EntityCompletionTable(at, visual.HiddenColumns)],
            // Drawn above: the box and table sections.
            PortfolioSection.PortfolioTable or PortfolioSection.InitiativeTable or PortfolioSection.SectorTable or PortfolioSection.StatusTable
                or PortfolioSection.CurrentStageTable or PortfolioSection.OnPlanCounts or PortfolioSection.FollowUpReasons => null,
            _ => null,
        };
    }

    /// <summary>The period the entity completion section opened on (it chose This month first), as a date filter on the request's issue date.</summary>
    private static readonly PortfolioFieldFilter IssuedThisMonth = new(PortfolioUpdateRequestFields.IssuedDate, ["THIS_MONTH"]);

    /// <summary>
    /// The entity completion donut as a gauge of the share of this month's update requests that AHDA accepted. The section showed the simple average of each
    /// entity's rate; the gauge shows the share of all requests, which weighs an entity by its requests.
    /// </summary>
    private static PortfolioVisualInput EntityCompletionGauge(PortfolioVisualInput at) => at with
    {
        VisualType = PortfolioVisualType.Gauge,
        Source = PortfolioRecordSource.UpdateRequests,
        Values = [new PortfolioFieldValue(PortfolioUpdateRequestFields.Accepted, PortfolioFieldAggregation.ShareTrue)],
        Filters = [IssuedThisMonth],
    };

    /// <summary>
    /// The entity completion table as a column table of this month's update requests by entity: issued, submitted, accepted, overdue and the accepted share
    /// (the completion rate), less the columns it hid.
    /// </summary>
    private static PortfolioVisualInput EntityCompletionTable(PortfolioVisualInput at, IReadOnlyList<string>? hiddenColumns)
    {
        HashSet<string> hidden = new(hiddenColumns ?? [], StringComparer.Ordinal);
        (string Code, PortfolioTableColumn Column)[] figures =
        [
            ("ISSUED", Field(PortfolioUpdateRequestFields.Request, PortfolioTableAggregation.Count)),
            ("SUBMITTED", Field(PortfolioUpdateRequestFields.Submitted, PortfolioTableAggregation.CountTrue)),
            ("ACCEPTED", Field(PortfolioUpdateRequestFields.Accepted, PortfolioTableAggregation.CountTrue)),
            ("OVERDUE", Field(PortfolioUpdateRequestFields.Overdue, PortfolioTableAggregation.CountTrue)),
            ("PERCENT", Field(PortfolioUpdateRequestFields.Accepted, PortfolioTableAggregation.ShareTrue)),
        ];
        List<PortfolioTableColumn> shown = [.. figures.Where(f => !hidden.Contains(f.Code)).Select(f => f.Column)];
        return at with
        {
            VisualType = PortfolioVisualType.Table,
            Source = PortfolioRecordSource.UpdateRequests,
            Columns =
            [
                Field(PortfolioUpdateRequestFields.Entity, PortfolioTableAggregation.None),
                .. shown.Count == 0 ? [figures[0].Column] : shown,
            ],
            ShowTotals = true,
            Filters = [IssuedThisMonth],
        };
    }

    /// <summary>The top 10 projects to follow up's rows, as the section listed them.</summary>
    private const int TopFollowUpRows = 10;

    /// <summary>
    /// The top 10 projects to follow up as a column table of the projects-to-follow-up source, limited to 10 rows: the reason first and the next action's due
    /// date second, as the rows run (the most urgent reason first, the soonest due first, none last), then the project, its portfolio, the obstacle and the next
    /// action, less the columns it hid (the project is always kept: a row is one project).
    /// </summary>
    private static PortfolioVisualInput TopFollowUp(PortfolioVisualInput at, IReadOnlyList<string>? hiddenColumns)
    {
        HashSet<string> hidden = new(hiddenColumns ?? [], StringComparer.Ordinal);
        (string Code, string Field)[] shown =
        [
            ("REASON", PortfolioFollowUpFields.Reason),
            ("DUE", PortfolioFollowUpFields.NextActionDueDate),
            ("TITLE", PortfolioFollowUpFields.Project),
            ("PORTFOLIO", PortfolioFollowUpFields.Portfolio),
            ("OBSTACLE", PortfolioFollowUpFields.CurrentObstacle),
            ("NEXT_ACTION", PortfolioFollowUpFields.NextAction),
        ];
        return at with
        {
            VisualType = PortfolioVisualType.Table,
            Source = PortfolioRecordSource.FollowUp,
            Columns =
            [
                .. shown.Where(c => c.Code is "TITLE" or "DUE" || !hidden.Contains(c.Code))
                    .Select(c => Field(c.Field, PortfolioTableAggregation.None)),
            ],
            ShowTotals = false,
            RowLimit = TopFollowUpRows,
        };
    }

    private static PortfolioTableColumn Field(string key, PortfolioTableAggregation aggregation) => new(PortfolioTableColumnKind.Field, key, aggregation);

    /// <summary>A donut keeps its section's legend settings; no other visual takes them.</summary>
    private static PortfolioVisualInput Legend(PortfolioVisualInput normal, PortfolioVisualInput section) =>
        normal.VisualType == PortfolioVisualType.Donut
            ? normal with { ShowLegend = section.ShowLegend, LegendPosition = section.LegendPosition }
            : normal with { ShowLegend = null, LegendPosition = null };

    /// <summary>
    /// A DASHBOARD_WIDGETS section's widgets, each its own visual titled with the widget's title, laid out row by row from the section's place on the
    /// widget grid's spans (each row's spans add up to twelve).
    /// </summary>
    private static List<PortfolioVisualInput> WidgetGrid(PortfolioVisualInput at)
    {
        List<PortfolioVisualInput> visuals = [];
        decimal column = 0;
        decimal row = at.LayoutRow;
        decimal rowHeight = 0;
        foreach ((string _, WidgetVisual widget) in Widgets)
        {
            if (column + widget.Span > Columns)
            {
                column = 0;
                row += rowHeight;
                rowHeight = 0;
            }

            PortfolioVisualInput place = at with
            {
                Title = widget.Title,
                LayoutColumn = column,
                LayoutRow = row,
                LayoutWidth = widget.Span,
                LayoutHeight = widget.Rows,
                ShowLegend = null,
                LegendPosition = null,
            };
            visuals.Add(widget.Draw(place));
            column += widget.Span;
            rowHeight = Math.Max(rowHeight, widget.Rows);
        }

        return visuals;
    }

    /// <summary>
    /// A container at a place holding a card per figure: in as few rows as keep each card two columns wide or more, the cards shared out evenly between them
    /// and as tall as the container's rows under its title bar allow, 1.5 rows at least (the container then grows to hold them).
    /// </summary>
    private static PortfolioVisualInput Cards(PortfolioVisualInput at, BoxCard[] cards)
    {
        int rows = (int)Math.Ceiling(cards.Length / Math.Max(1m, Math.Floor(at.LayoutWidth / BoxCardMinColumns)));
        int perRow = (int)Math.Ceiling(cards.Length / (decimal)rows);
        decimal cardWidth = Math.Floor(at.LayoutWidth / perRow * 10) / 10;
        decimal cardRows = Math.Max(BoxCardRows, Math.Floor((at.LayoutHeight - 1) / rows * 10) / 10);
        return at with
        {
            VisualType = PortfolioVisualType.Container,
            Measures = [],
            GroupBy = PortfolioGroupBy.None,
            ShowLegend = null,
            LegendPosition = null,
            LayoutHeight = Math.Min(MaxHeight, Math.Max(at.LayoutHeight, 1 + (rows * cardRows))),
            Children =
            [
                .. cards.Select((card, index) => new PortfolioVisualInput(
                    card.Title, PortfolioVisualType.Card, card.Measure is { } measure ? [measure] : [], PortfolioGroupBy.None,
                    index % perRow * cardWidth, index / perRow * cardRows, cardWidth, cardRows,
                    Values: card.Value is { } value ? [value] : null)),
            ],
        };
    }
}
