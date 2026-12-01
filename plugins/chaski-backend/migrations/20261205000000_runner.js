// H06.1: runner jobs are engine_job rows with a capability; contract jobs keep null.
exports.up = async knex => {
  await knex.schema.alterTable('engine_job', t => {
    t.string('capability', 16);
    t.string('runner_id', 64);
    t.boolean('cancel_requested').notNullable().defaultTo(false);
    t.bigInteger('started_at');
    t.bigInteger('finished_at');
    t.index(['capability', 'state', 'next_attempt_at']);
  });
  await knex.schema.createTable('chaski_runner', t => {
    t.string('id', 64).primary();
    t.text('capabilities').notNullable();
    t.string('version', 32);
    t.bigInteger('first_seen_at').notNullable();
    t.bigInteger('last_seen_at').notNullable();
  });
};
exports.down = async knex => {
  await knex.schema.dropTable('chaski_runner');
  await knex.schema.alterTable('engine_job', t => {
    t.dropIndex(['capability', 'state', 'next_attempt_at']);
    t.dropColumn('capability');
    t.dropColumn('runner_id');
    t.dropColumn('cancel_requested');
    t.dropColumn('started_at');
    t.dropColumn('finished_at');
  });
};
