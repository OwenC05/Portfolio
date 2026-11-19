// Preloaded with NODE_OPTIONS=--import. When node is invoked as
// `node <orca command> ...args` (ORCA_BIN=node), forward the command to the
// stand-in daemon and exit before node tries to load "<command>" as a script.
import { basename } from 'node:path'

const COMMANDS = new Set(['eval', 'snapshot', 'fill', 'focus', 'keypress', 'wait', 'viewport', 'screenshot', 'mouse', 'goto'])
const cmd = basename(process.argv[1] ?? '')
if (COMMANDS.has(cmd)) {
  const args = process.argv.slice(2).filter((a, i, all) => !(a === '--page' || all[i - 1] === '--page' || a === '--json'))
  const reply = await fetch(`http://127.0.0.1:${process.env.SHIM_PORT ?? 9440}`, {
    method: 'POST',
    body: JSON.stringify({ cmd, args }),
  })
  process.stdout.write(await reply.text())
  process.exit(0)
}
