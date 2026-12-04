using PMPlatform.Domain.Common;

namespace PMPlatform.Domain.Project;

/// <summary>
/// One page of the Portfolio dashboard's design (the 1 Dec 2026 pages, as Power BI's report pages): its place in the page order and the names its designer gave
/// it in Arabic and English (2 Dec 2026), the same for everyone who opens the dashboard. Its visuals name it by <see cref="PortfolioVisual.PageNo"/>. With no page saved, the design is one
/// unnamed page.
/// </summary>
public sealed class PortfolioPage : AuditedEntity
{
    /// <summary>The longest name a page takes, in either language.</summary>
    public const int MaxNameLength = 40;

    /// <summary>The most pages a design holds.</summary>
    public const int MaxPages = 10;

    /// <summary>
    /// Whose design this row is (2 Dec 2026, a design per user): null for the shared design the Portfolio Manager decides; a user's id for the design that user made
    /// for themselves, which only they see.
    /// </summary>
    public Guid? OwnerUserId { get; set; }

    /// <summary>The page's place, from 1 to <see cref="MaxPages"/>.</summary>
    public short PageNo { get; set; }

    /// <summary>Its Arabic name, trimmed; null, with <see cref="NameEn"/>, for an unnamed page, which the dashboard calls by its number.</summary>
    public string? NameAr { get; set; }

    /// <summary>Its English name, trimmed; null, with <see cref="NameAr"/>, for an unnamed page.</summary>
    public string? NameEn { get; set; }
}
