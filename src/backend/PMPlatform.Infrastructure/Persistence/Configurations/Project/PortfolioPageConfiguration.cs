using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PMPlatform.Domain.Project;

namespace PMPlatform.Infrastructure.Persistence.Configurations.Project;

internal sealed class PortfolioPageConfiguration : IEntityTypeConfiguration<PortfolioPage>
{
    public void Configure(EntityTypeBuilder<PortfolioPage> builder)
    {
        // The pages of the Portfolio dashboard's design (1 Dec 2026): one row per page, numbered from 1.
        builder.ToTable("portfolio_page", "project", t => t.HasCheckConstraint("ck_portfolio_page_page_no", "page_no BETWEEN 1 AND 10"));
        builder.Property(e => e.NameAr).HasMaxLength(PortfolioPage.MaxNameLength);
        builder.Property(e => e.NameEn).HasMaxLength(PortfolioPage.MaxNameLength);
        builder.HasIndex(e => e.PageNo).IsUnique();
    }
}
