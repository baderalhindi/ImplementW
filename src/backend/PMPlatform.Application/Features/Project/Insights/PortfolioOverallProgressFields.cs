using System.Globalization;
using PMPlatform.Application.Features.Project.Contracts;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// PROJECT.OVERALL_PROGRESS (14 Dec 2026): each project's one overall figure (review round 8, point 02) as data fields — its planned %, actual % and gap in
/// points — on the projects the Average planned, Average actual and Gap figures average (those with a gap). Their Average equals those figures, so a chip of
/// either figure can take another calculation (median, lowest, highest) of the same numbers. Read from the population's rows, not from the register.
/// </summary>
internal static class PortfolioOverallProgressFields
{
    public const string ProjectionCode = "PROJECT.OVERALL_PROGRESS";
    public const string PlannedPercent = ProjectionCode + ".PLANNED_PERCENT";
    public const string ActualPercent = ProjectionCode + ".ACTUAL_PERCENT";
    public const string GapPoints = ProjectionCode + ".GAP_POINTS";

    private const string SourceDomain = "WF-02";

    public static IReadOnlyList<PortfolioFieldDescriptor> Fields { get; } = [Of("PLANNED_PERCENT"), Of("ACTUAL_PERCENT"), Of("GAP_POINTS")];

    /// <summary>The register's project-grain fields, these, then the register's snapshot-grain fields: the catalogue keeps project fields before history.</summary>
    public static IReadOnlyList<PortfolioFieldDescriptor> With(IReadOnlyList<PortfolioFieldDescriptor> register) =>
        [.. register.Where(f => f.Grain == PortfolioFieldGrain.Project), .. Fields, .. register.Where(f => f.Grain != PortfolioFieldGrain.Project)];

    public static bool IsOwn(string key) => key.StartsWith(ProjectionCode + ".", StringComparison.Ordinal);

    /// <summary>The register's cells with these fields' cells added for each row: none for a project without a gap (not measured).</summary>
    public static IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> WithCells(
        IReadOnlyDictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> cells, IEnumerable<PortfolioProjectRow> rows,
        IReadOnlyCollection<string> keys)
    {
        List<string> own = [.. keys.Where(IsOwn)];
        if (own.Count == 0)
        {
            return cells;
        }

        Dictionary<Guid, IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>> merged = new(cells);
        foreach (PortfolioProjectRow row in rows.DistinctBy(r => r.Project.Id))
        {
            Dictionary<string, IReadOnlyList<PortfolioFieldCell>> projectCells = merged.TryGetValue(row.Project.Id, out IReadOnlyDictionary<string, IReadOnlyList<PortfolioFieldCell>>? found)
                ? new(found, StringComparer.Ordinal)
                : new(StringComparer.Ordinal);
            foreach (string key in own)
            {
                if (ValueOf(key, row.Indicators) is { } value)
                {
                    projectCells[key] = [new PortfolioFieldCell(value.ToString(CultureInfo.InvariantCulture))];
                }
            }

            merged[row.Project.Id] = projectCells;
        }

        return merged;
    }

    private static decimal? ValueOf(string key, ProjectIndicators indicators) => indicators.GapPoints is null
        ? null
        : key switch
        {
            PlannedPercent => indicators.Progress?.PlannedPercent,
            ActualPercent => indicators.Progress?.ActualPercent,
            GapPoints => indicators.GapPoints,
            _ => null,
        };

    private static PortfolioFieldDescriptor Of(string code) => new(
        ProjectionCode + "." + code, ProjectionCode, SourceDomain, code, PortfolioFieldType.Percent, false, [],
        PortfolioFieldDescriptor.AggregationsOf(PortfolioFieldType.Percent));
}
