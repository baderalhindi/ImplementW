using PMPlatform.Api.Errors;
using PMPlatform.Application.Common.Validation;
using PMPlatform.Domain.Common;

namespace PMPlatform.Api.Models.IdentityAccess;

/// <summary>Shape validation of request strings (T-3: shape here, meaning in the module).</summary>
internal static class RequestValidation
{
    public const int CodeLength = 50;
    public const int NameLength = 200;
    public static void Require(string? value, string field, int maxLength, List<FieldError> errors)
    {
        if (string.IsNullOrEmpty(value))
        {
            errors.Add(new FieldError(field, FieldError.Required));
        }
        else if (value.Length > maxLength)
        {
            errors.Add(new FieldError(field, FieldError.MaxLength));
        }
    }

    /// <summary>A second-factor challenge id and the code entered for it (TASK-029).</summary>
    public static void RequireChallenge(string? challengeId, string? code, List<FieldError> errors)
    {
        Require(challengeId, "challengeId", 256, errors);
        Require(code, "code", 64, errors);
    }

    /// <summary>A name or label: present and not blank.</summary>
    public static void RequireText(string? value, string field, int maxLength, List<FieldError> errors)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add(new FieldError(field, FieldError.Required));
        }
        else if (value.Length > maxLength)
        {
            errors.Add(new FieldError(field, FieldError.MaxLength));
        }
    }

    /// <summary>Absent, or present and not blank.</summary>
    public static void Optional(string? value, string field, int maxLength, List<FieldError> errors)
    {
        if (value is not null)
        {
            RequireText(value, field, maxLength, errors);
        }
    }

    public static void RequireId(Guid? value, string field, List<FieldError> errors)
    {
        if (value is null || value == Guid.Empty)
        {
            errors.Add(new FieldError(field, FieldError.Required));
        }
    }

    public static void Email(string? value, string field, List<FieldError> errors)
    {
        RequireText(value, field, NameLength, errors);
        if (!string.IsNullOrWhiteSpace(value) && value.Length <= NameLength && !TextShape.IsEmail(value))
        {
            errors.Add(new FieldError(field, FieldError.Malformed));
        }
    }

    /// <summary>ADR-004: E.164, a plus sign and up to fifteen digits, the first not zero. The database checks the same pattern.</summary>
    public static void MobileNumber(string? value, string field, List<FieldError> errors)
    {
        if (value is not null && !TextShape.IsE164(value))
        {
            errors.Add(new FieldError(field, FieldError.Malformed));
        }
    }

    /// <summary>A business code: upper-case letters, digits, hyphen and underscore.</summary>
    public static void Code(string? value, string field, List<FieldError> errors)
    {
        RequireText(value, field, CodeLength, errors);
        if (!string.IsNullOrWhiteSpace(value) && value.Length <= CodeLength && !TextShape.IsCode(value))
        {
            errors.Add(new FieldError(field, FieldError.Malformed));
        }
    }

    /// <summary>R-17: both languages, each present and not blank, and each in its own language (13 Nov 2026 review).</summary>
    public static void Label(BilingualLabelRequest? value, string field, List<FieldError> errors)
    {
        if (value is null)
        {
            errors.Add(new FieldError(field, FieldError.Required));
            return;
        }

        RequireText(value.Ar, $"{field}.ar", NameLength, TextScript.Arabic, errors);
        RequireText(value.En, $"{field}.en", NameLength, TextScript.English, errors);
    }

    /// <summary>
    /// The English version of a field (4 Dec 2026): blank or absent is none, and the screens fall back to the field itself; given, it is English text.
    /// </summary>
    public static string? OptionalEnglish(string? value, string field, int maxLength, List<FieldError> errors)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        RequireText(value, field, maxLength, TextScript.English, errors);
        return value.Trim();
    }

    /// <summary><see cref="RequireText(string?, string, int, List{FieldError})"/>, then the text's language.</summary>
    public static void RequireText(string? value, string field, int maxLength, TextScript script, List<FieldError> errors)
    {
        int before = errors.Count;
        RequireText(value, field, maxLength, errors);
        if (errors.Count == before && !TextShape.IsInScript(value!, script))
        {
            errors.Add(new FieldError(field, TextShape.NotInScript(script)));
        }
    }

    /// <summary>R-18: <c>ar</c> or <c>en</c>; <paramref name="fallback"/> when absent, or REQUIRED if there is none.</summary>
    public static Language Language(string? value, string field, Language? fallback, List<FieldError> errors)
    {
        switch (value)
        {
            case "ar":
                return Domain.Common.Language.Ar;
            case "en":
                return Domain.Common.Language.En;
            case null when fallback is { } language:
                return language;
            case null:
                errors.Add(new FieldError(field, FieldError.Required));
                return default;
            default:
                errors.Add(new FieldError(field, FieldError.EnumValue));
                return default;
        }
    }
}

/// <summary>The English title and description a record may carry beside its own (4 Dec 2026), each optional and in English letters.</summary>
internal static class EnglishInputs
{
    public const int TextLength = 2000;

    public static (string? TitleEn, string? DescriptionEn) Validate(string? titleEn, string? descriptionEn, List<FieldError> errors) =>
        (RequestValidation.OptionalEnglish(titleEn, "titleEn", TextLength, errors),
         RequestValidation.OptionalEnglish(descriptionEn, "descriptionEn", TextLength, errors));
}
