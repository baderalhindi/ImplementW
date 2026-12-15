using PMPlatform.Domain.Common;

namespace PMPlatform.Application.Features.Project.Import;

/// <summary>
/// One text of a row in each language (4 Dec 2026): the Arabic from its Arabic column, the English from its English one. <c>Has…</c> is whether
/// the file has that column at all: a column the file lacks leaves that language as it is, a blank cell in one it has clears it.
/// </summary>
internal sealed record ImportedText(string? Ar, bool HasAr, string? En, bool HasEn)
{
    public static ImportedText None { get; } = new(null, false, null, false);

    /// <summary>The row's text in the file's own language, else the other: what the preview names the row by.</summary>
    public string? In(Language language) => language == Language.En ? En ?? Ar : Ar ?? En;
}

/// <summary>
/// How an import writes a project's text and its English version. The text keeps the language it was entered in (ADR-012): Arabic from an Arabic
/// column; English from an English column when there is no Arabic text to keep. The English version is the English column's text. A screen in
/// English shows the English version, else the text; a screen in Arabic shows the text.
/// </summary>
internal static class ProjectImportTexts
{
    /// <summary>A follow-up text (the current obstacle, the next action): each language the file has replaces that language, a blank clearing it.</summary>
    public static (NarrativeText? Text, string? En) FollowUp(ImportedText value, NarrativeText? text, string? en)
    {
        if (value.HasAr)
        {
            text = value.Ar is { } ar ? new NarrativeText(ar, Language.Ar) : text?.Language == Language.Ar ? null : text;
        }

        if (value.HasEn)
        {
            en = value.En;
            if (text is null || text.Language == Language.En)
            {
                text = value.En is { } english ? new NarrativeText(english, Language.En) : null;
            }
        }

        return (text, en);
    }

    /// <summary>
    /// A registration text (the name, the description) of a project already registered: its English version follows the file, and its Arabic
    /// fills in a text held only in English. An Arabic text already held changes only through a change request (WF-08).
    /// </summary>
    public static (NarrativeText? Text, string? En) Registered(ImportedText value, NarrativeText? text, string? en)
    {
        if (value.HasAr && value.Ar is { } ar && (text is null || text.Language == Language.En))
        {
            text = new NarrativeText(ar, Language.Ar);
        }

        if (value.HasEn)
        {
            en = value.En;
        }

        return (text, en);
    }

    /// <summary>Whether the row's Arabic differs from an Arabic text the project holds, which an import leaves as it is.</summary>
    public static bool ArabicDiffers(ImportedText value, NarrativeText? text) =>
        value is { HasAr: true, Ar: { } ar } && text?.Language == Language.Ar && !string.Equals(text.Text, ar, StringComparison.Ordinal);
}
