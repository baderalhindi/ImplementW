using PMPlatform.Application.Features.ExternalParticipation;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Domain.ExternalParticipation;

namespace PMPlatform.Tests.Unit.Application.ExternalParticipation;

/// <summary>
/// The update requests as the dashboard designer reads them (12 Dec 2026, dashboard-designer-update-requests.md): a request's fields hold what the entity
/// completion section counted — issued, submitted, accepted (completed), overdue.
/// </summary>
public sealed class PortfolioUpdateRequestReaderTests
{
    private static readonly DateOnly Today = new(2026, 12, 12);
    private static readonly Guid Entity = Guid.NewGuid();
    private static readonly Guid Project = Guid.NewGuid();

    private static RequestFacts Request(
        DateOnly? due, bool submitted, ExternalContributionStatus? latest, ExternalUpdateRequestStatus status = ExternalUpdateRequestStatus.Issued) =>
        new(Guid.NewGuid(), Project, Entity, status, new DateTimeOffset(2026, 12, 3, 23, 30, 0, TimeSpan.FromHours(-2)), due, submitted, latest);

    [Fact]
    public void ARequestsValuesAreItsEntityProjectStatusDatesAndCompletion()
    {
        Dictionary<string, string?> values = PortfolioUpdateRequestReader.ValuesOf(
            Request(new DateOnly(2026, 12, 20), submitted: true, ExternalContributionStatus.Applied, ExternalUpdateRequestStatus.Responded), Today);

        Assert.Equal("1", values[PortfolioUpdateRequestFields.Request]);
        Assert.Equal(Entity.ToString("D"), values[PortfolioUpdateRequestFields.Entity]);
        Assert.Equal(Project.ToString("D"), values[PortfolioUpdateRequestFields.Project]);
        Assert.Equal("RESPONDED", values[PortfolioUpdateRequestFields.Status]);
        // The issue date is the UTC date: 23:30 at UTC-2 is the next day.
        Assert.Equal("2026-12-04", values[PortfolioUpdateRequestFields.IssuedDate]);
        Assert.Equal("2026-12-20", values[PortfolioUpdateRequestFields.DueDate]);
        Assert.Equal(("true", "true", "false"),
            (values[PortfolioUpdateRequestFields.Submitted], values[PortfolioUpdateRequestFields.Accepted], values[PortfolioUpdateRequestFields.Overdue]));
    }

    [Theory]
    [InlineData(ExternalContributionStatus.AcceptedPendingApplication, "true")]
    [InlineData(ExternalContributionStatus.ApplicationFailed, "true")]
    [InlineData(ExternalContributionStatus.Submitted, "false")]
    [InlineData(null, "false")]
    public void ARequestIsAcceptedWhenAhdaAcceptedItsLatestContribution(ExternalContributionStatus? latest, string accepted) =>
        Assert.Equal(accepted, PortfolioUpdateRequestReader.ValuesOf(Request(null, submitted: latest is not null, latest), Today)[PortfolioUpdateRequestFields.Accepted]);

    [Fact]
    public void ARequestIsOverdueWhenItsDueDateIsPastAndNothingWasSubmitted()
    {
        Assert.Equal("true", PortfolioUpdateRequestReader.ValuesOf(Request(new DateOnly(2026, 12, 11), submitted: false, null), Today)[PortfolioUpdateRequestFields.Overdue]);
        Assert.Equal("false", PortfolioUpdateRequestReader.ValuesOf(Request(new DateOnly(2026, 12, 12), submitted: false, null), Today)[PortfolioUpdateRequestFields.Overdue]);
        Assert.Equal("false", PortfolioUpdateRequestReader.ValuesOf(Request(new DateOnly(2026, 12, 11), submitted: true, null), Today)[PortfolioUpdateRequestFields.Overdue]);
        Assert.Equal("false", PortfolioUpdateRequestReader.ValuesOf(Request(null, submitted: false, null), Today)[PortfolioUpdateRequestFields.Overdue]);
    }
}
