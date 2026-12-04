using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddRiskConcernTaskEnglishTexts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "description_en",
                schema: "risk",
                table: "risk",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "title_en",
                schema: "risk",
                table: "risk",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "description_en",
                schema: "project_task",
                table: "project_task",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "title_en",
                schema: "project_task",
                table: "project_task",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "description_en",
                schema: "management_concern",
                table: "management_concern",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "title_en",
                schema: "management_concern",
                table: "management_concern",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "description_en",
                schema: "risk",
                table: "risk");

            migrationBuilder.DropColumn(
                name: "title_en",
                schema: "risk",
                table: "risk");

            migrationBuilder.DropColumn(
                name: "description_en",
                schema: "project_task",
                table: "project_task");

            migrationBuilder.DropColumn(
                name: "title_en",
                schema: "project_task",
                table: "project_task");

            migrationBuilder.DropColumn(
                name: "description_en",
                schema: "management_concern",
                table: "management_concern");

            migrationBuilder.DropColumn(
                name: "title_en",
                schema: "management_concern",
                table: "management_concern");
        }
    }
}
