using PMPlatform.Domain.Common;

namespace PMPlatform.Domain.Project;

/// <summary>
/// An importer's request to add a value the platform's lists lack — an entity, a department, a sector, a portfolio, a city … (the 2 Nov 2026
/// review §3: "an unknown name triggers a request to add it"). Administrators are notified; one marks it added or declined, and the importer is
/// notified in turn. Its requester is <see cref="AuditedEntity.CreatedBy"/>. Delete policy: RETAIN.
/// </summary>
public sealed class ProjectImportValueRequest : AuditedEntity
{
    /// <summary>What the name is of: ENTITY, DEPARTMENT, SECTOR, … (ProjectImportDimension, as text).</summary>
    public required string Dimension { get; set; }

    /// <summary>The name as the workbook writes it.</summary>
    public required string SourceText { get; set; }

    public ProjectImportValueRequestStatus Status { get; set; }

    public Guid? ResolvedByUserId { get; set; }

    public DateTimeOffset? ResolvedAt { get; set; }

    public NarrativeText? ResolutionNote { get; set; }

    /// <summary>A person's name in English, given by the importer for a PROJECT_MANAGER or FOLLOW_UP_OWNER request (4 Dec 2026); else null.</summary>
    public string? PersonNameEn { get; set; }

    /// <summary>The person's email, as the importer gives it; cleared once the request is resolved (the account then holds it).</summary>
    public string? PersonEmail { get; set; }

    /// <summary>The person's mobile number (E.164), as the importer gives it; cleared once the request is resolved.</summary>
    public string? PersonMobileNumber { get; set; }

    /// <summary>The departments whose workbook rows name the person as Project Manager: R04 is needed over each (ProjectManagerEligibility).</summary>
    public List<Guid> DepartmentIds { get; set; } = [];
}

public enum ProjectImportValueRequestStatus
{
    Open = 1,
    Added = 2,
    Declined = 3,
}
