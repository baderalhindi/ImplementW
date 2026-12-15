using PMPlatform.Domain.Common;

namespace PMPlatform.Application.Features.Project.Contracts;

/// <summary>
/// The risk fields the designer offers (the 20 Nov 2026 record sources, dashboard-designer-record-sources.md): keys <c>RISK.&lt;CODE&gt;</c>, one row per risk.
/// Project declares them and the Risk module reads them (<see cref="IPortfolioRiskReader"/>), since Project may not reference Risk (ADR-003 §8.2 edge 3 runs
/// Risk → Project).
/// </summary>
public static class PortfolioRiskFields
{
    /// <summary>The projection code every risk field carries, and the start of its key.</summary>
    public const string Source = "RISK";

    /// <summary>The domain the risk register belongs to.</summary>
    public const string SourceDomain = "WF-06";

    /// <summary>One per risk (<c>1</c>): its count is the number of risks.</summary>
    public const string Risk = "RISK.RISK";

    /// <summary>The risk's title: the cell's value is the risk's id, its label the title.</summary>
    public const string Title = "RISK.TITLE";

    /// <summary>The risk's project: the project's id, labelled by its title.</summary>
    public const string Project = "RISK.PROJECT";

    public const string Status = "RISK.STATUS";

    /// <summary>The RISK_CATEGORY item's id, labelled by its name.</summary>
    public const string Category = "RISK.CATEGORY";

    /// <summary>The owner's user id, labelled by their display name.</summary>
    public const string Owner = "RISK.OWNER";

    /// <summary>The rating code the current assessment recorded against its pinned matrix version.</summary>
    public const string Rating = "RISK.RATING";

    /// <summary>The current assessment's probability level (<c>1</c>…).</summary>
    public const string Probability = "RISK.PROBABILITY";

    /// <summary>The current assessment's overall impact level (<c>1</c>…).</summary>
    public const string Impact = "RISK.IMPACT";

    /// <summary>The current assessment's probability level times its overall impact level.</summary>
    public const string Score = "RISK.SCORE";

    public const string IdentifiedDate = "RISK.IDENTIFIED_DATE";

    public const string NextReviewDate = "RISK.NEXT_REVIEW_DATE";

    /// <summary>The (UTC) date the risk was closed.</summary>
    public const string ClosedDate = "RISK.CLOSED_DATE";

    /// <summary>Its next review date is past and it is not closed.</summary>
    public const string ReviewOverdue = "RISK.REVIEW_OVERDUE";

    /// <summary>It was raised as an issue (WF-07).</summary>
    public const string Materialised = "RISK.MATERIALISED";

    /// <summary>Its PLANNED and IN_PROGRESS treatment actions.</summary>
    public const string OpenActions = "RISK.OPEN_ACTIONS";

    /// <summary>The times it was reopened.</summary>
    public const string Reopened = "RISK.REOPENED";
}

/// <summary>
/// One record of a record source (the 20 Nov 2026 record sources): its id, its project and its value of each field key, the source's exact string as
/// <see cref="PortfolioFieldCell.Value"/> is (a code, a number, <c>true</c>/<c>false</c>, a <c>yyyy-MM-dd</c> date, or an id an <c>ITEM</c> or <c>TEXT</c> field
/// names); a key absent or null is not set.
/// </summary>
public sealed record PortfolioRecordRow(Guid Id, Guid ProjectId, IReadOnlyDictionary<string, string?> Values);

/// <summary>A record source's rows the caller may see, and the labels of the ids its <c>ITEM</c> and <c>TEXT</c> fields name, keyed by the id as written.</summary>
public sealed record PortfolioRecords(IReadOnlyList<PortfolioRecordRow> Rows, IReadOnlyDictionary<string, BilingualLabel> Labels)
{
    public static PortfolioRecords Empty { get; } = new([], new Dictionary<string, BilingualLabel>(StringComparer.Ordinal));
}

/// <summary>
/// A record source as the designer reads it (the 20 Nov 2026 record sources): its fields and the records of the projects given that the caller may see. Project
/// declares it and the module owning the records implements it over its own register, so each record is read under that module's authorization, never by a
/// raw query.
/// </summary>
public interface IPortfolioRecordReader
{
    /// <summary>The source's fields, in the designer's order; a CODE field's values are its codes.</summary>
    public Task<IReadOnlyList<PortfolioFieldDescriptor>> FieldsAsync(DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>The records of each project given that the caller may see, read in one batch; a project the caller may not see contributes none.</summary>
    public Task<PortfolioRecords> ReadAsync(Guid callerId, IReadOnlyCollection<Guid> projectIds, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <summary>
/// The risk register as the designer reads it: the risk fields (<see cref="PortfolioRiskFields"/>, a CODE field's values the ratings and levels of the
/// RISK_MATRIX version in force) and the risks, CLOSED ones included, of the projects given whose risks the caller may see under <c>RISK_VIEW</c>.
/// </summary>
public interface IPortfolioRiskReader : IPortfolioRecordReader;

/// <summary>
/// The update requests sent to external entities as the designer reads them (12 Dec 2026, dashboard-designer-update-requests.md): the request fields
/// (<see cref="PortfolioUpdateRequestFields"/>) and the issued requests (not drafts, not cancelled ones) of the projects given that the caller's
/// <c>EXTERNAL_REQUEST_VIEW</c> reaches; an external user sees only their own entity's.
/// </summary>
public interface IPortfolioUpdateRequestReader : IPortfolioRecordReader;

/// <summary>
/// The update request fields the designer offers (12 Dec 2026): keys <c>UPDATE_REQUEST.&lt;CODE&gt;</c>, one row per request issued to an external entity.
/// They hold what the "Update completion by entity" section counted: a request is completed when the entity submitted it and AHDA accepted it.
/// </summary>
public static class PortfolioUpdateRequestFields
{
    /// <summary>The projection code every request field carries, and the start of its key.</summary>
    public const string Source = "UPDATE_REQUEST";

    /// <summary>The domain the update requests belong to.</summary>
    public const string SourceDomain = "WF-11";

    /// <summary>One per request (<c>1</c>): its count is the number of requests issued.</summary>
    public const string Request = "UPDATE_REQUEST.REQUEST";

    /// <summary>The request's project: the project's id, labelled by its title.</summary>
    public const string Project = "UPDATE_REQUEST.PROJECT";

    /// <summary>The external entity it was issued to: the entity's id, labelled by its name.</summary>
    public const string Entity = "UPDATE_REQUEST.ENTITY";

    /// <summary>ISSUED, IN_PROGRESS, RESPONDED or CLOSED.</summary>
    public const string Status = "UPDATE_REQUEST.STATUS";

    /// <summary>The (UTC) date it was issued.</summary>
    public const string IssuedDate = "UPDATE_REQUEST.ISSUED_DATE";

    public const string DueDate = "UPDATE_REQUEST.DUE_DATE";

    /// <summary>The entity submitted a contribution to it.</summary>
    public const string Submitted = "UPDATE_REQUEST.SUBMITTED";

    /// <summary>AHDA accepted its latest contribution (accepted and waiting to be applied, applied, or failed to apply): the request is completed.</summary>
    public const string Accepted = "UPDATE_REQUEST.ACCEPTED";

    /// <summary>Its due date is past and nothing was submitted.</summary>
    public const string Overdue = "UPDATE_REQUEST.OVERDUE";
}

/// <summary>
/// The fields of the projects to follow up (12 Dec 2026, dashboard-designer-follow-up.md): keys <c>FOLLOW_UP.&lt;CODE&gt;</c>, one row per project that needs
/// follow-up, as the "Top 10 to follow up" section listed them. A text field's value is a key its label names (<c>&lt;project id&gt;:&lt;CODE&gt;</c>).
/// </summary>
public static class PortfolioFollowUpFields
{
    /// <summary>The projection code every follow-up field carries, and the start of its key.</summary>
    public const string Source = "FOLLOW_UP";

    /// <summary>The domain the follow-up list belongs to.</summary>
    public const string SourceDomain = "WF-01";

    /// <summary>One per project (<c>1</c>): its count is the number of projects to follow up.</summary>
    public const string FollowUp = "FOLLOW_UP.FOLLOW_UP";

    /// <summary>The project: its id, labelled by its title.</summary>
    public const string Project = "FOLLOW_UP.PROJECT";

    /// <summary>The project's strategic portfolio: the item's id, labelled by its name.</summary>
    public const string Portfolio = "FOLLOW_UP.PORTFOLIO";

    /// <summary>Its first reason, most urgent first: STALLED, SUSPENDED, LATE, ACTION_OVERDUE or OPEN_OBSTACLE.</summary>
    public const string Reason = "FOLLOW_UP.REASON";

    public const string CurrentObstacle = "FOLLOW_UP.CURRENT_OBSTACLE";

    public const string NextAction = "FOLLOW_UP.NEXT_ACTION";

    public const string NextActionOwner = "FOLLOW_UP.NEXT_ACTION_OWNER";

    public const string NextActionDueDate = "FOLLOW_UP.NEXT_ACTION_DUE_DATE";
}
