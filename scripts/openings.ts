// Turns the lichess chess-openings tables (CC0) into one small file: position -> name.
// Run: npm run openings -- <folder with a.tsv to e.tsv>
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const folder = process.argv[2]
const table: Record<string, string> = {}
for (const letter of 'abcde') {
  for (const row of readFileSync(`${folder}/${letter}.tsv`, 'utf8').trim().split('\n').slice(1)) {
    const [eco, name, pgn] = row.split('\t')
    const game = new Chess()
    game.loadPgn(pgn)
    // Board, side to move and castling. En passant is written differently by different tools.
    table[game.fen().split(' ').slice(0, 3).join(' ')] = `${eco}|${name}`
  }
}
writeFileSync('src/data/openings.json', JSON.stringify(table))
console.log(Object.keys(table).length, 'openings')
