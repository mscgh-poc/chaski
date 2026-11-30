exports.up = async function up(knex) {
  await knex.schema.createTable('bootstrap_operation', table => {
    table.string('id', 36).primary();
    table.string('actor_ref', 255).notNullable();
    table.string('idempotency_key', 128).notNullable();
    table.string('request_hash', 64).notNullable();
    table.string('owner', 39).notNullable();
    table.string('name', 48).notNullable();
    table.string('group_ref', 255).notNullable();
    table.string('template_version', 50).notNullable();
    table.string('status', 32).notNullable();
    table.string('phase', 32).notNullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.unique(['actor_ref', 'idempotency_key']);
    table.unique(['owner', 'name']);
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTable('bootstrap_operation');
};
