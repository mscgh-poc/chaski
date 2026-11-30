exports.up = async knex => {
  await knex.schema.alterTable('bootstrap_operation', table => {
    table.string('source_hash', 64);
    table.string('repo_id', 64);
    table.string('remote_url', 255);
    table.string('commit_sha', 64);
    table.string('default_branch', 255);
    table.string('last_error', 255);
  });
};
exports.down = async knex => {
  await knex.schema.alterTable('bootstrap_operation', table => {
    table.dropColumns(
      'source_hash',
      'repo_id',
      'remote_url',
      'commit_sha',
      'default_branch',
      'last_error',
    );
  });
};
