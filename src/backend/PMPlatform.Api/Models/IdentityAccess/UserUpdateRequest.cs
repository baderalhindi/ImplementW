using PMPlatform.Api.Errors;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;

namespace PMPlatform.Api.Models.IdentityAccess;

/// <summary>
/// ADM-005 Edit User: the editable representation in full (R-5); user type and entity are fixed at creation.
/// <see cref="MobileNumber"/> is required, as at creation.
/// </summary>
public sealed record UserUpdateRequest(
    string? Username,
    string? DisplayName,
    string? Email,
    string? MobileNumber,
    string? PreferredLanguage,
    string? DirectorySubjectId,
    string? JobTitle,
    string? DisplayNameEn = null)
{
    internal List<FieldError> Validate(out UserChanges? changes)
    {
        List<FieldError> errors = [];
        UserRequestValidation.Common(Username, DisplayName, Email, MobileNumber, DirectorySubjectId, JobTitle, errors);
        if (MobileNumber is null)
        {
            errors.Add(new FieldError("mobileNumber", FieldError.Required));
        }

        Domain.Common.Language language = RequestValidation.Language(PreferredLanguage, "preferredLanguage", fallback: null, errors);

        string? displayNameEn = RequestValidation.OptionalEnglish(DisplayNameEn, "displayNameEn", RequestValidation.NameLength, errors);
        changes = errors.Count > 0 ? null : new UserChanges(Username!, DisplayName!, Email!, MobileNumber, language, DirectorySubjectId, JobTitle, displayNameEn);
        return errors;
    }
}
