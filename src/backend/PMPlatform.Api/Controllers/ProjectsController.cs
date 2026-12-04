using Microsoft.AspNetCore.Mvc;
using PMPlatform.Api.Authorization;
using PMPlatform.Api.Errors;
using PMPlatform.Api.Models.DocumentManagement;
using PMPlatform.Api.Models.FinancialKpi;
using PMPlatform.Api.Models.IdentityAccess;
using PMPlatform.Api.Models.Project;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Common.DataImport;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Api.Controllers;

/// <summary>
/// WF-01 Project Creation and Registration (TASK-041): SCR-025 Project Register, SCR-026 Project Detail and MOD-001. Each
/// lifecycle edge is its own command (R-4); nothing changes a project's state implicitly. Each call is decided on the
/// project's own anchors; a project outside the caller's scope is 404 (R-47). The registration budget of a project the caller holds no
/// FINANCIAL_VIEW_SENSITIVE on is omitted and named in <c>maskedFields</c> (shipped-permission-matrix.md D-4, R-20).
/// </summary>
[Route(Collection)]
[OmitMaskedFields]
[Tags("Project")]
public sealed class ProjectsController(IProjectService projects, IProjectFollowUpService followUps, IDataImportService imports) : AdministrationControllerBase
{
    private const string Collection = "api/v1/projects";
    private const string ImportRegister = ImportRegisterCodes.Project;
    private const int QueryTextLength = 200;

    /// <summary>
    /// SCR-025: only projects the caller may see. Filters: <c>status</c> (a set; every grouping filter below but <c>projectManagerUserId</c> is a
    /// comma-separated set too, a project matching any of its values: a pie's "others" opens its groups together, 4 Dec 2026), <c>departmentId</c>, <c>externalEntityId</c>,
    /// <c>projectManagerUserId</c> (SCR-026 My Projects), <c>q</c> (title, Formal Project ID or legacy reference), and the filter bar's
    /// <c>classificationItemId</c>, <c>strategicPortfolioItemId</c>, <c>strategicInitiativeItemId</c>, <c>priorityItemId</c>,
    /// <c>regionItemId</c>, <c>cityItemId</c> and <c>period</c>, a year the planned period touches (the 2 Nov 2026 review). Review round 8, point 01,
    /// adds what the portfolio dashboard counts by: <c>registered</c> (past registration), <c>stage</c> (a current stage's code, or <c>NONE</c>),
    /// <c>onPlan</c> (ON_TRACK, LATE, STALLED or NOT_MEASURED), <c>measured</c>, and the sort <c>value:desc</c>. Most recently changed first.
    /// </summary>
    [HttpGet]
    [RequirePermission(PermissionCatalogue.ProjectView)]
    [ProducesResponseType<ProjectPage>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_ListProjects")]
    public async Task<IActionResult> List(
        [FromQuery] string? status, [FromQuery] string? departmentId, [FromQuery] string? externalEntityId, [FromQuery] Guid? projectManagerUserId,
        [FromQuery] string? q, [FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken cancellationToken,
        [FromQuery] string? classificationItemId = null, [FromQuery] string? strategicPortfolioItemId = null, [FromQuery] string? strategicInitiativeItemId = null,
        [FromQuery] string? priorityItemId = null, [FromQuery] string? regionItemId = null, [FromQuery] string? cityItemId = null,
        [FromQuery] int? period = null,
        [FromQuery] string? sort = null,
        [FromQuery] bool registered = false, [FromQuery] string? stage = null, [FromQuery] string? onPlan = null, [FromQuery] bool measured = false)
    {
        List<FieldError> errors = [];
        RequestValidation.Optional(q, "q", QueryTextLength, errors);
        if (period is < 1900 or > 2200)
        {
            errors.Add(new FieldError("period", FieldError.OutOfRange));
        }

        ProjectQuery query = new(
            QueryParameters.EnumSet<ProjectLifecycleState>(status, "status", errors),
            QueryParameters.GuidSet(departmentId, "departmentId", errors),
            QueryParameters.GuidSet(externalEntityId, "externalEntityId", errors),
            projectManagerUserId, q, QueryParameters.Page(page, pageSize, errors))
        {
            ClassificationItemIds = QueryParameters.GuidSet(classificationItemId, "classificationItemId", errors),
            StrategicPortfolioItemIds = QueryParameters.GuidSet(strategicPortfolioItemId, "strategicPortfolioItemId", errors),
            StrategicInitiativeItemIds = QueryParameters.GuidSet(strategicInitiativeItemId, "strategicInitiativeItemId", errors),
            PriorityItemIds = QueryParameters.GuidSet(priorityItemId, "priorityItemId", errors),
            RegionItemIds = QueryParameters.GuidSet(regionItemId, "regionItemId", errors),
            CityItemIds = QueryParameters.GuidSet(cityItemId, "cityItemId", errors),
            PeriodYear = period,
            Sort = QueryParameters.ProjectSortOf(sort, errors),
            Registered = registered,
            CurrentStages = QueryParameters.CodeSet(stage, "stage", errors),
            OnPlan = QueryParameters.OneEnum<ProjectOnPlanFilter>(onPlan, "onPlan", errors),
            Measured = measured,
        };
        return errors.Count > 0 ? ValidationFailed(errors) : Ok(await projects.ListAsync(CallerId, query, cancellationToken));
    }

    /// <summary>TASK-102: the migration workbook template, with the columns a row must fill and the codes a reference may name.</summary>
    [HttpGet("import-template/content")]
    [RequirePermission(PermissionCatalogue.DataImport)]
    [ProducesResponseType<FileStreamResult>(StatusCodes.Status200OK, "application/octet-stream")]
    [EndpointName("Project_DownloadProjectImportTemplate")]
    public Task<IActionResult> DownloadImportTemplate([FromQuery] string? language, CancellationToken cancellationToken) =>
        ImportTemplateAsync(imports, ImportRegister, language, cancellationToken);

    /// <summary>TASK-102: validates the workbook in part <c>file</c>, or with <c>commit=true</c> imports it, all rows or none.</summary>
    [HttpPost("imports")]
    [RequirePermission(PermissionCatalogue.DataImport)]
    [SensitiveWrite]
    [DisableFormValueModelBinding]
    [ProducesResponseType<ImportReport>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_ImportProjects")]
    public Task<IActionResult> Import([FromQuery] bool? commit, CancellationToken cancellationToken) =>
        ImportAsync(imports, ImportRegister, commit == true, cancellationToken);

    /// <summary>SCR-026.</summary>
    [HttpGet("{projectId:guid}")]
    [RequirePermission(PermissionCatalogue.ProjectView)]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_GetProject")]
    public async Task<IActionResult> Get(Guid projectId, CancellationToken cancellationToken) =>
        Respond(await projects.GetAsync(CallerId, projectId, cancellationToken));

    /// <summary>MOD-001: a DRAFT, revision 1, with no Formal Project ID. An entity user registers for their own entity only (ADR-013).</summary>
    [HttpPost]
    [RequirePermission(PermissionCatalogue.ProjectRegister)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status201Created, "application/json")]
    [EndpointName("Project_CreateProject")]
    public async Task<IActionResult> Create(ProjectRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return request.Validate(out ProjectDraft? draft) is { Count: > 0 } errors
            ? ValidationFailed(errors)
            : RespondCreated(await projects.CreateAsync(CallerId, draft!, cancellationToken), $"/{Collection}", p => p.Id);
    }

    /// <summary>The whole registration of a DRAFT or RETURNED project. Requires <c>If-Match</c> (R-21).</summary>
    [HttpPut("{projectId:guid}")]
    [RequirePermission(PermissionCatalogue.ProjectRegister)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_UpdateProject")]
    public async Task<IActionResult> Update(Guid projectId, ProjectRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !TryReadIfMatch(required: true, out uint? version, out IActionResult? problem) ? problem!
            : request.Validate(out ProjectDraft? draft) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await projects.UpdateAsync(CallerId, projectId, draft!, version!.Value, cancellationToken));
    }

    /// <summary>
    /// A holder of PROJECT_DELETE deletes a project in any state but CLOSED (409 TERMINAL_STATE), keeping its data (client review, item 4).
    /// Otherwise HARD_DRAFT: a DRAFT, by the person who created it. R-40: a project that is not there — deleted already, or never the caller's
    /// to see — is 204 as well.
    /// </summary>
    [HttpDelete("{projectId:guid}")]
    [RequirePermission(PermissionCatalogue.ProjectRegister)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [EndpointName("Project_DeleteProject")]
    public async Task<IActionResult> Delete(Guid projectId, CancellationToken cancellationToken)
    {
        if (!TryReadIfMatch(required: false, out uint? version, out IActionResult? problem))
        {
            return problem!;
        }

        AdministrationError? error = await projects.DeleteAsync(CallerId, projectId, version, cancellationToken);
        return error is null || error.Kind == AdministrationErrorKind.NotFound ? NoContent() : Failure(error);
    }

    /// <summary>DRAFT → SUBMITTED, or RETURNED → SUBMITTED as the next revision, naming the Project Manager.</summary>
    [HttpPost("{projectId:guid}/submit")]
    [RequirePermission(PermissionCatalogue.ProjectRegister)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_SubmitProject")]
    public async Task<IActionResult> Submit(Guid projectId, ProjectSubmitCommand command, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(command);
        return !TryReadIfMatch(required: false, out uint? version, out IActionResult? problem) ? problem!
            : command.Validate(out ProjectSubmission? submission) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await projects.SubmitAsync(CallerId, projectId, submission!, version, cancellationToken));
    }

    /// <summary>SUBMITTED → DRAFT, before AHDA starts its review.</summary>
    [HttpPost("{projectId:guid}/withdraw")]
    [RequirePermission(PermissionCatalogue.ProjectRegister)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_WithdrawProject")]
    public async Task<IActionResult> Withdraw(Guid projectId, CancellationToken cancellationToken) =>
        TryReadIfMatch(required: false, out uint? version, out IActionResult? problem)
            ? Respond(await projects.WithdrawAsync(CallerId, projectId, version, cancellationToken))
            : problem!;

    /// <summary>SUBMITTED → UNDER_REVIEW, by AHDA, starting the WF-11 run on the PROJECT_REGISTRATION route.</summary>
    [HttpPost("{projectId:guid}/start-review")]
    [RequirePermission(PermissionCatalogue.ProjectReview)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_StartProjectReview")]
    public async Task<IActionResult> StartReview(Guid projectId, CancellationToken cancellationToken) =>
        TryReadIfMatch(required: false, out uint? version, out IActionResult? problem)
            ? Respond(await projects.StartReviewAsync(CallerId, projectId, version, cancellationToken))
            : problem!;

    /// <summary>APPROVED_PLANNED → ACTIVE, by AHDA: the only way a project becomes ACTIVE.</summary>
    [HttpPost("{projectId:guid}/activate")]
    [RequirePermission(PermissionCatalogue.ProjectActivate)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_ActivateProject")]
    public async Task<IActionResult> Activate(Guid projectId, CancellationToken cancellationToken) =>
        TryReadIfMatch(required: false, out uint? version, out IActionResult? problem)
            ? Respond(await projects.ActivateAsync(CallerId, projectId, version, cancellationToken))
            : problem!;

    /// <summary>
    /// The project's whole follow-up — current obstacle, next action, declared progress and spend, entity update compliance — with an optional
    /// note (the 2 Nov 2026 review, R3-3). From APPROVED_PLANNED on, by AHDA. Requires <c>If-Match</c> (R-21).
    /// </summary>
    [HttpPost("{projectId:guid}/update-follow-up")]
    [RequirePermission(PermissionCatalogue.ProjectFollowUp)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_UpdateProjectFollowUp")]
    public async Task<IActionResult> UpdateFollowUp(Guid projectId, ProjectFollowUpRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !TryReadIfMatch(required: true, out uint? version, out IActionResult? problem) ? problem!
            : request.Validate(out ProjectFollowUpChanges? changes) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await followUps.UpdateAsync(CallerId, projectId, changes!, version!.Value, cancellationToken));
    }

    /// <summary>
    /// Review round 8, point 02: sets how the project's overall progress is calculated, <c>SCHEDULE</c> or <c>STAGES</c>, by whoever may set its stage
    /// plan. Once a progress update is approved a reason is required (<c>PROJECT_PROGRESS_METHOD_REASON_REQUIRED</c>). Requires <c>If-Match</c> (R-21).
    /// </summary>
    [HttpPost("{projectId:guid}/set-progress-method")]
    [AllowAnyAuthenticatedUser]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_SetProgressMethod")]
    public async Task<IActionResult> SetProgressMethod(Guid projectId, ProgressMethodRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !TryReadIfMatch(required: true, out uint? version, out IActionResult? problem) ? problem!
            : request.Validate(out ProjectProgressMethod? method, out NarrativeText? reason) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await projects.SetProgressMethodAsync(CallerId, projectId, method!.Value, reason, version!.Value, cancellationToken));
    }

    /// <summary>
    /// Review round 7, item 2: assigns or changes the Project Manager, at any state but CLOSED, with a reason. The new manager must hold R04 over the
    /// project; its open tasks and update requests pass to them and both managers are told. Requires <c>If-Match</c> (R-21).
    /// </summary>
    [HttpPost("{projectId:guid}/change-manager")]
    [RequirePermission(PermissionCatalogue.ProjectManagerChange)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_ChangeProjectManager")]
    public async Task<IActionResult> ChangeManager(Guid projectId, ProjectManagerChangeRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !TryReadIfMatch(required: true, out uint? version, out IActionResult? problem) ? problem!
            : request.Validate(out ProjectManagerChange? change) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await projects.ChangeManagerAsync(CallerId, projectId, change!, version!.Value, cancellationToken));
    }

    /// <summary>
    /// Review round 7, item 4: edits the registration of a project past its first submission, at any state but CLOSED, with a reason. The budget, the
    /// planned dates and the governance profile must stay as they are: they change through a change request. Requires <c>If-Match</c> (R-21).
    /// </summary>
    [HttpPost("{projectId:guid}/edit-registration")]
    [RequirePermission(PermissionCatalogue.ProjectRegistrationEdit)]
    [SensitiveWrite]
    [ProducesResponseType<ProjectDetail>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_EditProjectRegistration")]
    public async Task<IActionResult> EditRegistration(Guid projectId, ProjectRegistrationEditRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !TryReadIfMatch(required: true, out uint? version, out IActionResult? problem) ? problem!
            : request.Validate(out ProjectDraft? draft, out NarrativeText? reason) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await projects.EditRegistrationAsync(CallerId, projectId, draft!, reason!, version!.Value, cancellationToken));
    }
}
