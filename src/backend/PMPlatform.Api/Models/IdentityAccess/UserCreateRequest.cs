using PMPlatform.Api.Errors;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Domain.IdentityAccess;

namespace PMPlatform.Api.Models.IdentityAccess;

/// <summary>
/// ADM-004 Create User. An internal user is linked to the directory by <see cref="DirectorySubjectId"/>, which sign-in
/// matches (ADR-007); an external user belongs to <see cref="ExternalEntityId"/> (ADR-013). <see cref="PreferredLanguage"/>
/// defaults to <c>ar</c>. <see cref="MobileNumber"/> and <see cref="NationalId"/> (National ID or Iqama number) are required.
/// </summary>
public sealed record UserCreateRequest(
    UserType? UserType,
    string? Username,
    string? DisplayName,
    string? Email,
    string? MobileNumber,
    string? PreferredLanguage,
    string? DirectorySubjectId,
    string? JobTitle,
    Guid? ExternalEntityId,
    AccountSource? AccountSource = null,
    string? TemporaryPassword = null,
    bool? MustChangePassword = null,
    string? NationalId = null,
    string? DisplayNameEn = null)
{
    internal List<FieldError> Validate(out UserDraft? draft)
    {
        List<FieldError> errors = [];
        if (UserType is null)
        {
            errors.Add(new FieldError("userType", FieldError.Required));
        }

        UserRequestValidation.Common(Username, DisplayName, Email, MobileNumber, DirectorySubjectId, JobTitle, errors);
        if (MobileNumber is null)
        {
            errors.Add(new FieldError("mobileNumber", FieldError.Required));
        }

        string? nationalId = NationalId?.Trim();
        if (string.IsNullOrEmpty(nationalId))
        {
            errors.Add(new FieldError("nationalId", FieldError.Required));
        }
        else if (!NationalIdNumber.IsValid(nationalId))
        {
            errors.Add(new FieldError("nationalId", FieldError.Malformed));
        }

        Domain.Common.Language language = RequestValidation.Language(PreferredLanguage, "preferredLanguage", Domain.Common.Language.Ar, errors);

        bool local = AccountSource == Domain.IdentityAccess.AccountSource.Local;
        if (local && DirectorySubjectId is not null)
        {
            errors.Add(new FieldError("directorySubjectId", FieldError.NotAllowed));
        }

        if (!local && TemporaryPassword is not null)
        {
            errors.Add(new FieldError("temporaryPassword", FieldError.NotAllowed));
        }

        if (!local && UserType == Domain.IdentityAccess.UserType.Internal && DirectorySubjectId is null)
        {
            errors.Add(new FieldError("directorySubjectId", FieldError.Required));
        }

        if (UserType == Domain.IdentityAccess.UserType.External)
        {
            RequestValidation.RequireId(ExternalEntityId, "externalEntityId", errors);
        }
        else if (ExternalEntityId is not null)
        {
            errors.Add(new FieldError("externalEntityId", FieldError.NotAllowed));
        }

        string? displayNameEn = RequestValidation.OptionalEnglish(DisplayNameEn, "displayNameEn", RequestValidation.NameLength, errors);
        draft = errors.Count > 0
            ? null
            : new UserDraft(UserType!.Value, Username!, DisplayName!, Email!, MobileNumber, language, DirectorySubjectId, JobTitle, ExternalEntityId, AccountSource ?? Domain.IdentityAccess.AccountSource.Directory, TemporaryPassword, MustChangePassword ?? true, nationalId, displayNameEn);
        return errors;
    }
}
