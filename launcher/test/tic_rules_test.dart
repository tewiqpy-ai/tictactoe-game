import 'dart:math';

import 'package:arcade_launcher/tic_rules.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('detects all eight win lines and a draw', () {
    for (final line in lines) {
      final cells = List.filled(9, '');
      for (final cell in line) {
        cells[cell] = 'X';
      }
      expect(winningLine(cells), line);
      expect(outcome(cells), 'X');
    }
    expect(outcome(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), 'draw');
    expect(outcome(List.filled(9, '')), isNull);
  });

  test('hard mode takes a win, blocks a loss and preserves the input', () {
    final board = ['X', 'X', '', 'O', 'O', '', '', '', ''];
    expect(computerMove(board, 'O', 'hard', Random(1)), 5);
    expect(board, ['X', 'X', '', 'O', 'O', '', '', '', '']);
    expect(
      computerMove(
        ['X', 'X', '', '', 'O', '', '', '', ''],
        'O',
        'hard',
        Random(2),
      ),
      2,
    );
    expect(
      computerMove(
        ['X', 'X', 'X', '', 'O', '', '', '', 'O'],
        'O',
        'easy',
        Random(2),
      ),
      isNull,
    );
  });

  test('hard mode cannot be beaten by any reply on either side', () {
    void explore(List<String> cells, String turn, String bot) {
      final result = outcome(cells);
      if (result != null) {
        expect(result, isNot(other(bot)));
        return;
      }
      final legal = turn == bot
          ? [computerMove(cells, bot, 'hard', Random(34))!]
          : [
              for (var index = 0; index < 9; index++)
                if (cells[index].isEmpty) index,
            ];
      for (final index in legal) {
        cells[index] = turn;
        explore(cells, other(turn), bot);
        cells[index] = '';
      }
    }

    for (final bot in ['X', 'O']) {
      explore(List.filled(9, ''), 'X', bot);
    }
  });
}
