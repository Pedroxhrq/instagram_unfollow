const fs = require('node:fs');
const path = require('node:path');

function readJsonFile(filePath) {
  const resolvedPath = path.resolve(filePath);
  const raw = fs.readFileSync(resolvedPath, 'utf8');
  return JSON.parse(raw);
}

function normalizeUsername(username) {
  return String(username || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

function extractStringListData(entries) {
  if (!Array.isArray(entries)) return [];

  return entries
    .map(entry => entry?.value)
    .filter(value => typeof value === 'string' && value.trim().length > 0)
    .map(normalizeUsername);
}

function extractUsernames(data) {
  if (!data) return [];

  if (typeof data === 'string') {
    const username = normalizeUsername(data);
    return username ? [username] : [];
  }

  if (Array.isArray(data)) {
    return data.flatMap(extractUsernames);
  }

  if (typeof data !== 'object') {
    return [];
  }

  if (Array.isArray(data.string_list_data)) {
    return extractStringListData(data.string_list_data);
  }

  const directUsernameFields = ['username', 'user', 'value', 'handle'];
  for (const key of directUsernameFields) {
    if (typeof data[key] === 'string') {
      const username = normalizeUsername(data[key]);
      return username ? [username] : [];
    }
  }

  const collectionKeys = [
    'relationships_followers',
    'relationships_following',
    'followers',
    'following',
    'data',
    'items',
  ];

  for (const key of collectionKeys) {
    if (data[key] != null) {
      return extractUsernames(data[key]);
    }
  }

  return [];
}

function uniqueSortedUsernames(usernames) {
  return [...new Set(usernames.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function compareFollowersAndFollowing(followersFilePath, followingFilePath) {
  const followersJson = readJsonFile(followersFilePath);
  const followingJson = readJsonFile(followingFilePath);

  const followers = uniqueSortedUsernames(extractUsernames(followersJson));
  const following = uniqueSortedUsernames(extractUsernames(followingJson));
  const followersSet = new Set(followers);

  const toUnfollow = following.filter(username => !followersSet.has(username));

  return {
    followers,
    following,
    toUnfollow,
  };
}

function formatToUnfollowArray(usernames) {
  if (!usernames.length) {
    return [
      'const TO_UNFOLLOW = [',
      "  // 'example_username',",
      '];',
    ].join('\n');
  }

  const lines = usernames.map(username => `  '${username}',`);
  return [
    'const TO_UNFOLLOW = [',
    ...lines,
    '];',
  ].join('\n');
}

function updateToUnfollowInScript(scriptFilePath, usernames) {
  const resolvedPath = path.resolve(scriptFilePath);
  const scriptContents = fs.readFileSync(resolvedPath, 'utf8');
  const replacement = formatToUnfollowArray(usernames);
  const blockPattern = /const TO_UNFOLLOW = \[[\s\S]*?\n\s*\];/;

  if (!blockPattern.test(scriptContents)) {
    throw new Error(`Could not find TO_UNFOLLOW block in ${resolvedPath}`);
  }

  const updatedContents = scriptContents.replace(blockPattern, replacement);
  fs.writeFileSync(resolvedPath, updatedContents, 'utf8');

  return resolvedPath;
}

function runCli() {
  const [followersFilePath, followingFilePath, scriptFilePath] = process.argv.slice(2);

  if (!followersFilePath || !followingFilePath) {
    console.error(
      'Usage: node compare_instagram_lists.js <followers.json> <following.json> [instagram_unfollow.js]'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const result = compareFollowersAndFollowing(followersFilePath, followingFilePath);
    const targetScriptPath = scriptFilePath || path.join(__dirname, 'instagram_unfollow.js');
    const updatedScriptPath = updateToUnfollowInScript(targetScriptPath, result.toUnfollow);

    console.log(`Followers found: ${result.followers.length}`);
    console.log(`Following found: ${result.following.length}`);
    console.log(`Does not follow back: ${result.toUnfollow.length}`);
    console.log(`Updated: ${updatedScriptPath}`);
  } catch (err) {
    console.error(`Failed to compare files: ${err.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  compareFollowersAndFollowing,
  extractUsernames,
  formatToUnfollowArray,
  normalizeUsername,
  readJsonFile,
  updateToUnfollowInScript,
  uniqueSortedUsernames,
};
