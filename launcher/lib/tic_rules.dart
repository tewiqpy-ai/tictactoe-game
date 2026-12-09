import 'dart:math';

const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

List<int>? winningLine(List<String> cells) {
  for (final line in lines) {
    final mark = cells[line.first];
    if (mark.isNotEmpty && line.every((index) => cells[index] == mark)) {
      return line;
    }
  }
  return null;
}

String other(String mark) => mark == 'X' ? 'O' : 'X';
String? outcome(List<String> cells) {
  final line = winningLine(cells);
  if (line != null) return cells[line.first];
  return cells.every((cell) => cell.isNotEmpty) ? 'draw' : null;
}

int _score(List<String> cells, String turn, String bot, int depth) {
  final result = outcome(cells);
  if (result != null) {
    return result == 'draw' ? 0 : (result == bot ? 10 - depth : depth - 10);
  }
  var best = turn == bot ? -11 : 11;
  for (var index = 0; index < cells.length; index++) {
    if (cells[index].isNotEmpty) continue;
    cells[index] = turn;
    final value = _score(cells, other(turn), bot, depth + 1);
    cells[index] = '';
    best = turn == bot ? max(best, value) : min(best, value);
  }
  return best;
}

int? computerMove(
  List<String> cells,
  String bot,
  String difficulty,
  Random random,
) {
  if (outcome(cells) != null) return null;
  final open = [
    for (var index = 0; index < 9; index++)
      if (cells[index].isEmpty) index,
  ];
  final chance = switch (difficulty) {
    'easy' => .3,
    'medium' => .7,
    _ => 1.0,
  };
  if (random.nextDouble() >= chance) return open[random.nextInt(open.length)];
  final trial = List<String>.of(cells);
  var best = -11;
  final choices = <int>[];
  for (final index in open) {
    trial[index] = bot;
    final value = _score(trial, other(bot), bot, 1);
    trial[index] = '';
    if (value > best) choices.clear();
    best = max(best, value);
    if (value == best) choices.add(index);
  }
  return choices[random.nextInt(choices.length)];
}
