using PMPlatform.Application.Common.DataImport;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Domain.Common;

namespace PMPlatform.Application.Features.Project.Import;

/// <summary>
/// The columns of RPMO's import workbook (RPMO_Projects_Import_v1, the 2 Nov 2026 review §3): each column is found by the field key in the
/// key row, never by position, so a column added or moved in RPMO's sheet is read the same. Columns the platform does not hold — the entity
/// type, the old status, the project type, the file's own bookkeeping — are skipped with an info note (the 5 Nov 2026 review §4.2).
/// </summary>
public static class ProjectImportLayout
{
    public const string DataSheet = "بيانات المشاريع";

    /// <summary>
    /// The template the platform hands out today. An uploaded template stamped with an older version is flagged. Version 2 adds the current stage and
    /// its % complete (review round 7, item 1).
    /// </summary>
    public const int TemplateVersion = 2;

    /// <summary>The key row's cell that carries the stamp, in a hidden column: <c>template_version=1</c>.</summary>
    public const string VersionKeyPrefix = "template_version=";

    public const int MaxRows = 1_500;

    /// <summary>A workbook of more rows than this is validated in the background (review §4, step 3).</summary>
    public const int BackgroundRows = 200;

    public const long MaxBytes = 10L * 1024 * 1024;

    public const string LegacyRef = "legacy_ref";
    public const string NameAr = "name_ar";
    public const string NameEn = "name_en";
    public const string Entity = "owner_entity";
    public const string Department = "department";
    public const string Sector = "sector";
    public const string Portfolio = "portfolio";
    public const string Initiative = "initiative";
    public const string FollowUpOwner = "portfolio_owner";
    public const string ProjectManager = "project_manager";
    public const string Status = "platform_status";
    public const string Governance = "governance_level";
    public const string Priority = "priority";
    public const string Strategic = "is_strategic";
    public const string Budget = "budget_sar";
    public const string Funding = "strategy_funded";
    public const string Start = "start_date";
    public const string End = "end_date";
    public const string Region = "region";
    public const string City = "city";
    public const string Description = "description";
    public const string DescriptionEn = "description_en";
    public const string PlannedProgress = "planned_progress";
    public const string ActualProgress = "actual_progress";
    public const string PlannedSpend = "planned_spend";
    public const string ActualSpend = "actual_spend";
    public const string Obstacle = "current_obstacle";
    public const string ObstacleEn = "current_obstacle_en";
    public const string NextAction = "next_action";
    public const string NextActionEn = "next_action_en";
    public const string ActionOwner = "action_owner";
    public const string ActionDue = "action_due";
    public const string EntityCommits = "entity_commits";
    public const string Notes = "notes";
    public const string NotesEn = "notes_en";
    public const string CurrentStage = "current_stage";
    public const string CurrentStagePercent = "current_stage_percent";

    /// <summary>RPMO's own columns the platform does not store: each is skipped with an info note, and kept in the workbook attached to the batch.</summary>
    public static IReadOnlySet<string> Ignored { get; } = new HashSet<string>(StringComparer.Ordinal)
    {
        "entity_type", "legacy_status", "project_type", "assumed_fields", "validation_warnings",
    };

    /// <summary>
    /// Each column the platform reads: its key, its headers, whether a row must fill it, and its cell shape. A column of one language (4 Dec 2026)
    /// is in that language's template only, and required only in a file of that language; a file of either may still carry it, as RPMO's own
    /// file carries both names.
    /// </summary>
    public static IReadOnlyList<ProjectImportColumn> Columns { get; } =
    [
        new(Text(LegacyRef, true, 100), "رقم المشروع (المرجع السابق)", "Project number (legacy reference)"),
        new(Text(NameAr, true, 2000) with { Script = TextScript.Arabic }, "اسم المشروع (عربي)", "Project name (Arabic)", Language.Ar),
        new(Text(NameEn, true, 2000) with { Script = TextScript.English }, "اسم المشروع (إنجليزي)", "Project name", Language.En),
        new(Text(Entity, true), "الجهة المالكة/المنفذة", "Owning/delivering entity"),
        new(Text(Department, true), "الإدارة", "Department"),
        new(Text(Sector, true), "القطاع", "Sector"),
        new(Text(Portfolio, true), "المحفظة الاستراتيجية", "Strategic portfolio"),
        new(Text(Initiative, false), "المبادرة الاستراتيجية", "Strategic initiative"),
        new(Text(FollowUpOwner, false), "مسؤول المحفظة", "Portfolio owner"),
        new(Text(ProjectManager, true), "مدير المشروع", "Project manager"),
        new(Text(Status, false), "الحالة في المنصة", "Platform status"),
        new(Text(Governance, true), "مستوى الحوكمة", "Governance level"),
        new(Text(Strategic, false), "مشروع استراتيجي؟", "Strategic project?"),
        new(Text(Priority, false), "الأولوية", "Priority"),
        new(new ImportColumn(Budget, ImportValueKind.Money, true, Budget, Budget), "قيمة المشروع (ريال)", "Project value (SAR)"),
        new(Text(Funding, false), "ممول من ميزانية الاستراتيجية؟", "Funded from the strategy budget?"),
        new(new ImportColumn(Start, ImportValueKind.Date, true, Start, Start), "تاريخ البداية", "Start date"),
        new(new ImportColumn(End, ImportValueKind.Date, true, End, End), "تاريخ النهاية المستهدف", "Target end date"),
        new(Text(Region, true), "المنطقة", "Region"),
        new(Text(City, true), "المدينة/المركز", "City/centre"),
        new(Text(Description, true, 2000), "وصف مختصر", "Short description", Language.Ar),
        new(Text(DescriptionEn, true, 2000) with { Script = TextScript.English }, "وصف مختصر (إنجليزي)", "Short description", Language.En),
        new(Number(PlannedProgress), "نسبة الإنجاز المخططة", "Planned progress %"),
        new(Number(ActualProgress), "نسبة الإنجاز الفعلية", "Actual progress %"),
        new(Number(PlannedSpend), "نسبة الصرف المخططة", "Planned spend %"),
        new(Number(ActualSpend), "نسبة الصرف الفعلية", "Actual spend %"),
        new(Text(CurrentStage, false), "المرحلة الحالية", "Current stage"),
        new(Number(CurrentStagePercent), "نسبة إنجاز المرحلة الحالية", "Current stage % complete"),
        new(Text(Obstacle, false, 2000), "المعوق الحالي", "Current obstacle", Language.Ar),
        new(Text(ObstacleEn, false, 2000) with { Script = TextScript.English }, "المعوق الحالي (إنجليزي)", "Current obstacle", Language.En),
        new(Text(NextAction, false, 2000), "الإجراء التالي", "Next action", Language.Ar),
        new(Text(NextActionEn, false, 2000) with { Script = TextScript.English }, "الإجراء التالي (إنجليزي)", "Next action", Language.En),
        new(Text(ActionOwner, false), "مسؤول الإجراء", "Action owner"),
        new(new ImportColumn(ActionDue, ImportValueKind.Date, false, ActionDue, ActionDue), "الموعد المستهدف للإجراء", "Action due date"),
        new(Text(EntityCommits, false), "هل الجهة ملتزمة بالتحديث الدوري", "Does the entity commit to regular updates?"),
        new(Text(Notes, false, 2000), "ملاحظات", "Notes", Language.Ar),
        new(Text(NotesEn, false, 2000) with { Script = TextScript.English }, "ملاحظات (إنجليزي)", "Notes", Language.En),
    ];

    /// <summary>
    /// The language a file is in: English when it names the project in English and not in Arabic, as the English template does; else Arabic.
    /// </summary>
    public static Language LanguageOf(IEnumerable<string> keys)
    {
        HashSet<string> present = [.. keys];
        return present.Contains(NameEn) && !present.Contains(NameAr) ? Language.En : Language.Ar;
    }

    /// <summary>The columns of the template in <paramref name="language"/>, in order.</summary>
    public static IEnumerable<ProjectImportColumn> ColumnsIn(Language language) => Columns.Where(c => c.Language is null || c.Language == language);

    /// <summary>A column as a file in <paramref name="language"/> reads it: one of the other language is never required.</summary>
    public static ImportColumn ColumnOf(string key, Language language)
    {
        ProjectImportColumn column = Columns.First(c => c.Column.Key == key);
        return column.Language is { } only && only != language ? column.Column with { Required = false } : column.Column;
    }

    private static ImportColumn Text(string key, bool required, int maxLength = 200) =>
        new(key, ImportValueKind.Text, required, key, key) { MaxLength = maxLength };

    private static ImportColumn Number(string key) => new(key, ImportValueKind.Number, false, key, key);
}

/// <summary>
/// A column of the workbook: its key and cell shape, its header in each template, and the language it belongs to, null for one in both.
/// </summary>
public sealed record ProjectImportColumn(ImportColumn Column, string HeaderAr, string HeaderEn, Language? Language = null)
{
    public string HeaderIn(Language language) => language == Domain.Common.Language.En ? HeaderEn : HeaderAr;
}
