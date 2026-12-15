using System.Globalization;
using System.Text.Json;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.ExternalParticipation;

namespace PMPlatform.Application.Features.ExternalParticipation;

/// <summary>
/// The update requests as the Portfolio dashboard's designer reads them (12 Dec 2026, dashboard-designer-update-requests.md): the projects the caller's
/// <c>EXTERNAL_REQUEST_VIEW</c> scope reaches, then their issued requests in one batch, an external user's narrowed to their own entity, as
/// <see cref="EntityCompletionService"/> reads them. Edge (ExternalParticipation → Project): Project declares the reader, so Project needs no reference to
/// ExternalParticipation.
/// </summary>
internal sealed class PortfolioUpdateRequestReader(
    IExternalParticipationRepository repository, ExternalParticipationAccess access, IAuthorizationEngine engine, IProjectFactsReader projects,
    IOrganizationDirectory organizations) : IPortfolioUpdateRequestReader
{
    private const string True = "true";
    private const string False = "false";

    /// <summary>The statuses an issued request takes, in their order.</summary>
    private static readonly ExternalUpdateRequestStatus[] IssuedStatuses =
        [ExternalUpdateRequestStatus.Issued, ExternalUpdateRequestStatus.InProgress, ExternalUpdateRequestStatus.Responded, ExternalUpdateRequestStatus.Closed];

    public Task<IReadOnlyList<PortfolioFieldDescriptor>> FieldsAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PortfolioFieldDescriptor>>(
        [
            Field(PortfolioUpdateRequestFields.Request, PortfolioFieldType.Count, aggregations: [PortfolioFieldAggregation.Count]),
            Field(PortfolioUpdateRequestFields.Entity, PortfolioFieldType.Item),
            Field(PortfolioUpdateRequestFields.Project, PortfolioFieldType.Item),
            Field(PortfolioUpdateRequestFields.Status, PortfolioFieldType.Code, [.. IssuedStatuses.Select(Code)]),
            Field(PortfolioUpdateRequestFields.IssuedDate, PortfolioFieldType.Date),
            Field(PortfolioUpdateRequestFields.DueDate, PortfolioFieldType.Date),
            Field(PortfolioUpdateRequestFields.Submitted, PortfolioFieldType.Boolean),
            Field(PortfolioUpdateRequestFields.Accepted, PortfolioFieldType.Boolean),
            Field(PortfolioUpdateRequestFields.Overdue, PortfolioFieldType.Boolean),
        ]);

    public async Task<PortfolioRecords> ReadAsync(Guid callerId, IReadOnlyCollection<Guid> projectIds, DateTimeOffset now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(projectIds);
        RecordScope scope = await access.ViewScopeAsync(callerId, cancellationToken).ConfigureAwait(false);
        if (scope.IsEmpty || projectIds.Count == 0)
        {
            return PortfolioRecords.Empty;
        }

        HashSet<Guid> asked = [.. projectIds];
        Dictionary<Guid, ProjectFacts> reached = (await projects.ListReachedAsync(scope, cancellationToken).ConfigureAwait(false))
            .Where(p => asked.Contains(p.Id)).ToDictionary(p => p.Id);
        if (reached.Count == 0)
        {
            return PortfolioRecords.Empty;
        }

        Guid? ownEntity = (await engine.GetPrincipalAsync(callerId, cancellationToken).ConfigureAwait(false))?.ExternalEntityId;
        List<RequestFacts> requests = [.. (await repository.ListRequestFactsAsync([.. reached.Keys], cancellationToken).ConfigureAwait(false))
            .Where(r => ownEntity is null || r.ExternalEntityId == ownEntity)];

        Dictionary<string, BilingualLabel> labels = new(StringComparer.Ordinal);
        foreach (Guid projectId in requests.Select(r => r.ProjectId).Distinct())
        {
            labels[Id(projectId)] = Same(reached[projectId].Title.Text);
        }

        if (requests.Count > 0)
        {
            OrganizationNames names = await organizations.ListNamesAsync([], [.. requests.Select(r => r.ExternalEntityId).Distinct()], cancellationToken).ConfigureAwait(false);
            foreach ((Guid id, BilingualLabel label) in names.ExternalEntities)
            {
                labels[Id(id)] = label;
            }
        }

        DateOnly today = DateOnly.FromDateTime(now.UtcDateTime);
        return new PortfolioRecords([.. requests.Select(r => new PortfolioRecordRow(r.Id, r.ProjectId, ValuesOf(r, today)))], labels);
    }

    /// <summary>A request's value of each request field, as <see cref="PortfolioRecordRow.Values"/> writes them; a value not set is left out.</summary>
    internal static Dictionary<string, string?> ValuesOf(RequestFacts request, DateOnly today)
    {
        ArgumentNullException.ThrowIfNull(request);
        return new Dictionary<string, string?>(StringComparer.Ordinal)
        {
            [PortfolioUpdateRequestFields.Request] = "1",
            [PortfolioUpdateRequestFields.Entity] = Id(request.ExternalEntityId),
            [PortfolioUpdateRequestFields.Project] = Id(request.ProjectId),
            [PortfolioUpdateRequestFields.Status] = Code(request.Status),
            [PortfolioUpdateRequestFields.IssuedDate] = request.IssuedAt is { } issued ? Date(DateOnly.FromDateTime(issued.UtcDateTime)) : null,
            [PortfolioUpdateRequestFields.DueDate] = request.DueDate is { } due ? Date(due) : null,
            [PortfolioUpdateRequestFields.Submitted] = request.HasSubmission ? True : False,
            [PortfolioUpdateRequestFields.Accepted] = EntityCompletionRule.IsAccepted(request.LatestContribution) ? True : False,
            [PortfolioUpdateRequestFields.Overdue] = request.DueDate < today && !request.HasSubmission ? True : False,
        };
    }

    private static PortfolioFieldDescriptor Field(
        string key, PortfolioFieldType type, IReadOnlyList<string>? values = null, IReadOnlyList<PortfolioFieldAggregation>? aggregations = null) =>
        new(key, PortfolioUpdateRequestFields.Source, PortfolioUpdateRequestFields.SourceDomain, key[(PortfolioUpdateRequestFields.Source.Length + 1)..], type,
            IsSensitive: false, values ?? [], aggregations ?? PortfolioFieldDescriptor.AggregationsOf(type));

    private static BilingualLabel Same(string text) => new(text, text);

    private static string Id(Guid id) => id.ToString("D");

    private static string Date(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>An enum value as the API writes it: <c>InProgress</c> as <c>IN_PROGRESS</c>.</summary>
    private static string Code<T>(T value)
        where T : struct, Enum => JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());
}
