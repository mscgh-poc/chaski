exports.up = async function up(knex) {
  if (knex.client.config.client !== 'pg') return;
  await knex.raw(
    'ALTER TABLE dev_deployment ALTER COLUMN repository_id TYPE varchar(36) USING repository_id::varchar(36)',
  );
};

exports.down = async function down(knex) {
  if (knex.client.config.client !== 'pg') return;
  await knex.raw(
    'ALTER TABLE dev_deployment ALTER COLUMN repository_id TYPE uuid USING repository_id::uuid',
  );
};
