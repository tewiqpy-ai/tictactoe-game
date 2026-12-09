const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

const form = document.getElementById('match-form');
const boardElement = document.getElementById('board');
const status = document.getElementById('status');
const nextRound = document.getElementById('next-round');
const notice = document.getElementById('match-notice');
const scores = { player: 0, draw: 0, bot: 0 };
let board = [];
let difficulty = 'easy';
let playerMark = 'X';
let botMark = 'O';
let turn = 'ready';
let botTimer;
let matchId = 0;

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const settings = new FormData(form);
  playerMark = settings.get('side');
  botMark = playerMark === 'X' ? 'O' : 'X';
  difficulty = settings.get('difficulty');
  Object.keys(scores).forEach((key) => { scores[key] = 0; });
  matchId++;
  notice.hidden = true;
  updateScore();
  document.querySelector('.ttt-layout').classList.add('playing');
  document.getElementById('start-match').textContent = 'Начать новый матч';
  startRound();
  boardElement.children[0].focus();
});

nextRound.addEventListener('click', () => {
  startRound();
  boardElement.children[0].focus();
});

function startRound() {
  clearTimeout(botTimer);
  board = Array(9).fill('');
  boardElement.replaceChildren();
  boardElement.classList.remove('preview');
  nextRound.hidden = true;
  board.forEach((_, index) => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.setAttribute('aria-label', 'Клетка ' + (index + 1) + ', пустая');
    cell.addEventListener('click', () => playTurn(index, playerMark));
    boardElement.append(cell);
  });

  if (playerMark === 'O') scheduleBot();
  else setTurn('player', 'Твой ход · ×');
}

function setTurn(value, message, result = '') {
  turn = value;
  status.textContent = message;
  status.className = result ? 'status ' + result : 'status';
  [...boardElement.children].forEach((cell, index) => {
    cell.setAttribute('aria-disabled', String(turn !== 'player' || Boolean(board[index])));
  });
}

function updateScore() {
  Object.entries(scores).forEach(([key, score]) => {
    document.getElementById('score-' + key).textContent = score;
  });
}

function playTurn(index, mark) {
  const isPlayer = mark === playerMark;
  if (turn !== (isPlayer ? 'player' : 'bot') || board[index]) return;
  board[index] = mark;
  const cell = boardElement.children[index];
  cell.textContent = mark === 'X' ? '×' : '○';
  cell.classList.toggle('o', mark === 'O');
  cell.setAttribute('aria-label', 'Клетка ' + (index + 1) + ', ' + (mark === 'X' ? 'крестик' : 'нолик'));

  const line = checkWin(board, mark);
  if (line) {
    line.forEach((i) => boardElement.children[i].classList.add('win-cell'));
    endRound(isPlayer ? 'player' : 'bot');
  } else if (isFull(board)) {
    endRound('draw');
  } else if (isPlayer) {
    scheduleBot();
  } else {
    setTurn('player', 'Твой ход · ' + (playerMark === 'X' ? '×' : '○'));
  }
}

function scheduleBot() {
  setTurn('bot', 'Бот думает…');
  botTimer = setTimeout(() => {
    const chance = { easy: 0.3, medium: 0.7, hard: 1 }[difficulty];
    const move = Math.random() < chance ? bestMove(board, botMark) : randomMove(board);
    playTurn(move, botMark);
  }, 400);
}

function endRound(result) {
  const outcomes = {
    player: ['win', 'Ты выиграл этот раунд'],
    bot: ['lose', 'Бот выиграл этот раунд'],
    draw: ['draw', 'Ничья']
  };
  const [outcome, message] = outcomes[result];
  setTurn('finished', message, outcome);
  scores[result]++;
  updateScore();
  nextRound.hidden = false;
  const finishedMatch = matchId;
  window.dispatchEvent(new CustomEvent('match-result', {
    detail: {
      result: outcome,
      difficulty,
      playerMark,
      onError() {
        if (matchId !== finishedMatch) return;
        notice.textContent = 'Не удалось сохранить результат в историю.';
        notice.hidden = false;
      }
    }
  }));
}

function checkWin(b, mark) {
  for (const line of WINNING_LINES) {
    if (line.every(i => b[i] === mark)) return line;
  }
  return null;
}

function isFull(b) { return b.every(c => c !== ''); }

function randomMove(b) {
  const empty = b.map((v, i) => v === '' ? i : -1).filter(i => i >= 0);
  return empty[Math.floor(Math.random() * empty.length)];
}

function bestMove(b, mark) {
  let bestScore = -Infinity;
  let move = -1;
  for (let i = 0; i < 9; i++) {
    if (b[i] !== '') continue;
    b[i] = mark;
    const score = minimax(b, 0, false, mark);
    b[i] = '';
    if (score > bestScore) { bestScore = score; move = i; }
  }
  return move;
}

function minimax(b, depth, isMax, botMark) {
  const humanMark = botMark === 'X' ? 'O' : 'X';
  const winBot = checkWin(b, botMark);
  const winHuman = checkWin(b, humanMark);
  if (winBot) return 10 - depth;
  if (winHuman) return depth - 10;
  if (isFull(b)) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i] !== '') continue;
      b[i] = botMark;
      best = Math.max(best, minimax(b, depth + 1, false, botMark));
      b[i] = '';
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i] !== '') continue;
      b[i] = humanMark;
      best = Math.min(best, minimax(b, depth + 1, true, botMark));
      b[i] = '';
    }
    return best;
  }
}
