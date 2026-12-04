using PMPlatform.Api.Errors;
using PMPlatform.Api.Models.IdentityAccess;
using PMPlatform.Api.Models.MasterDataConfig;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Api.Models.Project;

/// <summary>
/// R3-4: ask the administrators to add a value the lists lack — the list (<c>dimension</c>) and the name as the workbook writes it. A person
/// (PROJECT_MANAGER, FOLLOW_UP_OWNER) also carries <c>person</c> and, for a Project Manager, the <c>departmentIds</c> the import preview gave
/// (4 Dec 2026).
/// </summary>
public sealed record ProjectImportValueRequestRequest(
    string? Dimension, string? SourceText, ProjectImportRequestedPersonRequest? Person = null, IReadOnlyList<Guid>? DepartmentIds = null)
{
    private const int SourceTextLength = 200;
    private const int MaxDepartments = 50;

    internal List<FieldError> Validate(out ProjectImportDimension? dimension, out ProjectImportRequestedPerson? person)
    {
        List<FieldError> errors = [];
        IReadOnlyCollection<ProjectImportDimension> dimensions = QueryParameters.EnumSet<ProjectImportDimension>(Dimension, "dimension", errors);
        if (Dimension is null || dimensions.Count != 1)
        {
            errors.Add(new FieldError("dimension", FieldError.Required));
        }

        RequestValidation.RequireText(SourceText, "sourceText", SourceTextLength, errors);
        person = Person?.Validate("person", errors);
        if (DepartmentIds is { } ids && (ids.Count > MaxDepartments || ids.Contains(Guid.Empty)))
        {
            errors.Add(new FieldError("departmentIds", FieldError.Malformed));
        }

        dimension = errors.Count == 0 ? dimensions.First() : null;
        return errors;
    }
}

/// <summary>The person asked for: their name in English, email and mobile number (E.164), each required.</summary>
public sealed record ProjectImportRequestedPersonRequest(string? NameEn, string? Email, string? MobileNumber)
{
    internal ProjectImportRequestedPerson? Validate(string field, List<FieldError> errors)
    {
        int before = errors.Count;
        RequestValidation.RequireText(NameEn, $"{field}.nameEn", RequestValidation.NameLength, TextScript.English, errors);
        RequestValidation.Email(Email, $"{field}.email", errors);
        RequestValidation.RequireText(MobileNumber, $"{field}.mobileNumber", 20, errors);
        RequestValidation.MobileNumber(MobileNumber, $"{field}.mobileNumber", errors);
        return errors.Count == before ? new ProjectImportRequestedPerson(NameEn!.Trim(), Email!.Trim(), MobileNumber!.Trim()) : null;
    }
}

/// <summary>R3-4: an administrator marks a request ADDED or DECLINED, with an optional note the requester reads.</summary>
public sealed record ProjectImportValueResolveCommand(string? Status, NarrativeTextRequest? Note = null)
{
    internal List<FieldError> Validate(out ProjectImportValueRequestStatus? status, out NarrativeText? note)
    {
        List<FieldError> errors = [];
        status = Status switch
        {
            "ADDED" => ProjectImportValueRequestStatus.Added,
            "DECLINED" => ProjectImportValueRequestStatus.Declined,
            _ => null,
        };
        if (status is null)
        {
            errors.Add(new FieldError("status", Status is null ? FieldError.Required : FieldError.EnumValue));
        }

        note = Note?.Validate("note", errors);
        return errors;
    }
}
