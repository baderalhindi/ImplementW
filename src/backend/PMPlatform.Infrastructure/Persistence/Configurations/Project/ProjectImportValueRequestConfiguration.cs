using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PMPlatform.Domain.IdentityAccess;
using PMPlatform.Domain.Project;

namespace PMPlatform.Infrastructure.Persistence.Configurations.Project;

internal sealed class ProjectImportValueRequestConfiguration : IEntityTypeConfiguration<ProjectImportValueRequest>
{
    public void Configure(EntityTypeBuilder<ProjectImportValueRequest> builder)
    {
        builder.ToTable("project_import_value_request", "project");
        builder.HasRowVersion();
        builder.Property(e => e.Dimension).HasMaxLength(50);
        builder.Property(e => e.SourceText).HasMaxLength(200);
        builder.HasNarrative(e => e.ResolutionNote, "resolution_note");
        // A person asked for (4 Dec 2026): their English name, email and mobile, which the administrator creates the account from.
        builder.Property(e => e.PersonNameEn).HasMaxLength(200);
        builder.Property(e => e.PersonEmail).HasMaxLength(200);
        builder.Property(e => e.PersonMobileNumber).HasMaxLength(20);
        builder.Property(e => e.DepartmentIds).HasColumnType("uuid[]").HasDefaultValueSql("'{}'");
        builder.HasCheck("person_mobile_number", "person_mobile_number ~ '^\\+[1-9][0-9]{1,14}$'");
        builder.HasCheck("person_fields", "dimension IN ('PROJECT_MANAGER', 'FOLLOW_UP_OWNER') OR (person_name_en IS NULL AND person_email IS NULL AND person_mobile_number IS NULL AND cardinality(department_ids) = 0)");
        // The contact details serve the open request only; the account holds them once it exists.
        builder.HasCheck("person_contact_open", "status = 'OPEN' OR (person_email IS NULL AND person_mobile_number IS NULL)");
        builder.HasCheck("resolution", "(status = 'OPEN') = (resolved_at IS NULL) AND (status = 'OPEN') = (resolved_by_user_id IS NULL)");

        builder.HasOne<User>().WithMany().HasForeignKey(e => e.ResolvedByUserId).OnDelete(DeleteBehavior.Restrict);

        // The administrators' queue of OPEN requests, oldest first (indexing-strategy I-65).
        builder.HasIndex(e => new { e.Status, e.CreatedAt, e.Id });
    }
}
