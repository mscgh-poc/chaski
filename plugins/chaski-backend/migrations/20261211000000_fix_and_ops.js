exports.up = async function up(knex) {
  await knex.schema.createTable('fix_attempt', table => {
    table.string('id', 64).primary();
    table.string('repository_id', 64).notNullable();
    table.string('job_id', 64);
    table.string('base_sha', 64).notNullable();
    table.string('actor_ref', 255).notNullable();
    table.string('provider', 32).notNullable();
    table.string('origin', 32).notNullable();
    table.string('branch_name', 128);
    table.integer('pr_number');
    table.string('pr_url', 512);
    table.string('status', 32).notNullable();
    table.integer('attempt_number').notNullable().defaultTo(1);
    table.string('diff_hash', 64).notNullable();
    table.bigInteger('created_at').notNullable();
    table.index(['repository_id', 'base_sha']);
  });

  await knex.schema.createTable('maintenance_execution', table => {
    table.string('id', 64).primary();
    table.string('plan_id', 64).notNullable();
    table.string('repository_id', 64).notNullable();
    table.string('branch_name', 128);
    table.integer('pr_number');
    table.string('pr_url', 512);
    table.string('status', 32).notNullable();
    table.string('error_code', 64);
    table.bigInteger('executed_at').notNullable();
    table.unique(['plan_id', 'repository_id']);
  });

  await knex.schema.createTable('workload_secret_rotation', table => {
    table.string('id', 64).primary();
    table.string('service_name', 128).notNullable();
    table.string('secret_id', 64).notNullable();
    table.integer('version').notNullable();
    table.string('hash_sha256', 64).notNullable();
    table.string('actor_ref', 255).notNullable();
    table.boolean('verified').notNullable().defaultTo(false);
    table.bigInteger('rotated_at').notNullable();
    table.index(['service_name', 'version']);
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists('workload_secret_rotation');
  await knex.schema.dropTableIfExists('maintenance_execution');
  await knex.schema.dropTableIfExists('fix_attempt');
};
