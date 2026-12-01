exports.up = async knex => {
  await knex.schema.createTable('simulation_run', t => {
    t.string('id', 36).primary();
    t.string('actor_ref', 255).notNullable();
    t.string('repository_id', 36)
      .notNullable()
      .references('id')
      .inTable('bootstrap_operation');
    t.string('request_key', 128).notNullable();
    t.string('scenario', 16).notNullable();
    t.string('commit_sha', 64).notNullable();
    t.string('decision', 16).notNullable();
    t.string('bundle_id', 36).notNullable();
    t.string('manifest_hash', 64).notNullable();
    t.bigInteger('created_at').notNullable();
    t.unique(['actor_ref', 'request_key']);
  });
  await knex.schema.createTable('simulation_audit_head', t => {
    t.integer('id').primary();
    t.integer('sequence').notNullable();
    t.string('hash', 64).notNullable();
  });
  await knex('simulation_audit_head').insert({
    id: 1,
    sequence: 0,
    hash: '0'.repeat(64),
  });
  await knex.schema.createTable('simulation_audit', t => {
    t.integer('sequence').primary();
    t.string('previous_hash', 64).notNullable();
    t.string('record_hash', 64).notNullable();
    t.text('record').notNullable();
  });
};
exports.down = async knex => {
  for (const name of [
    'simulation_audit',
    'simulation_audit_head',
    'simulation_run',
  ])
    await knex.schema.dropTable(name);
};
