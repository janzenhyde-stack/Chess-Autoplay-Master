// Asks the real chess.com for real games, to be sure their public data still looks the way the app expects.
import { Chess } from 'chess.js'
import { listGames, listMonths } from '../src/core/chesscom'

const signal = AbortSignal.timeout(30000)
const months = await listMonths('hikaru', signal)
const games = await listGames('hikaru', months[1], signal)
const game = new Chess()
game.loadPgn(games[0].pgn)
const answer = await fetch('https://api.chess.com/pub/player/hikaru/games/archives', { headers: { origin: 'app://chess' } })
console.log(`${months.length} months, ${games.length} games, first one has ${game.history().length} moves. Allowed origins: ${answer.headers.get('access-control-allow-origin')}`)
