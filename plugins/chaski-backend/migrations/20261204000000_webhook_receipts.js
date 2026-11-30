exports.up = async knex => {
  await knex.schema.createTable('github_webhook_receipt', t => {
    t.string('delivery_id', 128).primary();
    t.string('repository_id', 36)
      .notNullable()
      .references('id')
      .inTable('bootstrap_operation');
    t.string('body_hash', 64).notNullable();
    t.bigInteger('received_at').notNullable();
  });
};
exports.down = async knex => {
  await knex.schema.dropTable('github_webhook_receipt');
};
