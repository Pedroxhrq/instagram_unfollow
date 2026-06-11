const {
  extractUsernames,
  readJsonFile,
  uniqueSortedUsernames,
} = require('./compare_instagram_lists');

function compareLostFollowers(pastFollowersFilePath, recentFollowersFilePath) {
  const pastFollowersJson = readJsonFile(pastFollowersFilePath);
  const recentFollowersJson = readJsonFile(recentFollowersFilePath);

  const pastFollowers = uniqueSortedUsernames(extractUsernames(pastFollowersJson));
  const recentFollowers = uniqueSortedUsernames(extractUsernames(recentFollowersJson));
  const recentFollowersSet = new Set(recentFollowers);

  const lostFollowers = pastFollowers.filter(username => !recentFollowersSet.has(username));

  return {
    pastFollowers,
    recentFollowers,
    lostFollowers,
  };
}

function formatLostFollowers(usernames) {
  if (!usernames.length) {
    return 'Nobody stopped following you between these two exports.';
  }

  return usernames.map(username => `- ${username}`).join('\n');
}

function runCli() {
  const [pastFollowersFilePath, recentFollowersFilePath] = process.argv.slice(2);

  if (!pastFollowersFilePath || !recentFollowersFilePath) {
    console.error(
      'Usage: node compare_lost_followers.js <past_followers.json> <recent_followers.json>'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const result = compareLostFollowers(pastFollowersFilePath, recentFollowersFilePath);

    console.log(`Past followers found: ${result.pastFollowers.length}`);
    console.log(`Recent followers found: ${result.recentFollowers.length}`);
    console.log(`Lost followers: ${result.lostFollowers.length}`);
    console.log('');
    console.log(formatLostFollowers(result.lostFollowers));
  } catch (err) {
    console.error(`Failed to compare files: ${err.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  compareLostFollowers,
  formatLostFollowers,
};
