using PMPlatform.Application.Features.Dashboards;
using PMPlatform.Application.Features.IdentityAccess.Contracts.Administration;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Application.Features.Project.Insights;
using PMPlatform.Domain.Common;
using PMPlatform.Domain.Project;

namespace PMPlatform.Tests.Unit.Application.Project;

/// <summary>
/// The 1 Dec 2026 pages of the dashboard designer (dashboard-designer-pages.md): a design's named pages, the page each top-level visual is on, a grid per
/// page, and the pages read back from the saved rows.
/// </summary>
public sealed class PortfolioDesignPagesTests
{
    private static readonly IReadOnlyList<PortfolioFieldDescriptor> Catalogue = [.. PortfolioFieldReader.Catalogue(DashboardProjections.Reportable.Select(p => p.ToDescriptor()))];

    private static PortfolioVisualInput Visual(int? page = null, decimal column = 0, decimal row = 0) =>
        new(new BilingualLabel("المشاريع حسب القطاع", "Projects by sector"), PortfolioVisualType.Bar, [PortfolioMeasure.Projects], PortfolioGroupBy.Sector, column, row, 6, 4,
            Page: page);

    private static FieldIssue? Issue(IReadOnlyList<PortfolioDesignPage?>? pages, params PortfolioVisualInput[] visuals) =>
        PortfolioDesignService.Issue(new PortfolioDesignInput(visuals, pages), Catalogue);

    private static PortfolioDesignPage[] Pages(int count) => [.. Enumerable.Range(1, count).Select(n => Named($"صفحة {n}", $"Page {n}"))];

    [Fact]
    public void ADesignSentWithoutPagesIsOnePage()
    {
        Assert.Null(Issue(null, Visual()));
        Assert.Equal(new FieldIssue("visuals[0].page", FieldIssue.OutsideRange), Issue(null, Visual(page: 2)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(11)]
    public void ADesignHasOneToTenPages(int count) =>
        Assert.Equal(new FieldIssue("pages", FieldIssue.OutsideRange), Issue(Pages(count), Visual()));

    [Fact]
    public void TenPagesAreAllowed() => Assert.Null(Issue(Pages(10), Visual(page: 10)));

    [Fact]
    public void EveryPageIsSent() =>
        Assert.Equal(new FieldIssue("pages[1]", FieldIssue.Required), Issue([Named("نظرة عامة", "Overview"), null], Visual()));

    [Fact]
    public void APageNameIsAtMostFortyCharactersOnceTrimmed()
    {
        Assert.Null(Issue([Named($"  {new string('م', 40)}  ", "Risks")], Visual()));
        Assert.Equal(new FieldIssue("pages[0].name.en", FieldIssue.OutsideRange), Issue([Named("المخاطر", new string('a', 41))], Visual()));
        Assert.Equal(new FieldIssue("pages[0].name.ar", FieldIssue.OutsideRange), Issue([Named(new string('أ', 41), "Risks")], Visual()));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public void AVisualIsOnOneOfTheDesignsPages(int page) =>
        Assert.Equal(new FieldIssue("visuals[1].page", FieldIssue.OutsideRange), Issue(Pages(2), Visual(page: 1), Visual(page: page, column: 6)));

    [Fact]
    public void EachPageHasItsOwnGrid()
    {
        // The same place on two pages does not overlap; on one page it does.
        Assert.Null(Issue(Pages(2), Visual(page: 1), Visual(page: 2)));
        Assert.Equal(new FieldIssue("visuals[1].layout", FieldIssue.InUse), Issue(Pages(2), Visual(page: 2), Visual(page: 2, column: 3)));
    }

    [Fact]
    public void AChildIsOnItsContainersPage()
    {
        PortfolioVisualInput container = new(
            new BilingualLabel("حاوية", "Container"), PortfolioVisualType.Container, [], PortfolioGroupBy.None, 0, 0, 6, 6, Children: [Visual(page: 1)], Page: 1);
        Assert.Equal(new FieldIssue("visuals[0].children[0].page", FieldIssue.NotAllowed), Issue(Pages(1), container));
        Assert.Null(Issue(Pages(1), container with { Children = [Visual()] }));
    }

    [Fact]
    public void ASectionIsPlacedOnceOverEveryPage()
    {
        static PortfolioVisualInput Table(int page) =>
            new(new BilingualLabel("حسب القطاع", "By sector"), PortfolioVisualType.Section, [], PortfolioGroupBy.None, 0, 0, 12, 8, PortfolioSection.SectorTable, Page: page);
        Assert.Equal(new FieldIssue("visuals[1].section", FieldIssue.Duplicate), Issue(Pages(2), Table(1), Table(2)));
    }

    [Fact]
    public void PageNamesAreSavedTrimmedInBothLanguages()
    {
        Assert.Equal(
            [Named("المخاطر", "Risks"), new PortfolioDesignPage(null)],
            PortfolioDesignService.PagesOf(new PortfolioDesignInput([Visual()], [Named(" المخاطر ", "  Risks "), new PortfolioDesignPage(null)])));
        Assert.Equal([new PortfolioDesignPage(null)], PortfolioDesignService.PagesOf(new PortfolioDesignInput([Visual()])));
    }

    [Fact]
    public void ADesignSavedBeforePagesIsOneUnnamedPage()
    {
        Assert.Equal([new PortfolioDesignPage(null)], PortfolioDesignService.PagesOf([Row(1, page: 1)], []));
        // A page a visual is on with no row of its own reads as unnamed.
        Assert.Equal(
            [Named("نظرة عامة", "Overview"), new PortfolioDesignPage(null)],
            PortfolioDesignService.PagesOf([Row(1, page: 2)], [new PortfolioPage { PageNo = 1, NameAr = "نظرة عامة", NameEn = "Overview" }]));
        // A saved empty last page is kept.
        Assert.Equal(
            [new PortfolioDesignPage(null), Named("فارغة", "Empty")],
            PortfolioDesignService.PagesOf([Row(1, page: 1)], [new PortfolioPage { PageNo = 1 }, new PortfolioPage { PageNo = 2, NameAr = "فارغة", NameEn = "Empty" }]));
    }

    private static PortfolioDesignPage Named(string ar, string en) => new(new BilingualLabel(ar, en));

    [Fact]
    public void SavedRowsReadBackOnTheirPagesTheChildrenOnTheirContainers()
    {
        Guid containerId = Guid.NewGuid();
        PortfolioVisual container = Row(1, page: 2, PortfolioVisualType.Container);
        container.Id = containerId;
        container.Measures = [];
        PortfolioVisual child = Row(2, page: 2);
        child.ParentId = containerId;

        IReadOnlyList<PortfolioVisualInput> nested = PortfolioDesignService.Nested([Row(3, page: 1), container, child]);

        Assert.Equal([2, 1], nested.Select(v => v.Page));
        Assert.Null(Assert.Single(nested[0].Children!).Page);
    }

    private static PortfolioVisual Row(short sortOrder, short page, PortfolioVisualType type = PortfolioVisualType.Card) =>
        new()
        {
            Id = Guid.NewGuid(),
            SortOrder = sortOrder,
            PageNo = page,
            TitleAr = "المشاريع",
            TitleEn = "Projects",
            VisualType = type,
            Measures = ["PROJECTS"],
            GroupBy = PortfolioGroupBy.None,
            LayoutColumn = 0,
            LayoutRow = 0,
            LayoutWidth = 4,
            LayoutHeight = 2,
        };
}
