using PMPlatform.Application.Features.IdentityAccess.Contracts;
using PMPlatform.Domain.IdentityAccess;

namespace PMPlatform.Api.Models.IdentityAccess;

public sealed record SessionUserDetail(
    Guid Id,
    UserType UserType,
    string Username,
    string DisplayName,
    string PreferredLanguage,
    AuthenticationMethod AuthenticationMethod,
    bool MultiFactorAuthenticated,
    DateTimeOffset AuthenticatedAt,
    IReadOnlyList<RoleAssignmentSummary> RoleAssignments)
{
    /// <summary>The English full name (4 Dec 2026); a screen in English shows it, else the display name.</summary>
    public string? DisplayNameEn { get; init; }
}
