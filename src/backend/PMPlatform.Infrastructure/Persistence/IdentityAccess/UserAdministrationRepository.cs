using Microsoft.EntityFrameworkCore;
using PMPlatform.Application.Features.IdentityAccess.Administration;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.IdentityAccess;

namespace PMPlatform.Infrastructure.Persistence.IdentityAccess;

/// <summary>ADM-002–005 over <c>identity_access.user</c> (TASK-031).</summary>
internal sealed class UserAdministrationRepository(PMPlatformDbContext context) : IUserAdministrationRepository
{
    public async Task<UserPage> ListAsync(UserQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        IQueryable<User> users = context.Set<User>().AsNoTracking().Where(u => u.Status != UserStatus.Deleted);
        if (query.Statuses.Count > 0)
        {
            users = users.Where(u => query.Statuses.Contains(u.Status));
        }

        if (query.UserTypes.Count > 0)
        {
            users = users.Where(u => query.UserTypes.Contains(u.UserType));
        }

        if (query.DepartmentId is { } departmentId)
        {
            users = users.Where(u => u.DepartmentId == departmentId);
        }

        if (query.ExternalEntityId is { } entityId)
        {
            users = users.Where(u => u.ExternalEntityId == entityId);
        }

        if (!string.IsNullOrWhiteSpace(query.Text))
        {
            string pattern = AdministrationPersistence.ContainsPattern(query.Text.Trim());
            users = users.Where(u => EF.Functions.ILike(u.Username, pattern, AdministrationPersistence.LikeEscape) || EF.Functions.ILike(u.DisplayName, pattern, AdministrationPersistence.LikeEscape) || EF.Functions.ILike(u.Email, pattern, AdministrationPersistence.LikeEscape));
        }

        int totalCount = await users.CountAsync(cancellationToken).ConfigureAwait(false);

        // indexing-strategy I-08 serves the default: status filter, display name, id.
        IOrderedQueryable<User> ordered = query.Sort switch
        {
            UserSort.DisplayNameDescending => users.OrderByDescending(u => u.DisplayName).ThenByDescending(u => u.Id),
            UserSort.UsernameAscending => users.OrderBy(u => u.Username).ThenBy(u => u.Id),
            UserSort.UsernameDescending => users.OrderByDescending(u => u.Username).ThenByDescending(u => u.Id),
            UserSort.DisplayNameAscending => users.OrderBy(u => u.DisplayName).ThenBy(u => u.Id),
            _ => users.OrderBy(u => u.DisplayName).ThenBy(u => u.Id),
        };
        List<UserSummary> items = await ordered
            .Skip(query.Page.Skip)
            .Take(query.Page.PageSize)
            .Select(u => new UserSummary(u.Id, u.UserType, u.Username, u.DisplayName, u.Email, u.Status, u.DepartmentId, u.ExternalEntityId, u.AccountSource, u.DisplayNameEn))
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        return new UserPage(items, query.Page.Page, query.Page.PageSize, totalCount);
    }

    public async Task<Versioned<UserDetail>?> FindDetailAsync(Guid userId, CancellationToken cancellationToken)
    {
        var row = await context.Set<User>().AsNoTracking()
            .Where(u => u.Id == userId && u.Status != UserStatus.Deleted)
            .Select(u => new { User = u, Version = EF.Property<uint>(u, EntityTypeBuilderExtensions.RowVersion) })
            .SingleOrDefaultAsync(cancellationToken).ConfigureAwait(false);
        if (row is null)
        {
            return null;
        }

        User user = row.User;
        return new Versioned<UserDetail>(
            new UserDetail(
                user.Id, user.UserType, user.DirectorySubjectId, user.Username, user.DisplayName, user.Email, user.MobileNumber, user.MobileVerifiedAt,
                user.JobTitle, user.DepartmentId, user.ManagerUserId, user.ExternalEntityId, LanguageCode.Of(user.PreferredLanguage), user.Status,
                user.DisabledAt, user.MfaEnrolledAt is not null, user.NafathVerifiedAt, user.CreatedAt, user.CreatedBy, user.UpdatedAt, user.UpdatedBy,
                user.AccountSource, user.MustChangePassword, user.LockedUntil, user.AccountEndsOn,
                user.NationalIdLastDigits is { } last ? NationalIdNumber.Masked(last) : null)
            {
                DisplayNameEn = user.DisplayNameEn,
            },
            row.Version);
    }

    public async Task<User?> FindForUpdateAsync(Guid userId, uint? expectedVersion, CancellationToken cancellationToken)
    {
        User? user = await context.Set<User>().SingleOrDefaultAsync(u => u.Id == userId && u.Status != UserStatus.Deleted, cancellationToken).ConfigureAwait(false);
        if (user is not null)
        {
            AdministrationPersistence.ExpectVersion(context, user, expectedVersion);
        }

        return user;
    }

    public Task<Guid?> FindIdByNationalIdFingerprintAsync(string fingerprint, CancellationToken cancellationToken) =>
        context.Set<User>().AsNoTracking().Where(u => u.NationalIdFingerprint == fingerprint).Select(u => (Guid?)u.Id).SingleOrDefaultAsync(cancellationToken);

    public Task<string?> FindNationalIdSealedAsync(Guid userId, CancellationToken cancellationToken) =>
        context.Set<User>().AsNoTracking().Where(u => u.Id == userId && u.Status != UserStatus.Deleted).Select(u => u.NationalIdSealed).SingleOrDefaultAsync(cancellationToken);

    public void Add(User user) => context.Set<User>().Add(user);

    public Task<Guid?> FindIdByUsernameAsync(string username, CancellationToken cancellationToken) =>
        context.Set<User>().AsNoTracking().Where(u => u.Username == username).Select(u => (Guid?)u.Id).SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<UserIdentity>> ListActiveIdentitiesOfEntityAsync(Guid externalEntityId, CancellationToken cancellationToken) =>
        await context.Set<User>().AsNoTracking()
            .Where(u => u.Status == UserStatus.Active && u.UserType == UserType.External && u.ExternalEntityId == externalEntityId)
            .OrderBy(u => u.DisplayName)
            .Select(u => new UserIdentity(u.Id, u.Username, u.DisplayName, u.Email, u.UserType))
            .ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyList<UserIdentity>> ListActiveIdentitiesAsync(CancellationToken cancellationToken) =>
        await context.Set<User>().AsNoTracking().Where(u => u.Status == UserStatus.Active).OrderBy(u => u.Username)
            .Select(u => new UserIdentity(u.Id, u.Username, u.DisplayName, u.Email, u.UserType)).ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyList<UserName>> ListNamesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        ids.Count == 0
            ? []
            : await context.Set<User>().AsNoTracking().Where(u => ids.Contains(u.Id))
                .Select(u => new UserName(u.Id, u.DisplayName, u.ExternalEntityId, u.DisplayNameEn)).ToListAsync(cancellationToken).ConfigureAwait(false);

    public Task<SaveResult> SaveAsync(CancellationToken cancellationToken) => AdministrationPersistence.SaveAsync(context, cancellationToken);
}
