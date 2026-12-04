using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddPortfolioPageBilingualNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // A page's one name (2 Dec 2026: named in Arabic and English) becomes its Arabic name and, until it is renamed, its English one too, so a
            // page named before keeps its name; an unnamed page stays unnamed.
            migrationBuilder.RenameColumn(
                name: "name",
                schema: "project",
                table: "portfolio_page",
                newName: "name_ar");

            migrationBuilder.AddColumn<string>(
                name: "name_en",
                schema: "project",
                table: "portfolio_page",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.Sql("UPDATE project.portfolio_page SET name_en = name_ar WHERE name_ar IS NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "name_en",
                schema: "project",
                table: "portfolio_page");

            migrationBuilder.RenameColumn(
                name: "name_ar",
                schema: "project",
                table: "portfolio_page",
                newName: "name");
        }
    }
}
