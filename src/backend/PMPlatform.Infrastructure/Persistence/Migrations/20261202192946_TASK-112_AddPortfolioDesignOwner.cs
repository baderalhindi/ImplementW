using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddPortfolioDesignOwner : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_section",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_sort_order",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_widget_code",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_page_page_no",
                schema: "project",
                table: "portfolio_page");

            migrationBuilder.AddColumn<Guid>(
                name: "owner_user_id",
                schema: "project",
                table: "portfolio_visual",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "owner_user_id",
                schema: "project",
                table: "portfolio_page",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_owner_user_id_section",
                schema: "project",
                table: "portfolio_visual",
                columns: new[] { "owner_user_id", "section" },
                unique: true,
                filter: "section IS NOT NULL AND section <> 'DASHBOARD_WIDGET'")
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_owner_user_id_sort_order",
                schema: "project",
                table: "portfolio_visual",
                columns: new[] { "owner_user_id", "sort_order" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_owner_user_id_widget_code",
                schema: "project",
                table: "portfolio_visual",
                columns: new[] { "owner_user_id", "widget_code" },
                unique: true,
                filter: "widget_code IS NOT NULL")
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_page_owner_user_id_page_no",
                schema: "project",
                table: "portfolio_page",
                columns: new[] { "owner_user_id", "page_no" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_owner_user_id_section",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_owner_user_id_sort_order",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_visual_owner_user_id_widget_code",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropIndex(
                name: "ix_portfolio_page_owner_user_id_page_no",
                schema: "project",
                table: "portfolio_page");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                schema: "project",
                table: "portfolio_visual");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                schema: "project",
                table: "portfolio_page");

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_section",
                schema: "project",
                table: "portfolio_visual",
                column: "section",
                unique: true,
                filter: "section IS NOT NULL AND section <> 'DASHBOARD_WIDGET'");

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_sort_order",
                schema: "project",
                table: "portfolio_visual",
                column: "sort_order",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_visual_widget_code",
                schema: "project",
                table: "portfolio_visual",
                column: "widget_code",
                unique: true,
                filter: "widget_code IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_portfolio_page_page_no",
                schema: "project",
                table: "portfolio_page",
                column: "page_no",
                unique: true);
        }
    }
}
