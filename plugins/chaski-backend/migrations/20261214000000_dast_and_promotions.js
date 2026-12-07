exports.up = async function up(knex) {
  await knex.schema.createTable('dast_run', table => {
    table.string('id', 64).primary();
    table.string('job_id', 64).notNullable();
    table.string('repository_id', 128).notNullable();
    table.string('sha', 40).notNullable();
    table.string('digest', 71).notNullable();
    table.string('policy_digest', 64).notNullable();
    table.string('config_digest', 64).notNullable();
    table.string('origin', 24).notNullable();
    table.string('scanner', 32).notNullable();
    table.text('scan_types').notNullable();
    table.string('decision', 16).notNullable();
    table.integer('high_count').notNullable().defaultTo(0);
    table.integer('medium_count').notNullable().defaultTo(0);
    table.integer('low_count').notNullable().defaultTo(0);
    table.integer('info_count').notNullable().defaultTo(0);
    table.string('report_sha256', 64).notNullable();
    table.string('report_path', 512);
    table.text('summary').notNullable();
    table.string('actor_ref', 256).notNullable();
    table.bigInteger('created_at').notNullable();
    table.index(['job_id', 'created_at']);
    table.index(['repository_id', 'created_at']);
  });

  await knex.schema.createTable('real_promotion', table => {
    table.string('id', 64).primary();
    table.string('job_id', 64).notNullable();
    table.string('repository_id', 128).notNullable();
    table.string('sha', 40).notNullable();
    table.string('digest', 71).notNullable();
    table.string('policy_digest', 64).notNullable();
    table.string('config_digest', 64).notNullable();
    table.string('dast_run_id', 64);
    table.string('target_env', 24).notNullable();
    table.string('state', 24).notNullable();
    table.string('origin', 24).notNullable();
    table.string('requested_by', 256).notNullable();
    table.string('approved_by', 256);
    table.bigInteger('expires_at').notNullable();
    table.string('observed_commit', 40);
    table.bigInteger('created_at').notNullable();
    table.bigInteger('updated_at').notNullable();
    table.bigInteger('healthy_at');
    table.index(['repository_id', 'target_env', 'created_at']);
    table.index(['job_id', 'target_env']);
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists('real_promotion');
  await knex.schema.dropTableIfExists('dast_run');
};
