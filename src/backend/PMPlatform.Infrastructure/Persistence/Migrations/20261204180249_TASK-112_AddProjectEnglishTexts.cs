using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddProjectEnglishTexts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "current_obstacle_en",
                schema: "project",
                table: "project",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "description_en",
                schema: "project",
                table: "project",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "next_action_en",
                schema: "project",
                table: "project",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "current_obstacle_en",
                schema: "project",
                table: "project");

            migrationBuilder.DropColumn(
                name: "description_en",
                schema: "project",
                table: "project");

            migrationBuilder.DropColumn(
                name: "next_action_en",
                schema: "project",
                table: "project");
        }
    }
}
