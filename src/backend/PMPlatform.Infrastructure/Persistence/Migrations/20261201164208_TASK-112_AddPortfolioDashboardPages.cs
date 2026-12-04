using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddPortfolioDashboardPages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<short>(
                name: "page_no",
                schema: "project",
                table: "portfolio_visual",
                type: "smallint",
                nullable: false,
                defaultValue: (short)1);

            migrationBuilder.CreateTable(
                name: "portfolio_page",
                schema: "project",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    page_no = table.Column<short>(type: "smallint", nullable: false),
                    name = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_by = table.Column<Guid>(type: "uuid", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_by = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_portfolio_page", x => x.id);
                    table.CheckConstraint("ck_portfolio_page_page_no", "page_no BETWEEN 1 AND 10");
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_portfolio_visual_page_no",
                schema: "project",
                table: "portfolio_visual",
                sql: "page_no BETWEEN 1 AND 10");

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_page_page_no",
                schema: "project",
                table: "portfolio_page",
                column: "page_no",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "portfolio_page",
                schema: "project");

            migrationBuilder.DropCheckConstraint(
                name: "ck_portfolio_visual_page_no",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropColumn(
                name: "page_no",
                schema: "project",
                table: "portfolio_visual");
        }
    }
}
