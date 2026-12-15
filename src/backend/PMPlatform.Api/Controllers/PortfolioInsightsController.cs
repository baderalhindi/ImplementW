using Microsoft.AspNetCore.Mvc;
using PMPlatform.Api.Authorization;
using PMPlatform.Api.Models.IdentityAccess;
using PMPlatform.Api.Models.Project;
using PMPlatform.Application.Common.Authorization;
using PMPlatform.Application.Features.Dashboards.Contracts;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Insights;
using PMPlatform.Domain.Dashboards;
using PMPlatform.Domain.Project;

namespace PMPlatform.Api.Controllers;

/// <summary>The figures of RPMO's Excel for the Portfolio dashboard and its printable cards (the 5 Nov 2026 review §3).</summary>
[Route("api/v1/portfolio-insights")]
[Tags("Project")]
public sealed class PortfolioInsightsController(
    IPortfolioInsightsService insights, IPortfolioDesignService design, IDashboardService dashboards, IAuthorizationEngine engine) : AdministrationControllerBase
{
    /// <summary>Each section answers only for a caller holding its permission, at that permission's scope; the others are null.</summary>
    [HttpGet]
    [AllowAnyAuthenticatedUser]
    [ProducesResponseType<PortfolioInsights>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_GetPortfolioInsights")]
    public async Task<IActionResult> Get(
        [FromQuery] Guid? departmentId, [FromQuery] Guid? externalEntityId, [FromQuery] Guid? classificationItemId, [FromQuery] Guid? regionItemId, [FromQuery] Guid? cityItemId,
        [FromQuery] ProjectLifecycleState? status, [FromQuery] Guid? priorityItemId, [FromQuery] Guid? strategicPortfolioItemId, [FromQuery] Guid? strategicInitiativeItemId, [FromQuery] int? period,
        CancellationToken cancellationToken) =>
        Ok(await insights.GetAsync(
            CallerId,
            new PortfolioInsightFilters(departmentId, externalEntityId, classificationItemId, regionItemId, cityItemId, status, priorityItemId, strategicPortfolioItemId, strategicInitiativeItemId, period),
            cancellationToken));

    /// <summary>A printable portfolio, initiative or sector card: a summary, then every project in the caller's scope.</summary>
    [HttpGet("cards")]
    [RequirePermission(Application.Common.Authorization.PermissionCatalogue.PortfolioBreakdownView)]
    [ProducesResponseType<PortfolioCard>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_GetPortfolioCard")]
    public async Task<IActionResult> GetCard([FromQuery] PortfolioCardDimension dimension, [FromQuery] Guid itemId, CancellationToken cancellationToken)
    {
        // An absent query value binds as the type's default (0, Guid.Empty): refuse it as a missing field instead of failing inside the service.
        List<Errors.FieldError> errors = [];
        if (!Enum.IsDefined(dimension))
        {
            errors.Add(new Errors.FieldError("dimension", Errors.FieldError.Required));
        }

        if (itemId == Guid.Empty)
        {
            errors.Add(new Errors.FieldError("itemId", Errors.FieldError.Required));
        }

        return errors.Count > 0 ? ValidationFailed(errors) : Respond(await insights.GetCardAsync(CallerId, dimension, itemId, cancellationToken));
    }

    /// <summary>
    /// The Portfolio dashboard's design with the caller's figures, under the same filters as the insights (the 17 Nov 2026 designer): the saved design, or the
    /// standard one while nobody has saved one (<c>isStandard</c>). A visual whose grouping the caller holds no insights permission for has <c>groups</c> null.
    /// </summary>
    [HttpGet("design")]
    [AllowAnyAuthenticatedUser]
    [ProducesResponseType<PortfolioDesignView>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_GetPortfolioDesign")]
    public async Task<IActionResult> GetDesign([FromQuery] PortfolioInsightFilters filters, CancellationToken cancellationToken) =>
        Ok(await design.GetAsync(CallerId, filters, cancellationToken));

    /// <summary>
    /// The data catalogue a visual may draw, group by and filter on (the 18 Nov 2026 data fields): every project-grain field of the projection register of
    /// a type a visual calculates with, and the aggregations its type allows. A value is still read under its own projection's permission. With
    /// <c>source=RISKS</c> (the 20 Nov 2026 record sources), the risk fields instead, each read under <c>RISK_VIEW</c>. The designer's: the Portfolio Manager's
    /// (<c>DASHBOARD_DESIGN</c>) or anyone's the Portfolio dashboard is offered to, for their own design (2 Dec 2026). <c>source</c> is read as R-19 writes
    /// it (<c>UPDATE_REQUESTS</c>, <c>FOLLOW_UP</c>): the framework's enum binding takes only the C# names, so it refused those two (12 Dec 2026).
    /// </summary>
    [HttpGet("design/fields")]
    [AllowAnyAuthenticatedUser]
    [ProducesResponseType<PortfolioDesignFields>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_GetPortfolioDesignFields")]
    public async Task<IActionResult> GetDesignFields([FromQuery] string? source, CancellationToken cancellationToken)
    {
        List<Errors.FieldError> errors = [];
        PortfolioRecordSource? records = QueryParameters.OneEnum<PortfolioRecordSource>(source, "source", errors);
        return !await MayDesignAsync(cancellationToken) ? Refused()
            : errors.Count > 0 ? ValidationFailed(errors)
            : Ok(await design.GetFieldsAsync(records, cancellationToken));
    }

    /// <summary>
    /// A design being edited, with the caller's figures, not saved: the shared one under <c>DASHBOARD_DESIGN</c>, or the caller's own as one the Portfolio dashboard
    /// is offered to (2 Dec 2026).
    /// </summary>
    [HttpPost("design/preview")]
    [AllowAnyAuthenticatedUser]
    [ProducesResponseType<PortfolioDesignView>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_PreviewPortfolioDesign")]
    public async Task<IActionResult> PreviewDesign([FromQuery] PortfolioInsightFilters filters, PortfolioDesignRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !await MayDesignAsync(cancellationToken) ? Refused()
            : request.Validate(out PortfolioDesignInput? input) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await design.PreviewAsync(CallerId, input!, filters, cancellationToken));
    }

    /// <summary>Saves the design for everyone who opens the Portfolio dashboard, as a whole, with no approval: the Portfolio Manager decides it.</summary>
    [HttpPut("design")]
    [RequirePermission(PermissionCatalogue.DashboardDesign)]
    [SensitiveWrite]
    [ProducesResponseType<PortfolioDesignView>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_SavePortfolioDesign")]
    public async Task<IActionResult> SaveDesign(PortfolioDesignRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return request.Validate(out PortfolioDesignInput? input) is { Count: > 0 } errors
            ? ValidationFailed(errors)
            : Respond(await design.SaveAsync(CallerId, input!, own: false, cancellationToken));
    }

    /// <summary>
    /// Saves the caller's own design (2 Dec 2026, a design per user): only they see it, in place of the shared one, until they delete it. For anyone the Portfolio
    /// dashboard is offered to.
    /// </summary>
    [HttpPut("design/mine")]
    [AllowAnyAuthenticatedUser]
    [SensitiveWrite]
    [ProducesResponseType<PortfolioDesignView>(StatusCodes.Status200OK, "application/json")]
    [EndpointName("Project_SaveOwnPortfolioDesign")]
    public async Task<IActionResult> SaveOwnDesign(PortfolioDesignRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        return !await OpensPortfolioAsync(cancellationToken) ? Refused()
            : request.Validate(out PortfolioDesignInput? input) is { Count: > 0 } errors ? ValidationFailed(errors)
            : Respond(await design.SaveAsync(CallerId, input!, own: true, cancellationToken));
    }

    /// <summary>Deletes the caller's own design, so they see the shared one again (2 Dec 2026). One that is not there is not an error.</summary>
    // A DELETE is idempotent (deleting it twice leaves the same): it needs no Idempotency-Key.
    [HttpDelete("design/mine")]
    [AllowAnyAuthenticatedUser]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [EndpointName("Project_DeleteOwnPortfolioDesign")]
    public async Task<IActionResult> DeleteOwnDesign(CancellationToken cancellationToken)
    {
        if (!await OpensPortfolioAsync(cancellationToken))
        {
            return Refused();
        }

        await design.DeleteOwnAsync(CallerId, cancellationToken);
        return NoContent();
    }

    /// <summary>Back to the standard design.</summary>
    [HttpPost("design/reset")]
    [RequirePermission(PermissionCatalogue.DashboardDesign)]
    [SensitiveWrite]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [EndpointName("Project_ResetPortfolioDesign")]
    public async Task<IActionResult> ResetDesign(CancellationToken cancellationToken)
    {
        await design.ResetAsync(cancellationToken);
        return NoContent();
    }

    /// <summary>The refusal of a caller who may not design: 403, as a missing permission is.</summary>
    private IActionResult Refused() => Respond((AdministrationResult<PortfolioDesignView>)AdministrationError.Forbidden);

    /// <summary>Whether the Portfolio dashboard is offered to the caller: its catalogue lists it, as the dashboards page reads it.</summary>
    private async Task<bool> OpensPortfolioAsync(CancellationToken cancellationToken) =>
        (await dashboards.ListAsync(CallerId, new PageRequest(1, 100), cancellationToken)).Items.Any(entry => entry.Code == DashboardCode.Portfolio);

    /// <summary>Whether the caller may use the designer: the shared design under <c>DASHBOARD_DESIGN</c>, or their own (<see cref="OpensPortfolioAsync"/>).</summary>
    private async Task<bool> MayDesignAsync(CancellationToken cancellationToken) =>
        !(await engine.GetRecordScopeAsync(CallerId, PermissionCatalogue.DashboardDesign, cancellationToken)).IsEmpty || await OpensPortfolioAsync(cancellationToken);
}
