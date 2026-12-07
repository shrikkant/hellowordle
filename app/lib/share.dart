/// Result sharing: renders a spoiler-free card (what the game is, the result,
/// the coloured grid without letters, a dare and a call to action) to a PNG
/// and hands it to the system share sheet.
library;

import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import 'game.dart';
import 'theme.dart';

const _site = 'wordbaazi.com';

// Card geometry in image pixels; mirrors renderCard in web/src/game/share.ts.
const _width = 1080.0;
const _tile = 124.0;
const _gap = 14.0;
const _radius = 26.0;
const _gridTop = 480.0;

// Indexed by guesses used on a win; same words as the in-game win toasts.
const _winShouts = [
  'Chha gaye!',
  'Zabardast!',
  'Kya baat hai!',
  'Shabash!',
  'Badhiya!',
  'Bach gaye!',
];

/// The caption sent with the card. Written for someone who has never heard of
/// the game: what happened, a dare, what the game is, and where to play.
String shareText(GameState g) {
  final brag = g.status == GameStatus.won
      ? 'I cracked Wordbaazi #${g.puzzleNumber} in ${g.guesses.length}/6 🎯 Can you beat me?'
      : 'Wordbaazi #${g.puzzleNumber} beat me 😅 Can you crack it?';
  return '$brag\nGuess the 5-letter word in 6 tries. Free, nothing to install:';
}

/// Draws a result card that explains itself and invites a reply: wordmark and
/// one-line description, the result as a headline, the spoiler-free grid, a
/// dare, and a button-shaped call to action.
Future<Uint8List> renderShareCard(GameState g) async {
  final won = g.status == GameStatus.won;
  final rows = g.guesses.length;
  final gridHeight = rows * _tile + (rows - 1) * _gap;
  final below = _gridTop + gridHeight;
  final height = below + 370;

  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder);
  canvas.drawRect(
      Rect.fromLTWH(0, 0, _width, height), Paint()..color = Colors.white);
  // Soft band behind the header so the card reads as a designed thing.
  canvas.drawRect(const Rect.fromLTWH(0, 0, _width, 212),
      Paint()..color = const Color(0xFFF1F5F9));

  // Paints [span] centred horizontally with its top edge at [top]; returns its width.
  double centered(InlineSpan span, double top) {
    final tp = TextPainter(text: span, textDirection: TextDirection.ltr)
      ..layout();
    final width = tp.width;
    tp.paint(canvas, Offset((_width - width) / 2, top));
    tp.dispose();
    return width;
  }

  TextStyle style(double size, FontWeight weight, Color color) =>
      TextStyle(fontSize: size, fontWeight: weight, color: color, height: 1);

  centered(
    TextSpan(
      style: style(80, FontWeight.w800, ink),
      children: [
        const TextSpan(text: 'Word'),
        TextSpan(text: 'baazi', style: TextStyle(color: correctTeal)),
      ],
    ),
    44,
  );
  centered(
    TextSpan(
      text: 'Guess the 5-letter word in 6 tries',
      style: style(38, FontWeight.w600, const Color(0xFF475569)),
    ),
    140,
  );
  centered(
    TextSpan(
      text: won ? _winShouts[rows - 1] : 'Uff!',
      style: style(104, FontWeight.w800, correctTeal),
    ),
    250,
  );
  centered(
    TextSpan(
      text: won
          ? 'I cracked puzzle #${g.puzzleNumber} in $rows/6'
          : 'Puzzle #${g.puzzleNumber} beat me',
      style: style(50, FontWeight.w700, ink),
    ),
    376,
  );

  final gridLeft = (_width - (5 * _tile + 4 * _gap)) / 2;
  for (var r = 0; r < rows; r++) {
    final states = g.evalRow(r);
    for (var c = 0; c < states.length; c++) {
      final color = switch (states[c]) {
        TileState.correct => correctTeal,
        TileState.present => presentMarigold,
        TileState.absent => absentSlate,
      };
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(gridLeft + c * (_tile + _gap),
              _gridTop + r * (_tile + _gap), _tile, _tile),
          const Radius.circular(_radius),
        ),
        Paint()..color = color,
      );
    }
  }

  centered(
    TextSpan(
      text: won ? 'Can you beat me?' : 'Can you crack it?',
      style: style(68, FontWeight.w800, ink),
    ),
    below + 62,
  );

  // Call to action, shaped like a button so it reads as "tap here".
  final cta = TextPainter(
    text: TextSpan(
      text: 'Play free at $_site',
      style: style(46, FontWeight.w700, Colors.white),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  final ctaWidth = cta.width + 120;
  canvas.drawRRect(
    RRect.fromRectAndRadius(
      Rect.fromLTWH((_width - ctaWidth) / 2, below + 172, ctaWidth, 110),
      const Radius.circular(55),
    ),
    Paint()..color = correctTeal,
  );
  cta.paint(
      canvas, Offset((_width - cta.width) / 2, below + 172 + (110 - cta.height) / 2));
  cta.dispose();

  final picture = recorder.endRecording();
  final image = await picture.toImage(_width.round(), height.round());
  final data = await image.toByteData(format: ui.ImageByteFormat.png);
  picture.dispose();
  image.dispose();
  return data!.buffer.asUint8List();
}

/// Opens the system share sheet with the result card. [origin] anchors the
/// popover on iPad, where the sheet needs a source rect.
Future<void> shareResult(GameState g, {Rect? origin}) async {
  final png = await renderShareCard(g);
  await SharePlus.instance.share(ShareParams(
    text: '${shareText(g)}\nhttps://$_site',
    files: [XFile.fromData(png, mimeType: 'image/png')],
    fileNameOverrides: ['wordbaazi-${g.puzzleNumber}.png'],
    sharePositionOrigin: origin,
  ));
}
