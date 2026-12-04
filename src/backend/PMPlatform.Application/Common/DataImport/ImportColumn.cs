using System.Text.Json;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Domain.Common;

namespace PMPlatform.Application.Common.DataImport;

/// <summary>What a cell of a column must hold. The engine checks the shape; the register checks the meaning.</summary>
public enum ImportValueKind
{
    Text = 1,

    /// <summary>A business code: upper-case letters, digits, hyphen and underscore.</summary>
    Code = 2,

    Email = 3,

    /// <summary>E.164 (ADR-004).</summary>
    PhoneNumber = 4,

    /// <summary>ISO 8601 <c>yyyy-MM-dd</c>, or a date cell.</summary>
    Date = 5,

    Number = 6,

    WholeNumber = 7,

    /// <summary><c>TRUE</c> or <c>FALSE</c>, or a boolean cell.</summary>
    Boolean = 8,

    /// <summary>One of <see cref="ImportColumn.Choices"/>.</summary>
    Choice = 9,

    /// <summary>A SAR amount (ADR-008): not negative, at most two decimal places, within numeric(18,2).</summary>
    Money = 10,
}

/// <summary>
/// One column of a register's workbook: the header a cell sits under, whether a row must fill it, and what it must hold. The
/// descriptions go into the template's Columns sheet in both languages (ADR-012).
/// </summary>
public sealed record ImportColumn(string Key, ImportValueKind Kind, bool Required, string DescriptionEn, string DescriptionAr)
{
    /// <summary>The header every workbook starts with: the record's identifier in the legacy system.</summary>
    public const string LegacyIdKey = "legacy_id";

    public const int LegacyIdLength = 100;

    /// <summary>The longest value a cell may hold; a code's default is the platform's code length.</summary>
    public int MaxLength { get; init; } = Kind == ImportValueKind.Code ? 50 : 200;

    /// <summary>For a text column of one language of a bilingual name, that language (13 Nov 2026 review).</summary>
    public TextScript? Script { get; init; }

    /// <summary>
    /// The template a column belongs to (4 Dec 2026): a column of one language is in that language's template only, and required only in a
    /// file of that language. Null for a column of both.
    /// </summary>
    public Language? Language { get; init; }

    /// <summary>False for a column still read when a file has it, but no longer offered by a template.</summary>
    public bool InTemplate { get; init; } = true;

    /// <summary>The column as a file in <paramref name="language"/> reads it: one of the other language is never required.</summary>
    public ImportColumn In(Language language) => Language is { } only && only != language ? this with { Required = false } : this;

    /// <summary>
    /// The language of a file with <paramref name="headers"/>: English when it has a column of the English template and none of the Arabic
    /// one; else Arabic.
    /// </summary>
    public static Language LanguageOf(IReadOnlyList<ImportColumn> columns, IEnumerable<string> headers)
    {
        ArgumentNullException.ThrowIfNull(columns);
        HashSet<string> present = new(headers.Select(h => h.Trim()), StringComparer.OrdinalIgnoreCase);
        bool english = columns.Any(c => c.Language == Domain.Common.Language.En && present.Contains(c.Key));
        bool arabic = columns.Any(c => c.Language == Domain.Common.Language.Ar && present.Contains(c.Key));
        return english && !arabic ? Domain.Common.Language.En : Domain.Common.Language.Ar;
    }

    /// <summary>
    /// The columns of the template in <paramref name="language"/> (4 Dec 2026): those of the other language left out, and in the English
    /// template an English-script column put before the Arabic-script column it follows, so a pair such as name_ar, name_en reads
    /// name_en, name_ar there. Both of such a pair stay: a name held in both languages needs both.
    /// </summary>
    public static IReadOnlyList<ImportColumn> TemplateFor(IEnumerable<ImportColumn> columns, Language language)
    {
        List<ImportColumn> template = [.. columns.Where(c => c.InTemplate && (c.Language is null || c.Language == language))];
        if (language == Domain.Common.Language.En)
        {
            for (int i = 1; i < template.Count; i++)
            {
                if (IsPair(template[i - 1], template[i]))
                {
                    (template[i - 1], template[i]) = (template[i], template[i - 1]);
                    i++;
                }
            }
        }

        return template;
    }

    /// <summary>An Arabic-script column and the English-script one after it, both in every template: one text held in both languages.</summary>
    private static bool IsPair(ImportColumn arabic, ImportColumn english) =>
        arabic is { Script: TextScript.Arabic, Language: null } && english is { Script: TextScript.English, Language: null };

    /// <summary>The values a <see cref="ImportValueKind.Choice"/> column accepts, as the template lists them.</summary>
    public IReadOnlyList<string> Choices { get; init; } = [];

    /// <summary>A choice column of an enum's values, each as the API writes it: <c>UnderReview</c> as <c>UNDER_REVIEW</c>.</summary>
    public static ImportColumn ChoiceOf<TEnum>(string key, bool required, string descriptionEn, string descriptionAr, params TEnum[] values)
        where TEnum : struct, Enum =>
        new(key, ImportValueKind.Choice, required, descriptionEn, descriptionAr)
        {
            Choices = [.. (values.Length > 0 ? values : Enum.GetValues<TEnum>()).Select(v => ChoiceText(v))],
        };

    public static string ChoiceText<TEnum>(TEnum value)
        where TEnum : struct, Enum => JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());

    public static ImportColumn LegacyId { get; } = new(
        LegacyIdKey, ImportValueKind.Text, Required: true,
        "The record's identifier in the system or spreadsheet it comes from. Unique in the workbook; a row whose ID was already imported is skipped.",
        "معرّف السجل في النظام أو الجدول الذي جاء منه. فريد في الملف؛ يُتجاوز الصف الذي سبق استيراد معرّفه.")
    {
        MaxLength = LegacyIdLength,
    };
}
