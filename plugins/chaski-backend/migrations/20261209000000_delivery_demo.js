exports.up = async knex => {
  await knex.schema.createTable('delivery_demo', t => {
    t.string('id', 36).primary();
    t.string('repository_id', 36).notNullable();
    t.string('source_run_id', 36).notNullable().references('id').inTable('simulation_run');
    t.string('actor_ref', 255).notNullable();
    t.string('request_key', 128).notNullable();
    t.string('subject_digest', 64).notNullable();
    t.string('environment', 24).notNullable();
    t.string('state', 32).notNullable();
    t.string('dast', 16).notNullable();
    t.integer('revision').notNullable();
    t.integer('failures').notNullable();
    t.string('previous_id', 36);
    t.string('approver_ref', 255);
    t.string('approval_requester', 255);
    t.bigInteger('approval_expires_at');
    t.bigInteger('created_at').notNullable();
    t.unique(['actor_ref', 'request_key']);
  });
};
exports.down = async knex => knex.schema.dropTable('delivery_demo');
