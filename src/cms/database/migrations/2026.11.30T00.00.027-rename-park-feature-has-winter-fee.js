"use strict";

module.exports = {
  /**
   * Renames park_features.has_winter_fee to has_winter_fee_dates before Strapi syncs the updated schema.
   * @param {import("knex").Knex} knex - The configured database connection.
   * @returns {Promise<void>} Resolves when the column has been renamed.
   */
  async up(knex) {
    if (
      (await knex.schema.hasTable("park_features")) &&
      (await knex.schema.hasColumn("park_features", "has_winter_fee")) &&
      !(await knex.schema.hasColumn("park_features", "has_winter_fee_dates"))
    ) {
      await knex.schema.table("park_features", (table) => {
        table.renameColumn("has_winter_fee", "has_winter_fee_dates");
      });
    }
  },
};
