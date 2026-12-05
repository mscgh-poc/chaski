exports.up = async function up(knex) {
  await knex.schema.createTable('dev_deployment', table => {
    table.uuid('job_id').primary();
    table.uuid('repository_id').notNullable();
    table.string('sha', 40).notNullable();
    table.string('digest', 71).notNullable();
    table.string('state', 20).notNullable();
    table.uuid('lease_token');
    table.bigInteger('lease_until');
    table.string('observed_commit', 40);
    table.uuid('previous_job_id');
    table.bigInteger('updated_at').notNullable();
    table.index(['repository_id', 'updated_at']);
  });
};

exports.down = knex => knex.schema.dropTable('dev_deployment');
