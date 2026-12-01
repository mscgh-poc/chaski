exports.up = async knex => {
  await knex.schema.alterTable('simulation_run', t => {
    t.string('zip_hash', 64);
    t.bigInteger('purged_at');
  });
  await knex.schema.createTable('evidence_hold', t => {
    t.string('run_id', 36).primary().references('id').inTable('simulation_run');
    t.string('reason', 200).notNullable();
  });
};
exports.down = async knex => {
  await knex.schema.dropTable('evidence_hold');
  await knex.schema.alterTable('simulation_run', t =>
    t.dropColumns('zip_hash', 'purged_at'),
  );
};
