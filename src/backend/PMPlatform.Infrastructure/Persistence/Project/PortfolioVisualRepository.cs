using Microsoft.EntityFrameworkCore;
using PMPlatform.Application.Features.Project.Insights;
using PMPlatform.Domain.Project;

namespace PMPlatform.Infrastructure.Persistence.Project;

/// <summary>
/// The Portfolio dashboard's designs (17 Nov 2026): the shared one and each user's own (2 Dec 2026, by <c>owner_user_id</c>), each saved and read as a whole, in
/// reading order, the containers' children included, with its pages (1 Dec 2026).
/// </summary>
internal sealed class PortfolioVisualRepository(PMPlatformDbContext context) : IPortfolioVisualRepository
{
    public async Task<IReadOnlyList<PortfolioVisual>> ListAsync(Guid? ownerUserId, CancellationToken cancellationToken) =>
        await context.Set<PortfolioVisual>().AsNoTracking().Where(v => v.OwnerUserId == ownerUserId).OrderBy(v => v.SortOrder)
            .ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyList<PortfolioPage>> ListPagesAsync(Guid? ownerUserId, CancellationToken cancellationToken) =>
        await context.Set<PortfolioPage>().AsNoTracking().Where(p => p.OwnerUserId == ownerUserId).OrderBy(p => p.PageNo)
            .ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task ReplaceAsync(Guid? ownerUserId, IReadOnlyList<PortfolioVisual> visuals, IReadOnlyList<PortfolioPage> pages, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken).ConfigureAwait(false);
        await context.Set<PortfolioVisual>().Where(v => v.OwnerUserId == ownerUserId).ExecuteDeleteAsync(cancellationToken).ConfigureAwait(false);
        await context.Set<PortfolioPage>().Where(p => p.OwnerUserId == ownerUserId).ExecuteDeleteAsync(cancellationToken).ConfigureAwait(false);
        // One save: EF inserts a container before the children that reference it.
        context.AddRange(pages);
        context.AddRange(visuals);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await transaction.CommitAsync(cancellationToken).ConfigureAwait(false);
    }
}
