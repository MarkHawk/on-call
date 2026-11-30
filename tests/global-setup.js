// Build the game into tests/.build/game.html before the tests run.
const { execFileSync } = require('child_process');
const path = require('path');

module.exports = () => {
  const root = path.join(__dirname, '..');
  const packs = process.env.ONCALL_PACKS || path.join(root, '..', 'identity-lab', 'evidence-packs');
  execFileSync('python3', ['tools/build.py', 'tickets/tickets.json', packs, '--out', 'tests/.build/game.html'],
    { cwd: root, stdio: 'inherit' });
};
