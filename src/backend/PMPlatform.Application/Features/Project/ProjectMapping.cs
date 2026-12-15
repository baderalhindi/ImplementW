using PMPlatform.Application.Features.Project.Contracts;
using ProjectEntity = PMPlatform.Domain.Project.Project;

namespace PMPlatform.Application.Features.Project;

internal static class ProjectMapping
{
    /// <summary>
    /// The project as the caller may see it: the registration budget is withheld, null and named in <see cref="ProjectDetail.MaskedFields"/>,
    /// unless <paramref name="revealsAmounts"/> (FINANCIAL_VIEW_SENSITIVE on the project, shipped-permission-matrix.md D-4).
    /// </summary>
    public static ProjectDetail ToDetail(ProjectEntity p, ProjectIndicators indicators, bool revealsAmounts) => new(
        p.Id, p.FormalProjectId, p.Title, p.Description, p.ClassificationItemId, p.DepartmentId, p.ExternalEntityId, p.ProjectManagerUserId,
        p.LifecycleState, p.RevisionNo, p.GovernanceProfileItemId, p.ParticipationMode, revealsAmounts ? p.RegistrationBudgetSar : null, p.PlannedStartDate, p.PlannedEndDate,
        p.RegionItemId, p.CityItemId, p.Latitude, p.Longitude, p.LegacyIntakeDate, p.ActivatedAt, p.ClosedAt, p.CreatedAt, p.CreatedBy, p.UpdatedAt, p.UpdatedBy,
        p.StrategicPortfolioItemId, p.StrategicInitiativeItemId, p.PriorityItemId, p.FundingSource, p.LegacyReference, p.FollowUpOwnerUserId,
        p.ProjectImportBatchId, ToFollowUp(p), indicators, p.TitleEn, p.IsStrategic, p.EntityContactUserId, p.IsCanceled)
    {
        ProposedProjectManagerUserId = p.ProposedProjectManagerUserId,
        DescriptionEn = p.DescriptionEn,
        MaskedFields = revealsAmounts ? [] : [ProjectDetail.RegistrationBudgetSarField],
    };

    public static ProjectSummary ToSummary(ProjectEntity p, ProjectIndicators indicators) => new(
        p.Id, p.FormalProjectId, p.Title, p.ClassificationItemId, p.DepartmentId, p.ExternalEntityId, p.ProjectManagerUserId, p.LifecycleState,
        p.ParticipationMode, p.LegacyIntakeDate, p.UpdatedAt, p.LegacyReference, p.StrategicPortfolioItemId, p.StrategicInitiativeItemId,
        p.PriorityItemId, p.RegionItemId, p.CityItemId, p.ProjectImportBatchId, p.DeclaredPlannedPercent, p.DeclaredActualPercent,
        p.CurrentObstacle, indicators, p.EntityContactUserId, p.IsCanceled, p.TitleEn, p.CurrentObstacleEn);

    public static ProjectFollowUpDetail ToFollowUp(ProjectEntity p) => new(
        p.CurrentObstacle, p.NextAction, p.NextActionOwner, p.NextActionDueDate, p.DeclaredPlannedPercent, p.DeclaredActualPercent,
        p.DeclaredPlannedSpendPercent, p.DeclaredActualSpendPercent, p.DeclaredAsOf, p.DeclaredSource, p.EntityUpdateCompliant, p.CurrentObstacleEn, p.NextActionEn);

    /// <summary>The registration fields as they stand, to compare an edit against.</summary>
    public static ProjectDraft ToDraft(ProjectEntity p) => new(
        p.Title, p.Description, p.ClassificationItemId, p.DepartmentId, p.ExternalEntityId, p.ParticipationMode, p.GovernanceProfileItemId,
        p.RegistrationBudgetSar, p.PlannedStartDate, p.PlannedEndDate, p.RegionItemId, p.CityItemId, p.Latitude, p.Longitude,
        p.StrategicPortfolioItemId, p.StrategicInitiativeItemId, p.PriorityItemId, p.FundingSource, p.LegacyReference, p.FollowUpOwnerUserId,
        p.ProposedProjectManagerUserId, p.TitleEn, p.DescriptionEn);

    /// <summary>Writes the registration fields of <paramref name="draft"/> onto the project.</summary>
    public static void Apply(ProjectDraft draft, ProjectEntity p)
    {
        p.Title = draft.Title;
        p.Description = draft.Description;
        p.TitleEn = draft.TitleEn;
        p.DescriptionEn = draft.DescriptionEn;
        p.ClassificationItemId = draft.ClassificationItemId;
        p.DepartmentId = draft.DepartmentId;
        p.ExternalEntityId = draft.ExternalEntityId;
        p.ParticipationMode = draft.ParticipationMode;
        p.GovernanceProfileItemId = draft.GovernanceProfileItemId;
        p.RegistrationBudgetSar = draft.RegistrationBudgetSar;
        p.PlannedStartDate = draft.PlannedStartDate;
        p.PlannedEndDate = draft.PlannedEndDate;
        p.RegionItemId = draft.RegionItemId;
        p.CityItemId = draft.CityItemId;
        p.Latitude = draft.Latitude;
        p.Longitude = draft.Longitude;
        p.StrategicPortfolioItemId = draft.StrategicPortfolioItemId;
        p.StrategicInitiativeItemId = draft.StrategicInitiativeItemId;
        p.PriorityItemId = draft.PriorityItemId;
        p.FundingSource = draft.FundingSource;
        p.LegacyReference = draft.LegacyReference;
        p.FollowUpOwnerUserId = draft.FollowUpOwnerUserId;
        p.ProposedProjectManagerUserId = draft.ProposedProjectManagerUserId;
    }
}
