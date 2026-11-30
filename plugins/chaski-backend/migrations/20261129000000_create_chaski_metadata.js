exports.up = async knex => {
  if (await knex.schema.hasTable('chaski_metadata')) return;

  await knex.schema.createTable('chaski_metadata', table => {
    table.string('key', 128).primary();
    table.json('value').notNullable();
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table
      .timestamp('updated_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
  });
};

exports.down = async knex => {
  await knex.schema.dropTableIfExists('chaski_metadata');
};
