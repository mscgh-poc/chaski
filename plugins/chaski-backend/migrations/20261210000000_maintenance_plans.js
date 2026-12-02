exports.up = async knex => {
  await knex.schema.createTable('maintenance_plan', t => {
    t.string('id', 36).primary();
    t.string('actor_ref', 255).notNullable();
    t.string('request_key', 128).notNullable();
    t.string('request_hash', 64).notNullable();
    t.text('snapshot').notNullable();
    t.bigInteger('created_at').notNullable();
    t.unique(['actor_ref', 'request_key']);
  });
};
exports.down = async knex => knex.schema.dropTable('maintenance_plan');
