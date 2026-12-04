using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Features.Project;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Project;
using PMPlatform.Infrastructure.Persistence.IdentityAccess;
using ProjectEntity = PMPlatform.Domain.Project.Project;

namespace PMPlatform.Infrastructure.Persistence.Project;

/// <summary>The <c>project</c> schema (TASK-041).</summary>
internal sealed class ProjectRepository(PMPlatformDbContext context) : IProjectRepository
{
    public async Task<ProjectEntity?> FindAsync(Guid projectId, uint? expectedVersion, CancellationToken cancellationToken)
    {
        ProjectEntity? project = await context.Set<ProjectEntity>().SingleOrDefaultAsync(p => p.Id == projectId, cancellationToken).ConfigureAwait(false);
        if (project is not null)
        {
            AdministrationPersistence.ExpectVersion(context, project, expectedVersion);
        }

        return project;
    }

    public Task<ProjectEntity?> ReadAsync(Guid projectId, CancellationToken cancellationToken) =>
        context.Set<ProjectEntity>().AsNoTracking().SingleOrDefaultAsync(p => p.Id == projectId, cancellationToken);

    public uint RowVersionOf(ProjectEntity project) =>
        context.Entry(project).Property<uint>(EntityTypeBuilderExtensions.RowVersion).CurrentValue;

    public async Task<(IReadOnlyList<ProjectEntity> Items, int TotalCount)> ListAsync(RecordScope scope, ProjectQuery query, CancellationToken cancellationToken)
    {
        IQueryable<ProjectEntity> rows = Matching(scope, query);
        int total = await rows.CountAsync(cancellationToken).ConfigureAwait(false);
        List<ProjectEntity> items = await Ordered(rows, query.Sort)
            .Skip(query.Page.Skip).Take(query.Page.PageSize)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
        return (items, total);
    }

    public async Task<IReadOnlyList<ProjectEntity>> ListMatchingAsync(RecordScope scope, ProjectQuery query, CancellationToken cancellationToken) =>
        await Ordered(Matching(scope, query), query.Sort).ToListAsync(cancellationToken).ConfigureAwait(false);

    private IQueryable<ProjectEntity> Matching(RecordScope scope, ProjectQuery query)
    {
        ArgumentNullException.ThrowIfNull(scope);
        ArgumentNullException.ThrowIfNull(query);

        IQueryable<ProjectEntity> rows = context.Set<ProjectEntity>().AsNoTracking().Where(Reached(scope));
        if (query.Statuses.Count > 0)
        {
            List<Domain.Project.ProjectLifecycleState> statuses = [.. query.Statuses];
            rows = rows.Where(p => statuses.Contains(p.LifecycleState));
        }

        if (query.DepartmentIds.Count > 0)
        {
            List<Guid> departmentIds = [.. query.DepartmentIds];
            rows = rows.Where(p => departmentIds.Contains(p.DepartmentId));
        }

        if (query.ExternalEntityIds.Count > 0)
        {
            List<Guid> externalEntityIds = [.. query.ExternalEntityIds];
            rows = rows.Where(p => p.ExternalEntityId != null && externalEntityIds.Contains(p.ExternalEntityId.Value));
        }

        if (query.ClassificationItemIds.Count > 0)
        {
            List<Guid> classifications = [.. query.ClassificationItemIds];
            rows = rows.Where(p => classifications.Contains(p.ClassificationItemId));
        }

        if (query.StrategicPortfolioItemIds.Count > 0)
        {
            List<Guid> portfolios = [.. query.StrategicPortfolioItemIds];
            rows = rows.Where(p => p.StrategicPortfolioItemId != null && portfolios.Contains(p.StrategicPortfolioItemId.Value));
        }

        if (query.StrategicInitiativeItemIds.Count > 0)
        {
            List<Guid> initiatives = [.. query.StrategicInitiativeItemIds];
            rows = rows.Where(p => p.StrategicInitiativeItemId != null && initiatives.Contains(p.StrategicInitiativeItemId.Value));
        }

        if (query.PriorityItemIds.Count > 0)
        {
            List<Guid> priorities = [.. query.PriorityItemIds];
            rows = rows.Where(p => p.PriorityItemId != null && priorities.Contains(p.PriorityItemId.Value));
        }

        if (query.RegionItemIds.Count > 0)
        {
            List<Guid> regions = [.. query.RegionItemIds];
            rows = rows.Where(p => p.RegionItemId != null && regions.Contains(p.RegionItemId.Value));
        }

        if (query.CityItemIds.Count > 0)
        {
            List<Guid> cities = [.. query.CityItemIds];
            rows = rows.Where(p => p.CityItemId != null && cities.Contains(p.CityItemId.Value));
        }

        if (query.PeriodYear is { } year)
        {
            // The planned period touches the year: a project with one planned date is in that date's year.
            DateOnly first = new(year, 1, 1);
            DateOnly last = new(year, 12, 31);
            rows = rows.Where(p => (p.PlannedStartDate != null || p.PlannedEndDate != null)
                                   && (p.PlannedStartDate ?? p.PlannedEndDate) <= last
                                   && (p.PlannedEndDate ?? p.PlannedStartDate) >= first);
        }

        if (query.Registered)
        {
            List<Domain.Project.ProjectLifecycleState> registering = [.. Domain.Project.ProjectLifecycleStates.Registering];
            rows = rows.Where(p => !registering.Contains(p.LifecycleState));
        }

        if (query.CurrentStages.Count > 0)
        {
            List<string> known = [.. query.KnownStageCodes];
            List<string> stages = [.. query.CurrentStages.Where(code => code != ProjectQuery.NoStage)];
            rows = query.CurrentStages.Contains(ProjectQuery.NoStage)
                ? rows.Where(p => p.CurrentStageCode == null || !known.Contains(p.CurrentStageCode) || stages.Contains(p.CurrentStageCode))
                : rows.Where(p => p.CurrentStageCode != null && stages.Contains(p.CurrentStageCode));
        }

        if (query.ProjectManagerUserId is { } projectManagerUserId)
        {
            rows = rows.Where(p => p.ProjectManagerUserId == projectManagerUserId);
        }

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            string pattern = AdministrationPersistence.ContainsPattern(query.Q.Trim());
            rows = rows.Where(p => EF.Functions.ILike(p.Title.Text, pattern, AdministrationPersistence.LikeEscape) || EF.Functions.ILike(p.FormalProjectId!, pattern, AdministrationPersistence.LikeEscape)
                || EF.Functions.ILike(p.LegacyReference!, pattern, AdministrationPersistence.LikeEscape));
        }

        return rows;
    }

    private static IQueryable<ProjectEntity> Ordered(IQueryable<ProjectEntity> rows, ProjectSort sort)
    {
        IOrderedQueryable<ProjectEntity> ordered = sort switch
        {
            ProjectSort.UpdatedAscending => rows.OrderBy(p => p.UpdatedAt),
            ProjectSort.TitleAscending => rows.OrderBy(p => p.Title.Text),
            ProjectSort.TitleDescending => rows.OrderByDescending(p => p.Title.Text),
            ProjectSort.FormalIdAscending => rows.OrderBy(p => p.FormalProjectId),
            ProjectSort.FormalIdDescending => rows.OrderByDescending(p => p.FormalProjectId),
            ProjectSort.UpdatedDescending => rows.OrderByDescending(p => p.UpdatedAt),
            // PostgreSQL puts nulls first in a descending order: a project with no value goes last.
            ProjectSort.ValueDescending => rows.OrderBy(p => p.RegistrationBudgetSar == null).ThenByDescending(p => p.RegistrationBudgetSar),
            _ => throw new ArgumentOutOfRangeException(nameof(sort), sort, "Unknown sort."),
        };
        return ordered.ThenByDescending(p => p.Id);
    }

    public async Task<IReadOnlyList<ProjectEntity>> ListReachedAsync(RecordScope scope, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(scope);
        return await context.Set<ProjectEntity>().AsNoTracking().Where(Reached(scope)).OrderBy(p => p.Id).ToListAsync(cancellationToken).ConfigureAwait(false);
    }

    public Task<long> NextFormalProjectNumberAsync(CancellationToken cancellationToken) =>
        context.Database.SqlQuery<long>($"SELECT nextval('project.formal_project_id_seq') AS \"Value\"").SingleAsync(cancellationToken);

    public void Add(ProjectEntity project) => context.Add(project);

    public void Add(ProjectIntake intake) => context.Add(intake);

    public Task<Guid?> FindIdByFormalProjectIdAsync(string formalProjectId, CancellationToken cancellationToken) =>
        context.Set<ProjectEntity>().AsNoTracking().Where(p => p.FormalProjectId == formalProjectId).Select(p => (Guid?)p.Id).SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyDictionary<string, ProjectEntity>> ListByLegacyReferencesAsync(
        IReadOnlyCollection<string> legacyReferences, CancellationToken cancellationToken) =>
        legacyReferences.Count == 0
            ? new Dictionary<string, ProjectEntity>(StringComparer.Ordinal)
            : await context.Set<ProjectEntity>().AsNoTracking().Where(p => p.LegacyReference != null && legacyReferences.Contains(p.LegacyReference))
                .ToDictionaryAsync(p => p.LegacyReference!, StringComparer.Ordinal, cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyDictionary<string, ProjectEntity>> ListByFormalProjectIdsAsync(
        IReadOnlyCollection<string> formalProjectIds, CancellationToken cancellationToken) =>
        formalProjectIds.Count == 0
            ? new Dictionary<string, ProjectEntity>(StringComparer.Ordinal)
            : await context.Set<ProjectEntity>().AsNoTracking().Where(p => p.FormalProjectId != null && formalProjectIds.Contains(p.FormalProjectId))
                .ToDictionaryAsync(p => p.FormalProjectId!, StringComparer.Ordinal, cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyList<ProjectEntity>> FindManyAsync(IReadOnlyCollection<Guid> projectIds, CancellationToken cancellationToken) =>
        projectIds.Count == 0 ? [] : await context.Set<ProjectEntity>().Where(p => projectIds.Contains(p.Id)).ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<IReadOnlyList<ProjectEntity>> ListCreatedByImportAsync(Guid projectImportBatchId, CancellationToken cancellationToken) =>
        await context.Set<ProjectEntity>().Where(p => p.ProjectImportBatchId == projectImportBatchId).ToListAsync(cancellationToken).ConfigureAwait(false);

    public void Add(ProjectFollowUpNote note) => context.Add(note);

    public async Task<(IReadOnlyList<ProjectFollowUpNote> Items, int TotalCount)> ListNotesAsync(
        Guid projectId, int page, int pageSize, CancellationToken cancellationToken)
    {
        IQueryable<ProjectFollowUpNote> rows = context.Set<ProjectFollowUpNote>().AsNoTracking().Where(n => n.ProjectId == projectId);
        int total = await rows.CountAsync(cancellationToken).ConfigureAwait(false);
        List<ProjectFollowUpNote> items = await rows.OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(cancellationToken).ConfigureAwait(false);
        return (items, total);
    }

    public async Task RemoveFollowUpNotesAsync(IReadOnlyCollection<Guid> projectIds, CancellationToken cancellationToken) =>
        context.RemoveRange(await context.Set<ProjectFollowUpNote>().Where(n => projectIds.Contains(n.ProjectId)).ToListAsync(cancellationToken).ConfigureAwait(false));

    public async Task<IReadOnlyList<ProjectStagePlanEntry>> ListStagePlanAsync(Guid projectId, CancellationToken cancellationToken) =>
        await context.Set<ProjectStagePlanEntry>().Where(e => e.ProjectId == projectId).ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<ILookup<Guid, ProjectStagePlanEntry>> ReadStagePlansAsync(IReadOnlyCollection<Guid> projectIds, CancellationToken cancellationToken) =>
        projectIds.Count == 0
            ? Array.Empty<ProjectStagePlanEntry>().ToLookup(e => e.ProjectId)
            : (await context.Set<ProjectStagePlanEntry>().AsNoTracking().Where(e => projectIds.Contains(e.ProjectId)).ToListAsync(cancellationToken).ConfigureAwait(false))
                .ToLookup(e => e.ProjectId);

    public void Add(ProjectStagePlanEntry entry) => context.Add(entry);

    public void Remove(ProjectEntity project) => context.Remove(project);

    public async Task<ProjectSaveOutcome> SaveAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            return ProjectSaveOutcome.Saved;
        }
        catch (DbUpdateConcurrencyException)
        {
            context.ChangeTracker.Clear();
            return ProjectSaveOutcome.ConcurrencyConflict;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // The only unique key a project write can meet is its approval run's: another request started this revision's review.
            context.ChangeTracker.Clear();
            return ProjectSaveOutcome.ConcurrencyConflict;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
        {
            context.ChangeTracker.Clear();
            return ProjectSaveOutcome.InUse;
        }
    }

    /// <summary>
    /// <see cref="RecordScope"/> as SQL: the OR of its clauses, each the AND of its conditions on the project's own anchors. A
    /// project's owner is its Project Manager (indexing-strategy I-04), or its registrant while it has none (ProjectAccess.OwnerOf). A project
    /// has no assignees, so an ASSIGNED clause reaches none unless the engine bound it to a project; it carries no classification, so every
    /// clause clears it.
    /// </summary>
    private static Expression<Func<ProjectEntity, bool>> Reached(RecordScope scope) =>
        PredicateComposition.AnyOf(scope.Clauses.Where(c => c.AssignedUserId is null).Select(ClauseOf));

    private static Expression<Func<ProjectEntity, bool>> ClauseOf(RecordScopeClause clause)
    {
        Guid? project = clause.ProjectId;
        Guid? entity = clause.ExternalEntityId;
        Guid? department = clause.DepartmentId;
        Guid? owner = clause.OwnerUserId;
        return p => (project == null || p.Id == project)
                    && (entity == null || p.ExternalEntityId == entity)
                    && (department == null || p.DepartmentId == department)
                    && (owner == null || p.ProjectManagerUserId == owner || (p.ProjectManagerUserId == null && p.CreatedBy == owner));
    }
}
