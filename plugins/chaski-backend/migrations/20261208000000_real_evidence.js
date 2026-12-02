exports.up = async knex => {
  await knex.schema.createTable('runner_evidence', t => {
    t.string('job_id', 36).primary().references('id').inTable('engine_job');
    t.string('actor_ref', 255).notNullable();
    t.string('repository_id', 36).notNullable();
    t.string('sha', 64).notNullable();
    t.string('origin', 24).notNullable();
    t.string('outcome', 24).notNullable();
    t.string('decision', 16).notNullable();
    t.string('bundle_id', 36).notNullable();
    t.string('manifest_hash', 64).notNullable();
    t.string('zip_hash', 64).notNullable();
    t.bigInteger('created_at').notNullable();
    t.bigInteger('purged_at');
  });
  await knex.schema.createTable('runner_evidence_hold', t => {
    t.string('job_id', 36)
      .primary()
      .references('job_id')
      .inTable('runner_evidence');
    t.string('reason', 200).notNullable();
  });
};
exports.down = async knex => {
  await knex.schema.dropTable('runner_evidence_hold');
  await knex.schema.dropTable('runner_evidence');
};
