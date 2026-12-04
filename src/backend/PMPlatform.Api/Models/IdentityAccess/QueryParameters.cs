using System.Text.Json;
using PMPlatform.Api.Errors;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;

namespace PMPlatform.Api.Models.IdentityAccess;

/// <summary>Collection query parameters (api-conventions R-29, R-31, R-32).</summary>
internal static class QueryParameters
{
    public const int DefaultPageSize = 25;
    public const int MaxPageSize = 200;

    /// <summary>R-29: <c>page</c> from 1, <c>pageSize</c> 1 to 200, default 1 and 25.</summary>
    public static PageRequest Page(int? page, int? pageSize, List<FieldError> errors)
    {
        if (page is < 1)
        {
            errors.Add(new FieldError("page", FieldError.OutOfRange));
        }

        if (pageSize is < 1 or > MaxPageSize)
        {
            errors.Add(new FieldError("pageSize", FieldError.OutOfRange));
        }

        return new PageRequest(Math.Max(page ?? 1, 1), Math.Clamp(pageSize ?? DefaultPageSize, 1, MaxPageSize));
    }

    /// <summary>R-31: a comma-separated set of R-19 values, e.g. <c>status=ACTIVE,DISABLED</c>. Absent: the empty set, no filter.</summary>
    public static IReadOnlyCollection<TEnum> EnumSet<TEnum>(string? value, string field, List<FieldError> errors)
        where TEnum : struct, Enum
    {
        if (string.IsNullOrEmpty(value))
        {
            return [];
        }

        Dictionary<string, TEnum> names = Enum.GetValues<TEnum>().ToDictionary(v => JsonNamingPolicy.SnakeCaseUpper.ConvertName(v.ToString()), StringComparer.Ordinal);
        HashSet<TEnum> values = [];
        foreach (string name in value.Split(','))
        {
            if (names.TryGetValue(name, out TEnum parsed))
            {
                values.Add(parsed);
            }
            else
            {
                errors.Add(new FieldError(field, FieldError.EnumValue));
                return [];
            }
        }

        return values;
    }

    /// <summary>R-31 for identifiers: a comma-separated set of ids, e.g. <c>cityItemId=…,…</c>. Absent: the empty set, no filter.</summary>
    public static IReadOnlyCollection<Guid> GuidSet(string? value, string field, List<FieldError> errors)
    {
        if (string.IsNullOrEmpty(value))
        {
            return [];
        }

        HashSet<Guid> values = [];
        foreach (string id in value.Split(','))
        {
            if (!Guid.TryParse(id, out Guid parsed))
            {
                errors.Add(new FieldError(field, FieldError.Malformed));
                return [];
            }

            values.Add(parsed);
        }

        return values;
    }

    /// <summary>R-31 for codes: a comma-separated set of codes, each one R-19 shape, e.g. <c>stage=DESIGN,NONE</c>. Absent: the empty set.</summary>
    public static IReadOnlyCollection<string> CodeSet(string? value, string field, List<FieldError> errors)
    {
        if (string.IsNullOrEmpty(value))
        {
            return [];
        }

        HashSet<string> values = new(StringComparer.Ordinal);
        foreach (string code in value.Split(','))
        {
            int before = errors.Count;
            RequestValidation.Code(code, field, errors);
            if (errors.Count > before)
            {
                return [];
            }

            values.Add(code);
        }

        return values;
    }

    /// <summary>One R-19 value, e.g. <c>onPlan=LATE</c>; absent, null. A set is malformed here.</summary>
    public static TEnum? OneEnum<TEnum>(string? value, string field, List<FieldError> errors)
        where TEnum : struct, Enum
    {
        IReadOnlyCollection<TEnum> values = EnumSet<TEnum>(value, field, errors);
        if (values.Count > 1)
        {
            errors.Add(new FieldError(field, FieldError.Malformed));
            return null;
        }

        return values.Count == 1 ? values.First() : null;
    }

    /// <summary>R-32 for ADM-002: <c>displayName</c> (the default) or <c>username</c>, <c>:asc</c> or <c>:desc</c>.</summary>
    /// <summary>The project register's order, as R-32 writes it (review round 5, item 2); recently changed first when absent.</summary>
    public static ProjectSort ProjectSortOf(string? value, List<FieldError> errors)
    {
        ArgumentNullException.ThrowIfNull(errors);
        switch (value)
        {
            case null or "" or "updatedAt:desc":
                return ProjectSort.UpdatedDescending;
            case "updatedAt:asc":
                return ProjectSort.UpdatedAscending;
            case "title:asc":
                return ProjectSort.TitleAscending;
            case "title:desc":
                return ProjectSort.TitleDescending;
            case "formalProjectId:asc":
                return ProjectSort.FormalIdAscending;
            case "formalProjectId:desc":
                return ProjectSort.FormalIdDescending;
            case "value:desc":
                return ProjectSort.ValueDescending;
            default:
                errors.Add(new FieldError("sort", FieldError.EnumValue));
                return ProjectSort.UpdatedDescending;
        }
    }

    public static UserSort UserSortOf(string? value, List<FieldError> errors)
    {
        switch (value)
        {
            case null or "displayName:asc":
                return UserSort.DisplayNameAscending;
            case "displayName:desc":
                return UserSort.DisplayNameDescending;
            case "username:asc":
                return UserSort.UsernameAscending;
            case "username:desc":
                return UserSort.UsernameDescending;
            default:
                errors.Add(new FieldError("sort", FieldError.EnumValue));
                return UserSort.DisplayNameAscending;
        }
    }
}
