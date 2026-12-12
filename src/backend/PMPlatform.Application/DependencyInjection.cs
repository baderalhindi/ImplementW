using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using PMPlatform.Application.Features.GlobalSearch;
using PMPlatform.Application.Features.GlobalSearch.Contracts;
using PMPlatform.Application.Common.Auditing;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Common.DataImport;
using PMPlatform.Application.Common.Events;
using PMPlatform.Application.Features.Approval;
using PMPlatform.Application.Features.Approval.Contracts;
using PMPlatform.Application.Features.AuditActivity;
using PMPlatform.Application.Features.AuditActivity.Contracts;
using PMPlatform.Application.Features.Closure;
using PMPlatform.Application.Features.Closure.Contracts;
using PMPlatform.Application.Features.Closure.EventHandlers;
using PMPlatform.Application.Features.Dashboards;
using PMPlatform.Application.Features.Dashboards.Contracts;
using PMPlatform.Application.Features.Dashboards.Projections;
using PMPlatform.Application.Features.DocumentManagement;
using PMPlatform.Application.Features.DocumentManagement.Contracts;
using PMPlatform.Application.Features.IdentityAccess.Administration;
using PMPlatform.Application.Features.IdentityAccess.Authentication;
using PMPlatform.Application.Features.IdentityAccess.Personalization;
using PMPlatform.Application.Features.IdentityAccess.Contracts;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.IntegrationMonitoring;
using PMPlatform.Application.Features.IntegrationMonitoring.Contracts;
using PMPlatform.Application.Features.IntegrationMonitoring.EventHandlers;
using PMPlatform.Application.Features.MasterDataConfig;
using PMPlatform.Application.Features.MasterDataConfig.Contracts;
using PMPlatform.Application.Features.MasterDataConfig.Contracts.Resolution;
using PMPlatform.Application.Features.Notifications;
using PMPlatform.Application.Features.Notifications.Contracts;
using PMPlatform.Application.Features.Progress;
using PMPlatform.Application.Features.Progress.Contracts;
using PMPlatform.Application.Features.Progress.EventHandlers;
using PMPlatform.Application.Features.Project;
using PMPlatform.Application.Features.Reports;
using PMPlatform.Application.Features.Reports.Contracts;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Application.Features.Project.EventHandlers;
using PMPlatform.Application.Features.Project.FollowUp;
using PMPlatform.Application.Features.Project.Import;
using PMPlatform.Application.Features.ChangeRequest;
using PMPlatform.Application.Features.ChangeRequest.Contracts;
using PMPlatform.Application.Features.ChangeRequest.EventHandlers;
using PMPlatform.Application.Features.ExternalParticipation;
using PMPlatform.Application.Features.ExternalParticipation.MonthlyUpdates;
using PMPlatform.Application.Features.Project.Insights;
using PMPlatform.Application.Features.ExternalParticipation.Contracts;
using PMPlatform.Application.Features.FinancialKpi;
using PMPlatform.Application.Features.FinancialKpi.Contracts;
using PMPlatform.Application.Features.FinancialKpi.EventHandlers;
using PMPlatform.Application.Features.Milestone;
using PMPlatform.Application.Features.Milestone.Contracts;
using PMPlatform.Application.Features.Milestone.EventHandlers;
using PMPlatform.Application.Features.ManagementConcern;
using PMPlatform.Application.Features.ManagementConcern.Contracts;
using PMPlatform.Application.Features.ManagementConcern.EventHandlers;
using PMPlatform.Application.Features.ProjectTask;
using PMPlatform.Application.Features.ProjectTask.Contracts;
using PMPlatform.Application.Features.Risk;
using PMPlatform.Application.Features.Risk.Contracts;
using PMPlatform.Application.Features.Schedule;
using PMPlatform.Application.Features.Schedule.Contracts;
using PMPlatform.Application.Features.Schedule.EventHandlers;
using PMPlatform.Application.Features.Suspension;
using PMPlatform.Application.Features.Suspension.Contracts;
using PMPlatform.Application.Features.Suspension.EventHandlers;

namespace PMPlatform.Application;

/// <summary>Registers application services. Each module adds its own handlers here as it is built.</summary>
public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.TryAddSingleton(TimeProvider.System);

        // TASK-033: the formal audit trail every module records into, and the SIEM forwarder. The store and the SIEM
        // client are Infrastructure's; the request context is the API's.
        services.AddScoped<IAuditTrail, AuditTrail>();
        services.AddScoped<ISiemForwarder, SiemForwarder>();

        // TASK-073: FG-06 — capture through the outbox, ingestion into the store, the Activity projection and the audit read API.
        services.AddSingleton<AuditRecordFactory>();
        services.AddScoped<IActivityProjectionBuilder, ActivityProjectionBuilder>();
        services.AddScoped<IAuditEventService, AuditEventService>();
        services.AddScoped<IActivityService, ActivityService>();
        services.AddScoped<IAuditOperationsService, AuditOperationsService>();

        // TASK-102: the migration import. Each register is its module's, registered with the module; the workbook and the lineage
        // are Infrastructure's.
        services.AddScoped<IDataImportService, DataImportService>();
        services.AddScoped<CatalogueCodeBook>();

        // IdentityAccess (TASK-028): sign-in and ADM-041. The ports they use are implemented in Infrastructure.
        services.AddScoped<IAuthenticationService, AuthenticationService>();
        services.AddScoped<IIdentityIntegrationService, IdentityIntegrationService>();
        services.AddScoped<IAccessAudit, AccessAudit>();

        // TASK-030: the authorization engine, scoped so it reads the caller's grants once per request.
        services.TryAddSingleton(PermissionCatalogue.Platform);
        services.AddScoped<IAuthorizationEngine, AuthorizationEngine>();

        // TASK-031: FG-03 administration, ADM-002–013. The repositories and the mobile verifier are Infrastructure's.
        services.AddScoped<AdministrationAccess>();
        services.AddScoped<IUserAdministrationService, UserAdministrationService>();
        services.AddScoped<IUserPermissionOverrideService, UserPermissionOverrideService>();
        services.AddScoped<IMobileNumberVerificationService, MobileNumberVerificationService>();

        // 13 Nov 2026 review: SMS codes (sign-in and ADR-004 verification) and passkeys. Their stores, the SMS gateway and the
        // WebAuthn relying party are Infrastructure's.
        services.AddScoped<SmsOneTimeCodes>();
        services.AddScoped<SessionRegistry>();
        services.AddScoped<IMobileNumberVerifier, SmsCodeMobileNumberVerifier>();
        services.AddScoped<IPasskeyService, PasskeyService>();
        services.AddScoped<IBannerService, BannerService>();
        services.AddScoped<IUserContactDirectory, UserContactDirectory>();
        services.AddScoped<AccessRelationshipService>();
        services.AddScoped<IAccessRelationshipService>(provider => provider.GetRequiredService<AccessRelationshipService>());
        services.AddScoped<IProjectAccessLifecycle>(provider => provider.GetRequiredService<AccessRelationshipService>());
        services.AddScoped<IRoleAdministrationService, RoleAdministrationService>();
        services.AddScoped<IPermissionProfileAuthoringService, PermissionProfileAuthoringService>();
        services.AddScoped<IDepartmentAdministrationService, DepartmentAdministrationService>();
        services.AddScoped<IExternalEntityAdministrationService, ExternalEntityAdministrationService>();
        services.AddScoped<IRoleDirectory, RoleDirectory>();
        services.AddScoped<IUserRoleDirectory, UserRoleDirectory>();
        services.AddScoped<IOrganizationDirectory, OrganizationDirectory>();
        services.AddScoped<IDisplayNameService, DisplayNameService>();
        services.AddScoped<IPersonLookupService, PersonLookupService>();
        services.AddScoped<IUserLookup, UserLookup>();
        services.AddScoped<IPermissionProfileDirectory, PermissionProfileDirectory>();
        services.AddScoped<IImportRegister, DepartmentImportRegister>();
        services.AddScoped<IImportRegister, ExternalEntityImportRegister>();
        services.AddScoped<IImportRegister, UserImportRegister>();
        services.AddScoped<IImportRegister, RoleAssignmentImportRegister>();

        // TASK-034: FG-04 master data and the versioned configuration engine, and the resolution every module uses
        // (E-U2). The repositories are Infrastructure's.
        services.AddScoped<IMasterDataAdministrationService, MasterDataAdministrationService>();
        services.AddScoped<IKpiDefinitionAdministrationService, KpiDefinitionAdministrationService>();
        services.AddScoped<ConfigurationReferenceReader>();
        services.AddScoped<IConfigurationAdministrationService, ConfigurationAdministrationService>();
        services.AddScoped<IConfigurationResolver, ConfigurationResolver>();
        services.AddScoped<IReportAllowlistReader, ReportAllowlistReader>();
        services.AddScoped<IMasterDataResolver, MasterDataResolver>();
        services.AddScoped<IImportRegister, MasterDataItemImportRegister>();
        services.AddScoped<IImportRegister, KpiDefinitionImportRegister>();

        // TASK-035: the WF-11 approval runtime. Source modules start runs through IApprovalRequests and receive outcomes
        // through their IApprovalOutcomeHandler, which the outbox dispatcher reaches through ApprovalOutcomeDispatch.
        services.AddScoped<ApprovalPolicy>();
        services.AddScoped<ApprovalAuthority>();
        services.AddScoped<ApprovalEscalation>();
        services.AddScoped<ApprovalOutcomes>();
        services.AddScoped<IApprovalRunReader, ApprovalRunReader>();
        services.AddScoped<IApprovalSettlementReader, ApprovalSettlementReader>();
        services.AddScoped<IApprovalRequests, ApprovalRequestService>();
        services.AddScoped<IApprovalWorkflowService, ApprovalWorkflowService>();
        services.AddScoped<IApprovalDelegationService, ApprovalDelegationService>();
        services.AddScoped<IApprovalMaintenance, ApprovalMaintenance>();
        services.AddScoped<IDomainEventConsumer, ApprovalOutcomeDispatch>();

        // TASK-037: WF-12 documents and evidence. The store, the scanner, the upload policy and the repository are
        // Infrastructure's; modules attach documents and pin evidence through IDocumentLinks.
        services.AddScoped<DocumentAccess>();
        services.AddScoped<DocumentReferences>();
        services.AddScoped<DocumentUploads>();
        services.AddScoped<IDocumentService, DocumentService>();
        services.AddScoped<IDocumentLinks, DocumentLinkService>();
        services.AddScoped<IDocumentScanning, DocumentScanning>();

        // TASK-039: the WF-15 runtime. Intents arrive through the outbox dispatcher after their source committed; the worker
        // routes and sends them. The channels, the repository and the recipient directory are Infrastructure's; a source
        // module that schedules reminders registers its INotificationConditionSource.
        services.AddScoped<INotificationIntentConsumer, NotificationIntentIntake>();
        services.AddScoped<NotificationRouting>();
        services.AddScoped<NotificationSending>();
        services.AddScoped<INotificationProcessing, NotificationProcessing>();
        services.AddScoped<INotificationInbox, NotificationInbox>();
        services.AddScoped<INotificationTemplateAdministration, NotificationTemplateAdministration>();
        services.AddScoped<INotificationOperations, NotificationOperations>();

        // TASK-041: WF-01 registration and activation. The repository is Infrastructure's; review outcomes arrive through
        // the Project approval outcome handler (WF-11 edge 28). TASK-062: WF-09 moves a project ACTIVE <-> SUSPENDED through
        // IProjectSuspensionCommands (edge 7). TASK-063: WF-10 completes and closes it through IProjectCloseoutCommands (edge 8).
        services.AddScoped<ProjectAccess>();
        services.AddScoped<ProjectReferences>();
        services.AddScoped<ProjectManagerEligibility>();
        services.AddScoped<IProjectService, ProjectService>();
        services.AddScoped<IApprovalOutcomeHandler, ProjectApprovalOutcomeHandler>();
        services.AddScoped<IApprovalProjectNames, ProjectApprovalNames>();

        // The 2 Nov 2026 review: RPMO's follow-up of registered projects and its Follow-up list (R3-3, R3-5), and project import batches
        // from RPMO's workbook, approved by a second person (R3-4).
        services.AddScoped<OnPlanPolicy>();
        services.AddScoped<ProjectIndicatorReader>();
        services.AddScoped<ProjectOverallProgressReader>();
        services.TryAddScoped<IProjectUpdateComplianceSource, NoUpdateComplianceSource>();
        services.AddScoped<IProjectFollowUpService, ProjectFollowUpService>();
        services.AddScoped<IManagedProjectAttentionService, ManagedProjectAttentionService>();
        services.AddScoped<ProjectStagePlanService>();
        services.AddScoped<IProjectStagePlanService>(provider => provider.GetRequiredService<ProjectStagePlanService>());
        services.AddScoped<IProjectStagePlans>(provider => provider.GetRequiredService<ProjectStagePlanService>());
        services.AddScoped<IStagePlanChangeAuthorization, StagePlanChangeAuthorization>();
        services.AddScoped<IProjectManagerHandover, ProjectTaskManagerHandover>();
        services.AddScoped<IProjectManagerHandover, UpdateRequestManagerHandover>();
        services.AddScoped<ProjectImportService>();
        services.AddScoped<IProjectImportService>(sp => sp.GetRequiredService<ProjectImportService>());
        services.AddScoped<IProjectImportValidationRunner>(sp => sp.GetRequiredService<ProjectImportService>());
        services.AddScoped<IProjectImportValueRequestService, ProjectImportValueRequestService>();

        // TASK-102: the migration import's project register takes projects in by ADR-014's intake, and the intake's one consumer fans
        // ProjectIntakeRecorded out to the modules that write their own fact from it (edge 35).
        services.AddScoped<IImportRegister, ProjectImportRegister>();
        services.AddScoped<IDomainEventConsumer, ProjectIntakeDispatch>();
        services.AddScoped<IProjectSuspensionCommands, ProjectSuspensionCommands>();
        services.AddScoped<IProjectCloseoutCommands, ProjectCloseoutCommands>();
        services.AddScoped<IProjectFactsReader, ProjectFactsReader>();
        services.AddScoped<ProjectImportScope>();

        // TASK-044: WF-02 progress reporting and Overall Project Health (ICD-03). The repository is Infrastructure's. A host may
        // register its own inputs first.
        services.AddScoped<ProgressAccess>();
        services.AddScoped<ProgressPolicy>();
        services.TryAddScoped<IProgressInputs, ProgressInputsReader>();
        services.AddScoped<ReportingPeriods>();
        services.AddScoped<IReportingPeriodSource, ReportingPeriodSource>();
        services.AddScoped<ProgressStages>();
        services.AddScoped<IProjectProgressSource, ProjectProgressSource>();
        services.AddScoped<IProgressService, ProgressService>();
        services.AddScoped<ProgressOpeningPosition>();
        services.AddScoped<IProjectIntakeHandler, ProgressIntakeHandler>();
        services.AddScoped<IProjectHealthReader, ProjectHealthReader>();
        services.AddScoped<IReportingCycleReader, ReportingCycleReader>();
        services.AddScoped<IProgressCloseoutReader, ProgressCloseoutReader>();

        // TASK-046: WF-03 schedule and baselines. The repository is Infrastructure's; baseline outcomes arrive through the
        // Schedule approval outcome handler (WF-11 edges 21, 28), and Project's activation command consults the baseline
        // precondition (ADR-009). A rebaseline presents and applies its WF-08 change authorisation through WF-08's typed adapter, and
        // WF-03 serves WF-08 the ACTIVE Approved Baseline through WF-08's port (edge 11, TASK-060).
        services.AddScoped<ScheduleAccess>();
        services.AddScoped<SchedulePolicy>();
        services.AddScoped<ScheduleHealthProjection>();
        services.AddScoped<BaselineActivation>();
        services.AddScoped<RebaselineAuthorization>();
        services.AddScoped<IApprovedBaselineSource, ApprovedBaselineSource>();
        services.AddScoped<IScheduleService, ScheduleService>();
        services.AddScoped<IImportRegister, ScheduleActivityImportRegister>();
        services.AddScoped<IBaselineService, BaselineService>();
        services.AddScoped<IApprovalOutcomeHandler, BaselineApprovalOutcomeHandler>();
        services.AddScoped<IProjectActivationPrecondition, BaselineActivationPrecondition>();
        services.AddScoped<ScheduleDeclaredBaseline>();
        services.AddScoped<IProjectIntakeHandler, ScheduleIntakeHandler>();
        services.AddScoped<IScheduleHealthReader, ScheduleHealthReader>();
        services.AddScoped<IScheduleActivityReader, ScheduleActivityReader>();
        services.AddScoped<IActiveBaselinePlanReader, ActiveBaselinePlanReader>();
        services.AddScoped<IScheduleCloseoutReader, ScheduleCloseoutReader>();

        // TASK-050: WF-03's side of the shared milestone (ICD-04) — the milestones of the schedule, and the contract WF-05 reads
        // and records an acceptance through (edge 10).
        services.AddScoped<IProjectMilestoneService, ProjectMilestoneService>();
        services.AddScoped<IImportRegister, ProjectMilestoneImportRegister>();
        services.AddScoped<IProjectMilestoneReader, ProjectMilestoneReader>();
        services.AddScoped<IMilestoneAchievementRecorder, MilestoneAchievementRecorder>();

        // TASK-048: WF-04 tasks, their dependencies and the Activity Execution Progress. The repository is Infrastructure's;
        // schedule activities are read through Schedule's reader (edge 9) and the project's facts through Project's (edge 36).
        services.AddScoped<ProjectTaskAccess>();
        services.AddScoped<ProjectTaskReferences>();
        services.AddScoped<ActivityProgressProjection>();
        services.AddScoped<ProjectTaskGate>();
        services.AddScoped<IProjectTaskService, ProjectTaskService>();
        services.AddScoped<IImportRegister, ProjectTaskImportRegister>();
        services.AddScoped<ITaskExecutionService, TaskExecutionService>();
        services.AddScoped<ITaskDependencyService, TaskDependencyService>();
        services.AddScoped<IProjectTaskCloseoutReader, ProjectTaskCloseoutReader>();
        services.AddScoped<ITaskProgressContributions, TaskProgressContributions>();
        services.AddScoped<IProjectWorkBreakdownReader, ProjectWorkBreakdownReader>();

        // TASK-050: WF-05 achievement claims and their revisions. The repository is Infrastructure's; the milestone is WF-03's,
        // read through Schedule's reader (edge 10); acceptance comes from WF-11 through the outcome handler (edges 25, 28).
        services.AddScoped<MilestoneAccess>();
        services.AddScoped<MilestoneEvidencePolicy>();
        services.AddScoped<IMilestoneAchievementService, MilestoneAchievementService>();
        services.AddScoped<IApprovalOutcomeHandler, MilestoneAchievementOutcomeHandler>();
        services.AddScoped<IMilestoneCloseoutReader, MilestoneCloseoutReader>();
        services.AddScoped<IMilestoneClaimsInProgress, MilestoneClaimsInProgress>();

        // TASK-052: WF-14's two subdomains. Financial Progress — source modes, Approved Budget versions (WF-11, edge 26; documents,
        // edge 38), periodic updates aligned to WF-02's periods (edge 13) and their published snapshots; KPI Performance — assignments,
        // target versions (WF-11, edge 26) and pinned measurements. The repository is Infrastructure's.
        // TASK-060: a change to the ACTIVE Approved Budget presents and applies its WF-08 change authorisation, and WF-14 serves WF-08
        // the ACTIVE Approved Budget through WF-08's port (edge 12).
        services.AddScoped<FinancialKpiAccess>();
        services.AddScoped<FinancialPolicy>();
        services.AddScoped<CommitmentChangeAuthorization>();
        services.AddScoped<IApprovedBudgetSource, ApprovedBudgetSource>();
        services.AddScoped<KpiDefinitions>();
        services.AddScoped<KpiScope>();
        services.AddScoped<IFinancialSourceModeService, FinancialSourceModeService>();
        services.AddScoped<IFinancialCommitmentService, FinancialCommitmentService>();
        services.AddScoped<IFinancialProgressService, FinancialProgressService>();
        services.AddScoped<IProjectFinancialStatusSource, ProjectFinancialStatusSource>();
        services.AddScoped<IKpiAssignmentService, KpiAssignmentService>();
        services.AddScoped<IKpiTargetVersionService, KpiTargetVersionService>();
        services.AddScoped<IKpiMeasurementService, KpiMeasurementService>();
        services.AddScoped<IImportRegister, KpiMeasurementImportRegister>();
        services.AddScoped<IApprovalOutcomeHandler, FinancialKpiApprovalOutcomeHandler>();
        services.AddScoped<FinancialOpeningPosition>();
        services.AddScoped<IProjectIntakeHandler, FinancialKpiIntakeHandler>();
        services.AddScoped<IFinancialKpiCloseoutReader, FinancialKpiCloseoutReader>();
        services.AddScoped<IKpiConditionReader, KpiConditionReader>();

        // TASK-055: WF-06's risk register — risks, assessment versions pinned to the RISK_MATRIX version in force, treatment actions,
        // time-bound acceptances and their expiry, and the reminder condition source. Materialisation into an issue goes through
        // WF-07's IRiskIssueMaterialisation (edge 15). The repository is Infrastructure's.
        services.AddScoped<RiskAccess>();
        services.AddScoped<RiskReferences>();
        services.AddScoped<RiskViews>();
        services.AddScoped<RiskGate>();
        services.AddScoped<IRiskService, RiskService>();
        services.AddScoped<IImportRegister, RiskImportRegister>();

        // The header search.
        services.AddScoped<IGlobalSearchService, GlobalSearchService>();

        services.AddScoped<IRiskLifecycleService, RiskLifecycleService>();
        services.AddScoped<IRiskTreatmentService, RiskTreatmentService>();
        services.AddScoped<IRiskMaintenance, RiskMaintenance>();
        services.AddScoped<INotificationConditionSource, RiskConditionSource>();
        services.AddScoped<IRiskCloseoutReader, RiskCloseoutReader>();
        services.AddScoped<IRiskExposureReader, RiskExposureReader>();
        // The 20 Nov 2026 record sources: the dashboard designer's risk visuals read the register under RISK_VIEW (edge 3; Project declares the reader).
        services.AddScoped<IPortfolioRiskReader, PortfolioRiskReader>();
        services.AddScoped<IPortfolioUpdateRequestReader, PortfolioUpdateRequestReader>();
        services.AddScoped<PortfolioFollowUpReader>();

        // TASK-057: WF-07's issues and challenges — severity computed from impacts on the shared scale and pinned, escalations published
        // to WF-15 once each, resolutions validated through WF-11 (edges 24, 28), and the issue side of edge 15. The repository is
        // Infrastructure's.
        services.AddScoped<ConcernAccess>();
        services.AddScoped<ConcernReferences>();
        services.AddScoped<ConcernSeverity>();
        services.AddScoped<ConcernViews>();
        services.AddScoped<ConcernGate>();
        services.AddScoped<ConcernIntake>();
        services.AddScoped<IManagementConcernService, ManagementConcernService>();
        services.AddScoped<IImportRegister, ManagementConcernImportRegister>();
        services.AddScoped<IConcernLifecycleService, ConcernLifecycleService>();
        services.AddScoped<IConcernEscalationService, ConcernEscalationService>();
        services.AddScoped<IApprovalOutcomeHandler, ConcernValidationOutcomeHandler>();
        services.AddScoped<IRiskIssueMaterialisation, RiskIssueRegister>();
        services.AddScoped<IConcernCloseoutReader, ConcernCloseoutReader>();

        // TASK-060: WF-08's change requests — materiality evaluated against the active baseline under the MATERIALITY_BAND version in
        // force and pinned, review through WF-11 (edges 22, 28), and the change authorisations approval issues, which WF-03 and WF-14
        // apply through IChangeAuthorizations (edges 11, 12). The repository is Infrastructure's.
        services.AddScoped<ChangeRequestAccess>();
        services.AddScoped<ChangeRequestReferences>();
        services.AddScoped<ChangeRequestViews>();
        services.AddScoped<ChangeRequestGate>();
        services.AddScoped<MaterialityEvaluator>();
        services.AddScoped<IChangeRequestService, ChangeRequestService>();
        services.AddScoped<IChangeRequestLifecycleService, ChangeRequestLifecycleService>();
        services.AddScoped<IChangeAuthorizationService, ChangeAuthorizationService>();
        services.AddScoped<IChangeAuthorizations, ChangeAuthorizationLedger>();
        services.AddScoped<IApprovalOutcomeHandler, ChangeRequestApprovalOutcomeHandler>();
        services.AddScoped<IChangeRequestCloseoutReader, ChangeRequestCloseoutReader>();

        // TASK-062: WF-09's suspension and resumption requests — review through WF-11 (edges 23, 28), whose approval changes no project, and
        // the separate activation that moves the project ACTIVE <-> SUSPENDED through Project's command (edge 7) with the one open active
        // suspension, run by a person or, on the effective date, by WF-09's own pass. The repository is Infrastructure's.
        services.AddScoped<SuspensionAccess>();
        services.AddScoped<SuspensionViews>();
        services.AddScoped<SuspensionGate>();
        services.AddScoped<SuspensionActivation>();
        services.AddScoped<ISuspensionRequestService, SuspensionRequestService>();
        services.AddScoped<ISuspensionLifecycleService, SuspensionLifecycleService>();
        services.AddScoped<ISuspensionMaintenance, SuspensionMaintenance>();
        services.AddScoped<IApprovalOutcomeHandler, SuspensionApprovalOutcomeHandler>();
        services.AddScoped<ISuspensionCloseoutReader, SuspensionCloseoutReader>();
        services.AddScoped<ISuspensionClosureCommands, SuspensionClosureCommands>();

        // TASK-063: WF-10's completion and closure — two readiness-gated cases reviewed through WF-11 (edges 27, 28), whose approval changes
        // no project, and the separate activation that completes or closes it through Project's command (edge 8), ending a suspended
        // project's suspension through WF-09's (edge 45) and its per-project access through IdentityAccess's. Readiness asks each source
        // module's read contract (edges 14, 27, 39-46). Post-project obligations. The repository is Infrastructure's.
        services.AddScoped<CloseoutAccess>();
        services.AddScoped<CloseoutViews>();
        services.AddScoped<CloseoutGate>();
        services.AddScoped<CloseoutReadiness>();
        services.AddScoped<CloseoutActivation>();
        services.AddScoped<CloseoutCommands>();
        services.AddScoped<ICompletionCaseService, CompletionCaseService>();
        services.AddScoped<IClosureCaseService, ClosureCaseService>();
        services.AddScoped<IPostProjectObligationService, PostProjectObligationService>();
        services.AddScoped<IReadinessRecordService, ReadinessRecordService>();
        services.AddScoped<ICloseoutMaintenance, CloseoutMaintenance>();
        services.AddScoped<IApprovalOutcomeHandler, CloseoutApprovalOutcomeHandler>();

        // TASK-066: WF-13's external participation. Path B: AHDA's update requests to an entity, answered as immutable revisions by a named
        // responder, decided by an assigned AHDA reviewer, and applied to their source record only through an allowlisted typed adapter —
        // the one built applies a task's percentage through WF-04's own command (edge 19). Path A is WF-04's, through R08's ASSIGNED grants.
        // The repository is Infrastructure's.
        services.AddScoped<ExternalParticipationAccess>();
        services.AddScoped<ExternalParticipationGate>();
        services.AddScoped<ExternalParticipationReferences>();
        services.AddScoped<ExternalParticipationViews>();
        services.AddScoped<IExternalContributionTarget, TaskProgressTarget>();
        services.AddScoped<IExternalContributionTarget, ProjectMonthlyTarget>();
        services.AddScoped<IProjectMonthlyUpdates, ProjectMonthlyUpdates>();
        services.AddScoped<PortfolioProjectRows>();
        services.AddScoped<IPortfolioInsightsService, PortfolioInsightsService>();
        services.AddScoped<IPortfolioDesignService, PortfolioDesignService>();
        services.AddScoped<UpdateRequestBatchService>();
        services.AddScoped<IUpdateRequestBatchService>(provider => provider.GetRequiredService<UpdateRequestBatchService>());
        services.AddScoped<IMyUpdateRequests, MyUpdateRequests>();
        services.AddScoped<IMonthlyUpdateMaintenance, MonthlyUpdateMaintenance>();
        services.AddScoped<ContributionTargets>();
        services.AddScoped<IExternalUpdateRequestService, ExternalUpdateRequestService>();
        // The 2 Nov 2026 review: the entity's on-time answers to its update requests, from which the project module decides compliance.
        services.AddScoped<IProjectUpdateComplianceSource, UpdateComplianceSource>();
        services.AddScoped<IEntityCompletionRates, EntityCompletionService>();
        services.AddScoped<IExternalContributionService, ExternalContributionService>();
        services.AddScoped<ISourceApplicationService, SourceApplicationService>();

        // TASK-069: FG-01's governed dashboards. Definitions follow the governed lifecycle (ADM-036); at runtime each widget is a registered
        // projection, read only through its owning module's contracts (ADR-003 §8.2 edges 29 and 47) and authorised on that module's own
        // view permission. The repository is Infrastructure's.
        services.AddScoped<IDashboardProjectionSource, ProjectLifecycleSource>();
        services.AddScoped<IDashboardProjectionSource, ProjectProfileSource>();
        services.AddScoped<IDashboardProjectionSource, ProjectHealthSource>();
        services.AddScoped<IDashboardProjectionSource, PublishedProgressSource>();
        services.AddScoped<IDashboardProjectionSource, PublishedProgressHistorySource>();
        services.AddScoped<IDashboardProjectionSource, PublishedScheduleHealthSource>();
        services.AddScoped<IDashboardProjectionSource, ReportingCompletenessSource>();
        services.AddScoped<IDashboardProjectionSource, ScheduleHealthSource>();
        services.AddScoped<IDashboardProjectionSource, RiskExposureSource>();
        services.AddScoped<IDashboardProjectionSource, FinancialPositionSource>();
        services.AddScoped<IDashboardProjectionSource, PublishedFinancialSource>();
        services.AddScoped<IDashboardProjectionSource, KpiConditionSource>();
        services.AddScoped<IDashboardProjectionSource, DefinitionBacklogSource>();
        services.AddScoped<IDashboardDefinitionService, DashboardDefinitionService>();
        services.AddScoped<IDashboardService, DashboardService>();

        // TASK-071: the register's report rows (edge 30), and the projections WF-04, WF-05, WF-07, WF-08 and WF-09 offer through the readers
        // WF-10's readiness reads (edges 48 to 52).
        services.AddScoped<IDashboardProjectionSource, OpenTasksSource>();
        services.AddScoped<IDashboardProjectionSource, OpenAchievementClaimsSource>();
        services.AddScoped<IDashboardProjectionSource, OpenConcernsSource>();
        services.AddScoped<IDashboardProjectionSource, ChangePositionSource>();
        services.AddScoped<IDashboardProjectionSource, OpenSuspensionRequestsSource>();
        services.AddScoped<IProjectionRowReader, ProjectionRowReader>();

        // The Portfolio designer's data catalogue (18 Nov 2026): Project declares the reader and Dashboards implements it over the report rows (edge 47).
        services.AddScoped<IPortfolioFieldReader, PortfolioFieldReader>();

        // TASK-071: FG-02's governed reports. Rows come from FG-01's register only (edge 30); the explorer's surface is the REPORT_RULES
        // allowlist; every PDF, XLSX and CSV is a job, generated by IReportMaintenance and authorised again at download. The repository and
        // the renderers are Infrastructure's.
        services.AddScoped<ReportFields>();
        services.AddScoped<ReportAccess>();
        services.AddScoped<ReportExecutor>();
        services.AddScoped<ReportJobRequests>();
        services.AddScoped<ReportJobAuthorization>();
        services.AddScoped<ReportExplorerService>();
        services.AddScoped<IReportExplorerService>(sp => sp.GetRequiredService<ReportExplorerService>());
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<ISavedViewService, SavedViewService>();
        services.AddScoped<IReportJobService, ReportJobService>();
        services.AddScoped<IReportDefinitionService, ReportDefinitionService>();
        services.AddScoped<IReportMaintenance, ReportMaintenance>();

        // TASK-075: FG-05 integration monitoring. Telemetry arrives through the outbox from IdentityAccess and Notifications (edges 31–33);
        // FG-05 runs its own operations — the directory reconciliation, read through IdentityAccess's contract (E-U1) — with retry and dead
        // letter, evaluates health and raises alerts, writing only integration_monitoring. The repository and the worker are Infrastructure's.
        services.AddScoped<IDirectoryReconciliationSource, DirectoryReconciliationSource>();
        services.AddScoped<OperationalAlerting>();
        services.AddScoped<IntegrationHealthRecorder>();
        services.AddScoped<InvocationTelemetryIntake>();
        services.AddScoped<IDomainEventConsumer, IdentityAccessInvocationConsumer>();
        services.AddScoped<IDomainEventConsumer, NotificationInvocationConsumer>();
        services.AddScoped<IIntegrationOperation, DirectoryReconciliation>();
        services.AddScoped<IntegrationInvocationEngine>();
        services.AddScoped<IntegrationHealthEvaluation>();
        services.AddScoped<IIntegrationMonitoringMaintenance, IntegrationMonitoringMaintenance>();
        services.AddScoped<IIntegrationCatalogue, IntegrationCatalogueService>();
        services.AddScoped<IntegrationInvocationService>();
        services.AddScoped<IIntegrationInvocationService>(provider => provider.GetRequiredService<IntegrationInvocationService>());
        services.AddScoped<ISyncRunService, SyncRunService>();
        services.AddScoped<IOperationalAlertService, OperationalAlertService>();

        return services;
    }
}
