using System.Globalization;
using System.Text.Json;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Features.MasterDataConfig.Contracts;
using PMPlatform.Application.Features.MasterDataConfig.Contracts.Resolution;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Common;

namespace PMPlatform.Application.Features.Project.Insights;

/// <summary>
/// The projects to follow up as the Portfolio dashboard's designer reads them (12 Dec 2026, dashboard-designer-follow-up.md): the projects the caller's
/// <c>PORTFOLIO_FOLLOW_UP_VIEW</c> reaches that have a follow-up reason, one row each with its first reason, current obstacle and next action, as the "Top 10
/// to follow up" section listed them.
/// </summary>
internal sealed class PortfolioFollowUpReader(PortfolioProjectRows projectRows, IAuthorizationEngine engine, IMasterDataResolver masterData) : IPortfolioRecordReader
{
    public Task<IReadOnlyList<PortfolioFieldDescriptor>> FieldsAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PortfolioFieldDescriptor>>(
        [
            Field(PortfolioFollowUpFields.FollowUp, PortfolioFieldType.Count, aggregations: [PortfolioFieldAggregation.Count]),
            Field(PortfolioFollowUpFields.Project, PortfolioFieldType.Item),
            Field(PortfolioFollowUpFields.Portfolio, PortfolioFieldType.Item),
            Field(PortfolioFollowUpFields.Reason, PortfolioFieldType.Code, [.. Enum.GetValues<FollowUpReason>().Select(Code)]),
            Field(PortfolioFollowUpFields.CurrentObstacle, PortfolioFieldType.Text),
            Field(PortfolioFollowUpFields.NextAction, PortfolioFieldType.Text),
            Field(PortfolioFollowUpFields.NextActionOwner, PortfolioFieldType.Text),
            Field(PortfolioFollowUpFields.NextActionDueDate, PortfolioFieldType.Date),
        ]);

    public async Task<PortfolioRecords> ReadAsync(Guid callerId, IReadOnlyCollection<Guid> projectIds, DateTimeOffset now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(projectIds);
        RecordScope scope = await engine.GetRecordScopeAsync(callerId, PermissionCatalogue.PortfolioFollowUpView, cancellationToken).ConfigureAwait(false);
        if (scope.IsEmpty || projectIds.Count == 0)
        {
            return PortfolioRecords.Empty;
        }

        HashSet<Guid> asked = [.. projectIds];
        List<PortfolioProjectRow> rows = [.. (await projectRows.ListAsync(scope, new PortfolioInsightFilters(), cancellationToken).ConfigureAwait(false))
            .Where(r => asked.Contains(r.Project.Id) && r.Indicators.FollowUpReasons.Count > 0)];

        Dictionary<string, BilingualLabel> labels = new(StringComparer.Ordinal);
        List<PortfolioRecordRow> records = [];
        foreach (PortfolioProjectRow row in rows)
        {
            Domain.Project.Project p = row.Project;
            labels[Id(p.Id)] = Same(p.Title.Text);
            Dictionary<string, string?> values = new(StringComparer.Ordinal)
            {
                [PortfolioFollowUpFields.FollowUp] = "1",
                [PortfolioFollowUpFields.Project] = Id(p.Id),
                [PortfolioFollowUpFields.Portfolio] = p.StrategicPortfolioItemId is { } portfolio ? Id(portfolio) : null,
                [PortfolioFollowUpFields.Reason] = Code(row.Indicators.FollowUpReasons[0]),
                [PortfolioFollowUpFields.CurrentObstacle] = Text(p.Id, PortfolioFollowUpFields.CurrentObstacle, p.CurrentObstacle?.Text),
                [PortfolioFollowUpFields.NextAction] = Text(p.Id, PortfolioFollowUpFields.NextAction, p.NextAction?.Text),
                [PortfolioFollowUpFields.NextActionOwner] = Text(p.Id, PortfolioFollowUpFields.NextActionOwner, p.NextActionOwner),
                [PortfolioFollowUpFields.NextActionDueDate] = p.NextActionDueDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            };
            records.Add(new PortfolioRecordRow(p.Id, p.Id, values));
        }

        if (rows.Exists(r => r.Project.StrategicPortfolioItemId is not null))
        {
            foreach (MasterDataItemReference item in await masterData.ListPublishedItemsAsync(MasterDataCatalogueCodes.StrategicPortfolio, cancellationToken).ConfigureAwait(false))
            {
                labels[Id(item.Id)] = item.Label;
            }
        }

        return new PortfolioRecords(records, labels);

        // A text field's value is the key its label names: the project's id and the field's code, so two texts of a project never share a key.
        string? Text(Guid projectId, string key, string? text)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                return null;
            }

            string value = $"{Id(projectId)}:{key[(PortfolioFollowUpFields.Source.Length + 1)..]}";
            labels[value] = Same(text.Trim());
            return value;
        }
    }

    private static PortfolioFieldDescriptor Field(
        string key, PortfolioFieldType type, IReadOnlyList<string>? values = null, IReadOnlyList<PortfolioFieldAggregation>? aggregations = null) =>
        new(key, PortfolioFollowUpFields.Source, PortfolioFollowUpFields.SourceDomain, key[(PortfolioFollowUpFields.Source.Length + 1)..], type,
            IsSensitive: false, values ?? [], aggregations ?? PortfolioFieldDescriptor.AggregationsOf(type));

    private static BilingualLabel Same(string text) => new(text, text);

    private static string Id(Guid id) => id.ToString("D");

    /// <summary>An enum value as the API writes it: <c>ActionOverdue</c> as <c>ACTION_OVERDUE</c>.</summary>
    private static string Code<T>(T value)
        where T : struct, Enum => JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());
}
