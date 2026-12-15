using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.MasterDataConfig.Contracts.Resolution;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Application.Features.Project.FollowUp;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// One value a visual draws: a field of the data catalogue (<see cref="PortfolioFieldDescriptor.Key"/>) and its calculation. A line's value may be drawn on
/// its secondary y-axis when <paramref name="Secondary"/> is true (the 8 Dec 2026 field wells); null is the primary axis, and is what any other value carries.
/// </summary>
public sealed record PortfolioFieldValue(
    string Field, PortfolioFieldAggregation Aggregation,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? Secondary = null);

/// <summary>
/// A visual's filter: a CODE field key or a dimension key (<c>PROJECT.&lt;GROUP_BY&gt;</c>) and the values that pass. A project passes when its value is
/// one of them; a value not revealed, and a dimension's null key, never passes. A date field's values are years (<c>2026</c>), months (<c>2026-03</c>) or a
/// period counted back from today (12 Dec 2026): <c>THIS_MONTH</c>, <c>LAST_THREE_MONTHS</c> (this month and the two before it) or <c>THIS_YEAR</c>.
/// </summary>
public sealed record PortfolioFieldFilter(string Field, IReadOnlyList<string> Values);

/// <summary>What a visual grouped by a date field groups by: the year (key <c>2026</c>) or the month (key <c>2026-03</c>).</summary>
public enum PortfolioDateUnit
{
    Year = 1,
    Month = 2,
}

/// <summary>
/// What a visual's rows are (the 20 Nov 2026 record sources, dashboard-designer-record-sources.md): one per project (the default; null means it), one per
/// risk the caller may see of the same projects, read through the Risk module (<see cref="IPortfolioRiskReader"/>), or one per update request issued to an
/// external entity for them (12 Dec 2026), read through the ExternalParticipation module (<see cref="IPortfolioUpdateRequestReader"/>), or one per project
/// of them that needs follow-up (12 Dec 2026), with its reason and next action (<see cref="PortfolioFollowUpReader"/>).
/// </summary>
public enum PortfolioRecordSource
{
    Projects = 1,
    Risks = 2,
    UpdateRequests = 3,
    FollowUp = 4,
}

/// <summary>Which end of a visual's ranked rows it keeps (12 Dec 2026, as Power BI's Top N): the highest figures first, or the lowest.</summary>
public enum PortfolioRankOrder
{
    Highest = 1,
    Lowest = 2,
}

/// <summary>
/// Where a visual's legend goes (9 Dec 2026, as Power BI's legend position): over, under, or at the left or right of its chart; null is Auto, the
/// place that gives the chart the most room. Kept on a pie, a donut, a <see cref="PortfolioSection.DashboardWidget"/> section and a column, bar or line chart.
/// </summary>
public enum PortfolioLegendPosition
{
    Top = 1,
    Bottom = 2,
    Left = 3,
    Right = 4,
}

/// <summary>
/// The colour a chart with a Legend draws one of its Legend's values in (9 Dec 2026, as Power BI's legend colours): the value's key (a code, yes/no or
/// item id; null for the projects with none), and a colour as <c>#RRGGBB</c>. A value with no colour set takes the chart's palette.
/// </summary>
public sealed record PortfolioLegendColor(string? Key, string Color);

/// <summary>A chart's category axis (the 19 Nov 2026 axes): shown or hidden, and a title in both languages or none.</summary>
public sealed record PortfolioAxis(bool Show, BilingualLabel? Title);

/// <summary>
/// A chart's value axis (the 19 Nov 2026 axes): shown or hidden, a title or none, a start and an end (null = automatic; the start below the end when both
/// are given) and whether gridlines are drawn.
/// </summary>
public sealed record PortfolioValueAxis(bool Show, BilingualLabel? Title, decimal? Min, decimal? Max, bool Gridlines);

/// <summary>How a bar, column or line chart draws its axes (the 19 Nov 2026 axes, dashboard-designer-axes.md); absent means the defaults: both axes shown, no titles, an automatic range and gridlines.</summary>
public sealed record PortfolioAxes(PortfolioAxis Category, PortfolioValueAxis Value)
{
    /// <summary>Both axes shown, no titles, an automatic range and gridlines.</summary>
    public static PortfolioAxes Default { get; } = new(new PortfolioAxis(Show: true, Title: null), new PortfolioValueAxis(Show: true, Title: null, null, null, Gridlines: true));
}

/// <summary>How large a text box's words are drawn (the 20 Nov 2026 text box), from small to a heading.</summary>
public enum PortfolioTextSize
{
    Small = 1,
    Normal = 2,
    Large = 3,
    Heading = 4,
}

/// <summary>Where a text box's lines are aligned, counted from the reading start: <see cref="Start"/> is the right in Arabic.</summary>
public enum PortfolioTextAlign
{
    Start = 1,
    Center = 2,
    End = 3,
}

/// <summary>Where a text box's lines sit within its box, from the top (the 20 Nov 2026 text formatting).</summary>
public enum PortfolioTextVerticalAlign
{
    Top = 1,
    Middle = 2,
    Bottom = 3,
}

/// <summary>
/// What a <see cref="PortfolioVisualType.Text"/> visual says (the 20 Nov 2026 text box, dashboard-designer-map-text.md): its words in both languages, each
/// 1–2000 characters once trimmed with its line breaks (<c>\n</c>) kept, how large and where they are drawn, and whether in bold. Its formatting (the 20 Nov
/// 2026 text formatting, dashboard-designer-text-format.md) is optional, each absent property its default, so a text box saved before reads as it was drawn:
/// <paramref name="FontSize"/> a whole 8–96 px or null for the <paramref name="Size"/> preset; <paramref name="Color"/> and <paramref name="BorderColor"/> a
/// <c>#RRGGBB</c> colour or null for the theme's; <paramref name="Background"/> <c>CARD</c> (the visuals' card colour), <c>NONE</c> or a colour.
/// </summary>
public sealed record PortfolioTextBox(
    string Ar, string En, PortfolioTextSize Size, PortfolioTextAlign Align, bool Bold, decimal? FontSize = null, bool Italic = false, bool Underline = false,
    string? Color = null, string Background = PortfolioTextBox.NoBackground, bool Border = false, string? BorderColor = null,
    PortfolioTextVerticalAlign VerticalAlign = PortfolioTextVerticalAlign.Top)
{
    /// <summary>The longest the words are in each language, once trimmed.</summary>
    public const int MaxLength = 2000;

    /// <summary>The smallest custom font size, in px.</summary>
    public const int MinFontSize = 8;

    /// <summary>The largest custom font size, in px.</summary>
    public const int MaxFontSize = 96;

    /// <summary>The background of the visuals' cards (white in the light theme, the dark card in the dark).</summary>
    public const string CardBackground = "CARD";

    /// <summary>No background: the text is drawn on the dashboard itself. A text box saved before its formatting has none.</summary>
    public const string NoBackground = "NONE";
}

/// <summary>
/// How a <see cref="PortfolioVisualType.Map"/> visual is drawn (the 20 Nov 2026 map visual, dashboard-designer-map-visual.md): whether the list of regions and
/// cities is shown beside the map, and whether each marker carries its number. Absent, both are shown.
/// </summary>
public sealed record PortfolioMapOptions(bool ShowList = true, bool ShowCounts = true)
{
    /// <summary>The list and the numbers both shown: a map sent without options.</summary>
    public static PortfolioMapOptions Default { get; } = new();
}

/// <summary>
/// A heatmap's own name for one value of its rows' or columns' field (24 Nov 2026: "(5) مُرجّح", as the risk methodology guide names its levels): the value's
/// key as the cells carry it (a level <c>5</c>, a code, <c>TRUE</c>, an item's id) and its name in both languages.
/// </summary>
public sealed record PortfolioHeatmapLabel(string Key, BilingualLabel Label);

/// <summary>A heatmap's names for its rows' and columns' values; a value it does not name keeps the field's own.</summary>
public sealed record PortfolioHeatmapLabels(IReadOnlyList<PortfolioHeatmapLabel> Rows, IReadOnlyList<PortfolioHeatmapLabel> Columns)
{
    /// <summary>The most values one axis names.</summary>
    public const int MaxLabels = 30;

    /// <summary>The longest name, in either language, once trimmed.</summary>
    public const int MaxLength = 40;
}

/// <summary>
/// A visual as the designer sends it: a title in both languages, a type, one to three measures, a grouping and a place on the grid; or, as a
/// <see cref="PortfolioVisualType.Section"/>, one of the dashboard's own sections and no measure. Since 18 Nov 2026 a visual may draw
/// <paramref name="Values"/> of the data catalogue instead of measures, be grouped by a CODE field (<paramref name="GroupField"/>) and narrowed by
/// <paramref name="Filters"/>; grouped by a date field, it names the <paramref name="GroupDateUnit"/> (the 18 Nov 2026 more fields). A bar, column or line
/// chart may set its <paramref name="Axes"/> (the 19 Nov 2026 axes). A <see cref="PortfolioSection.DashboardWidget"/> section names the governed widget it
/// draws by its <paramref name="WidgetCode"/> (the 19 Nov 2026 widgets); any other visual names none. A <see cref="PortfolioVisualType.Container"/> draws
/// nothing of its own and holds <paramref name="Children"/> (the 19 Nov 2026 containers), placed on its inner grid; any other visual holds none. A table
/// section names the columns it does not show in <paramref name="HiddenColumns"/> (the 20 Nov 2026 table columns); null or empty shows them all. A
/// <see cref="PortfolioVisualType.Table"/> may draw <paramref name="Columns"/> instead of measures or values (the 20 Nov 2026 Power BI-style table), with
/// a totals row unless <paramref name="ShowTotals"/> is false; null or empty draws none. A <see cref="PortfolioVisualType.Text"/> visual says its
/// <paramref name="Text"/> and draws nothing else (the 20 Nov 2026 text box); any other visual has none. A <see cref="PortfolioVisualType.Map"/> draws one
/// figure per city or region and may set its <paramref name="Map"/> options (the 20 Nov 2026 map visual); any other visual has none. A card, chart, line or
/// table counts the risks of its projects instead when its <paramref name="Source"/> is <see cref="PortfolioRecordSource.Risks"/> (the 20 Nov 2026 record
/// sources); null is <see cref="PortfolioRecordSource.Projects"/>. A <see cref="PortfolioVisualType.Heatmap"/> is grouped by two fields, its rows by
/// <paramref name="GroupField"/> and its columns by <paramref name="ColumnField"/> (the 22 Nov 2026 heatmap), and may name their values in <paramref name="Labels"/>.
/// A <see cref="PortfolioVisualType.Column"/>, <see cref="PortfolioVisualType.Bar"/> or <see cref="PortfolioVisualType.Line"/> may split its one figure by
/// <paramref name="ColumnField"/>, its Legend (the 8 Dec 2026 field wells): a series per value of that field. Any other visual has neither. A top-level visual is on its <paramref name="Page"/> of the design, from 1 (the 1 Dec 2026 pages); null is page 1. A child
/// names none: it is on its container's page. A <see cref="PortfolioVisualType.Pie"/> or <see cref="PortfolioVisualType.Donut"/>, and a
/// <see cref="PortfolioSection.DashboardWidget"/> section whose widget draws a donut, draws its legend unless <paramref name="ShowLegend"/> is false
/// (1 Dec 2026); it is kept on no other visual. Those, and a column, bar or line chart, put their legend at <paramref name="LegendPosition"/> (9 Dec 2026);
/// null is Auto.
/// A chart with a Legend may set a colour per Legend value in <paramref name="LegendColors"/> (9 Dec 2026).
/// A <see cref="PortfolioVisualType.Card"/> or <see cref="PortfolioVisualType.Gauge"/> writes its coverage note under its figure ("1 of 177 projects
/// have a value") unless <paramref name="ShowCoverage"/> is false (11 Dec 2026); it is kept on no other visual. A column table shows only its first
/// <paramref name="RowLimit"/> rows (12 Dec 2026, 1 to 500, as Power BI's Top N), and a chart, line, map or heatmap only that many of its groups (13 Dec
/// 2026; a heatmap of its rows); null shows them all; any other visual takes none. With a row limit, the visual ranks its rows by one of its figures — a
/// column table's calculated column, any other visual's value or measure — at <paramref name="RankColumn"/> (from 0), the <paramref name="RankOrder"/>
/// end first (null: the highest), before it keeps its first rows; a column table may name none, its rows then running in their grouped order. A visual
/// that draws figures may say how each is written in <paramref name="Formats"/> (13 Dec 2026, the figure format): its style, decimal places and units.
/// </summary>
public sealed record PortfolioVisualInput(
    BilingualLabel? Title, PortfolioVisualType VisualType, IReadOnlyList<PortfolioMeasure> Measures, PortfolioGroupBy GroupBy, decimal LayoutColumn, decimal LayoutRow, decimal LayoutWidth,
    decimal LayoutHeight, PortfolioSection? Section = null, IReadOnlyList<PortfolioFieldValue>? Values = null, string? GroupField = null,
    IReadOnlyList<PortfolioFieldFilter>? Filters = null, PortfolioDateUnit? GroupDateUnit = null, PortfolioAxes? Axes = null, string? WidgetCode = null,
    IReadOnlyList<PortfolioVisualInput>? Children = null, IReadOnlyList<string>? HiddenColumns = null, IReadOnlyList<PortfolioTableColumn>? Columns = null,
    bool? ShowTotals = null, PortfolioTextBox? Text = null, PortfolioMapOptions? Map = null, PortfolioRecordSource? Source = null, string? ColumnField = null,
    PortfolioHeatmapLabels? Labels = null, int? Page = null, bool? ShowLegend = null, PortfolioLegendPosition? LegendPosition = null, IReadOnlyList<PortfolioLegendColor>? LegendColors = null,
    bool? ShowCoverage = null, int? RowLimit = null, int? RankColumn = null, PortfolioRankOrder? RankOrder = null,
    IReadOnlyList<PortfolioFigureFormat>? Formats = null);

/// <summary>
/// One page of a design (the 1 Dec 2026 pages): the names its designer gave it in Arabic and English (2 Dec 2026), trimmed, or null for an unnamed page,
/// which the dashboard calls "Page n".
/// </summary>
public sealed record PortfolioDesignPage(BilingualLabel? Name);

/// <summary>The fields the designer offers, in the register's order.</summary>
public sealed record PortfolioDesignFields(IReadOnlyList<PortfolioFieldDescriptor> Fields);

/// <summary>The whole design, in reading order, with its <paramref name="Pages"/> in order (the 1 Dec 2026 pages); null is one unnamed page.</summary>
public sealed record PortfolioDesignInput(IReadOnlyList<PortfolioVisualInput> Visuals, IReadOnlyList<PortfolioDesignPage?>? Pages = null)
{
    /// <summary>
    /// The visuals of a design, the containers' children counted: 120 since 9 Dec 2026 (was 60), as the fixed sections read as normal visuals bring their
    /// cards (dashboard-designer-normal-visuals.md).
    /// </summary>
    public const int MaxVisuals = 120;

    /// <summary>The children of one container.</summary>
    public const int MaxChildren = 20;
}

/// <summary>
/// One group of a visual: its key (an item, department or entity id, a status, stage or on-plan code; null for the projects with none, and for the one group of an
/// ungrouped visual), the stage's name when it is a stage, and one value per measure in the visual's order. A value is null when it cannot be calculated (an average
/// with nothing measured) or the caller may not see it (an amount). <see cref="Measured"/> and <see cref="ValueEntered"/> say how many projects the averages and the
/// value cover. <see cref="Records"/> is how many records (risks, update requests, follow-up items) a visual of a record source counts in the group; null on a visual
/// of projects. <see cref="Projects"/> stays the distinct projects they belong to.
/// </summary>
/// A heatmap's group is one cell: <see cref="Key"/> and <see cref="Label"/> name its row, <see cref="ColumnKey"/> and <see cref="ColumnLabel"/> its column;
/// both are null on any other visual.
public sealed record PortfolioVisualGroup(
    string? Key, BilingualLabel? Label, int Projects, int Measured, int ValueEntered, IReadOnlyList<decimal?> Values, OnPlanStatus? OnPlan,
    string? ColumnKey = null, BilingualLabel? ColumnLabel = null, int? Records = null);

/// <summary>A visual with its figures; <see cref="Groups"/> is null when the caller holds no permission for its grouping, and the dashboard leaves it out.</summary>
/// A section carries no groups of its own (an empty list): the dashboard draws it from the insights and the dashboard view, each under its own permission.
/// A visual of field values has a value per entry of <c>Values</c>, in order, and <c>OnPlan</c> null; it echoes its values, grouping field and filters, and
/// <c>ValueTypes</c> gives each value's field type, so a viewer without <c>DASHBOARD_DESIGN</c> (who cannot read the catalogue) formats it; null for fixed
/// measures and a section. A bar, column or line chart echoes its <c>Axes</c> as set (null for the defaults); a <c>DASHBOARD_WIDGET</c> section its
/// <c>WidgetCode</c>. A container carries no groups of its own (an empty list) and its <c>Children</c>, in order, each calculated as a top-level visual is;
/// <c>Children</c> is null on any other visual. A table section echoes its <c>HiddenColumns</c> (null when it shows every column). A column table echoes
/// its <c>Columns</c> and <c>ShowTotals</c>, has no groups (an empty list) and its figures in <c>Table</c>; both are null without its permissions. A text box
/// has no groups (an empty list) and echoes its <c>Text</c>, null on any other visual. A map has a group per place (the place's item id; null for the
/// projects with none) as a bar chart grouped by city or region has, and echoes its <c>Map</c> options, the defaults when it was sent none; null on any
/// other visual. A visual of risks echoes its <c>Source</c> (null for a visual of projects, however it was sent). A top-level visual carries its
/// <c>Page</c>, from 1 (the 1 Dec 2026 pages); a child carries null, being on its container's page. A pie or donut whose legend is off echoes
/// <c>ShowLegend</c> false; null otherwise, and on any other visual. A visual that keeps a legend position echoes its <c>LegendPosition</c> (null for Auto).
/// A chart with a Legend echoes its <c>LegendColors</c> (null when none is set).
/// A card or gauge whose coverage note is off echoes <c>ShowCoverage</c> false; null otherwise, and on any other visual. A column table, chart, line, map
/// or heatmap echoes its <c>RowLimit</c>, null when it shows every row, and its <c>RankColumn</c> and <c>RankOrder</c>, null when a table's rows run in
/// their grouped order. A visual that draws figures echoes the <c>Formats</c> it keeps (<see cref="PortfolioDesignService.FormatsOf"/>), null when it
/// has none: its figures are the same numbers with or without them.
public sealed record PortfolioVisualResult(
    BilingualLabel? Title, PortfolioVisualType VisualType, IReadOnlyList<PortfolioMeasure> Measures, PortfolioGroupBy GroupBy, decimal LayoutColumn, decimal LayoutRow, decimal LayoutWidth,
    decimal LayoutHeight, IReadOnlyList<PortfolioVisualGroup>? Groups, PortfolioSection? Section = null, IReadOnlyList<PortfolioFieldValue>? Values = null,
    string? GroupField = null, IReadOnlyList<PortfolioFieldFilter>? Filters = null, IReadOnlyList<PortfolioFieldType>? ValueTypes = null,
    PortfolioDateUnit? GroupDateUnit = null, PortfolioAxes? Axes = null, string? WidgetCode = null, IReadOnlyList<PortfolioVisualResult>? Children = null,
    IReadOnlyList<string>? HiddenColumns = null, IReadOnlyList<PortfolioTableColumn>? Columns = null, bool? ShowTotals = null, PortfolioTableResult? Table = null,
    PortfolioTextBox? Text = null, PortfolioMapOptions? Map = null, PortfolioRecordSource? Source = null, string? ColumnField = null,
    PortfolioHeatmapLabels? Labels = null, int? Page = null, bool? ShowLegend = null, PortfolioLegendPosition? LegendPosition = null, IReadOnlyList<PortfolioLegendColor>? LegendColors = null,
    bool? ShowCoverage = null, int? RowLimit = null, int? RankColumn = null, PortfolioRankOrder? RankOrder = null,
    IReadOnlyList<PortfolioFigureFormat>? Formats = null);

/// <summary>
/// The Portfolio dashboard's design with its figures. <see cref="IsStandard"/> is true while nobody has saved a design. <see cref="Pages"/> lists the design's
/// pages in order, at least one (the 1 Dec 2026 pages). <see cref="IsPersonal"/> is true for the caller's own design (2 Dec 2026), which only they see.
/// </summary>
public sealed record PortfolioDesignView(
    bool IsStandard, DateTimeOffset? UpdatedAt, IReadOnlyList<PortfolioVisualResult> Visuals, IReadOnlyList<PortfolioDesignPage> Pages, bool IsPersonal = false);

/// <summary>
/// The Portfolio dashboard's designer (17 Nov 2026): the Portfolio Manager places, sizes, adds and removes visuals for everyone, with no approval. A visual is a
/// fixed type, measures and a grouping, never an expression (BR-DSH-030); its figures are those of the insights, over the same projects
/// (<see cref="PortfolioProjectRows"/>), each grouping under the insights permission that shows that breakdown.
/// </summary>
public interface IPortfolioDesignService
{
    /// <summary>
    /// The caller's own design when they saved one (2 Dec 2026, <c>isPersonal</c>), else the shared saved design, or the standard one, with the caller's figures under
    /// the filters.
    /// </summary>
    public Task<PortfolioDesignView> GetAsync(Guid callerId, PortfolioInsightFilters filters, CancellationToken cancellationToken);

    /// <summary>A design not yet saved, with the caller's figures: what the designer shows while editing.</summary>
    public Task<AdministrationResult<PortfolioDesignView>> PreviewAsync(Guid callerId, PortfolioDesignInput design, PortfolioInsightFilters filters, CancellationToken cancellationToken);

    /// <summary>Replaces a design as a whole: the shared one, or with <paramref name="own"/> the caller's own (2 Dec 2026), which only they see.</summary>
    public Task<AdministrationResult<PortfolioDesignView>> SaveAsync(Guid callerId, PortfolioDesignInput design, bool own, CancellationToken cancellationToken);

    /// <summary>Takes the shared design back to the standard one; each user's own design is kept.</summary>
    public Task ResetAsync(CancellationToken cancellationToken);

    /// <summary>Deletes the caller's own design, so they see the shared one again. One that is not there is not an error.</summary>
    public Task DeleteOwnAsync(Guid callerId, CancellationToken cancellationToken);

    /// <summary>
    /// The fields a visual of <paramref name="source"/> may draw, group by or filter on: the data catalogue's for projects (null), the risk fields for risks
    /// (the 20 Nov 2026 record sources).
    /// </summary>
    public Task<PortfolioDesignFields> GetFieldsAsync(PortfolioRecordSource? source, CancellationToken cancellationToken);
}

/// <summary>The <c>project.portfolio_visual</c> table.</summary>
public interface IPortfolioVisualRepository
{
    /// <summary>The visuals of one design, in reading order: the shared one for a null owner, else that user's own (2 Dec 2026).</summary>
    public Task<IReadOnlyList<PortfolioVisual>> ListAsync(Guid? ownerUserId, CancellationToken cancellationToken);

    /// <summary>The <c>project.portfolio_page</c> rows of one design, in page order (the 1 Dec 2026 pages).</summary>
    public Task<IReadOnlyList<PortfolioPage>> ListPagesAsync(Guid? ownerUserId, CancellationToken cancellationToken);

    /// <summary>
    /// Deletes one design's visuals and pages and adds <paramref name="visuals"/> and <paramref name="pages"/> (theirs), in one save: a container before its children.
    /// </summary>
    public Task ReplaceAsync(Guid? ownerUserId, IReadOnlyList<PortfolioVisual> visuals, IReadOnlyList<PortfolioPage> pages, CancellationToken cancellationToken);
}

/// <inheritdoc cref="IPortfolioDesignService"/>
internal sealed partial class PortfolioDesignService(
    IPortfolioVisualRepository repository, PortfolioProjectRows projectRows, IAuthorizationEngine engine, OnPlanPolicy onPlanPolicy, IConfigurationResolver resolver,
    IPortfolioFieldReader fieldReader, IPortfolioRiskReader riskReader, IPortfolioUpdateRequestReader updateRequestReader, PortfolioFollowUpReader followUpReader, IMasterDataResolver masterData, IOrganizationDirectory organizations, TimeProvider timeProvider)
    : IPortfolioDesignService
{
    public const int MaxTitleLength = 100;
    private const decimal Columns = 12;
    private const decimal MaxHeight = 24;

    /// <summary>The last row a visual may start on: <c>layout_row</c> is <c>numeric(4,1)</c>.</summary>
    private const decimal MaxRow = 999.9m;
    private const int MaxFilters = 5;
    private const int MaxFilterValues = 20;
    private const int MaxAxisTitleLength = 60;
    private const decimal AxisLimit = 1_000_000_000_000m;
    private const int MaxWidgetCodeLength = 50;
    private const int MaxHiddenColumns = 20;
    private const string True = "TRUE";
    private const string False = "FALSE";

    /// <summary>
    /// The fixed measures a map draws (the 20 Nov 2026 map visual): any count or amount, never an average or the gap, which mean nothing summed over a place.
    /// </summary>
    private static readonly HashSet<PortfolioMeasure> MapMeasures =
    [
        .. Enum.GetValues<PortfolioMeasure>().Where(m => m is not (PortfolioMeasure.AveragePlanned or PortfolioMeasure.AverageActual or PortfolioMeasure.GapPoints)),
    ];
    private static readonly DateOnly UnixEpoch = new(1970, 1, 1);

    /// <summary>The sections drawn as a table whose columns a design may hide (the 20 Nov 2026 table columns).</summary>
    private static readonly HashSet<PortfolioSection> TableSections =
    [
        PortfolioSection.PortfolioTable, PortfolioSection.InitiativeTable, PortfolioSection.SectorTable, PortfolioSection.StatusTable,
        PortfolioSection.CurrentStageTable, PortfolioSection.TopFollowUp, PortfolioSection.EntityCompletionTable,
    ];

    /// <summary>
    /// The dimension keys a filter takes: <c>PROJECT.&lt;GROUP_BY&gt;</c> for each project attribute a visual groups by (<c>PROJECT.STATUS</c>,
    /// <c>PROJECT.SECTOR</c>, …); a visual itself groups by one through <see cref="PortfolioVisualInput.GroupBy"/>.
    /// </summary>
    internal static IReadOnlyDictionary<string, PortfolioGroupBy> Dimensions { get; } = Enum.GetValues<PortfolioGroupBy>()
        .Where(g => g != PortfolioGroupBy.None).ToDictionary(g => $"PROJECT.{Code(g)}", StringComparer.Ordinal);

    /// <summary><c>project.portfolio_visual.data_fields</c>, <c>axes</c> and <c>text_box</c> as the API writes the same properties: camelCase, enumerations UPPER_SNAKE (R-19).</summary>
    private static readonly JsonSerializerOptions StoredJson = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper, allowIntegerValues: false) },
    };

    /// <summary>The design before anyone changes it: the six headline cards and the two charts by portfolio, as the dashboard drew them.</summary>
    public static IReadOnlyList<PortfolioVisualInput> StandardDesign { get; } =
    [
        Card("المشاريع المسجلة", "Registered projects", 0, 0, [PortfolioMeasure.Projects, PortfolioMeasure.InProgress]),
        Card("إجمالي القيمة", "Total value", 4, 0, [PortfolioMeasure.ValueSar]),
        Card("متوسط المخطط", "Average planned", 8, 0, [PortfolioMeasure.AveragePlanned]),
        Card("متوسط الفعلي", "Average actual", 0, 2, [PortfolioMeasure.AverageActual]),
        Card("الفارق (نقاط)", "Gap (points)", 4, 2, [PortfolioMeasure.GapPoints]),
        Card("تحتاج متابعة", "Needing follow-up", 8, 2, [PortfolioMeasure.NeedingFollowUp, PortfolioMeasure.OverdueActions]),
        new(new BilingualLabel("المشاريع حسب المحفظة", "Projects by portfolio"), PortfolioVisualType.Bar, [PortfolioMeasure.Projects], PortfolioGroupBy.Portfolio, 0, 4, 6, 5),
        new(new BilingualLabel("المخطط والفعلي حسب المحفظة", "Planned and actual by portfolio"), PortfolioVisualType.Column,
            [PortfolioMeasure.AveragePlanned, PortfolioMeasure.AverageActual], PortfolioGroupBy.Portfolio, 6, 4, 6, 5),
        new(new BilingualLabel("المشاريع حسب الحالة", "Projects by status"), PortfolioVisualType.Bar, [PortfolioMeasure.Projects], PortfolioGroupBy.Status, 0, 9, 6, 5),
        new(new BilingualLabel("المشاريع حسب المرحلة", "Projects by stage"), PortfolioVisualType.Bar, [PortfolioMeasure.Projects], PortfolioGroupBy.Stage, 6, 9, 6, 5),
        new(new BilingualLabel("مؤشر الالتزام بالخطة", "On-plan indicator"), PortfolioVisualType.Donut, [PortfolioMeasure.Projects], PortfolioGroupBy.OnPlan, 0, 14, 6, 5),
        Section("نسبة إنجاز التحديثات حسب الجهة", "Update completion by entity", PortfolioSection.EntityCompletion, 6, 14, 6, 5),
        Section("حسب المحفظة", "By portfolio", PortfolioSection.PortfolioTable, 0, 19, 12, 6),
        Section("حسب المبادرة", "By initiative", PortfolioSection.InitiativeTable, 0, 25, 12, 6),
        Section("حسب القطاع", "By sector", PortfolioSection.SectorTable, 0, 31, 12, 8),
        Section("المشاريع حسب الحالة", "Projects by status", PortfolioSection.StatusTable, 0, 39, 6, 5),
        Section("المشاريع حسب المرحلة", "Projects by stage", PortfolioSection.CurrentStageTable, 6, 39, 6, 5),
        Section("مؤشر الالتزام بالخطة", "On-plan indicator", PortfolioSection.OnPlanCounts, 0, 44, 6, 4),
        Section("أسباب حاجة المشاريع إلى المتابعة", "Why projects need follow-up", PortfolioSection.FollowUpReasons, 6, 44, 6, 4),
        Section("أهم 10 مشاريع للمتابعة", "Top 10 to follow up", PortfolioSection.TopFollowUp, 0, 48, 12, 7),
        Section("المشاريع حسب الموقع", "Projects by location", PortfolioSection.ProjectLocations, 0, 55, 12, 7),
        Section("عناصر اللوحة", "Dashboard widgets", PortfolioSection.DashboardWidgets, 0, 62, 12, 17),
        Section("نسبة إنجاز التحديثات حسب الجهة (جدول)", "Update completion by entity (table)", PortfolioSection.EntityCompletionTable, 0, 79, 12, 8),
    ];

    public async Task<PortfolioDesignView> GetAsync(Guid callerId, PortfolioInsightFilters filters, CancellationToken cancellationToken)
    {
        // The caller's own design first (2 Dec 2026), then the shared one, then the standard one.
        IReadOnlyList<PortfolioVisual> own = await repository.ListAsync(callerId, cancellationToken).ConfigureAwait(false);
        if (own.Count > 0)
        {
            return await ViewAsync(
                callerId, Nested(own), PagesOf(own, await repository.ListPagesAsync(callerId, cancellationToken).ConfigureAwait(false)), filters, isStandard: false,
                own.Max(v => v.UpdatedAt), cancellationToken, isPersonal: true).ConfigureAwait(false);
        }

        IReadOnlyList<PortfolioVisual> saved = await repository.ListAsync(null, cancellationToken).ConfigureAwait(false);
        return saved.Count == 0
            ? await ViewAsync(callerId, StandardDesign, StandardPages, filters, isStandard: true, updatedAt: null, cancellationToken).ConfigureAwait(false)
            : await ViewAsync(
                callerId, Nested(saved), PagesOf(saved, await repository.ListPagesAsync(null, cancellationToken).ConfigureAwait(false)), filters, isStandard: false,
                saved.Max(v => v.UpdatedAt), cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The standard design's pages: one, unnamed (the 1 Dec 2026 pages).</summary>
    internal static IReadOnlyList<PortfolioDesignPage> StandardPages { get; } = [new(null)];

    /// <summary>
    /// The saved design's pages: its page rows in order, and an unnamed page for any page a visual is on that has no row — every page of a design saved before
    /// pages existed (page 1).
    /// </summary>
    internal static IReadOnlyList<PortfolioDesignPage> PagesOf(IReadOnlyList<PortfolioVisual> visuals, IReadOnlyList<PortfolioPage> pages)
    {
        int count = Math.Max(pages.Count == 0 ? 0 : pages.Max(p => p.PageNo), visuals.Count == 0 ? 1 : visuals.Max(v => v.PageNo));
        Dictionary<short, BilingualLabel?> names = pages.ToDictionary(
            p => p.PageNo, p => p.NameAr is { } ar && p.NameEn is { } en ? new BilingualLabel(ar, en) : null);
        return [.. Enumerable.Range(1, count).Select(n => new PortfolioDesignPage(names.GetValueOrDefault((short)n)))];
    }

    /// <summary>A design's pages as saved and echoed: each name trimmed (null for an unnamed page); one unnamed page when it was sent none.</summary>
    internal static IReadOnlyList<PortfolioDesignPage> PagesOf(PortfolioDesignInput design) =>
        design.Pages is null ? StandardPages : [.. design.Pages.Select(p => new PortfolioDesignPage(Trimmed(p?.Name)))];

    private static BilingualLabel? Trimmed(BilingualLabel? name) => name is null ? null : new BilingualLabel(name.Ar.Trim(), name.En.Trim());

    /// <summary>The saved rows as the design: the top-level visuals in reading order, each container holding its children in theirs.</summary>
    internal static IReadOnlyList<PortfolioVisualInput> Nested(IReadOnlyList<PortfolioVisual> saved)
    {
        ILookup<Guid?, PortfolioVisual> byParent = saved.OrderBy(v => v.SortOrder).ToLookup(v => v.ParentId);
        return [.. byParent[null].Select(v => (v.VisualType == PortfolioVisualType.Container
            ? InputOf(v) with { Children = [.. byParent[v.Id].Select(InputOf)] }
            : InputOf(v)) with { Page = v.PageNo })];
    }

    public async Task<AdministrationResult<PortfolioDesignView>> PreviewAsync(
        Guid callerId, PortfolioDesignInput design, PortfolioInsightFilters filters, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(design);
        return Issue(design, ProjectFields, await RecordFieldsAsync(design.Visuals, cancellationToken).ConfigureAwait(false)) is { } issue
            ? AdministrationError.Rule(ProjectErrorCodes.PortfolioDesignInvalid, issue)
            : await ViewAsync(callerId, design.Visuals, PagesOf(design), filters, isStandard: false, updatedAt: null, cancellationToken).ConfigureAwait(false);
    }

    public async Task<AdministrationResult<PortfolioDesignView>> SaveAsync(Guid callerId, PortfolioDesignInput design, bool own, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(design);
        design = design.Visuals is null ? design : design with { Visuals = WithoutSections(design.Visuals) };
        if (Issue(design, ProjectFields, await RecordFieldsAsync(design.Visuals, cancellationToken).ConfigureAwait(false)) is { } issue)
        {
            return AdministrationError.Rule(ProjectErrorCodes.PortfolioDesignInvalid, issue);
        }

        DateTimeOffset now = timeProvider.GetUtcNow();
        Guid? owner = own ? callerId : null;
        List<PortfolioVisual> rows = [];
        foreach (PortfolioVisualInput visual in design.Visuals)
        {
            short page = (short)(visual.Page ?? 1);
            PortfolioVisual container = RowOf(visual, parentId: null, page);
            rows.Add(container);
            foreach (PortfolioVisualInput child in visual.Children ?? [])
            {
                rows.Add(RowOf(child, container.Id, page));
            }
        }

        IReadOnlyList<PortfolioDesignPage> pages = PagesOf(design);
        List<PortfolioPage> pageRows = [.. pages.Select((p, index) => new PortfolioPage
        {
            Id = Guid.CreateVersion7(now),
            OwnerUserId = owner,
            PageNo = (short)(index + 1),
            NameAr = p.Name?.Ar,
            NameEn = p.Name?.En,
            CreatedAt = now,
            CreatedBy = callerId,
            UpdatedAt = now,
            UpdatedBy = callerId,
        })];
        await repository.ReplaceAsync(owner, rows, pageRows, cancellationToken).ConfigureAwait(false);
        return await ViewAsync(callerId, design.Visuals, pages, new PortfolioInsightFilters(), isStandard: false, now, cancellationToken, isPersonal: own)
            .ConfigureAwait(false);

        // The reading order runs over the whole design: a container, then its children, then the next visual. A child is on its container's page.
        PortfolioVisual RowOf(PortfolioVisualInput v, Guid? parentId, short page) =>
            new()
            {
                Id = Guid.CreateVersion7(now),
                SortOrder = (short)(rows.Count + 1),
                OwnerUserId = owner,
                ParentId = parentId,
                PageNo = page,
                // A visual with no title (1 Dec 2026) is stored with both titles empty.
                TitleAr = v.Title?.Ar.Trim() ?? string.Empty,
                TitleEn = v.Title?.En.Trim() ?? string.Empty,
                VisualType = v.VisualType,
                Measures = [.. v.Measures.Select(Code)],
                Section = v.Section,
                GroupBy = v.GroupBy,
                LayoutColumn = v.LayoutColumn,
                LayoutRow = v.LayoutRow,
                LayoutWidth = v.LayoutWidth,
                LayoutHeight = v.LayoutHeight,
                DataFields = DataFieldsOf(v),
                Axes = AxesOf(v),
                WidgetCode = v.WidgetCode,
                HiddenColumns = HiddenColumnsOf(v),
                TextBox = TextBoxOf(v),
                CreatedAt = now,
                CreatedBy = callerId,
                UpdatedAt = now,
                UpdatedBy = callerId,
            };
    }

    public Task ResetAsync(CancellationToken cancellationToken) => repository.ReplaceAsync(null, [], [], cancellationToken);

    public Task DeleteOwnAsync(Guid callerId, CancellationToken cancellationToken) => repository.ReplaceAsync(callerId, [], [], cancellationToken);

    /// <summary>The projects' data fields: the register's, with each project's overall progress (PortfolioOverallProgressFields).</summary>
    private IReadOnlyList<PortfolioFieldDescriptor> ProjectFields => PortfolioOverallProgressFields.With(fieldReader.Fields);

    public async Task<PortfolioDesignFields> GetFieldsAsync(PortfolioRecordSource? source, CancellationToken cancellationToken) =>
        ReaderOf(source) is { } reader
            ? new(await reader.FieldsAsync(timeProvider.GetUtcNow(), cancellationToken).ConfigureAwait(false))
            : new(ProjectFields);

    /// <summary>The reader of a record source's records; null for projects, which the data catalogue reads.</summary>
    private IPortfolioRecordReader? ReaderOf(PortfolioRecordSource? source) => source switch
    {
        PortfolioRecordSource.Risks => riskReader,
        PortfolioRecordSource.UpdateRequests => updateRequestReader,
        PortfolioRecordSource.FollowUp => followUpReader,
        PortfolioRecordSource.Projects or null => null,
        _ => null,
    };

    /// <summary>
    /// The fields of each record source any visual of <paramref name="visuals"/> (a container's children counted) names, read once each; none of a source no
    /// visual names, without a read.
    /// </summary>
    private async Task<RecordCatalogues> RecordFieldsAsync(IReadOnlyList<PortfolioVisualInput>? visuals, CancellationToken cancellationToken)
    {
        HashSet<PortfolioRecordSource> named = [.. (visuals ?? []).SelectMany(v => (IEnumerable<PortfolioVisualInput?>)[v, .. v?.Children ?? []])
            .Select(v => v?.Source).OfType<PortfolioRecordSource>()];
        DateTimeOffset now = timeProvider.GetUtcNow();
        return new(
            named.Contains(PortfolioRecordSource.Risks) ? await riskReader.FieldsAsync(now, cancellationToken).ConfigureAwait(false) : [],
            named.Contains(PortfolioRecordSource.UpdateRequests) ? await updateRequestReader.FieldsAsync(now, cancellationToken).ConfigureAwait(false) : [],
            named.Contains(PortfolioRecordSource.FollowUp) ? await followUpReader.FieldsAsync(now, cancellationToken).ConfigureAwait(false) : []);
    }

    /// <summary>Whether a visual counts the records of a record source (risks, update requests, projects to follow up) rather than projects (the 20 Nov 2026 record sources).</summary>
    internal static bool IsRecords(PortfolioVisualInput v) =>
        v.Source is PortfolioRecordSource.Risks or PortfolioRecordSource.UpdateRequests or PortfolioRecordSource.FollowUp;

    /// <summary>A visual's source as stored and echoed: its record source, or null for projects however it was sent.</summary>
    private static PortfolioRecordSource? SourceOf(PortfolioVisualInput v) => IsRecords(v) ? v.Source : null;

    /// <summary>The permission that shows a grouping on the dashboard today: the headline and portfolios, the breakdowns, or stages and the on-plan indicator.</summary>
    internal static string PermissionOf(PortfolioGroupBy groupBy) => groupBy switch
    {
        PortfolioGroupBy.None or PortfolioGroupBy.Portfolio => PermissionCatalogue.PortfolioSummaryView,
        PortfolioGroupBy.Status or PortfolioGroupBy.Stage or PortfolioGroupBy.OnPlan => PermissionCatalogue.PortfolioStatusView,
        PortfolioGroupBy.Initiative or PortfolioGroupBy.Sector or PortfolioGroupBy.Department or PortfolioGroupBy.Entity or PortfolioGroupBy.Region
            or PortfolioGroupBy.City or PortfolioGroupBy.Priority => PermissionCatalogue.PortfolioBreakdownView,
        _ => throw new ArgumentOutOfRangeException(nameof(groupBy), groupBy, "Unknown grouping."),
    };

    /// <summary>
    /// The permission a record source is read under (12 Dec 2026): its reader's own, so a role sees a visual of risks, update requests or follow-up projects
    /// whenever it sees those records elsewhere, whatever portfolio grouping it may see; null for projects.
    /// </summary>
    internal static string? PermissionOf(PortfolioRecordSource? source) => source switch
    {
        PortfolioRecordSource.Risks => PermissionCatalogue.RiskView,
        PortfolioRecordSource.UpdateRequests => PermissionCatalogue.ExternalRequestView,
        PortfolioRecordSource.FollowUp => PermissionCatalogue.PortfolioFollowUpView,
        PortfolioRecordSource.Projects or null => null,
        _ => throw new ArgumentOutOfRangeException(nameof(source), source, "Unknown record source."),
    };

    /// <summary>
    /// The permission a figure needs of its own (the 20 Nov 2026 box sections): a box of the on-plan indicator that section's, a follow-up reason's box that
    /// section's; null for a headline figure, which its visual's grouping's permission shows.
    /// </summary>
    internal static string? PermissionOf(PortfolioMeasure measure) => measure switch
    {
        PortfolioMeasure.OnTrack or PortfolioMeasure.Late or PortfolioMeasure.Stalled or PortfolioMeasure.NotMeasured => PermissionCatalogue.PortfolioStatusView,
        PortfolioMeasure.FollowUpStalled or PortfolioMeasure.FollowUpSuspended or PortfolioMeasure.FollowUpLate or PortfolioMeasure.FollowUpActionOverdue
            or PortfolioMeasure.FollowUpOpenObstacle => PermissionCatalogue.PortfolioFollowUpView,
        PortfolioMeasure.Projects or PortfolioMeasure.InProgress or PortfolioMeasure.ValueSar or PortfolioMeasure.AveragePlanned or PortfolioMeasure.AverageActual
            or PortfolioMeasure.GapPoints or PortfolioMeasure.NeedingFollowUp or PortfolioMeasure.OverdueActions => null,
        _ => throw new ArgumentOutOfRangeException(nameof(measure), measure, "Unknown measure."),
    };

    /// <summary>
    /// What is wrong with a design, or null. Visuals may not overlap; a card and a gauge show one figure, the others a figure per group. A field a visual names
    /// is one of <paramref name="fields"/>, the catalogue the designer offers (the 18 Nov 2026 data fields, rule 6). A container's children (the 19 Nov 2026
    /// containers) obey every rule a top-level visual obeys, sections and widget codes staying unique over the whole design, and fit, without overlapping,
    /// on the container's inner grid. A visual of risks names only <paramref name="riskFields"/> (the 20 Nov 2026 record sources), any other only
    /// <paramref name="fields"/>. A top-level visual is on one of the design's pages and overlaps only the visuals of its page; a child names no page (the
    /// 1 Dec 2026 pages).
    /// </summary>
    internal static FieldIssue? Issue(PortfolioDesignInput design, IReadOnlyList<PortfolioFieldDescriptor> fields, IReadOnlyList<PortfolioFieldDescriptor>? riskFields = null) =>
        Issue(design, fields, new RecordCatalogues(riskFields ?? [], [], []));

    /// <inheritdoc cref="Issue(PortfolioDesignInput, IReadOnlyList{PortfolioFieldDescriptor}, IReadOnlyList{PortfolioFieldDescriptor}?)"/>
    internal static FieldIssue? Issue(PortfolioDesignInput design, IReadOnlyList<PortfolioFieldDescriptor> fields, RecordCatalogues records)
    {
        if (design.Visuals is not { Count: > 0 } visuals || visuals.Sum(v => 1 + (v.Children?.Count ?? 0)) > PortfolioDesignInput.MaxVisuals)
        {
            return new FieldIssue("visuals", design.Visuals is null || design.Visuals.Count == 0 ? FieldIssue.Required : FieldIssue.OutsideRange);
        }

        if (PagesIssue(design.Pages) is { } pagesIssue)
        {
            return pagesIssue;
        }

        int pageCount = design.Pages?.Count ?? 1;
        Catalogues catalogue = Catalogues.Of(fields, records);
        // Each page has its own grid (1 Dec 2026): visuals overlap only on the same page.
        Dictionary<int, List<PlaceRectangle>> takenByPage = [];
        HashSet<PortfolioSection> sections = [];
        HashSet<string> widgetCodes = new(StringComparer.Ordinal);
        for (int index = 0; index < visuals.Count; index++)
        {
            PortfolioVisualInput v = visuals[index];
            string at = $"visuals[{index}]";
            int page = v.Page ?? 1;
            if (page < 1 || page > pageCount)
            {
                return new FieldIssue($"{at}.page", FieldIssue.OutsideRange);
            }

            if (!takenByPage.TryGetValue(page, out List<PlaceRectangle>? taken))
            {
                taken = [];
                takenByPage[page] = taken;
            }

            FieldIssue? issue = (v.Children is not null && v.VisualType != PortfolioVisualType.Container ? new FieldIssue("children", FieldIssue.NotAllowed) : null)
                ?? VisualIssue(v, catalogue, sections, widgetCodes)
                ?? PlaceIssue(v, Columns, rows: null, taken);
            if (issue is not null)
            {
                return new FieldIssue($"{at}.{issue.Field}", issue.Code);
            }

            if (ChildrenIssue(v, catalogue, sections, widgetCodes) is { } childIssue)
            {
                return new FieldIssue($"{at}.{childIssue.Field}", childIssue.Code);
            }
        }

        return null;
    }

    /// <summary>
    /// What is wrong with a design's pages, or null (the 1 Dec 2026 pages): none sent is one unnamed page; else 1 to 10, none missing, each name (in both
    /// languages, 2 Dec 2026, which the request checks) at most 40 characters once trimmed.
    /// </summary>
    private static FieldIssue? PagesIssue(IReadOnlyList<PortfolioDesignPage?>? pages)
    {
        if (pages is null)
        {
            return null;
        }

        if (pages.Count is 0 or > PortfolioPage.MaxPages)
        {
            return new FieldIssue("pages", FieldIssue.OutsideRange);
        }

        for (int index = 0; index < pages.Count; index++)
        {
            if (pages[index] is not { } page)
            {
                return new FieldIssue($"pages[{index}]", FieldIssue.Required);
            }

            if (page.Name is { } name)
            {
                foreach ((string language, string text) in new[] { ("ar", name.Ar), ("en", name.En) })
                {
                    if (text.Trim().Length > PortfolioPage.MaxNameLength)
                    {
                        return new FieldIssue($"pages[{index}].name.{language}", FieldIssue.OutsideRange);
                    }
                }
            }
        }

        return null;
    }

    /// <summary>
    /// What is wrong with a container's children, or null (their field relative to the container): at most twenty; none a container itself (one level
    /// only) or holding children; each a valid visual placed on the container's inner grid — its width's columns and its height less the title bar's row —
    /// without covering a sibling.
    /// </summary>
    private static FieldIssue? ChildrenIssue(
        PortfolioVisualInput container, Catalogues catalogue, HashSet<PortfolioSection> sections, HashSet<string> widgetCodes)
    {
        if (container.Children is not { } children)
        {
            return null;
        }

        if (children.Count > PortfolioDesignInput.MaxChildren)
        {
            return new FieldIssue("children", FieldIssue.OutsideRange);
        }

        List<PlaceRectangle> taken = [];
        for (int index = 0; index < children.Count; index++)
        {
            PortfolioVisualInput child = children[index];
            FieldIssue? issue = child.VisualType == PortfolioVisualType.Container ? new FieldIssue("visualType", FieldIssue.NotAllowed)
                : child.Children is not null ? new FieldIssue("children", FieldIssue.NotAllowed)
                : child.Page is not null ? new FieldIssue("page", FieldIssue.NotAllowed)
                : VisualIssue(child, catalogue, sections, widgetCodes) ?? PlaceIssue(child, container.LayoutWidth, container.LayoutHeight - 1, taken);
            if (issue is not null)
            {
                return new FieldIssue($"children[{index}].{issue.Field}", issue.Code);
            }
        }

        return null;
    }

    /// <summary>
    /// What is wrong with one visual apart from its place, or null (its field relative to the visual): its title, its type, its source and what it draws. Only a
    /// card, chart, line or table counts risks (the 20 Nov 2026 record sources); it then names the risk fields of <paramref name="catalogues"/>.
    /// </summary>
    private static FieldIssue? VisualIssue(
        PortfolioVisualInput v, Catalogues catalogues, HashSet<PortfolioSection> sections, HashSet<string> widgetCodes)
    {
        Dictionary<string, PortfolioFieldDescriptor> catalogue = catalogues.Of(v);
        // A title is optional (1 Dec 2026): null is a visual with no title; given, it has both languages.
        return v.Title is not null && (v.Title.Ar.Trim().Length > MaxTitleLength || v.Title.En.Trim().Length > MaxTitleLength)
            ? new FieldIssue("title", FieldIssue.OutsideRange)
        : !Enum.IsDefined(v.VisualType) || !Enum.IsDefined(v.GroupBy) ? new FieldIssue("visualType", FieldIssue.NotAllowed)
        : v.Source is { } source && (!Enum.IsDefined(source) || (source != PortfolioRecordSource.Projects && (!RecordVisualTypes.Contains(v.VisualType) || v.Section is not null)))
            ? new FieldIssue("source", FieldIssue.NotAllowed)
        : v.Columns is { Count: > 0 } && v.VisualType != PortfolioVisualType.Table ? new FieldIssue("columns", FieldIssue.NotAllowed)
        : v.Text is not null && v.VisualType != PortfolioVisualType.Text ? new FieldIssue("text", FieldIssue.NotAllowed)
        : v.Map is not null && v.VisualType != PortfolioVisualType.Map ? new FieldIssue("map", FieldIssue.NotAllowed)
        : v.ColumnField is not null && v.VisualType != PortfolioVisualType.Heatmap && !LegendTypes.Contains(v.VisualType)
            ? new FieldIssue("columnField", FieldIssue.NotAllowed)
        : v.Labels is not null && v.VisualType != PortfolioVisualType.Heatmap ? new FieldIssue("labels", FieldIssue.NotAllowed)
        : (v.VisualType == PortfolioVisualType.Container ? ContainerIssue(v)
            : v.VisualType == PortfolioVisualType.Text ? TextBoxIssue(v.Text) ?? DrawsNothingIssue(v)
            : (v.VisualType == PortfolioVisualType.Section || v.Section is not null ? SectionIssue(v, sections)
                : v.VisualType == PortfolioVisualType.Map ? MapIssue(v, catalogue)
                : v.VisualType == PortfolioVisualType.Heatmap ? HeatmapIssue(v, catalogue)
                : DrawingIssue(v, catalogue))
                ?? AxesIssue(v)
                ?? LegendIssue(v, catalogue)
                ?? LegendColorsIssue(v)
                ?? SecondaryAxisIssue(v)
                ?? WidgetCodeIssue(v, widgetCodes))
            ?? HiddenColumnsIssue(v)
            ?? TopRowsIssue(v, catalogue)
            ?? FormatsIssue(v);
    }

    /// <summary>
    /// The visuals that may count records (the 20 Nov 2026 record sources): a card, a gauge (12 Dec 2026, a yes/no field's yes share), the charts, a line and
    /// a table; not a map, text box, container or section.
    /// </summary>
    private static readonly HashSet<PortfolioVisualType> RecordVisualTypes =
    [
        PortfolioVisualType.Card, PortfolioVisualType.Gauge, PortfolioVisualType.Bar, PortfolioVisualType.Column, PortfolioVisualType.Pie, PortfolioVisualType.Donut, PortfolioVisualType.Line,
        PortfolioVisualType.Table, PortfolioVisualType.Heatmap,
    ];

    /// <summary>
    /// What is wrong with a container itself, or null (the 19 Nov 2026 containers): it draws nothing (<see cref="DrawsNothingIssue"/>) and is at least two
    /// rows tall, its title bar and a row for its children.
    /// </summary>
    private static FieldIssue? ContainerIssue(PortfolioVisualInput v) =>
        DrawsNothingIssue(v) ?? (v.LayoutHeight < 2 ? new("layout", FieldIssue.OutsideRange) : null);

    /// <summary>
    /// What is wrong with a text box's words, or null (the 20 Nov 2026 text box): both languages, each present and not blank, at most 2000 characters once
    /// trimmed, no control character but the line break, and in its own language as a visual's title is (R-17); a known size and alignment.
    /// </summary>
    private static FieldIssue? TextBoxIssue(PortfolioTextBox? text) =>
        text is null ? new("text", FieldIssue.Required)
        : TextIssue(text.Ar, "text.ar", TextScript.Arabic) ?? TextIssue(text.En, "text.en", TextScript.English)
            ?? (!Enum.IsDefined(text.Size) ? new FieldIssue("text.size", FieldIssue.NotAllowed) : null)
            ?? (!Enum.IsDefined(text.Align) ? new FieldIssue("text.align", FieldIssue.NotAllowed) : null)
            ?? TextFormatIssue(text);

    /// <summary>
    /// What is wrong with a text box's formatting, or null (the 20 Nov 2026 text formatting): a custom font size whole and 8–96 px, each colour <c>#RRGGBB</c>,
    /// the background CARD, NONE or a colour, and a known vertical alignment.
    /// </summary>
    private static FieldIssue? TextFormatIssue(PortfolioTextBox text) =>
        text.FontSize is { } size && (size != decimal.Truncate(size) || size < PortfolioTextBox.MinFontSize || size > PortfolioTextBox.MaxFontSize)
            ? new("text.fontSize", FieldIssue.OutsideRange)
        : text.Color is { } color && !HexColour().IsMatch(color) ? new("text.color", FieldIssue.NotAllowed)
        : text.Background is not (PortfolioTextBox.CardBackground or PortfolioTextBox.NoBackground) && !HexColour().IsMatch(text.Background ?? string.Empty)
            ? new("text.background", FieldIssue.NotAllowed)
        : text.BorderColor is { } border && !HexColour().IsMatch(border) ? new("text.borderColor", FieldIssue.NotAllowed)
        : !Enum.IsDefined(text.VerticalAlign) ? new("text.verticalAlign", FieldIssue.NotAllowed)
        : null;

    private static FieldIssue? TextIssue(string? value, string field, TextScript script) =>
        string.IsNullOrWhiteSpace(value) ? new(field, FieldIssue.Required)
        : value.Trim().Length > PortfolioTextBox.MaxLength ? new(field, FieldIssue.OutsideRange)
        : value.Any(c => char.IsControl(c) && c != '\n') ? new(field, ValidationCode.InvalidCharacter)
        : !TextShape.IsInScript(value, script) ? new(field, TextShape.NotInScript(script))
        : null;

    /// <summary>
    /// What is wrong with a visual that draws no figure of its own — a container or a text box — or null: no measure, value, grouping, filter, axes, section or
    /// widget code.
    /// </summary>
    private static FieldIssue? DrawsNothingIssue(PortfolioVisualInput v) =>
        (v.Measures?.Count ?? 0) != 0 ? new("measures", FieldIssue.NotAllowed)
        : (v.Values?.Count ?? 0) != 0 ? new("values", FieldIssue.NotAllowed)
        : v.GroupBy != PortfolioGroupBy.None ? new("groupBy", FieldIssue.NotAllowed)
        : v.GroupField is not null ? new("groupField", FieldIssue.NotAllowed)
        : v.GroupDateUnit is not null ? new("groupDateUnit", FieldIssue.NotAllowed)
        : (v.Filters?.Count ?? 0) != 0 ? new("filters", FieldIssue.NotAllowed)
        : v.Axes is not null ? new("axes", FieldIssue.NotAllowed)
        : v.Section is not null ? new("section", FieldIssue.NotAllowed)
        : v.WidgetCode is not null ? new("widgetCode", FieldIssue.NotAllowed)
        : null;

    /// <summary>
    /// What is wrong with a visual's place, or null (the 20 Nov 2026 decimal layout): each of its four numbers has at most one decimal place; it lies inside
    /// <paramref name="columns"/> columns and, on a container's inner grid, <paramref name="rows"/> rows (the dashboard itself has no last row); it is 1 to
    /// 24 rows tall; and it overlaps none of <paramref name="taken"/> by more than 0 (touching edges do not overlap), which it then joins.
    /// </summary>
    private static FieldIssue? PlaceIssue(PortfolioVisualInput v, decimal columns, decimal? rows, List<PlaceRectangle> taken)
    {
        if (!OneDecimal(v.LayoutColumn) || !OneDecimal(v.LayoutRow) || !OneDecimal(v.LayoutWidth) || !OneDecimal(v.LayoutHeight)
            || v.LayoutColumn < 0 || v.LayoutWidth < 1 || v.LayoutColumn + v.LayoutWidth > columns || v.LayoutRow is < 0 or > MaxRow
            || v.LayoutHeight is < 1 or > MaxHeight || v.LayoutRow + v.LayoutHeight > rows)
        {
            return new FieldIssue("layout", FieldIssue.OutsideRange);
        }

        PlaceRectangle place = new(v.LayoutColumn, v.LayoutRow, v.LayoutColumn + v.LayoutWidth, v.LayoutRow + v.LayoutHeight);
        if (taken.Exists(place.Overlaps))
        {
            return new FieldIssue("layout", FieldIssue.InUse);
        }

        taken.Add(place);
        return null;

        static bool OneDecimal(decimal value) => decimal.Round(value, 1) == value;
    }

    /// <summary>
    /// What is wrong with a section, or null: it names a section, once in the design, as a <see cref="PortfolioVisualType.Section"/>, with no measure, field
    /// value, grouping or filter (it draws neither, rule 1). <see cref="PortfolioSection.DashboardWidget"/> may be placed more than once, one per widget
    /// (<see cref="WidgetCodeIssue"/>).
    /// </summary>
    private static FieldIssue? SectionIssue(PortfolioVisualInput v, HashSet<PortfolioSection> sections) =>
        v.VisualType != PortfolioVisualType.Section || v.Section is not { } section || !Enum.IsDefined(section) ? new("section", FieldIssue.NotAllowed)
        : (v.Measures?.Count ?? 0) != 0 || v.GroupBy != PortfolioGroupBy.None || (v.Values?.Count ?? 0) != 0 || v.GroupField is not null || (v.Filters?.Count ?? 0) != 0
            || v.GroupDateUnit is not null
            ? new("section", FieldIssue.NotAllowed)
        : section != PortfolioSection.DashboardWidget && !sections.Add(section) ? new("section", FieldIssue.Duplicate)
        : null;

    /// <summary>The charts that may split their figure by a Legend field (the 8 Dec 2026 field wells).</summary>
    private static readonly HashSet<PortfolioVisualType> LegendTypes = [PortfolioVisualType.Column, PortfolioVisualType.Bar, PortfolioVisualType.Line];

    /// <summary>
    /// What is wrong with a chart's Legend, or null (the 8 Dec 2026 field wells): none is fine; given, the chart draws one figure (one measure or one value, as
    /// Power BI takes one Y value with a legend), and the Legend is a CODE, BOOLEAN or ITEM field the designer offers, not of the snapshots and not the field
    /// the chart is grouped by.
    /// </summary>
    private static FieldIssue? LegendIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        v.ColumnField is not { } legend || !LegendTypes.Contains(v.VisualType) ? null
        : (v.Values?.Count ?? 0) + (v.Measures?.Count ?? 0) != 1 ? new FieldIssue("columnField", FieldIssue.NotAllowed)
        : !MatrixAxisFits(legend, catalogue) ? new FieldIssue("columnField", FieldIssue.NotAllowed)
        : legend == v.GroupField ? new FieldIssue("columnField", FieldIssue.Duplicate)
        : null;

    /// <summary>At most this many Legend values may have a colour set: a Legend has a value per code, yes/no or item of its field.</summary>
    internal const int MaxLegendColors = 100;

    /// <summary>
    /// What is wrong with a chart's Legend colours, or null (9 Dec 2026): each is a value's key (null, or the shape of a heatmap's value key) once, and a
    /// colour as <c>#RRGGBB</c>. A key the Legend does not have colours nothing; on a visual without a Legend they are dropped (<see cref="LegendColorsOf"/>),
    /// as a visual switched to another type keeps what it had.
    /// </summary>
    private static FieldIssue? LegendColorsIssue(PortfolioVisualInput v) =>
        v.LegendColors is not { Count: > 0 } colors ? null
        : colors.Count > MaxLegendColors ? new FieldIssue("legendColors", FieldIssue.OutsideRange)
        : colors.Any(c => c.Key is { } key && !HeatmapKeyShape().IsMatch(key)) ? new FieldIssue("legendColors.key", FieldIssue.NotAllowed)
        : colors.Any(c => !HexColour().IsMatch(c.Color)) ? new FieldIssue("legendColors.color", FieldIssue.NotAllowed)
        : colors.GroupBy(c => c.Key).Any(g => g.Count() > 1) ? new FieldIssue("legendColors.key", FieldIssue.Duplicate)
        : null;

    /// <summary>
    /// What is wrong with a value on the secondary y-axis, or null (the 8 Dec 2026 field wells): only a line's values may be, never with a Legend, and at least one
    /// value stays on the primary axis.
    /// </summary>
    private static FieldIssue? SecondaryAxisIssue(PortfolioVisualInput v) =>
        v.Values is not { } values || !values.Any(value => value?.Secondary == true) ? null
        : v.VisualType != PortfolioVisualType.Line || v.ColumnField is not null || values.All(value => value?.Secondary == true)
            ? new FieldIssue("values", FieldIssue.NotAllowed)
        : null;

    /// <summary>
    /// What is wrong with a visual's axes, or null (the 19 Nov 2026 axes): only a bar, column or line takes them; a title has both languages, each at most 60
    /// characters once trimmed; a start and an end lie within ±10¹², and the start is below the end when both are given.
    /// </summary>
    private static FieldIssue? AxesIssue(PortfolioVisualInput v) =>
        v.Axes is not { } axes ? null
        : v.VisualType is not (PortfolioVisualType.Bar or PortfolioVisualType.Column or PortfolioVisualType.Line) ? new("axes", FieldIssue.NotAllowed)
        : axes.Category is null ? new("axes.category", FieldIssue.Required)
        : axes.Value is null ? new FieldIssue("axes.value", FieldIssue.Required)
        : TitleIssue(axes.Category.Title, "axes.category.title") ?? TitleIssue(axes.Value.Title, "axes.value.title")
            ?? (axes.Value.Min is { } min && Math.Abs(min) > AxisLimit ? new FieldIssue("axes.value.min", FieldIssue.OutsideRange) : null)
            ?? (axes.Value.Max is { } max && Math.Abs(max) > AxisLimit ? new FieldIssue("axes.value.max", FieldIssue.OutsideRange) : null)
            ?? (axes.Value is { Min: { } start, Max: { } end } && start >= end ? new FieldIssue("axes.value.max", FieldIssue.OutsideRange) : null);

    /// <summary>
    /// What is wrong with a visual's widget code, or null (the 19 Nov 2026 widgets): a <see cref="PortfolioSection.DashboardWidget"/> section names one, 1–50
    /// characters of <c>[A-Za-z0-9_.-]</c>, no other visual of the design naming the same; any other visual names none. Only the shape is checked: the Project
    /// module does not read the Dashboards module's definitions, and a code the dashboard no longer has draws nothing.
    /// </summary>
    private static FieldIssue? WidgetCodeIssue(PortfolioVisualInput v, HashSet<string> widgetCodes) =>
        v.Section != PortfolioSection.DashboardWidget ? v.WidgetCode is null ? null : new("widgetCode", FieldIssue.NotAllowed)
        : string.IsNullOrEmpty(v.WidgetCode) ? new("widgetCode", FieldIssue.Required)
        : v.WidgetCode.Length > MaxWidgetCodeLength ? new("widgetCode", FieldIssue.OutsideRange)
        : !WidgetCodeShape().IsMatch(v.WidgetCode) ? new("widgetCode", FieldIssue.NotAllowed)
        : !widgetCodes.Add(v.WidgetCode) ? new("widgetCode", FieldIssue.Duplicate)
        : null;

    /// <summary>
    /// What is wrong with a visual's hidden columns, or null (the 20 Nov 2026 table columns): only a section of the seven table sections names any (an empty
    /// list names none); each is a code of <c>^[A-Z_]{1,40}$</c>, at most 20, none twice. The backend draws no table, so it does not know each section's
    /// columns: only the shape is checked, and a code the table does not have hides nothing.
    /// </summary>
    private static FieldIssue? HiddenColumnsIssue(PortfolioVisualInput v) =>
        v.HiddenColumns is not { Count: > 0 } codes ? null
        : v.VisualType != PortfolioVisualType.Section || v.Section is not { } section || !TableSections.Contains(section) ? new("hiddenColumns", FieldIssue.NotAllowed)
        : codes.Count > MaxHiddenColumns ? new("hiddenColumns", FieldIssue.OutsideRange)
        : !codes.All(c => ColumnCodeShape().IsMatch(c)) ? new("hiddenColumns", FieldIssue.NotAllowed)
        : codes.Distinct(StringComparer.Ordinal).Count() != codes.Count ? new("hiddenColumns", FieldIssue.Duplicate)
        : null;

    /// <summary>A title is a <see cref="BilingualLabel"/>, so both languages are there and not blank; each fits once trimmed.</summary>
    private static FieldIssue? TitleIssue(BilingualLabel? title, string field) =>
        title is not null && (title.Ar.Trim().Length > MaxAxisTitleLength || title.En.Trim().Length > MaxAxisTitleLength) ? new(field, FieldIssue.OutsideRange) : null;

    /// <summary>
    /// What is wrong with what a chart, card, line or table draws, or null (its field relative to the visual): the fixed measures or the field values, never both
    /// (rule 1), then its grouping (rule 4), its grain (rule 7) and its filters (rule 5). A line, and a visual of risks (the 20 Nov 2026 record sources), draws
    /// field values only, or a table its columns.
    /// </summary>
    private static FieldIssue? DrawingIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        bool records = IsRecords(v);
        if (records && (v.Measures?.Count ?? 0) != 0)
        {
            return new("measures", FieldIssue.NotAllowed);
        }

        if (v.Columns is { Count: > 0 } columns)
        {
            return ColumnsIssue(v, columns, catalogue) ?? FiltersIssue(v, catalogue);
        }

        FieldIssue? drawn = v.Values is { Count: > 0 } values
            ? (v.Measures?.Count ?? 0) != 0 ? new("values", FieldIssue.NotAllowed) : ValuesIssue(v.VisualType, values, catalogue)
            : v.VisualType == PortfolioVisualType.Line || records
                ? (v.Measures?.Count ?? 0) != 0 ? new("measures", FieldIssue.NotAllowed) : new("values", FieldIssue.Required)
            : MeasuresIssue(v);
        return drawn ?? GroupingIssue(v, catalogue) ?? GrainIssue(v, catalogue) ?? FiltersIssue(v, catalogue);
    }

    /// <summary>
    /// What is wrong with what a map draws, or null (the 20 Nov 2026 map visual): exactly one figure — one of <see cref="MapMeasures"/>, or one value of a
    /// project-grain field counted, summed or its yeses counted — never both; grouped by city or region and no field; then its filters as any visual's. Its
    /// axes, section, widget code, children and hidden columns are refused where every visual's are.
    /// </summary>
    private static FieldIssue? MapIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        (v.Values is { Count: > 0 } values
            ? (v.Measures?.Count ?? 0) != 0 || values.Count != 1 || !MapValueFits(values[0], catalogue) ? new FieldIssue("values", FieldIssue.NotAllowed) : null
            : v.Measures is not { Count: > 0 } measures ? new FieldIssue("measures", FieldIssue.Required)
            : measures.Count != 1 || !MapMeasures.Contains(measures[0]) ? new FieldIssue("measures", FieldIssue.NotAllowed)
            : null)
        ?? (v.GroupField is not null ? new FieldIssue("groupField", FieldIssue.NotAllowed)
            : v.GroupDateUnit is not null ? new FieldIssue("groupDateUnit", FieldIssue.NotAllowed)
            : v.GroupBy is not (PortfolioGroupBy.City or PortfolioGroupBy.Region) ? new FieldIssue("groupBy", FieldIssue.NotAllowed)
            : null)
        ?? FiltersIssue(v, catalogue);

    /// <summary>
    /// What is wrong with what a heatmap draws, or null (the 22 Nov 2026 heatmap): exactly one figure — one measure of projects, or one value of a project- or
    /// risk-grain field — never both, and a visual of risks a value; rows by <see cref="PortfolioVisualInput.GroupField"/> and columns by
    /// <see cref="PortfolioVisualInput.ColumnField"/>, two different CODE, BOOLEAN or ITEM fields the designer offers (a matrix has no date axis); no project
    /// grouping; then its filters as any visual's.
    /// </summary>
    private static FieldIssue? HeatmapIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        (v.Values is { Count: > 0 } values
            ? (v.Measures?.Count ?? 0) != 0 || values.Count != 1 ? new FieldIssue("values", FieldIssue.NotAllowed)
                : ValuesIssue(PortfolioVisualType.Heatmap, values, catalogue)
                    ?? (catalogue[values[0].Field].Grain == PortfolioFieldGrain.Snapshot ? new FieldIssue("values", FieldIssue.NotAllowed) : null)
            : IsRecords(v) ? new FieldIssue("values", FieldIssue.Required)
            : v.Measures is not { Count: > 0 } ? new FieldIssue("measures", FieldIssue.Required)
            : v.Measures.Count != 1 ? new FieldIssue("measures", FieldIssue.NotAllowed)
            : MeasuresIssue(v))
        ?? (v.GroupBy != PortfolioGroupBy.None ? new FieldIssue("groupBy", FieldIssue.NotAllowed)
            : v.GroupDateUnit is not null ? new FieldIssue("groupDateUnit", FieldIssue.NotAllowed)
            : v.GroupField is null ? new FieldIssue("groupField", FieldIssue.Required)
            : !MatrixAxisFits(v.GroupField, catalogue) ? new FieldIssue("groupField", FieldIssue.NotAllowed)
            : v.ColumnField is null ? new FieldIssue("columnField", FieldIssue.Required)
            : !MatrixAxisFits(v.ColumnField, catalogue) ? new FieldIssue("columnField", FieldIssue.NotAllowed)
            : v.ColumnField == v.GroupField ? new FieldIssue("columnField", FieldIssue.Duplicate)
            : null)
        ?? HeatmapLabelsIssue(v.Labels?.Rows, "labels.rows") ?? HeatmapLabelsIssue(v.Labels?.Columns, "labels.columns")
        ?? FiltersIssue(v, catalogue);

    /// <summary>
    /// What is wrong with one axis's names, or null (24 Nov 2026): at most <see cref="PortfolioHeatmapLabels.MaxLabels"/>, each a key of <c>[A-Za-z0-9_.-]</c> (a
    /// level, a code, a yes/no, an item's id) named once, and a name of at most <see cref="PortfolioHeatmapLabels.MaxLength"/> characters in each language once
    /// trimmed (the request checked both are there and in their script).
    /// </summary>
    private static FieldIssue? HeatmapLabelsIssue(IReadOnlyList<PortfolioHeatmapLabel>? labels, string field) =>
        labels is null ? null
        : labels.Count > PortfolioHeatmapLabels.MaxLabels ? new FieldIssue(field, FieldIssue.OutsideRange)
        : labels.Any(l => l?.Key is null || !HeatmapKeyShape().IsMatch(l.Key) || l.Label is null) ? new FieldIssue(field, FieldIssue.NotAllowed)
        : labels.Select(l => l.Key).Distinct(StringComparer.Ordinal).Count() != labels.Count ? new FieldIssue(field, FieldIssue.Duplicate)
        : labels.Any(l => l.Label.Ar.Trim().Length > PortfolioHeatmapLabels.MaxLength || l.Label.En.Trim().Length > PortfolioHeatmapLabels.MaxLength)
            ? new FieldIssue(field, FieldIssue.OutsideRange)
        : null;

    /// <summary>Whether a heatmap's rows or columns may be grouped by a field: a project- or risk-grain CODE, BOOLEAN or ITEM field the designer offers.</summary>
    private static bool MatrixAxisFits(string key, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        catalogue.TryGetValue(key, out PortfolioFieldDescriptor? field)
        && field.Grain != PortfolioFieldGrain.Snapshot
        && field.Type is PortfolioFieldType.Code or PortfolioFieldType.Boolean or PortfolioFieldType.Item;

    /// <summary>Whether a map may draw a field value: a project-grain field the designer offers, counted, summed or its yeses counted, as its field allows.</summary>
    private static bool MapValueFits(PortfolioFieldValue? value, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        value?.Field is not null
        && catalogue.TryGetValue(value.Field, out PortfolioFieldDescriptor? field)
        && field.Grain != PortfolioFieldGrain.Snapshot
        && value.Aggregation is PortfolioFieldAggregation.Count or PortfolioFieldAggregation.Sum or PortfolioFieldAggregation.CountTrue
        && field.Aggregations.Contains(value.Aggregation);

    /// <summary>
    /// What is wrong with the measures, or null: one to three, each once; a bar, pie, donut and gauge draw one measure, a card two (the second under the
    /// first), columns and a table three; a gauge draws a percentage, a pie and a donut a total that adds up (a share of an average means nothing).
    /// </summary>
    private static FieldIssue? MeasuresIssue(PortfolioVisualInput v) =>
        v.Measures is not { Count: > 0 and <= 3 } measures || measures.Any(m => !Enum.IsDefined(m))
            ? new("measures", v.Measures is null || v.Measures.Count == 0 ? FieldIssue.Required : FieldIssue.OutsideRange)
        : measures.Distinct().Count() != measures.Count ? new("measures", FieldIssue.Duplicate)
        : measures.Count > MaxDrawn(v.VisualType, fieldValues: false)
            || (v.VisualType == PortfolioVisualType.Gauge && measures[0] is not (PortfolioMeasure.AveragePlanned or PortfolioMeasure.AverageActual))
            || (v.VisualType is PortfolioVisualType.Pie or PortfolioVisualType.Donut
                && measures[0] is PortfolioMeasure.AveragePlanned or PortfolioMeasure.AverageActual or PortfolioMeasure.GapPoints)
            ? new("measures", FieldIssue.NotAllowed)
        : null;

    /// <summary>
    /// What is wrong with the field values, or null (rules 2, 3 and 6): as many as the type draws (a table up to six, a line three), each a field the designer
    /// offers with an aggregation its type allows, no two alike; a gauge draws a percentage's average, least or greatest or a yes share, a pie and a donut a
    /// count, a sum or a count of yeses.
    /// </summary>
    private static FieldIssue? ValuesIssue(PortfolioVisualType type, IReadOnlyList<PortfolioFieldValue> values, Dictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        if (values.Count > MaxDrawn(type, fieldValues: true))
        {
            return new("values", FieldIssue.OutsideRange);
        }

        if (values.Any(v => v?.Field is null || !catalogue.TryGetValue(v.Field, out PortfolioFieldDescriptor? field) || !field.Aggregations.Contains(v.Aggregation)))
        {
            return new("values", FieldIssue.NotAllowed);
        }

        if (values.DistinctBy(v => (v.Field, v.Aggregation)).Count() != values.Count)
        {
            return new("values", FieldIssue.Duplicate);
        }

        PortfolioFieldValue first = values[0];
        PortfolioFieldType firstType = catalogue[first.Field].Type;
        bool fits = type switch
        {
            PortfolioVisualType.Gauge =>
                (firstType == PortfolioFieldType.Percent && first.Aggregation is PortfolioFieldAggregation.Average or PortfolioFieldAggregation.Median or PortfolioFieldAggregation.Min or PortfolioFieldAggregation.Max)
                || (firstType == PortfolioFieldType.Boolean && first.Aggregation == PortfolioFieldAggregation.ShareTrue),
            PortfolioVisualType.Pie or PortfolioVisualType.Donut =>
                first.Aggregation is PortfolioFieldAggregation.Count or PortfolioFieldAggregation.Sum or PortfolioFieldAggregation.CountTrue,
            PortfolioVisualType.Card or PortfolioVisualType.Bar or PortfolioVisualType.Column or PortfolioVisualType.Table or PortfolioVisualType.Line
                or PortfolioVisualType.Section or PortfolioVisualType.Container or PortfolioVisualType.Text or PortfolioVisualType.Map
                or PortfolioVisualType.Heatmap => true,
            _ => true,
        };
        return fits ? null : new("values", FieldIssue.NotAllowed);
    }

    /// <summary>
    /// How many measures or field values a type draws: a bar, pie, donut and gauge one, a card two, columns three, a table three measures or six values, a line
    /// three values and no measure.
    /// </summary>
    private static int MaxDrawn(PortfolioVisualType type, bool fieldValues) => type switch
    {
        PortfolioVisualType.Bar or PortfolioVisualType.Pie or PortfolioVisualType.Donut or PortfolioVisualType.Gauge or PortfolioVisualType.Map
            or PortfolioVisualType.Heatmap => 1,
        PortfolioVisualType.Card => 2,
        PortfolioVisualType.Column => 3,
        PortfolioVisualType.Table => fieldValues ? 6 : 3,
        PortfolioVisualType.Line => fieldValues ? 3 : 0,
        PortfolioVisualType.Section or PortfolioVisualType.Container or PortfolioVisualType.Text => 0,
        _ => 0,
    };

    /// <summary>
    /// What is wrong with the grouping, or null (rule 4): a card and a gauge are not grouped, a chart is — by a project attribute or by a CODE, BOOLEAN or date
    /// field the designer offers, never both — and a table either; a line only by a field. A date field names its <see cref="PortfolioVisualInput.GroupDateUnit"/>,
    /// any other grouping none.
    /// </summary>
    private static FieldIssue? GroupingIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        bool single = v.VisualType is PortfolioVisualType.Card or PortfolioVisualType.Gauge;
        PortfolioFieldDescriptor? field = null;
        if (v.GroupField is { } key
            && (single || v.GroupBy != PortfolioGroupBy.None || !catalogue.TryGetValue(key, out field) || field.Type is not (PortfolioFieldType.Code or PortfolioFieldType.Boolean
                or PortfolioFieldType.Date or PortfolioFieldType.DateTime or PortfolioFieldType.Item)))
        {
            return new("groupField", FieldIssue.NotAllowed);
        }

        bool byDate = field?.IsDate() == true;
        if (byDate && v.GroupDateUnit is null)
        {
            return new("groupDateUnit", FieldIssue.Required);
        }

        if (v.GroupDateUnit is { } unit && (!byDate || !Enum.IsDefined(unit)))
        {
            return new("groupDateUnit", FieldIssue.NotAllowed);
        }

        if (v.VisualType == PortfolioVisualType.Line)
        {
            return v.GroupBy != PortfolioGroupBy.None ? new("groupBy", FieldIssue.NotAllowed) : v.GroupField is null ? new("groupField", FieldIssue.Required) : null;
        }

        bool grouped = v.GroupBy != PortfolioGroupBy.None || v.GroupField is not null;
        return single == grouped && v.VisualType != PortfolioVisualType.Table ? new("groupBy", FieldIssue.NotAllowed) : null;
    }

    /// <summary>
    /// What is wrong with the grain, or null (rule 7): the values and the grouping field are all of one grain (fixed measures are of projects). A visual of
    /// snapshot values is a line, columns, bars or a table, grouped by a date or the CODE field of the values' own projection: figures over time.
    /// </summary>
    private static FieldIssue? GrainIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        List<PortfolioFieldDescriptor> drawn = [.. (v.Values ?? []).Select(value => catalogue[value.Field])];
        PortfolioFieldDescriptor? group = v.GroupField is { } key ? catalogue[key] : null;
        string? projection = SnapshotProjectionOf(drawn);
        return projection is null ? group?.Grain == PortfolioFieldGrain.Snapshot ? new("groupField", FieldIssue.NotAllowed) : null
            : drawn.Any(f => f.ProjectionCode != projection) ? new("values", FieldIssue.NotAllowed)
            : v.VisualType is not (PortfolioVisualType.Line or PortfolioVisualType.Column or PortfolioVisualType.Bar or PortfolioVisualType.Table)
                ? new("visualType", FieldIssue.NotAllowed)
            : group is null ? new("groupField", FieldIssue.Required)
            : group.ProjectionCode != projection || group.Type is not (PortfolioFieldType.Code or PortfolioFieldType.Date or PortfolioFieldType.DateTime)
                ? new("groupField", FieldIssue.NotAllowed)
            : null;
    }

    /// <summary>The snapshot projection a visual's values are read from, or null for a visual of projects.</summary>
    private static string? SnapshotProjectionOf(IEnumerable<PortfolioFieldDescriptor> values) =>
        values.FirstOrDefault(f => f.Grain == PortfolioFieldGrain.Snapshot)?.ProjectionCode;

    /// <summary>
    /// What is wrong with the filters, or null (rule 5): at most five, each on a dimension (<see cref="Dimensions"/>) or a project-grain CODE, BOOLEAN or date
    /// field the designer offers — or, on a visual of snapshots, its own projection's CODE field — with one to twenty values, each of its kind's shape: a code, an
    /// id, <c>TRUE</c> or <c>FALSE</c>, or a year.
    /// </summary>
    private static FieldIssue? FiltersIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        if (v.Filters is not { } filters)
        {
            return null;
        }

        if (filters.Count > MaxFilters)
        {
            return new("filters", FieldIssue.OutsideRange);
        }

        string? snapshots = SnapshotProjectionOf((v.Values ?? []).Select(value => catalogue[value.Field]));
        foreach (PortfolioFieldFilter filter in filters)
        {
            if (filter?.Field is null || filter.Values is not { Count: > 0 } values)
            {
                return new("filters", FieldIssue.Required);
            }

            FilterShape? shape = Dimensions.TryGetValue(filter.Field, out PortfolioGroupBy dimension)
                ? dimension is PortfolioGroupBy.Status or PortfolioGroupBy.Stage or PortfolioGroupBy.OnPlan ? FilterShape.Code : FilterShape.Id
                : catalogue.GetValueOrDefault(filter.Field) is { } field ? ShapeOf(field, snapshots) : null;
            if (shape is not { } kind)
            {
                return new("filters", FieldIssue.NotAllowed);
            }

            if (values.Count > MaxFilterValues)
            {
                return new("filters", FieldIssue.OutsideRange);
            }

            if (values.Any(value => value is null || !Fits(kind, value)))
            {
                return new("filters", FieldIssue.NotAllowed);
            }
        }

        return null;
    }

    /// <summary>
    /// The values a filter on <paramref name="field"/> takes, or null when it takes none: a CODE field's codes, a yes/no's <c>TRUE</c> or <c>FALSE</c>, a
    /// date's years; of a snapshot projection, only the CODE field of the visual's own (<paramref name="snapshots"/>).
    /// </summary>
    private static FilterShape? ShapeOf(PortfolioFieldDescriptor field, string? snapshots) =>
        field.Grain == PortfolioFieldGrain.Snapshot
            ? field.ProjectionCode == snapshots && field.Type == PortfolioFieldType.Code ? FilterShape.Code : null
            : field.Type switch
            {
                PortfolioFieldType.Code => FilterShape.Code,
                PortfolioFieldType.Boolean => FilterShape.Boolean,
                PortfolioFieldType.Date or PortfolioFieldType.DateTime => FilterShape.Date,
                PortfolioFieldType.Item => FilterShape.Id,
                PortfolioFieldType.Count or PortfolioFieldType.Percent or PortfolioFieldType.Days or PortfolioFieldType.Sar or PortfolioFieldType.Text => null,
                _ => null,
            };

    private static bool Fits(FilterShape shape, string value) => shape switch
    {
        FilterShape.Code => CodeShape().IsMatch(value),
        FilterShape.Id => Guid.TryParseExact(value, "D", out _),
        FilterShape.Boolean => value is True or False,
        FilterShape.Date => DateFilterShape().IsMatch(value) || DatePeriods.Contains(value),
        _ => false,
    };

    private async Task<PortfolioDesignView> ViewAsync(
        Guid callerId, IReadOnlyList<PortfolioVisualInput> visuals, IReadOnlyList<PortfolioDesignPage> pages, PortfolioInsightFilters filters, bool isStandard,
        DateTimeOffset? updatedAt, CancellationToken cancellationToken, bool isPersonal = false)
    {
        DateTimeOffset now = timeProvider.GetUtcNow();
        visuals = WithoutSections(visuals);

        // What is calculated: every visual drawing figures, a container's children as the top-level visuals; a section, a container and a text box draw none
        // of their own.
        List<PortfolioVisualInput> drawn = [.. visuals.SelectMany(v => (IEnumerable<PortfolioVisualInput>)[v, .. v.Children ?? []])
            .Where(v => v.Section is null && v.VisualType is not (PortfolioVisualType.Container or PortfolioVisualType.Text))];
        bool amounts = !(await engine.GetRecordScopeAsync(callerId, PermissionCatalogue.FinancialViewSensitive, cancellationToken).ConfigureAwait(false)).IsEmpty;
        OnPlanThresholds thresholds = await onPlanPolicy.ThresholdsAsync(now, cancellationToken).ConfigureAwait(false);
        ProjectStageSet? stages = drawn.Any(v => v.GroupBy == PortfolioGroupBy.Stage || (v.Columns ?? []).Any(c => c is { Kind: PortfolioTableColumnKind.Dimension, Key: "STAGE" }))
            ? await resolver.ResolveStagesAsync(now, cancellationToken).ConfigureAwait(false)
            : null;

        // Each permission's projects are read once, however many visuals use it.
        Dictionary<string, IReadOnlyList<PortfolioProjectRow>?> rowsByPermission = new(StringComparer.Ordinal);
        foreach (string permission in drawn.SelectMany(PermissionsOf).Distinct(StringComparer.Ordinal))
        {
            RecordScope scope = await engine.GetRecordScopeAsync(callerId, permission, cancellationToken).ConfigureAwait(false);
            rowsByPermission[permission] = scope.IsEmpty ? null : await projectRows.ListAsync(scope, filters, cancellationToken).ConfigureAwait(false);
        }

        // The data fields: one read for every field any visual of projects names, over every project of the population, each cell authorised as a report cell.
        List<string> keys = [.. drawn.Where(v => !IsRecords(v)).SelectMany(FieldKeysOf).Distinct(StringComparer.Ordinal)];
        List<Guid> projectIds = [.. rowsByPermission.Values.OfType<IReadOnlyList<PortfolioProjectRow>>().SelectMany(rows => rows).Select(r => r.Project.Id).Distinct()];
        IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> cells = keys.Count == 0 || projectIds.Count == 0
            ? new Dictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>>()
            : PortfolioOverallProgressFields.WithCells(
                await fieldReader.ReadAsync(callerId, projectIds, [.. keys.Where(k => !PortfolioOverallProgressFields.IsOwn(k))], now, cancellationToken).ConfigureAwait(false),
                rowsByPermission.Values.OfType<IReadOnlyList<PortfolioProjectRow>>().SelectMany(rows => rows), keys);

        // The record sources (the 20 Nov 2026 record sources): one read of each named source's records of the population the caller may see, for every
        // visual of that source (risks under RISK_VIEW, update requests under EXTERNAL_REQUEST_VIEW).
        RecordCatalogues recordFields = await RecordFieldsAsync(drawn, cancellationToken).ConfigureAwait(false);
        Dictionary<PortfolioRecordSource, PortfolioRecords> records = [];
        foreach (PortfolioRecordSource source in drawn.Where(IsRecords).Select(v => v.Source!.Value).Distinct())
        {
            records[source] = projectIds.Count > 0
                ? await ReaderOf(source)!.ReadAsync(callerId, projectIds, now, cancellationToken).ConfigureAwait(false)
                : PortfolioRecords.Empty;
        }

        Catalogues catalogues = Catalogues.Of(ProjectFields, recordFields);
        Dictionary<string, PortfolioFieldType> types = catalogues.Projects.Concat(catalogues.Risks).Concat(catalogues.UpdateRequests).Concat(catalogues.FollowUp)
            .ToDictionary(f => f.Key, f => f.Value.Type, StringComparer.Ordinal);
        IReadOnlyDictionary<string, BilingualLabel> labels = await TableLabelsAsync(
            drawn, rowsByPermission.Values.OfType<IReadOnlyList<PortfolioProjectRow>>().SelectMany(rows => rows), cancellationToken).ConfigureAwait(false);
        Dictionary<PortfolioRecordSource, Dictionary<string, BilingualLabel>> recordLabels = records.ToDictionary(r => r.Key, r =>
        {
            Dictionary<string, BilingualLabel> merged = new(labels, StringComparer.Ordinal);
            foreach ((string key, BilingualLabel label) in r.Value.Labels)
            {
                merged[key] = label;
            }

            return merged;
        });

        // A date filter's periods are resolved on today's date for the figures only (12 Dec 2026).
        DateOnly today = DateOnly.FromDateTime(now.UtcDateTime);

        // A top-level visual names its page (1 Dec 2026); a child is on its container's.
        return new PortfolioDesignView(isStandard, updatedAt, [.. visuals.Select(v => ResultOf(v, GroupsOf, types, TableOf) with { Page = v.Page ?? 1 })], pages, isPersonal);

        IReadOnlyList<PortfolioVisualGroup>? GroupsOf(PortfolioVisualInput v) =>
            PopulationOf(v) is { } rows ? Groups(WithPeriods(v, today), rows, stages, amounts, thresholds, cells, catalogues.Of(v), RecordsOf(v)) : null;

        PortfolioTableResult? TableOf(PortfolioVisualInput v) =>
            PopulationOf(v) is { } rows
                ? Table(WithPeriods(v, today), rows, stages, amounts, thresholds, cells, catalogues.Of(v), IsRecords(v) ? recordLabels[v.Source!.Value] : labels, RecordsOf(v))
                : null;

        PortfolioRecords? RecordsOf(PortfolioVisualInput v) => IsRecords(v) ? records[v.Source!.Value] : null;

        // A visual's projects are those every permission it needs reaches; none without one of them.
        List<PortfolioProjectRow>? PopulationOf(PortfolioVisualInput v)
        {
            List<IReadOnlyList<PortfolioProjectRow>?> reached = [.. PermissionsOf(v).Select(permission => rowsByPermission[permission])];
            if (reached.Exists(rows => rows is null))
            {
                return null;
            }

            List<HashSet<Guid>> ids = [.. reached.Skip(1).Select(rows => rows!.Select(r => r.Project.Id).ToHashSet())];
            return [.. reached[0]!.Where(r => ids.TrueForAll(set => set.Contains(r.Project.Id)))];
        }
    }

    /// <summary>
    /// A visual with its figures, <paramref name="groupsOf"/> calculating them (null without the grouping's permission): a section, a container and a text box
    /// carry none of their own; a container carries its children, each calculated as a top-level visual is; a text box its words. Its layout numbers are written shortest (<see cref="Shortest"/>).
    /// </summary>
    internal static PortfolioVisualResult ResultOf(
        PortfolioVisualInput v, Func<PortfolioVisualInput, IReadOnlyList<PortfolioVisualGroup>?> groupsOf, IReadOnlyDictionary<string, PortfolioFieldType> types,
        Func<PortfolioVisualInput, PortfolioTableResult?>? tableOf = null) =>
        v.VisualType == PortfolioVisualType.Container
            ? new PortfolioVisualResult(
                v.Title, v.VisualType, [], PortfolioGroupBy.None,
                Shortest(v.LayoutColumn), Shortest(v.LayoutRow), Shortest(v.LayoutWidth), Shortest(v.LayoutHeight), [],
                Children: [.. (v.Children ?? []).Select(child => ResultOf(child, groupsOf, types, tableOf))])
        : v.VisualType == PortfolioVisualType.Text
            ? new PortfolioVisualResult(
                v.Title, v.VisualType, [], PortfolioGroupBy.None,
                Shortest(v.LayoutColumn), Shortest(v.LayoutRow), Shortest(v.LayoutWidth), Shortest(v.LayoutHeight), [], Text: v.Text is { } text ? Normalised(text) : null)
        : v.Section is { } section
            ? new PortfolioVisualResult(
                v.Title, v.VisualType, [], PortfolioGroupBy.None,
                Shortest(v.LayoutColumn), Shortest(v.LayoutRow), Shortest(v.LayoutWidth), Shortest(v.LayoutHeight), [], section, WidgetCode: v.WidgetCode,
                HiddenColumns: HiddenColumnsOf(v), ShowLegend: ShowLegendOf(v), LegendPosition: LegendPositionOf(v))
        : IsColumnTable(v)
            ? ColumnTableResultOf(v, tableOf?.Invoke(v))
        : new PortfolioVisualResult(
            v.Title, v.VisualType, v.Measures, v.GroupBy, Shortest(v.LayoutColumn), Shortest(v.LayoutRow), Shortest(v.LayoutWidth), Shortest(v.LayoutHeight),
            groupsOf(v), null, v.Values, v.GroupField, v.Filters, ValueTypesOf(v, types), v.GroupDateUnit, v.Axes, Map: MapOptionsOf(v), Source: SourceOf(v),
            ColumnField: v.ColumnField, Labels: HeatmapLabelsOf(v), ShowLegend: ShowLegendOf(v), LegendPosition: LegendPositionOf(v), LegendColors: LegendColorsOf(v),
            ShowCoverage: ShowCoverageOf(v), RowLimit: v.RowLimit, RankColumn: v.RankColumn, RankOrder: v.RankOrder, Formats: FormatsOf(v));

    /// <summary>A heatmap's names as stored and echoed: trimmed, null when it names none; null on any other visual.</summary>
    internal static PortfolioHeatmapLabels? HeatmapLabelsOf(PortfolioVisualInput v) =>
        v.VisualType != PortfolioVisualType.Heatmap || v.Labels is not { } labels || (labels.Rows.Count == 0 && labels.Columns.Count == 0)
            ? null
            : new PortfolioHeatmapLabels([.. labels.Rows.Select(Trimmed)], [.. labels.Columns.Select(Trimmed)]);

    private static PortfolioHeatmapLabel Trimmed(PortfolioHeatmapLabel label) =>
        new(label.Key, new BilingualLabel(label.Label.Ar.Trim(), label.Label.En.Trim()));

    /// <summary>
    /// A legend switch as stored and echoed: false when it is off on a pie, a donut or a <see cref="PortfolioSection.DashboardWidget"/> section (whose
    /// widget may draw a donut, 2 Dec 2026); null when it is on (the default), and on any other visual.
    /// </summary>
    internal static bool? ShowLegendOf(PortfolioVisualInput v) =>
        (v.VisualType is PortfolioVisualType.Pie or PortfolioVisualType.Donut || v.Section == PortfolioSection.DashboardWidget) && v.ShowLegend == false
            ? false
            : null;

    /// <summary>A coverage switch as stored and echoed: false when it is off on a card or gauge; null when it is on (the default), and on any other visual.</summary>
    internal static bool? ShowCoverageOf(PortfolioVisualInput v) =>
        v.Section is null && v.VisualType is PortfolioVisualType.Card or PortfolioVisualType.Gauge && v.ShowCoverage == false ? false : null;

    /// <summary>
    /// A legend position as stored and echoed: as sent on a visual that draws a legend (a pie, a donut or a widget section whose legend is on, and a column,
    /// bar or line chart); null for Auto, and on any other visual.
    /// </summary>
    internal static PortfolioLegendPosition? LegendPositionOf(PortfolioVisualInput v) =>
        ((v.VisualType is PortfolioVisualType.Pie or PortfolioVisualType.Donut || v.Section == PortfolioSection.DashboardWidget) && v.ShowLegend != false)
            || (v.Section is null && LegendTypes.Contains(v.VisualType))
            ? v.LegendPosition
            : null;

    /// <summary>A chart's Legend colours as stored and echoed: each colour upper-case; null when none is set, and on a visual without a Legend.</summary>
    internal static IReadOnlyList<PortfolioLegendColor>? LegendColorsOf(PortfolioVisualInput v) =>
        v.LegendColors is { Count: > 0 } colors && v.ColumnField is not null && LegendTypes.Contains(v.VisualType) && v.Section is null
            ? [.. colors.Select(c => c with { Color = c.Color.ToUpperInvariant() })]
            : null;

    /// <summary>A map's options as stored and echoed: as sent, or the defaults when it was sent none; null on any other visual.</summary>
    internal static PortfolioMapOptions? MapOptionsOf(PortfolioVisualInput v) =>
        v.VisualType == PortfolioVisualType.Map ? v.Map ?? PortfolioMapOptions.Default : null;

    private static PortfolioVisualResult ColumnTableResultOf(PortfolioVisualInput v, PortfolioTableResult? table) =>
        new(v.Title, v.VisualType, [], PortfolioGroupBy.None, Shortest(v.LayoutColumn), Shortest(v.LayoutRow), Shortest(v.LayoutWidth), Shortest(v.LayoutHeight),
            table is null ? null : [], Filters: v.Filters, Columns: v.Columns, ShowTotals: v.ShowTotals, Table: table, Source: SourceOf(v), RowLimit: v.RowLimit,
            RankColumn: v.RankColumn, RankOrder: v.RankOrder, Formats: FormatsOf(v));

    /// <summary>
    /// A layout number as the API writes it (the 20 Nov 2026 decimal layout): a whole number without a decimal place (<c>4</c>, not the <c>4.0</c>
    /// <c>numeric(4,1)</c> reads back), any other with its one (<c>4.5</c>), so a design reads back as it was sent.
    /// </summary>
    private static decimal Shortest(decimal value) => value == decimal.Truncate(value) ? decimal.Truncate(value) : decimal.Round(value, 1);

    /// <summary>
    /// Each value's field type, in order; null for a visual of fixed measures. A field the register no longer holds (a design saved before it went) has only
    /// unrevealed cells, so its value is a count of 0 or not available, and it is typed <see cref="PortfolioFieldType.Count"/>.
    /// </summary>
    internal static IReadOnlyList<PortfolioFieldType>? ValueTypesOf(PortfolioVisualInput v, IReadOnlyDictionary<string, PortfolioFieldType> types) =>
        v.Values is { Count: > 0 } values ? [.. values.Select(value => types.GetValueOrDefault(value.Field, PortfolioFieldType.Count))] : null;

    /// <summary>The field keys a visual reads: its values' fields, its field columns, its grouping field and its filters' fields that are not dimensions.</summary>
    private static IEnumerable<string> FieldKeysOf(PortfolioVisualInput v) =>
        (v.Values ?? []).Select(value => value.Field)
            .Concat((v.Columns ?? []).Where(c => c.Kind == PortfolioTableColumnKind.Field).Select(c => c.Key))
            .Concat(v.GroupField is { } key ? [key] : [])
            .Concat(v.ColumnField is { } column ? [column] : [])
            .Concat((v.Filters ?? []).Select(f => f.Field).Where(field => !Dimensions.ContainsKey(field)));

    /// <summary>
    /// A visual's groups: its projects narrowed by its filters, grouped by a project attribute or a field's value. A visual of snapshot values (rule 7) is
    /// calculated over its projects' published snapshots instead, narrowed by its snapshot filters. Field values are calculated over the revealed cells only
    /// (<see cref="Aggregate"/>); <see cref="PortfolioVisualGroup.Measured"/> and <see cref="PortfolioVisualGroup.ValueEntered"/> are then the rows (projects
    /// or snapshots) whose first value is revealed, and <see cref="PortfolioVisualGroup.Projects"/> the distinct projects. A visual of risks (the 20 Nov 2026
    /// record sources) is calculated over its projects' <paramref name="records"/> instead, its filters narrowing the risks; a group by an item names it.
    /// A row limit (13 Dec 2026, <see cref="TopRows"/>) keeps the groups of the highest or lowest figure, which then run from that end — groups that run
    /// in an order of their own, a date's in time or a scale's, stay in it; a chart split by a Legend keeps whole groups, ranked by their figure before the
    /// split, and a heatmap whole rows.
    /// </summary>
    internal static IReadOnlyList<PortfolioVisualGroup> Groups(
        PortfolioVisualInput visual, IReadOnlyList<PortfolioProjectRow> rows, ProjectStageSet? stages, bool amounts, OnPlanThresholds thresholds,
        IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> cells, IReadOnlyDictionary<string, PortfolioFieldDescriptor> catalogue,
        PortfolioRecords? records = null)
    {
        PortfolioFieldDescriptor? FieldOf(string key) => catalogue.GetValueOrDefault(key);
        bool IsSnapshotField(string key) => FieldOf(key)?.Grain == PortfolioFieldGrain.Snapshot;

        bool snapshotVisual = (visual.Values ?? []).Any(v => IsSnapshotField(v.Field));
        List<PortfolioFieldFilter> snapshotFilters = [.. (visual.Filters ?? []).Where(f => IsSnapshotField(f.Field))];
        List<string> snapshotKeys = [.. FieldKeysOf(visual).Where(IsSnapshotField).Distinct(StringComparer.Ordinal)];

        List<FieldRow> projects = records is not null ? FilteredRecords(visual, rows, records, catalogue) : FilteredProjects(visual, rows, cells, catalogue);
        List<FieldRow> members = snapshotVisual
            ? [.. projects.SelectMany(p => SnapshotsOf(p, key => CellsOf(cells, p.Project, key), snapshotKeys)).Where(r => snapshotFilters.All(f => Passes(f, r, catalogue)))]
            : projects;

        PortfolioVisualGroup GroupOf(string? key, BilingualLabel? label, IReadOnlyList<FieldRow> group)
        {
            int distinct = group.Select(m => m.Project.Project.Id).Distinct().Count();
            if (visual.Values is { Count: > 0 } values)
            {
                int revealed = group.Count(m => m.Cell(values[0].Field) is not null);
                return new PortfolioVisualGroup(
                    key, label, distinct, revealed, revealed,
                    [.. values.Select(v => Aggregate(v.Aggregation, FieldOf(v.Field)?.Type ?? PortfolioFieldType.Count, group.Select(m => m.Cell(v.Field))))], null,
                    Records: records is null ? null : group.Count);
            }

            List<PortfolioProjectRow> projectRows = [.. group.Select(m => m.Project)];
            PortfolioBreakdownRow figures = PortfolioInsightsService.RowOf(null, null, projectRows, amounts, thresholds, sector: false);
            return new PortfolioVisualGroup(
                key, label, figures.Projects, figures.Measured, figures.ValueEntered, [.. visual.Measures.Select(m => ValueOf(m, figures, projectRows))], figures.OnPlan);
        }

        if (visual.VisualType == PortfolioVisualType.Heatmap && visual.GroupField is { } rowField && visual.ColumnField is { } columnField)
        {
            return Cells(visual, members, FieldOf(rowField), rowField, FieldOf(columnField), columnField, records, GroupOf);
        }

        // Whether the groups run in an order of their own, not from the largest: a date's in time, a scale's in its order. A row limit keeps it.
        bool ownOrder = false;
        IEnumerable<(string? Key, BilingualLabel? Label, List<FieldRow> Members)> byRow;
        if (visual.GroupField is { } field)
        {
            // A date's groups run in time order; any other field's from the largest group. The rows whose value is not revealed come last.
            PortfolioFieldDescriptor? descriptor = FieldOf(field);
            ownOrder = descriptor?.IsDate() == true;
            List<IGrouping<string?, FieldRow>> byValue = [.. members.GroupBy(m => GroupKeyOf(descriptor, visual.GroupDateUnit, m.Cell(field)))];
            IEnumerable<IGrouping<string?, FieldRow>> ordered = ownOrder
                ? byValue.OrderBy(g => g.Key is null).ThenBy(g => g.Key, StringComparer.Ordinal)
                : byValue.OrderBy(g => g.Key is null).ThenByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal);
            byRow = ordered.Select(g => (g.Key, g.Key is { } named && descriptor?.Type == PortfolioFieldType.Item ? records?.Labels.GetValueOrDefault(named) : null, (List<FieldRow>)[.. g]));
        }
        else if (visual.GroupBy == PortfolioGroupBy.None)
        {
            byRow = [(null, null, members)];
        }
        else
        {
            List<IGrouping<string?, FieldRow>> groups = [.. members.GroupBy(m => KeyOf(visual.GroupBy, m.Project))];
            // A scale keeps its own order; anything else runs from the largest group. The projects with no value come last.
            ownOrder = visual.GroupBy is PortfolioGroupBy.Stage or PortfolioGroupBy.Status or PortfolioGroupBy.OnPlan;
            IEnumerable<IGrouping<string?, FieldRow>> scaled = ownOrder
                ? groups.OrderBy(g => g.Key is null).ThenBy(g => ScaleOrder(visual.GroupBy, g.First().Project, stages))
                : groups.OrderBy(g => g.Key is null).ThenByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal);
            byRow = scaled.Select(g => (g.Key, visual.GroupBy == PortfolioGroupBy.Stage && g.Key is { } code ? stages?.Find(code)?.Name : null, (List<FieldRow>)[.. g]));
        }

        // The row limit keeps whole groups: a chart split by a Legend ranks each group by its figure before the split.
        return visual.ColumnField is { } legendField && LegendTypes.Contains(visual.VisualType)
            ? Series(
                TopRows(visual, [.. byRow], (r, at) => GroupOf(r.Key, r.Label, r.Members).Values[at], ownOrder), FieldOf(legendField), legendField, records, GroupOf)
            : TopRows(visual, [.. byRow.Select(r => GroupOf(r.Key, r.Label, r.Members))], (group, at) => group.Values[at], ownOrder);
    }

    /// <summary>
    /// A chart's groups split by its Legend (the 8 Dec 2026 field wells): for each of its groups in order, one per value of the Legend field, every value even
    /// when none of the group's members has it (a count of 0, an average not available), so each group has the same series. The series run as a heatmap's
    /// columns do (<see cref="AxisOf"/>), over the members of <paramref name="rows"/> — the groups a row limit kept; each carries its value in
    /// <see cref="PortfolioVisualGroup.ColumnKey"/>.
    /// </summary>
    private static List<PortfolioVisualGroup> Series(
        List<(string? Key, BilingualLabel? Label, List<FieldRow> Members)> rows, PortfolioFieldDescriptor? legend, string legendKey,
        PortfolioRecords? records, Func<string?, BilingualLabel?, IReadOnlyList<FieldRow>, PortfolioVisualGroup> groupOf)
    {
        List<string?> series = AxisOf([.. rows.SelectMany(r => r.Members)], legend, legendKey);
        BilingualLabel? LabelOf(string? key) =>
            key is { } named && legend?.Type == PortfolioFieldType.Item ? records?.Labels.GetValueOrDefault(named) : null;
        return [.. rows.SelectMany(r => series.Select(c => groupOf(
                r.Key, r.Label, [.. r.Members.Where(m => GroupKeyOf(legend, null, m.Cell(legendKey)) == c)])
            with { ColumnKey = c, ColumnLabel = LabelOf(c) }))];
    }

    /// <summary>
    /// A heatmap's cells (the 22 Nov 2026 heatmap): one per pair of a row value and a column value, every pair of the fields' values even when none of the
    /// members has it (its figure is then that of no member: a count of 0, an average not available), so the matrix is whole. Each axis runs in its field's own
    /// order when the field lists its values (a risk's probability and impact levels), else from the largest group; the members with no value come last.
    /// A row limit (13 Dec 2026, <see cref="TopRows"/>) keeps whole rows, ranked by the figure of all a row's members, and the columns are those of the
    /// rows kept; rows whose field lists its values stay in that order.
    /// </summary>
    private static List<PortfolioVisualGroup> Cells(
        PortfolioVisualInput visual, List<FieldRow> members, PortfolioFieldDescriptor? row, string rowKey, PortfolioFieldDescriptor? column, string columnKey,
        PortfolioRecords? records, Func<string?, BilingualLabel?, IReadOnlyList<FieldRow>, PortfolioVisualGroup> groupOf)
    {
        string? RowOf(FieldRow member) => GroupKeyOf(row, null, member.Cell(rowKey));
        List<string?> rows = TopRows(
            visual, AxisOf(members, row, rowKey), (r, at) => groupOf(r, null, [.. members.Where(m => RowOf(m) == r)]).Values[at], keepOrder: row is { Values.Count: > 0 });
        List<FieldRow> kept = [.. members.Where(m => rows.Contains(RowOf(m)))];
        List<string?> columns = AxisOf(kept, column, columnKey);
        BilingualLabel? LabelOf(PortfolioFieldDescriptor? field, string? key) =>
            key is { } named && field?.Type == PortfolioFieldType.Item ? records?.Labels.GetValueOrDefault(named) : null;
        return [.. rows.SelectMany(r => columns.Select(c => groupOf(
                r, LabelOf(row, r),
                [.. kept.Where(m => RowOf(m) == r && GroupKeyOf(column, null, m.Cell(columnKey)) == c)])
            with { ColumnKey = c, ColumnLabel = LabelOf(column, c) }))];
    }

    /// <summary>One axis of a heatmap: the field's listed values in order, then any other value the members have from the largest group, and null last when a member has none.</summary>
    private static List<string?> AxisOf(List<FieldRow> members, PortfolioFieldDescriptor? field, string key)
    {
        List<string?> keys = [.. members.Select(m => GroupKeyOf(field, null, m.Cell(key)))];
        List<string?> listed = [.. (field?.Values ?? []).Select(v => GroupKeyOf(field, null, v))];
        IEnumerable<string?> others = keys.Where(k => k is not null && !listed.Contains(k)).GroupBy(k => k)
            .OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal).Select(g => g.Key);
        return [.. listed.Distinct(), .. others, .. keys.Contains(null) ? [null] : Array.Empty<string?>()];
    }

    /// <summary>A visual's projects with their first cell of each field, narrowed by its filters on projects (a snapshot filter narrows snapshots, in <see cref="Groups"/>).</summary>
    private static List<FieldRow> FilteredProjects(
        PortfolioVisualInput visual, IReadOnlyList<PortfolioProjectRow> rows, IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> cells,
        IReadOnlyDictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        List<PortfolioFieldFilter> projectFilters = [.. (visual.Filters ?? []).Where(f => catalogue.GetValueOrDefault(f.Field)?.Grain != PortfolioFieldGrain.Snapshot)];
        return [.. rows.Select(r => new FieldRow(r, key => CellsOf(cells, r, key) is [var first, ..] ? first.Value : null))
            .Where(r => projectFilters.All(f => Passes(f, r, catalogue)))];
    }

    /// <summary>
    /// A visual's records (the 20 Nov 2026 record sources): each of its projects' records, in the projects' order, each reading its own values, narrowed by the
    /// visual's filters — a dimension through the record's project, a field on the record's value.
    /// </summary>
    private static List<FieldRow> FilteredRecords(
        PortfolioVisualInput visual, IReadOnlyList<PortfolioProjectRow> rows, PortfolioRecords records, IReadOnlyDictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        ILookup<Guid, PortfolioRecordRow> byProject = records.Rows.ToLookup(r => r.ProjectId);
        return [.. rows.SelectMany(p => byProject[p.Project.Id].Select(r => new FieldRow(p, key => r.Values.GetValueOrDefault(key))))
            .Where(r => (visual.Filters ?? []).All(f => Passes(f, r, catalogue)))];
    }

    private static IReadOnlyList<PortfolioFieldCell> CellsOf(
        IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> cells, PortfolioProjectRow row, string key) =>
        cells.GetValueOrDefault(row.Project.Id)?.GetValueOrDefault(key) ?? [];

    /// <summary>
    /// Whether a row passes a filter: its dimension's key or its field's comparable value is one of the filter's values, ignoring case; a date is in one of
    /// the filter's years or months (its periods resolved by <see cref="WithPeriods"/> first).
    /// </summary>
    private static bool Passes(PortfolioFieldFilter filter, FieldRow row, IReadOnlyDictionary<string, PortfolioFieldDescriptor> catalogue)
    {
        if (Dimensions.TryGetValue(filter.Field, out PortfolioGroupBy dimension))
        {
            return filter.Values.Contains(KeyOf(dimension, row.Project), StringComparer.OrdinalIgnoreCase);
        }

        PortfolioFieldDescriptor? field = catalogue.GetValueOrDefault(filter.Field);
        string? value = row.Cell(filter.Field);
        return field is not null && field.IsDate()
            ? value is not null && filter.Values.Any(v => value.StartsWith(v, StringComparison.Ordinal))
            : filter.Values.Contains(FilterKeyOf(field, value), StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>The periods a date filter may name, counted back from today (12 Dec 2026).</summary>
    internal static readonly HashSet<string> DatePeriods = new(StringComparer.Ordinal) { "THIS_MONTH", "LAST_THREE_MONTHS", "THIS_YEAR" };

    /// <summary>
    /// A visual with each period its date filters name replaced by the months or year it covers on <paramref name="today"/>: <c>THIS_MONTH</c> by this month,
    /// <c>LAST_THREE_MONTHS</c> by this month and the two before it, <c>THIS_YEAR</c> by this year. Only the figures are calculated from it; the design keeps
    /// the period, so the visual moves on with the calendar.
    /// </summary>
    internal static PortfolioVisualInput WithPeriods(PortfolioVisualInput visual, DateOnly today)
    {
        ArgumentNullException.ThrowIfNull(visual);
        if (visual.Filters is not { Count: > 0 } filters || !filters.Any(f => f?.Values?.Any(DatePeriods.Contains) == true))
        {
            return visual;
        }

        DateOnly month = new(today.Year, today.Month, 1);
        return visual with
        {
            Filters = [.. filters.Select(f => f with
            {
                Values = [.. f.Values.SelectMany(v => v switch
                {
                    "THIS_MONTH" => [Month(month)],
                    "LAST_THREE_MONTHS" => [Month(month.AddMonths(-2)), Month(month.AddMonths(-1)), Month(month)],
                    "THIS_YEAR" => [today.Year.ToString("D4", CultureInfo.InvariantCulture)],
                    _ => new[] { v },
                }).Distinct(StringComparer.Ordinal)],
            })],
        };

        static string Month(DateOnly first) => first.ToString("yyyy-MM", CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// A project's published snapshots as rows, oldest first: each of <paramref name="keys"/> (snapshot-grain) read from that snapshot's cell, any other key
    /// from the project's own row (a line's Legend by a project field, the 8 Dec 2026 field wells).
    /// </summary>
    private static IEnumerable<FieldRow> SnapshotsOf(FieldRow project, Func<string, IReadOnlyList<PortfolioFieldCell>> cellsOf, IReadOnlyCollection<string> keys)
    {
        Dictionary<(string Key, int Index), string?> byIndex = [];
        foreach (string key in keys)
        {
            foreach (PortfolioFieldCell cell in cellsOf(key))
            {
                if (cell.SnapshotIndex is { } index)
                {
                    byIndex[(key, index)] = cell.Value;
                }
            }
        }

        return byIndex.Keys.Select(k => k.Index).Distinct().Order().Select(index => new FieldRow(
            project.Project, key => keys.Contains(key) ? byIndex.GetValueOrDefault((key, index)) : project.Cell(key)));
    }

    /// <summary>A filter's comparable value of a field's cell: a yes/no as <c>TRUE</c> or <c>FALSE</c>, a date as its year, anything else as the source wrote it.</summary>
    internal static string? FilterKeyOf(PortfolioFieldDescriptor? field, string? value) =>
        value is null || field is null ? value
        : field.Type == PortfolioFieldType.Boolean ? value.ToUpperInvariant()
        : field.IsDate() ? (value.Length >= 4 ? value[..4] : null)
        : value;

    /// <summary>A group's key of a field's cell: a yes/no as <c>TRUE</c> or <c>FALSE</c>, a date as its year (<c>2026</c>) or month (<c>2026-03</c>), a code as is.</summary>
    internal static string? GroupKeyOf(PortfolioFieldDescriptor? field, PortfolioDateUnit? unit, string? value) =>
        value is null || field is null ? value
        : field.Type == PortfolioFieldType.Boolean ? value.ToUpperInvariant()
        : field.IsDate() ? unit == PortfolioDateUnit.Month ? (value.Length >= 7 ? value[..7] : null) : (value.Length >= 4 ? value[..4] : null)
        : value;

    /// <summary>
    /// A field value over a group's cells, the revealed ones only (null for a cell not revealed): <c>COUNT</c> counts them, <c>COUNT_DISTINCT</c> their
    /// different values and <c>COUNT_TRUE</c> their yeses, 0 when there is none; <c>SHARE_TRUE</c> is the yeses' share in percent; the others calculate over their numbers — a date's being its day number since
    /// 1970-01-01 — and are null, "not available" and never 0, when there is none. An average and a share keep two places, as the insights' averages do.
    /// </summary>
    internal static decimal? Aggregate(PortfolioFieldAggregation aggregation, PortfolioFieldType type, IEnumerable<string?> cells)
    {
        List<string> revealed = [.. cells.OfType<string>()];
        int yes = revealed.Count(v => string.Equals(v, "true", StringComparison.OrdinalIgnoreCase));
        List<decimal> numbers = [.. revealed.Select(v => type is PortfolioFieldType.Date or PortfolioFieldType.DateTime ? DayNumber(v) : Number(v)).OfType<decimal>()];
        return aggregation switch
        {
            PortfolioFieldAggregation.Count => revealed.Count,
            PortfolioFieldAggregation.CountTrue => yes,
            PortfolioFieldAggregation.ShareTrue => revealed.Count == 0 ? null : decimal.Round(yes * 100m / revealed.Count, 2, MidpointRounding.AwayFromZero),
            PortfolioFieldAggregation.Sum => numbers.Count == 0 ? null : numbers.Sum(),
            PortfolioFieldAggregation.Average => numbers.Count == 0 ? null : decimal.Round(numbers.Average(), 2, MidpointRounding.AwayFromZero),
            PortfolioFieldAggregation.Min => numbers.Count == 0 ? null : numbers.Min(),
            PortfolioFieldAggregation.Max => numbers.Count == 0 ? null : numbers.Max(),
            PortfolioFieldAggregation.CountDistinct => revealed.Select(v => type == PortfolioFieldType.Boolean ? v.ToUpperInvariant() : v).Distinct(StringComparer.Ordinal).Count(),
            PortfolioFieldAggregation.Median => numbers.Count == 0 ? null : Median(numbers),
            _ => throw new ArgumentOutOfRangeException(nameof(aggregation), aggregation, "Unknown aggregation."),
        };
    }

    /// <summary>The middle of the numbers, or the mean of the two middle ones for an even count, two places.</summary>
    private static decimal Median(List<decimal> numbers)
    {
        numbers.Sort();
        int middle = numbers.Count / 2;
        decimal median = numbers.Count % 2 == 1 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2m;
        return decimal.Round(median, 2, MidpointRounding.AwayFromZero);
    }

    /// <summary>A source's date (<c>yyyy-MM-dd</c>, or a UTC moment starting so) as its day number since 1970-01-01; null for one that is not.</summary>
    private static decimal? DayNumber(string value) =>
        value.Length >= 10 && DateOnly.TryParseExact(value[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out DateOnly date)
            ? date.DayNumber - UnixEpoch.DayNumber
            : null;

    /// <summary>A source's exact decimal string as a number; null for one that is not (a code).</summary>
    private static decimal? Number(string value) =>
        decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal number) ? number : null;

    private static string? KeyOf(PortfolioGroupBy groupBy, PortfolioProjectRow row)
    {
        Domain.Project.Project p = row.Project;
        return groupBy switch
        {
            PortfolioGroupBy.Portfolio => p.StrategicPortfolioItemId?.ToString(),
            PortfolioGroupBy.Initiative => p.StrategicInitiativeItemId?.ToString(),
            PortfolioGroupBy.Sector => p.ClassificationItemId.ToString(),
            PortfolioGroupBy.Department => p.DepartmentId.ToString(),
            PortfolioGroupBy.Entity => p.ExternalEntityId?.ToString(),
            PortfolioGroupBy.Status => Code(p.LifecycleState),
            PortfolioGroupBy.Stage => p.CurrentStageCode,
            PortfolioGroupBy.OnPlan => row.Indicators.OnPlan is { } onPlan ? Code(onPlan) : null,
            PortfolioGroupBy.Region => p.RegionItemId?.ToString(),
            PortfolioGroupBy.City => p.CityItemId?.ToString(),
            PortfolioGroupBy.Priority => p.PriorityItemId?.ToString(),
            PortfolioGroupBy.None => null,
            _ => throw new ArgumentOutOfRangeException(nameof(groupBy), groupBy, "Unknown grouping."),
        };
    }

    /// <summary>A group's place on its scale: the stage order, the lifecycle order, or on track before late before stalled.</summary>
    private static int ScaleOrder(PortfolioGroupBy groupBy, PortfolioProjectRow row, ProjectStageSet? stages) =>
        groupBy == PortfolioGroupBy.Stage ? stages?.Stages.Select(s => s.Code).ToList().IndexOf(row.Project.CurrentStageCode ?? string.Empty) ?? 0
        : groupBy == PortfolioGroupBy.Status ? (int)row.Project.LifecycleState
        : (int)(row.Indicators.OnPlan ?? 0);

    internal static decimal? ValueOf(PortfolioMeasure measure, PortfolioBreakdownRow figures, IReadOnlyList<PortfolioProjectRow> members) => measure switch
    {
        PortfolioMeasure.Projects => figures.Projects,
        PortfolioMeasure.InProgress => members.Count(r => r.Project.LifecycleState == ProjectLifecycleState.Active),
        PortfolioMeasure.ValueSar => figures.ValueSar is { } sar ? decimal.Parse(sar, CultureInfo.InvariantCulture) : null,
        PortfolioMeasure.AveragePlanned => figures.AveragePlannedPercent,
        PortfolioMeasure.AverageActual => figures.AverageActualPercent,
        PortfolioMeasure.GapPoints => figures.GapPoints,
        PortfolioMeasure.NeedingFollowUp => figures.NeedingFollowUp,
        PortfolioMeasure.OverdueActions => members.Count(r => r.Indicators.ActionDue == ActionDueStatus.Overdue),
        PortfolioMeasure.OnTrack => PortfolioInsightsService.OnPlanOf(members).OnTrack,
        PortfolioMeasure.Late => PortfolioInsightsService.OnPlanOf(members).Late,
        PortfolioMeasure.Stalled => PortfolioInsightsService.OnPlanOf(members).Stalled,
        PortfolioMeasure.NotMeasured => PortfolioInsightsService.OnPlanOf(members).NotMeasured,
        PortfolioMeasure.FollowUpStalled => PortfolioInsightsService.Reasons(members).Stalled,
        PortfolioMeasure.FollowUpSuspended => PortfolioInsightsService.Reasons(members).Suspended,
        PortfolioMeasure.FollowUpLate => PortfolioInsightsService.Reasons(members).Late,
        PortfolioMeasure.FollowUpActionOverdue => PortfolioInsightsService.Reasons(members).OverdueAction,
        PortfolioMeasure.FollowUpOpenObstacle => PortfolioInsightsService.Reasons(members).OpenObstacle,
        _ => throw new ArgumentOutOfRangeException(nameof(measure), measure, "Unknown measure."),
    };

    private static PortfolioVisualInput InputOf(PortfolioVisual v)
    {
        PortfolioVisualDataFields? data = v.DataFields is { } json ? JsonSerializer.Deserialize<PortfolioVisualDataFields>(json, StoredJson) : null;
        return new(
            v.TitleAr.Length == 0 ? null : new BilingualLabel(v.TitleAr, v.TitleEn), v.VisualType, [.. v.Measures.Select(ParseMeasure)], v.GroupBy, v.LayoutColumn, v.LayoutRow, v.LayoutWidth, v.LayoutHeight,
            v.Section, data?.Values, data?.GroupField, data?.Filters, data?.GroupDateUnit,
            v.Axes is { } axes ? JsonSerializer.Deserialize<PortfolioAxes>(axes, StoredJson) : null, v.WidgetCode, HiddenColumns: v.HiddenColumns,
            Columns: data?.Columns, ShowTotals: data?.ShowTotals,
            Text: v.TextBox is { } text ? JsonSerializer.Deserialize<PortfolioTextBox>(text, StoredJson) : null, Map: data?.Map, Source: data?.Source,
            ColumnField: data?.ColumnField, Labels: data?.Labels, ShowLegend: data?.ShowLegend, LegendPosition: data?.LegendPosition, LegendColors: data?.LegendColors,
            ShowCoverage: data?.ShowCoverage, RowLimit: data?.RowLimit, RankColumn: data?.RankColumn, RankOrder: data?.RankOrder,
            Formats: data?.Formats);
    }

    /// <summary>A table section's hidden columns as saved and echoed: null when it hides none (an empty list or null), so a design reads back as it was drawn.</summary>
    private static List<string>? HiddenColumnsOf(PortfolioVisualInput v) => v.HiddenColumns is { Count: > 0 } codes ? [.. codes] : null;

    /// <summary>
    /// What <c>data_fields</c> holds for a visual that names any data field, for every map (its options), for a pie or donut whose legend is off and for a
    /// visual whose legend has a set position, whose coverage note is off, that has a row limit (13 Dec 2026: a chart of fixed measures may have one) or
    /// that keeps a figure format (13 Dec 2026); null for one that names none (fixed measures, a section, a container).
    /// </summary>
    internal static string? DataFieldsOf(PortfolioVisualInput v) =>
        v.Values is { Count: > 0 } || v.GroupField is not null || v.ColumnField is not null || v.Filters is { Count: > 0 } || v.GroupDateUnit is not null
            || IsColumnTable(v)
            || v.VisualType == PortfolioVisualType.Map
            || ShowLegendOf(v) is not null
            || LegendPositionOf(v) is not null
            || ShowCoverageOf(v) is not null
            || (TakesRowLimit(v) && v.RowLimit is not null)
            || FormatsOf(v) is not null
            ? JsonSerializer.Serialize(
                new PortfolioVisualDataFields(
                    v.Values, v.GroupField, v.Filters, v.GroupDateUnit, IsColumnTable(v) ? v.Columns : null, IsColumnTable(v) ? v.ShowTotals : null, MapOptionsOf(v),
                    SourceOf(v), v.VisualType == PortfolioVisualType.Heatmap || LegendTypes.Contains(v.VisualType) ? v.ColumnField : null, HeatmapLabelsOf(v),
                    ShowLegendOf(v), LegendPositionOf(v), LegendColorsOf(v), ShowCoverageOf(v), TakesRowLimit(v) ? v.RowLimit : null,
                    TakesRowLimit(v) ? v.RankColumn : null, TakesRowLimit(v) ? v.RankOrder : null, FormatsOf(v)),
                StoredJson)
            : null;

    /// <summary>What <c>text_box</c> holds: a text box as <see cref="Normalised(PortfolioTextBox)"/>; null for any other visual.</summary>
    internal static string? TextBoxOf(PortfolioVisualInput v) =>
        v.VisualType == PortfolioVisualType.Text && v.Text is { } text ? JsonSerializer.Serialize(Normalised(text), StoredJson) : null;

    /// <summary>
    /// A text box as it is stored and echoed: its words trimmed, as its title is; its font size written shortest (14, never 14.0); its colours upper-case.
    /// </summary>
    internal static PortfolioTextBox Normalised(PortfolioTextBox text) =>
        text with
        {
            Ar = text.Ar.Trim(),
            En = text.En.Trim(),
            FontSize = text.FontSize is { } size ? decimal.Truncate(size) : null,
            Color = text.Color?.ToUpperInvariant(),
            Background = text.Background.ToUpperInvariant(),
            BorderColor = text.BorderColor?.ToUpperInvariant(),
        };

    /// <summary>
    /// What <c>axes</c> holds: the axes with their titles trimmed, or null when they are the defaults (a bar, column or line drawn as standard) or the visual
    /// takes none.
    /// </summary>
    internal static string? AxesOf(PortfolioVisualInput v)
    {
        if (v.Axes is not { } axes || v.VisualType is not (PortfolioVisualType.Bar or PortfolioVisualType.Column or PortfolioVisualType.Line))
        {
            return null;
        }

        PortfolioAxes trimmed = new(
            axes.Category with { Title = Trimmed(axes.Category.Title) },
            axes.Value with { Title = Trimmed(axes.Value.Title) });
        return trimmed == PortfolioAxes.Default ? null : JsonSerializer.Serialize(trimmed, StoredJson);

        static BilingualLabel? Trimmed(BilingualLabel? title) => title is null ? null : new BilingualLabel(title.Ar.Trim(), title.En.Trim());
    }

    private static PortfolioVisualInput Section(string ar, string en, PortfolioSection section, decimal column, decimal row, decimal width, decimal height) =>
        new(new BilingualLabel(ar, en), PortfolioVisualType.Section, [], PortfolioGroupBy.None, column, row, width, height, section);

    private static PortfolioVisualInput Card(string ar, string en, decimal column, decimal row, IReadOnlyList<PortfolioMeasure> measures) =>
        new(new BilingualLabel(ar, en), PortfolioVisualType.Card, measures, PortfolioGroupBy.None, column, row, 4, 2);

    /// <summary>An enum value as the API and the database write it: <c>AveragePlanned</c> as <c>AVERAGE_PLANNED</c>.</summary>
    private static string Code<T>(T value)
        where T : struct, Enum => JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());

    private static PortfolioMeasure ParseMeasure(string code) => Enum.Parse<PortfolioMeasure>(code.Replace("_", string.Empty, StringComparison.Ordinal), ignoreCase: true);

    /// <summary>A filter value of a CODE field, a status, a stage or an on-plan label.</summary>
    [GeneratedRegex("^[A-Z0-9_-]{1,64}$", RegexOptions.CultureInvariant)]
    private static partial Regex CodeShape();

    /// <summary>A governed widget's code, as the dashboard view carries it; its length is checked apart.</summary>
    [GeneratedRegex(@"^[A-Za-z0-9_.-]+\z", RegexOptions.CultureInvariant)]
    private static partial Regex WidgetCodeShape();

    /// <summary>A table section's column code (the 20 Nov 2026 table columns).</summary>
    [GeneratedRegex(@"^[A-Z_]{1,40}\z", RegexOptions.CultureInvariant)]
    private static partial Regex ColumnCodeShape();

    /// <summary>A heatmap's value key: a level, a code, a yes/no or an item's id.</summary>
    [GeneratedRegex(@"^[A-Za-z0-9_.-]{1,64}\z", RegexOptions.CultureInvariant)]
    private static partial Regex HeatmapKeyShape();

    /// <summary>A filter value of a date field: a year, or a month (<c>2026-03</c>).</summary>
    [GeneratedRegex("^[0-9]{4}(-(0[1-9]|1[0-2]))?$", RegexOptions.CultureInvariant)]
    private static partial Regex DateFilterShape();

    /// <summary>A colour as <c>#RRGGBB</c>, in either case.</summary>
    [GeneratedRegex(@"^#[0-9A-Fa-f]{6}\z", RegexOptions.CultureInvariant)]
    private static partial Regex HexColour();

    /// <summary>
    /// The JSON of <c>data_fields</c>: the visual's values, grouping field and its date unit, and filters, and a column table's columns and totals switch, as
    /// the API carries them; a map's options; a visual of risks its source (the 20 Nov 2026 record sources), left out for one of projects so what was saved
    /// before reads as it was.
    /// </summary>
    private sealed record PortfolioVisualDataFields(
        IReadOnlyList<PortfolioFieldValue>? Values, string? GroupField, IReadOnlyList<PortfolioFieldFilter>? Filters, PortfolioDateUnit? GroupDateUnit = null,
        IReadOnlyList<PortfolioTableColumn>? Columns = null, bool? ShowTotals = null, PortfolioMapOptions? Map = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioRecordSource? Source = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ColumnField = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioHeatmapLabels? Labels = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? ShowLegend = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioLegendPosition? LegendPosition = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<PortfolioLegendColor>? LegendColors = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? ShowCoverage = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? RowLimit = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? RankColumn = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioRankOrder? RankOrder = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<PortfolioFigureFormat>? Formats = null);

    /// <summary>A row a visual of fields calculates over: a project, or one published snapshot of it; <see cref="Cell"/> reads a field key's revealed value.</summary>
    private sealed record FieldRow(PortfolioProjectRow Project, Func<string, string?> Cell);

    /// <summary>The fields of each record source (the 20 Nov 2026 record sources): risks, update requests, projects to follow up; empty for a source not read.</summary>
    internal sealed record RecordCatalogues(
        IReadOnlyList<PortfolioFieldDescriptor> Risks, IReadOnlyList<PortfolioFieldDescriptor> UpdateRequests, IReadOnlyList<PortfolioFieldDescriptor> FollowUp);

    /// <summary>The fields a visual may name: the data catalogue's for a visual of projects, its record source's for one of records (the 20 Nov 2026 record sources).</summary>
    private sealed record Catalogues(
        Dictionary<string, PortfolioFieldDescriptor> Projects, Dictionary<string, PortfolioFieldDescriptor> Risks,
        Dictionary<string, PortfolioFieldDescriptor> UpdateRequests, Dictionary<string, PortfolioFieldDescriptor> FollowUp)
    {
        public static Catalogues Of(IReadOnlyList<PortfolioFieldDescriptor> fields, RecordCatalogues records) => new(
            fields.ToDictionary(f => f.Key, StringComparer.Ordinal),
            records.Risks.ToDictionary(f => f.Key, StringComparer.Ordinal),
            records.UpdateRequests.ToDictionary(f => f.Key, StringComparer.Ordinal),
            records.FollowUp.ToDictionary(f => f.Key, StringComparer.Ordinal));

        public Dictionary<string, PortfolioFieldDescriptor> Of(PortfolioVisualInput v) => v.Source switch
        {
            PortfolioRecordSource.Risks => Risks,
            PortfolioRecordSource.UpdateRequests => UpdateRequests,
            PortfolioRecordSource.FollowUp => FollowUp,
            PortfolioRecordSource.Projects or null => Projects,
            _ => Projects,
        };
    }

    /// <summary>The area a visual covers on its grid, from its start column and row to its end ones.</summary>
    private sealed record PlaceRectangle(decimal Left, decimal Top, decimal Right, decimal Bottom)
    {
        /// <summary>True when the two share an area larger than 0; edges that touch do not.</summary>
        public bool Overlaps(PlaceRectangle other) => Left < other.Right && other.Left < Right && Top < other.Bottom && other.Top < Bottom;
    }

    /// <summary>What the values of a filter are: codes, ids (items, departments, entities), yes/no, or years, months and periods.</summary>
    private enum FilterShape
    {
        Code = 1,
        Id = 2,
        Boolean = 3,
        Date = 4,
    }
}
