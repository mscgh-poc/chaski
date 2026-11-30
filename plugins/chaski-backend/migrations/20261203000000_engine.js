exports.up = async knex => {
  await knex.schema.createTable('github_cursor', t => {
    t.string('repository_id', 36)
      .primary()
      .references('id')
      .inTable('bootstrap_operation');
    t.string('etag', 255);
    t.string('high_water', 40);
    t.string('status', 32).notNullable().defaultTo('PENDING');
    t.integer('failures').notNullable().defaultTo(0);
    t.bigInteger('next_attempt_at').notNullable().defaultTo(0);
    t.string('last_error', 100);
    t.bigInteger('last_success_at');
  });
  await knex.schema.createTable('pull_request_snapshot', t => {
    t.string('repository_id', 36)
      .references('id')
      .inTable('bootstrap_operation');
    t.integer('number');
    t.string('head_sha', 64).notNullable();
    t.string('base_sha', 64).notNullable();
    t.string('merge_sha', 64);
    t.string('state', 16).notNullable();
    t.string('updated_at', 40).notNullable();
    t.string('current_job_id', 36);
    t.primary(['repository_id', 'number']);
  });
  await knex.schema.createTable('domain_event', t => {
    t.string('id', 36).primary();
    t.string('dedup_key', 64).notNullable().unique();
    t.string('repository_id', 36)
      .notNullable()
      .references('id')
      .inTable('bootstrap_operation');
    t.string('type', 64).notNullable();
    t.integer('schema_version').notNullable();
    t.string('aggregate_id', 100).notNullable();
    t.string('occurred_at', 40).notNullable();
    t.bigInteger('received_at').notNullable();
    t.string('source', 64).notNullable();
    t.string('origin', 32).notNullable();
    t.string('actor_ref', 100).notNullable();
    t.string('correlation_id', 36).notNullable();
    t.text('payload').notNullable();
    t.index(['repository_id', 'received_at']);
  });
  await knex.schema.createTable('outbox_delivery', t => {
    t.string('id', 36).primary();
    t.string('event_id', 36)
      .notNullable()
      .references('id')
      .inTable('domain_event');
    t.string('handler', 64).notNullable();
    t.string('state', 16).notNullable().defaultTo('QUEUED');
    t.integer('attempts').notNullable().defaultTo(0);
    t.integer('max_attempts').notNullable().defaultTo(3);
    t.bigInteger('next_attempt_at').notNullable().defaultTo(0);
    t.string('lease_token', 36);
    t.bigInteger('lease_until');
    t.string('last_error', 100);
    t.unique(['event_id', 'handler']);
    t.index(['state', 'next_attempt_at']);
  });
  await knex.schema.createTable('engine_job', t => {
    t.string('id', 36).primary();
    t.string('logical_key', 64).notNullable().unique();
    t.string('event_id', 36)
      .notNullable()
      .references('id')
      .inTable('domain_event');
    t.string('repository_id', 36).notNullable();
    t.integer('pull_request').notNullable();
    t.string('head_sha', 64).notNullable();
    t.string('type', 64).notNullable();
    t.string('state', 24).notNullable().defaultTo('QUEUED');
    t.string('correlation_id', 36).notNullable();
    t.integer('attempts').notNullable().defaultTo(0);
    t.integer('max_attempts').notNullable().defaultTo(3);
    t.bigInteger('next_attempt_at').notNullable().defaultTo(0);
    t.string('lease_token', 36);
    t.bigInteger('lease_until');
    t.bigInteger('heartbeat_at');
    t.string('last_error', 100);
    t.text('result');
    t.bigInteger('created_at').notNullable();
    t.index(['state', 'next_attempt_at']);
  });
  await knex.schema.createTable('engine_attempt', t => {
    t.string('id', 36).primary();
    t.string('object_id', 36).notNullable();
    t.string('object_type', 32).notNullable();
    t.integer('attempt').notNullable();
    t.string('lease_token', 36).notNullable();
    t.bigInteger('started_at').notNullable();
    t.bigInteger('finished_at');
    t.string('outcome', 32);
    t.unique(['object_id', 'object_type', 'attempt']);
  });
  await knex.schema.createTable('engine_retry', t => {
    t.string('id', 36).primary();
    t.string('delivery_id', 36).notNullable();
    t.string('actor_ref', 255).notNullable();
    t.bigInteger('requested_at').notNullable();
  });
};
exports.down = async knex => {
  for (const table of [
    'engine_retry',
    'engine_attempt',
    'engine_job',
    'outbox_delivery',
    'domain_event',
    'pull_request_snapshot',
    'github_cursor',
  ])
    await knex.schema.dropTable(table);
};
