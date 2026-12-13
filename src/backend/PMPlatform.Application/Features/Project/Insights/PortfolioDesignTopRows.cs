using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Project;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// A visual's row limit and rank (12 Dec 2026 on a column table, 13 Dec 2026 on every visual drawn from groups; as Power BI's Top N): its rows — a table's
/// rows, a chart's, a line's or a map's groups, a heatmap's rows — cut to the N of the highest or lowest figure in one of the visual's figures; a table
/// may keep its first N rows in its own order instead. Its rules and its calculation.
/// </summary>
internal sealed partial class PortfolioDesignService
{
    /// <summary>The visuals besides a column table that take a row limit: those drawn from groups. A card and a gauge draw one figure, and take none.</summary>
    private static readonly HashSet<PortfolioVisualType> RowLimitTypes =
    [
        PortfolioVisualType.Bar, PortfolioVisualType.Column, PortfolioVisualType.Line, PortfolioVisualType.Pie, PortfolioVisualType.Donut,
        PortfolioVisualType.Map, PortfolioVisualType.Heatmap,
    ];

    /// <summary>Whether a visual takes a row limit: a column table, a chart, a line, a map or a heatmap.</summary>
    internal static bool TakesRowLimit(PortfolioVisualInput v) => IsColumnTable(v) || RowLimitTypes.Contains(v.VisualType);

    /// <summary>
    /// What is wrong with a visual's row limit and rank, or null (its field relative to the visual): only a visual that takes a row limit has either
    /// (<see cref="TakesRowLimit"/>); the limit is 1 to <see cref="MaxTableRows"/>; a rank needs a row limit and names, from 0, one of the visual's figures — a
    /// chart's value or measure, or a table's calculated column (<see cref="Ranks"/>); an order is a known one and needs a rank. Only a table has an order of
    /// its own to keep its first rows in: any other visual's row limit names its rank. Checked once what the visual draws is right, so its figures can be
    /// counted.
    /// </summary>
    private static FieldIssue? TopRowsIssue(PortfolioVisualInput v, Dictionary<string, PortfolioFieldDescriptor> catalogue) =>
        !TakesRowLimit(v)
            ? v.RowLimit is not null ? new("rowLimit", FieldIssue.NotAllowed)
                : v.RankColumn is not null || v.RankOrder is not null ? new("rankColumn", FieldIssue.NotAllowed)
                : null
        : v.RowLimit is { } limit && (limit < 1 || limit > MaxTableRows) ? new("rowLimit", FieldIssue.OutsideRange)
        : v.RankColumn is not { } at
            ? v.RankOrder is not null ? new("rankOrder", FieldIssue.NotAllowed)
                : v.RowLimit is not null && !IsColumnTable(v) ? new("rankColumn", FieldIssue.Required)
                : null
        : v.RowLimit is null ? new("rankColumn", FieldIssue.NotAllowed)
        : at < 0 || at >= RankFigures(v) ? new("rankColumn", FieldIssue.OutsideRange)
        : IsColumnTable(v) && !Ranks(v.Columns![at], catalogue) ? new("rankColumn", FieldIssue.NotAllowed)
        : v.RankOrder is { } order && !Enum.IsDefined(order) ? new("rankOrder", FieldIssue.NotAllowed)
        : null;

    /// <summary>How many figures a visual's rank may name: a column table's columns, else a visual's values, else its measures.</summary>
    private static int RankFigures(PortfolioVisualInput v) =>
        IsColumnTable(v) ? v.Columns!.Count : v.Values is { Count: > 0 } values ? values.Count : v.Measures?.Count ?? 0;

    /// <summary>
    /// The rows a visual's ranked row limit keeps of <paramref name="rows"/>, which run in the visual's own order: all of them when it has none; else the N
    /// whose figure (<paramref name="figureOf"/>: a row's figure at the rank's place) is the highest — the lowest, when its order says so — a row with no
    /// figure last, rows of the same figure in their own order. The rows kept run from the chosen end, or stay in their own order where
    /// <paramref name="keepOrder"/> says it is not by size (a date's groups run in time, a scale's in its order).
    /// </summary>
    private static List<T> TopRows<T>(PortfolioVisualInput visual, IReadOnlyList<T> rows, Func<T, int, decimal?> figureOf, bool keepOrder = false)
    {
        if (visual is not { RowLimit: { } limit, RankColumn: { } rank })
        {
            return [.. rows];
        }

        bool lowest = visual.RankOrder == PortfolioRankOrder.Lowest;
        List<(T Row, int At, decimal? Figure)> kept = [.. rows.Select((row, at) => (Row: row, At: at, Figure: figureOf(row, rank)))
            .OrderBy(r => r.Figure is null).ThenBy(r => lowest ? r.Figure : -r.Figure)
            .Take(limit)];
        return [.. (keepOrder ? kept.OrderBy(r => r.At) : kept.AsEnumerable()).Select(r => r.Row)];
    }
}
