exports.up = async knex => {
  await knex.schema.alterTable('bootstrap_operation', table => {
    // Existing reservations were authorized for private repositories.
    table.string('visibility', 16).notNullable().defaultTo('private');
  });
};

exports.down = async knex => {
  await knex.schema.alterTable('bootstrap_operation', table => {
    table.dropColumn('visibility');
  });
};
