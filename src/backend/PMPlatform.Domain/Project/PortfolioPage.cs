using PMPlatform.Domain.Common;

namespace PMPlatform.Domain.Project;

/// <summary>
/// One page of the Portfolio dashboard's design (the 1 Dec 2026 pages, as Power BI's report pages): its place in the page order and the name its designer gave
/// it, the same for everyone who opens the dashboard. Its visuals name it by <see cref="PortfolioVisual.PageNo"/>. With no page saved, the design is one
/// unnamed page.
/// </summary>
public sealed class PortfolioPage : AuditedEntity
{
    /// <summary>The longest name a page takes.</summary>
    public const int MaxNameLength = 40;

    /// <summary>The most pages a design holds.</summary>
    public const int MaxPages = 10;

    /// <summary>The page's place, from 1 to <see cref="MaxPages"/>.</summary>
    public short PageNo { get; set; }

    /// <summary>The name its designer typed, trimmed; null for an unnamed page, which the dashboard calls by its number.</summary>
    public string? Name { get; set; }
}
