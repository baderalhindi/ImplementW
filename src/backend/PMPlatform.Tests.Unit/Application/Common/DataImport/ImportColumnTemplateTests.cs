using PMPlatform.Application.Common.DataImport;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Domain.Common;

namespace PMPlatform.Tests.Unit.Application.Common.DataImport;

/// <summary>4 Dec 2026: each register hands out an Arabic and an English template, each with the columns of its own language.</summary>
public sealed class ImportColumnTemplateTests
{
    private static readonly ImportColumn[] Columns =
    [
        new("code", ImportValueKind.Code, Required: true, "Code", "رمز"),
        new("name_ar", ImportValueKind.Text, Required: true, "Arabic name", "الاسم بالعربية") { Script = TextScript.Arabic },
        new("name_en", ImportValueKind.Text, Required: true, "English name", "الاسم بالإنجليزية") { Script = TextScript.English },
        new("title", ImportValueKind.Text, Required: true, "Title", "العنوان") { Language = Language.Ar },
        new("title_en", ImportValueKind.Text, Required: true, "Title", "العنوان") { Language = Language.En, Script = TextScript.English },
        new("text_language", ImportValueKind.Text, Required: false, "Language", "اللغة") { InTemplate = false },
    ];

    [Fact]
    public void TheArabicTemplateKeepsTheRegistersOrderAndLeavesOutTheEnglishOnlyColumns() =>
        Assert.Equal(["code", "name_ar", "name_en", "title"], ImportColumn.TemplateFor(Columns, Language.Ar).Select(c => c.Key));

    [Fact]
    public void TheEnglishTemplatePutsTheEnglishNameOfAPairFirstAndLeavesOutTheArabicOnlyColumns() =>
        Assert.Equal(["code", "name_en", "name_ar", "title_en"], ImportColumn.TemplateFor(Columns, Language.En).Select(c => c.Key));
}
