using System.Text.Json.Serialization;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Domain.Project;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// How a figure's number is dressed (13 Dec 2026, the figure format; as Power BI's Format): a whole number, a decimal number, a percentage — the figure with a
/// percent sign, never multiplied — or an amount in riyals. Without a style a figure reads as its type says: a count, a percentage, an amount, days.
/// </summary>
public enum PortfolioFigureFormatStyle
{
    WholeNumber = 1,
    DecimalNumber = 2,
    Percent = 3,
    Currency = 4,
}

/// <summary>
/// The unit a number or an amount is counted in (13 Dec 2026, as Power BI's display units): in full, or in thousands, millions or billions. Without one, a
/// million or more is written in millions or billions, as the platform writes its amounts.
/// </summary>
public enum PortfolioDisplayUnits
{
    None = 1,
    Thousands = 2,
    Millions = 3,
    Billions = 4,
}

/// <summary>
/// How one of a visual's figures is written (13 Dec 2026, dashboard-designer-figure-format.md). <paramref name="Figure"/> names the figure as a table column
/// does: a column table's column, any other visual's field value (<see cref="PortfolioTableColumnKind.Field"/> with its calculation) or measure
/// (<see cref="PortfolioTableColumnKind.Measure"/> by its code, with no calculation). <paramref name="Style"/> dresses the number; null writes it as its type
/// says. <paramref name="Decimals"/> is its decimal places, 0 to <see cref="MaxDecimals"/>; null is the style's own (a decimal number and an amount two, a
/// percentage one), and a whole number takes none. <paramref name="Units"/> is the unit a whole number, a decimal number or an amount is counted in; null is
/// automatic, and no other figure takes one. The API stores and echoes a format and calculates no figure differently for it.
/// </summary>
public sealed record PortfolioFigureFormat(
    PortfolioTableColumn Figure,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioFigureFormatStyle? Style = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Decimals = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PortfolioDisplayUnits? Units = null)
{
    /// <summary>The most decimal places a figure is written with: the API calculates an average, a median and a share to two.</summary>
    public const int MaxDecimals = 2;
}

/// <summary>The figure formats (dashboard-designer-figure-format.md): their rules, and which of them a visual keeps.</summary>
internal sealed partial class PortfolioDesignService
{
    /// <summary>
    /// A visual's figures as table columns name them, in the order a rank counts them (<see cref="RankFigures"/>): a column table's columns, else the visual's
    /// field values, else its measures. A section, a container and a text box draw no figure of their own.
    /// </summary>
    internal static IReadOnlyList<PortfolioTableColumn> FiguresOf(PortfolioVisualInput v) =>
        v.Section is not null || v.VisualType is PortfolioVisualType.Section or PortfolioVisualType.Container or PortfolioVisualType.Text ? []
        : IsColumnTable(v) ? v.Columns!
        : v.Values is { Count: > 0 } values
            ? [.. values.Select(value => new PortfolioTableColumn(PortfolioTableColumnKind.Field, value.Field, TableAggregationOf(value.Aggregation)))]
        : [.. (v.Measures ?? []).Select(measure => new PortfolioTableColumn(PortfolioTableColumnKind.Measure, Code(measure), null))];

    /// <summary>
    /// What is wrong with a visual's figure formats, or null (its field relative to the visual): at most as many as a table has columns; each names a figure by
    /// a known kind and a key, no two the same figure; a style and units are known ones; the decimal places are 0 to
    /// <see cref="PortfolioFigureFormat.MaxDecimals"/>, and a whole number takes none; units go with a whole number, a decimal number or an amount. A format
    /// whose figure the visual does not draw is not an error: it is dropped (<see cref="FormatsOf"/>), so a figure taken off a visual leaves nothing to put
    /// right.
    /// </summary>
    private static FieldIssue? FormatsIssue(PortfolioVisualInput v)
    {
        if (v.Formats is not { Count: > 0 } formats)
        {
            return null;
        }

        if (formats.Count > MaxTableColumns)
        {
            return new("formats", FieldIssue.OutsideRange);
        }

        for (int index = 0; index < formats.Count; index++)
        {
            PortfolioFigureFormat? format = formats[index];
            string at = $"formats[{index}]";
            FieldIssue? issue =
                format?.Figure?.Key is null ? new(at, FieldIssue.Required)
                : !Enum.IsDefined(format.Figure.Kind) ? new($"{at}.figure", FieldIssue.NotAllowed)
                : formats.Take(index).Any(other => other?.Figure == format.Figure) ? new(at, FieldIssue.Duplicate)
                : format.Style is { } style && !Enum.IsDefined(style) ? new($"{at}.style", FieldIssue.NotAllowed)
                : format.Decimals is < 0 or > PortfolioFigureFormat.MaxDecimals ? new($"{at}.decimals", FieldIssue.OutsideRange)
                : format.Decimals is not null && format.Style == PortfolioFigureFormatStyle.WholeNumber ? new($"{at}.decimals", FieldIssue.NotAllowed)
                : format.Units is { } units && (!Enum.IsDefined(units) || !TakesUnits(format.Style)) ? new($"{at}.units", FieldIssue.NotAllowed)
                : null;
            if (issue is not null)
            {
                return issue;
            }
        }

        return null;
    }

    /// <summary>Whether a style counts its number in units: a whole number, a decimal number and an amount; not a percentage, nor a figure written as its type says.</summary>
    private static bool TakesUnits(PortfolioFigureFormatStyle? style) =>
        style is PortfolioFigureFormatStyle.WholeNumber or PortfolioFigureFormatStyle.DecimalNumber or PortfolioFigureFormatStyle.Currency;

    /// <summary>
    /// A visual's figure formats as stored and echoed: those that name one of its figures (<see cref="FiguresOf"/>) and set a style, decimal places or units,
    /// in the order sent; null when none is left.
    /// </summary>
    internal static IReadOnlyList<PortfolioFigureFormat>? FormatsOf(PortfolioVisualInput v)
    {
        if (v.Formats is not { Count: > 0 } formats)
        {
            return null;
        }

        IReadOnlyList<PortfolioTableColumn> figures = FiguresOf(v);
        List<PortfolioFigureFormat> kept =
            [.. formats.Where(format => (format.Style is not null || format.Decimals is not null || format.Units is not null) && figures.Contains(format.Figure))];
        return kept.Count == 0 ? null : kept;
    }
}
